import request from 'supertest';
import { createApp } from '../../src/app';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/db';
import { createGenre, createMovie, createUser, errorBody, MISSING_ID } from '../helpers/fixtures';

const app = createApp();
beforeAll(connectTestDb, 120_000);
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('permissions', () => {
  it.each([
    ['post', '/api/genres'],
    ['patch', `/api/genres/${MISSING_ID}`],
    ['delete', `/api/genres/${MISSING_ID}`],
  ] as const)('%s %s: 401 anonymous, 403 regular user', async (method, url) => {
    const { auth } = await createUser();
    await request(app)[method](url).send({ name: 'noir' }).expect(401);
    await request(app)[method](url).set('Authorization', auth).send({ name: 'noir' }).expect(403);
  });
});

describe('genre reads', () => {
  it('lists genres sorted by name as a plain array', async () => {
    await createGenre('war');
    await createGenre('action');
    const res = await request(app).get('/api/genres').expect(200);
    expect(res.body.map((g: { name: string }) => g.name)).toEqual(['action', 'war']);
    expect(Object.keys(res.body[0]).sort()).toEqual(['createdAt', 'id', 'name', 'updatedAt']);
  });

  it('gets one genre', async () => {
    const genre = await createGenre('war');
    const res = await request(app).get(`/api/genres/${genre.id}`).expect(200);
    expect(res.body).toMatchObject({ id: genre.id, name: 'war' });
    await request(app).get('/api/genres/bad').expect(400);
    await request(app).get(`/api/genres/${MISSING_ID}`).expect(404);
  });
});

describe('genre writes', () => {
  let auth: string;
  beforeEach(async () => {
    ({ auth } = await createUser('admin'));
  });
  const post = (body: object) => request(app).post('/api/genres').set('Authorization', auth).send(body);
  const patch = (id: string, body: object) =>
    request(app).patch(`/api/genres/${id}`).set('Authorization', auth).send(body);
  const del = (id: string) => request(app).delete(`/api/genres/${id}`).set('Authorization', auth);

  it('creates a genre, lowercased, with Location', async () => {
    const res = await post({ name: ' Noir ' }).expect(201);
    expect(res.body.name).toBe('noir');
    expect(res.headers.location).toBe(`/api/genres/${res.body.id}`);
  });

  it.each([{}, { name: '' }, { name: 'sci_fi' }, { name: 'x'.repeat(31) }, { name: 'a', extra: 1 }])(
    'rejects %j',
    async (body) => {
      const res = await post(body).expect(400);
      expect(res.body).toEqual(errorBody('VALIDATION_ERROR'));
    },
  );

  it('returns 409 for a duplicate in any case', async () => {
    await post({ name: 'noir' }).expect(201);
    const res = await post({ name: 'NOIR' }).expect(409);
    expect(res.body).toEqual(errorBody('CONFLICT'));
  });

  it('renames, and movies show the new name immediately', async () => {
    const movie = await createMovie({}, ['noir']);
    const genre = await createGenre('noir');
    const res = await patch(genre.id, { name: 'Film Noir' }).expect(200);
    expect(res.body.name).toBe('film noir');
    const shown = await request(app).get(`/api/movies/${movie.id}`);
    expect(shown.body.genres).toEqual([{ id: genre.id, name: 'film noir' }]);
  });

  it('reports rename errors', async () => {
    const genre = await createGenre('noir');
    await createGenre('war');
    await patch(genre.id, { name: 'war' }).expect(409);
    await patch(genre.id, {}).expect(400);
    await patch('bad', { name: 'x' }).expect(400);
    await patch(MISSING_ID, { name: 'x' }).expect(404);
  });

  it('deletes an unused genre', async () => {
    const genre = await createGenre('noir');
    await del(genre.id).expect(204);
    await del(genre.id).expect(404);
    await del('bad').expect(400);
  });

  it('refuses to delete a genre in use, saying how many movies use it', async () => {
    await createMovie({}, ['noir']);
    await createMovie({}, ['noir']);
    const genre = await createGenre('noir');
    const res = await del(genre.id).expect(409);
    expect(res.body).toEqual(errorBody('CONFLICT'));
    expect(res.body.error.message).toContain('2');
    await request(app).get(`/api/genres/${genre.id}`).expect(200);
  });
});
