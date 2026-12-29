import request from 'supertest';
import * as analysis from '../../src/analysis';
import * as llm from '../../src/analysis/llm';
import { ASPECTS } from '../../src/analysis/result';
import { createApp } from '../../src/app';
import * as env from '../../src/config/env';
import { Review, ReviewAnalysis } from '../../src/models';
import * as analysisService from '../../src/services/analysis.service';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/db';
import { createMovie, createReview, createUser } from '../helpers/fixtures';

const app = createApp();
beforeAll(connectTestDb, 120_000);
afterEach(async () => {
  await clearTestDb();
  jest.restoreAllMocks();
});
afterAll(closeTestDb);

async function postReview(text: string, rating = 8, movie?: string) {
  const movieId = movie ?? ((await createMovie()).id as string);
  const author = await createUser();
  const res = await request(app)
    .post(`/api/movies/${movieId}/reviews`)
    .set('Authorization', author.auth)
    .send({ rating, text })
    .expect(201);
  return { res, author, movieId, url: `/api/reviews/${res.body.id}` };
}
const get = async (url: string) => (await request(app).get(url).expect(200)).body;

describe('review analysis', () => {
  it('answers with pending, then shows the result on the review', async () => {
    const { res, url, movieId } = await postReview('Boring plot. It turns out that he is a ghost.', 9);
    expect(res.body.analysis).toEqual({ status: 'pending', version: 'rules' });
    await analysisService.idle();
    const { analysis: result } = await get(url);
    expect(result).toEqual({
      status: 'done',
      version: 'rules',
      aspects: expect.objectContaining({
        plot: { sentiment: 'negative', quote: 'Boring plot' },
        music: { sentiment: 'not_mentioned', quote: null },
      }),
      spoiler: { isSpoiler: true, reason: expect.any(String) },
      mismatch: true,
    });
    expect((await get(`/api/movies/${movieId}/reviews`)).data[0].analysis).toEqual(result);
  });

  it('analyzes again after an edit, without the old result in between', async () => {
    const { author, url } = await postReview('Great acting.');
    await analysisService.idle();
    const res = await request(app).patch(url).set('Authorization', author.auth).send({ text: 'Bad acting.' }).expect(200);
    expect(res.body.analysis).toEqual({ status: 'pending', version: 'rules' });
    await analysisService.idle();
    expect((await get(url)).analysis.aspects.acting).toEqual({ sentiment: 'negative', quote: 'Bad acting' });
  });

  it('saves and updates the review when the analyzer is unavailable, and hides the error', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(analysis, 'createAnalyzer').mockReturnValue({ analyze: () => Promise.reject(new Error('down')) });
    const { author, url, movieId } = await postReview('Great acting.');
    await request(app).patch(url).set('Authorization', author.auth).send({ rating: 6 }).expect(200);
    await analysisService.idle();
    expect(await get(url)).toMatchObject({ rating: 6, analysis: { status: 'failed', version: 'rules' } });
    expect(JSON.stringify(await get(url))).not.toContain('down');
    expect(await get(`/api/movies/${movieId}`)).toMatchObject({
      reviewCount: 1,
      averageRating: 6,
      aspectSummary: { analyzedReviews: 0 },
    });
  });

  it('saves the review even when the analysis cannot be stored', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(ReviewAnalysis, 'replaceOne').mockImplementation(() => {
      throw new Error('storage error');
    });
    const { res } = await postReview('Great acting.');
    expect(res.body.analysis).toBeNull();
    expect(await Review.countDocuments()).toBe(1);
  });

  it.each(['basic', 'improved'] as const)('switches to the %s version by configuration only', async (version) => {
    jest.spyOn(env, 'getEnv').mockReturnValue({ ...env.getEnv(), ANALYZER: version });
    const notMentioned = { sentiment: 'not_mentioned', quote: null };
    const modelAnswer = {
      aspects: {
        ...Object.fromEntries(ASPECTS.map((a) => [a, notMentioned])),
        music: { sentiment: 'positive', quote: 'the score soars' },
      },
      spoiler: { isSpoiler: false, reason: 'No plot detail is revealed.' },
      mismatch: false,
    };
    jest.spyOn(llm, 'createLlmClient').mockReturnValue({ complete: async () => JSON.stringify(modelAnswer) });
    const { res, url } = await postReview('Honestly, the score soars.');
    expect(res.body.analysis).toEqual({ status: 'pending', version });
    await analysisService.idle();
    expect((await get(url)).analysis).toEqual({ status: 'done', version, ...modelAnswer });
  });

  it('returns analysis: null for a review saved before the feature', async () => {
    const { id } = await createUser();
    const review = await createReview((await createMovie())._id, id);
    expect((await get(`/api/reviews/${review.id}`)).analysis).toBeNull();
  });

  it('shows the aspect summary in movie details and lists', async () => {
    const movie = await createMovie();
    for (const text of ['Great acting.', 'Superb acting.', 'Awful acting.']) await postReview(text, 6, movie.id);
    await analysisService.idle();
    const details = await get(`/api/movies/${movie.id}`);
    expect(details.aspectSummary).toMatchObject({
      analyzedReviews: 3,
      aspects: { acting: { positive: 2, negative: 1, mixed: 0 }, music: { positive: 0, negative: 0, mixed: 0 } },
    });
    expect((await get('/api/movies')).data[0]).toEqual(details);
  });

  it.each(['review', 'movie', 'user'])('deletes the analysis along with the %s', async (what) => {
    const { author, url, movieId } = await postReview('Great acting.');
    await analysisService.idle();
    expect(await ReviewAnalysis.countDocuments()).toBe(1);
    const admin = await createUser('admin');
    const target = { review: url, movie: `/api/movies/${movieId}`, user: `/api/users/${author.id}` }[what]!;
    await request(app).delete(target).set('Authorization', admin.auth).expect(204);
    expect(await ReviewAnalysis.countDocuments()).toBe(0);
  });
});
