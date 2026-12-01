import request from 'supertest';
import { createApp } from '../../src/app';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/db';
import { errorBody } from '../helpers/fixtures';

const app = createApp();
beforeAll(connectTestDb, 120_000);
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('app', () => {
  it('reports health', async () => {
    const res = await request(app).get('/api/health').expect(200);
    expect(res.body).toEqual({ status: 'ok', db: 'connected' });
  });

  it('returns 404 NOT_FOUND for unknown routes', async () => {
    const res = await request(app).get('/api/nope').expect(404);
    expect(res.body).toEqual(errorBody('NOT_FOUND'));
  });

  it('returns 400 VALIDATION_ERROR for malformed JSON', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":')
      .expect(400);
    expect(res.body).toEqual(errorBody('VALIDATION_ERROR'));
  });

  it('returns 400 for a malformed URL escape', async () => {
    const res = await request(app).get('/api/movies/by-title/%E0%A4%A').expect(400);
    expect(res.body).toEqual(errorBody('VALIDATION_ERROR'));
  });

  it('serves Swagger UI', async () => {
    const res = await request(app).get('/api-docs/').expect(200);
    expect(res.text).toContain('swagger-ui');
  });

  it('documents every endpoint in /api-docs.json', async () => {
    const { body } = await request(app).get('/api-docs.json').expect(200);
    const operations = Object.entries(body.paths as Record<string, object>).flatMap(([path, ops]) =>
      Object.keys(ops).map((method) => `${method.toUpperCase()} ${path}`),
    );
    expect(operations.sort()).toEqual(
      [
        'GET /api/health',
        'POST /api/auth/register',
        'POST /api/auth/login',
        'GET /api/users/me',
        'GET /api/users',
        'PATCH /api/users/{id}/role',
        'DELETE /api/users/{id}',
        'GET /api/movies',
        'POST /api/movies',
        'GET /api/movies/by-title/{title}',
        'GET /api/movies/{id}',
        'PATCH /api/movies/{id}',
        'DELETE /api/movies/{id}',
        'GET /api/movies/{id}/rating',
        'GET /api/movies/{movieId}/reviews',
        'POST /api/movies/{movieId}/reviews',
        'GET /api/reviews/{id}',
        'PATCH /api/reviews/{id}',
        'DELETE /api/reviews/{id}',
        'GET /api/genres',
        'POST /api/genres',
        'GET /api/genres/{id}',
        'PATCH /api/genres/{id}',
        'DELETE /api/genres/{id}',
      ].sort(),
    );
  });
});
