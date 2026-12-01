import request from 'supertest';
import { createApp } from '../../src/app';
import { Movie, Review, User } from '../../src/models';
import * as ratingService from '../../src/services/rating.service';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/db';
import { createMovie, createReview, createUser, errorBody, MISSING_ID } from '../helpers/fixtures';

const app = createApp();
beforeAll(connectTestDb, 120_000);
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('permissions', () => {
  it.each([
    ['get', '/api/users'],
    ['patch', `/api/users/${MISSING_ID}/role`],
    ['delete', `/api/users/${MISSING_ID}`],
  ] as const)('%s %s: 401 anonymous, 403 regular user', async (method, url) => {
    const { auth } = await createUser();
    const anon = await request(app)[method](url).expect(401);
    expect(anon.body).toEqual(errorBody('UNAUTHORIZED'));
    const user = await request(app)[method](url).set('Authorization', auth).expect(403);
    expect(user.body).toEqual(errorBody('FORBIDDEN'));
  });
});

describe('GET /api/users', () => {
  const list = (auth: string, query = '') =>
    request(app).get(`/api/users${query}`).set('Authorization', auth);

  it('paginates with a stable total and never exposes hashes', async () => {
    const admin = await createUser('admin');
    for (let i = 0; i < 24; i += 1) await createUser();
    const first = await list(admin.auth).expect(200);
    expect(first.body).toMatchObject({ page: 1, limit: 20, total: 25 });
    expect(first.body.data).toHaveLength(20);
    expect(first.body.data[0]).not.toHaveProperty('passwordHash');
    const second = await list(admin.auth, '?page=2').expect(200);
    expect(second.body.total).toBe(25);
    const ids = [...first.body.data, ...second.body.data].map((u: { id: string }) => u.id);
    expect(new Set(ids).size).toBe(25);
    const past = await list(admin.auth, '?page=9').expect(200);
    expect(past.body).toEqual({ data: [], page: 9, limit: 20, total: 25 });
  });

  it.each(['?page=0', '?limit=101', '?limit=0', '?page=abc', '?page=', '?page=1&page=2', '?page=1.5'])(
    'rejects %s',
    async (query) => {
      const admin = await createUser('admin');
      const res = await list(admin.auth, query).expect(400);
      expect(res.body).toEqual(errorBody('VALIDATION_ERROR'));
    },
  );
});

describe('PATCH /api/users/:id/role', () => {
  const patch = (auth: string, id: string, body: object) =>
    request(app).patch(`/api/users/${id}/role`).set('Authorization', auth).send(body);

  it('promotes a user', async () => {
    const admin = await createUser('admin');
    const user = await createUser();
    const res = await patch(admin.auth, user.id, { role: 'admin' }).expect(200);
    expect(res.body).toMatchObject({ id: user.id, role: 'admin' });
  });

  it('refuses self-demotion', async () => {
    const admin = await createUser('admin');
    await patch(admin.auth, admin.id, { role: 'user' }).expect(400);
    expect((await User.findById(admin.id))?.role).toBe('admin');
  });

  it('validates input and existence', async () => {
    const admin = await createUser('admin');
    await patch(admin.auth, admin.id, { role: 'root' }).expect(400);
    await patch(admin.auth, 'bad', { role: 'user' }).expect(400);
    await patch(admin.auth, MISSING_ID, { role: 'user' }).expect(404);
  });
});

describe('DELETE /api/users/:id', () => {
  const del = (auth: string, id: string) =>
    request(app).delete(`/api/users/${id}`).set('Authorization', auth);

  it("removes the user's reviews and recomputes affected movies", async () => {
    const admin = await createUser('admin');
    const a = await createUser();
    const b = await createUser();
    const shared = await createMovie();
    const solo = await createMovie();
    await createReview(shared._id, a.id, 2);
    await createReview(shared._id, b.id, 10);
    await createReview(solo._id, a.id, 5);
    await ratingService.recompute(shared._id);
    await ratingService.recompute(solo._id);

    await del(admin.auth, a.id).expect(204);

    expect(await Review.countDocuments({ user: a.id })).toBe(0);
    const s = await request(app).get(`/api/movies/${shared.id}/rating`);
    expect(s.body).toMatchObject({ averageRating: 10, reviewCount: 1 });
    const o = await request(app).get(`/api/movies/${solo.id}/rating`);
    expect(o.body).toMatchObject({ averageRating: null, reviewCount: 0 });
  });

  it('keeps movies the user added, with createdBy null', async () => {
    const admin = await createUser('admin');
    const other = await createUser('admin');
    const movie = await createMovie({ createdBy: other.id });
    await del(admin.auth, other.id).expect(204);
    expect(await Movie.countDocuments()).toBe(1);
    const res = await request(app).get(`/api/movies/${movie.id}`).expect(200);
    expect(res.body.createdBy).toBeNull();
  });

  it('refuses self-deletion, bad ids and missing users', async () => {
    const admin = await createUser('admin');
    await del(admin.auth, admin.id).expect(400);
    await del(admin.auth, 'bad').expect(400);
    await del(admin.auth, MISSING_ID).expect(404);
  });
});
