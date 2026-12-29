import { Types } from 'mongoose';
import * as analysis from '../../../src/analysis';
import { ASPECTS } from '../../../src/analysis/result';
import type { ReviewInput } from '../../../src/analysis/ReviewAnalyzer';
import { Review, ReviewAnalysis } from '../../../src/models';
import * as analysisService from '../../../src/services/analysis.service';
import { clearTestDb, closeTestDb, connectTestDb } from '../../helpers/db';

beforeAll(connectTestDb, 120_000);
afterEach(async () => {
  await clearTestDb();
  jest.restoreAllMocks();
});
afterAll(closeTestDb);

const createReview = (text: string, movie = new Types.ObjectId()) =>
  Review.create({ movie, user: new Types.ObjectId(), rating: 8, text });
const useAnalyzer = (analyze: (review: ReviewInput) => Promise<unknown>) =>
  jest.spyOn(analysis, 'createAnalyzer').mockReturnValue({ analyze });
const viewOf = async (id: Types.ObjectId) => (await analysisService.getViewsFor([id]))(id);
const answer = (actingQuote: string) => ({
  aspects: {
    ...Object.fromEntries(ASPECTS.map((a) => [a, { sentiment: 'not_mentioned', quote: null }])),
    acting: { sentiment: 'positive', quote: actingQuote },
  },
  spoiler: { isSpoiler: false, reason: 'Nothing revealed.' },
  mismatch: false,
});

describe('analysis.service', () => {
  it('stores pending first, then the result', async () => {
    const review = await createReview('Great acting.');
    expect(await analysisService.schedule(review._id, review.movie)).toEqual({ status: 'pending', version: 'rules' });
    await analysisService.idle();
    expect(await viewOf(review._id)).toEqual({
      status: 'done',
      version: 'rules',
      aspects: expect.objectContaining({ acting: { sentiment: 'positive', quote: 'Great acting' } }),
      spoiler: { isSpoiler: false, reason: expect.any(String) },
      mismatch: false,
    });
  });

  it.each([
    ['the analyzer is unavailable', () => Promise.reject(new Error('connection refused')), 'connection refused'],
    ['the answer has the wrong shape', () => Promise.resolve({ nonsense: true }), 'aspects'],
    ['a quote is invented', () => Promise.resolve(answer('Not in the review')), 'quote'],
  ])('stores failed when %s', async (_name, analyze, error) => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    useAnalyzer(analyze);
    const review = await createReview('Great acting.');
    await analysisService.schedule(review._id, review.movie);
    await analysisService.idle();
    expect(await viewOf(review._id)).toEqual({ status: 'failed', version: 'rules' });
    expect((await ReviewAnalysis.findById(review._id))?.error).toContain(error);
  });

  it('keeps working after a failure', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    useAnalyzer(() => Promise.reject(new Error('down')));
    const first = await createReview('Great acting.');
    await analysisService.schedule(first._id, first.movie);
    await analysisService.idle();
    jest.restoreAllMocks();
    await analysisService.schedule(first._id, first.movie);
    await analysisService.idle();
    expect(await viewOf(first._id)).toMatchObject({ status: 'done' });
    expect((await ReviewAnalysis.findById(first._id))?.error).toBeUndefined();
  });

  it('never stores a result for text that was edited meanwhile', async () => {
    const review = await createReview('Old text');
    let rescheduled = false;
    useAnalyzer(async ({ text }) => {
      if (!rescheduled) {
        rescheduled = true;
        await Review.updateOne({ _id: review._id }, { text: 'New text' });
        await analysisService.schedule(review._id, review.movie);
        const { status } = (await viewOf(review._id))!;
        expect(status).toBe('pending');
      }
      return answer(text);
    });
    await analysisService.schedule(review._id, review.movie);
    await analysisService.idle();
    expect((await viewOf(review._id))?.aspects?.acting.quote).toBe('New text');
  });

  it('leaves nothing behind when the review is deleted meanwhile', async () => {
    const review = await createReview('Text');
    useAnalyzer(async ({ text }) => {
      await Review.deleteOne({ _id: review._id });
      await analysisService.removeForReviews([review._id]);
      return answer(text);
    });
    await analysisService.schedule(review._id, review.movie);
    await analysisService.idle();
    expect(await ReviewAnalysis.countDocuments()).toBe(0);
  });

  it('removes the document if the review is already gone', async () => {
    await analysisService.schedule(new Types.ObjectId(), new Types.ObjectId());
    await analysisService.idle();
    expect(await ReviewAnalysis.countDocuments()).toBe(0);
  });

  it('summarizes finished analyses per movie', async () => {
    const [movie, other, empty] = [new Types.ObjectId(), new Types.ObjectId(), new Types.ObjectId()];
    for (const text of ['Great acting.', 'Superb acting but a boring plot.', 'Terrible acting.', 'Seen it.']) {
      const review = await createReview(text, movie);
      await analysisService.schedule(review._id, movie);
    }
    const elsewhere = await createReview('Great music.', other);
    await analysisService.schedule(elsewhere._id, other);
    await analysisService.idle();
    await ReviewAnalysis.create({
      _id: new Types.ObjectId(), movie, status: 'pending', version: 'rules', jobId: new Types.ObjectId(),
    });

    const summaryOf = await analysisService.getSummariesFor([movie, other, empty]);
    const zero = { positive: 0, negative: 0, mixed: 0 };
    expect(summaryOf(movie)).toEqual({
      analyzedReviews: 4,
      aspects: {
        acting: { positive: 2, negative: 1, mixed: 0 },
        plot: { positive: 0, negative: 1, mixed: 0 },
        directing: zero,
        cinematography: zero,
        music: zero,
      },
    });
    expect(summaryOf(other)).toMatchObject({ analyzedReviews: 1, aspects: { music: { positive: 1 }, acting: zero } });
    expect(summaryOf(empty)).toMatchObject({ analyzedReviews: 0, aspects: { acting: zero } });
  });
});
