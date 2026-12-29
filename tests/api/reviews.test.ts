import request from 'supertest';
import { createApp } from '../../src/app';
import { MovieRating, Review } from '../../src/models';
import * as ratingService from '../../src/services/rating.service';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/db';
import { createMovie, createReview, createUser, errorBody, MISSING_ID } from '../helpers/fixtures';

const app = createApp();
beforeAll(connectTestDb, 120_000);
afterEach(clearTestDb);
afterAll(closeTestDb);

const stats = async (movieId: string) => (await request(app).get(`/api/movies/${movieId}/rating`)).body;

describe('POST /api/movies/:movieId/reviews', () => {
  const post = (movieId: string, auth: string | null, body: object = { rating: 9, text: ' Great ' }) => {
    const req = request(app).post(`/api/movies/${movieId}/reviews`);
    return (auth ? req.set('Authorization', auth) : req).send(body);
  };

  it.each(['user', 'admin'] as const)('lets a %s review a movie', async (role) => {
    const movie = await createMovie();
    const { auth, id, user } = await createUser(role);
    const res = await post(movie.id, auth).expect(201);
    expect(res.headers.location).toBe(`/api/reviews/${res.body.id}`);
    expect(res.body).toEqual({
      id: expect.any(String),
      movie: movie.id,
      user: { id, username: user.username },
      rating: 9,
      text: 'Great',
      analysis: { status: 'pending', version: 'rules' },
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect(await stats(movie.id)).toMatchObject({ averageRating: 9, reviewCount: 1 });
  });

  it('reports errors', async () => {
    const movie = await createMovie();
    const { auth } = await createUser();
    const anon = await post(movie.id, null).expect(401);
    expect(anon.body).toEqual(errorBody('UNAUTHORIZED'));
    await post(MISSING_ID, auth).expect(404);
    await post('bad', auth).expect(400);
    await post(movie.id, auth).expect(201);
    const res = await post(movie.id, auth).expect(409);
    expect(res.body).toEqual(errorBody('CONFLICT'));
    expect((await stats(movie.id)).reviewCount).toBe(1);
  });

  it.each([
    {}, { rating: 0, text: 'x' }, { rating: 11, text: 'x' }, { rating: 7.5, text: 'x' }, { rating: 5, text: ' ' },
    { rating: 5, text: 'x'.repeat(2001) }, { rating: 5, text: 'x', user: MISSING_ID },
  ])('rejects %j', async (body) => {
    const movie = await createMovie();
    const { auth } = await createUser();
    await post(movie.id, auth, body).expect(400);
  });
});

describe('GET /api/movies/:movieId/reviews', () => {
  const list = (movieId: string, query: Record<string, string | number> = {}) =>
    request(app).get(`/api/movies/${movieId}/reviews`).query(query);
  const ratings = (res: request.Response) => res.body.data.map((r: { rating: number }) => r.rating);

  it("lists only that movie's reviews, newest first, with sorting and paging", async () => {
    const movie = await createMovie();
    const other = await createMovie();
    for (const rating of [5, 9, 2]) {
      const { id } = await createUser();
      await createReview(movie._id, id, rating);
      await createReview(other._id, id, 1);
    }
    const res = await list(movie.id).expect(200);
    expect(ratings(res)).toEqual([2, 9, 5]);
    expect(res.body).toMatchObject({ page: 1, limit: 20, total: 3 });
    expect(res.body.data[0].user).toEqual({ id: expect.any(String), username: expect.any(String) });
    expect(ratings(await list(movie.id, { sort: '-rating' }))).toEqual([9, 5, 2]);
    expect(ratings(await list(movie.id, { sort: 'createdAt' }))).toEqual([5, 9, 2]);
    const page2 = await list(movie.id, { sort: 'rating', limit: 2, page: 2 });
    expect(ratings(page2)).toEqual([9]);
    expect(page2.body.total).toBe(3);
    expect((await list(movie.id, { page: 9 })).body).toMatchObject({ data: [], total: 3 });
  });

  it('reports errors', async () => {
    const movie = await createMovie();
    await list('bad').expect(400);
    await list(MISSING_ID).expect(404);
    await list(movie.id, { sort: 'text' }).expect(400);
    await list(movie.id, { limit: 101 }).expect(400);
    await list(movie.id, { page: 0 }).expect(400);
  });
});

describe('/api/reviews/:id', () => {
  async function setup() {
    const movie = await createMovie();
    const author = await createUser();
    const review = await createReview(movie._id, author.id, 4);
    await ratingService.recompute(movie._id);
    return { movie, author, review, url: `/api/reviews/${review.id}` };
  }

  it('GET returns the review publicly', async () => {
    const { movie, author, url } = await setup();
    const res = await request(app).get(url).expect(200);
    expect(res.body).toMatchObject({ movie: movie.id, rating: 4, user: { id: author.id } });
    await request(app).get('/api/reviews/bad').expect(400);
    await request(app).get(`/api/reviews/${MISSING_ID}`).expect(404);
  });

  it('PATCH works for the author and recomputes the rating', async () => {
    const { movie, author, url } = await setup();
    const res = await request(app).patch(url).set('Authorization', author.auth).send({ rating: 10 }).expect(200);
    expect(res.body).toMatchObject({ rating: 10, text: 'Good', user: { id: author.id } });
    expect(await stats(movie.id)).toMatchObject({ averageRating: 10, reviewCount: 1 });
  });

  it("PATCH is forbidden for an admin who isn't the author", async () => {
    const { movie, url } = await setup();
    const { auth } = await createUser('admin');
    const res = await request(app).patch(url).set('Authorization', auth).send({ rating: 10, text: 'Edited' }).expect(403);
    expect(res.body).toEqual(errorBody('FORBIDDEN'));
    expect(await Review.findOne()).toMatchObject({ rating: 4, text: 'Good' });
    expect(await stats(movie.id)).toMatchObject({ averageRating: 4, reviewCount: 1 });
  });

  it.each(['author', 'admin'])('DELETE works for the %s and drops the stats document', async (who) => {
    const { movie, author, url } = await setup();
    const { auth } = who === 'author' ? author : await createUser('admin');
    await request(app).delete(url).set('Authorization', auth).expect(204);
    expect(await Review.countDocuments()).toBe(0);
    expect(await MovieRating.countDocuments()).toBe(0);
    expect(await stats(movie.id)).toMatchObject({ averageRating: null, reviewCount: 0 });
  });

  it.each(['patch', 'delete'] as const)('%s: 401, 403, 400, 404', async (method) => {
    const { url } = await setup();
    const { auth } = await createUser();
    const send = (path: string, header?: string) => {
      const req = request(app)[method](path);
      return (header ? req.set('Authorization', header) : req).send({ rating: 1 });
    };
    await send(url).expect(401);
    const res = await send(url, auth).expect(403);
    expect(res.body).toEqual(errorBody('FORBIDDEN'));
    await send('/api/reviews/bad', auth).expect(400);
    await send(`/api/reviews/${MISSING_ID}`, auth).expect(404);
    expect((await Review.findOne())?.rating).toBe(4);
  });

  it.each([{}, { rating: 11 }, { text: '' }, { movie: MISSING_ID }])('PATCH rejects %j', async (body) => {
    const { author, url } = await setup();
    await request(app).patch(url).set('Authorization', author.auth).send(body).expect(400);
  });
});
