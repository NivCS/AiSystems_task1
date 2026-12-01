import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../src/app';
import { User } from '../../src/models';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/db';
import { createUser, errorBody } from '../helpers/fixtures';

const app = createApp();
beforeAll(connectTestDb, 120_000);
afterEach(clearTestDb);
afterAll(closeTestDb);

const noam = { username: 'noam', email: 'Noam@Example.com', password: 'secret123' };
const register = (body: object) => request(app).post('/api/auth/register').send(body);
const login = (body: object) => request(app).post('/api/auth/login').send(body);

describe('POST /api/auth/register', () => {
  it('creates a regular user and returns a working token', async () => {
    const res = await register(noam).expect(201);
    expect(res.body.user).toEqual({
      id: expect.any(String),
      username: 'noam',
      email: 'noam@example.com',
      role: 'user',
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    const me = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${res.body.token}`)
      .expect(200);
    expect(me.body).toEqual(res.body.user);
  });

  it('stores a bcrypt hash, not the password', async () => {
    await register(noam).expect(201);
    const user = await User.findOne({ username: 'noam' }).select('+passwordHash');
    expect(user?.passwordHash).toMatch(/^\$2[aby]\$/);
  });

  it('puts sub and role in the token', async () => {
    const res = await register(noam).expect(201);
    expect(jwt.decode(res.body.token)).toMatchObject({ sub: res.body.user.id, role: 'user' });
  });

  it.each([
    ['short username', { ...noam, username: 'ab' }],
    ['bad username chars', { ...noam, username: 'no am' }],
    ['bad email', { ...noam, email: 'nope' }],
    ['short password', { ...noam, password: 'abc123' }],
    ['password without digit', { ...noam, password: 'abcdefgh' }],
    ['password without letter', { ...noam, password: '12345678' }],
    ['password over 72 chars', { ...noam, password: `a1${'x'.repeat(71)}` }],
    ['password over 72 bytes', { ...noam, password: `a1${'א'.repeat(36)}` }],
    ['an attempt to set the role', { ...noam, role: 'admin' }],
    ['an empty body', {}],
  ])('rejects %s with 400', async (_name, body) => {
    const res = await register(body).expect(400);
    expect(res.body).toEqual(errorBody('VALIDATION_ERROR'));
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it.each([
    ['email', { ...noam, username: 'other', email: 'NOAM@example.com' }],
    ['username', { ...noam, username: 'NOAM', email: 'other@example.com' }],
  ])('returns 409 when the %s is taken in another case', async (field, body) => {
    await register(noam).expect(201);
    const res = await register(body).expect(409);
    expect(res.body).toEqual(errorBody('CONFLICT'));
    expect(res.body.error.message).toContain(field);
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await register(noam).expect(201);
  });

  it('logs in, ignoring email case', async () => {
    const res = await login({ email: 'NOAM@example.com', password: noam.password }).expect(200);
    expect(res.body.user.username).toBe('noam');
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.token).toEqual(expect.any(String));
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    const wrong = await login({ email: noam.email, password: 'wrong1234' }).expect(401);
    const unknown = await login({ email: 'x@example.com', password: 'wrong1234' }).expect(401);
    expect(wrong.body).toEqual(errorBody('UNAUTHORIZED'));
    expect(unknown.body).toEqual(wrong.body);
  });

  it('rejects a NoSQL operator with 400', async () => {
    await login({ email: { $ne: null }, password: 'secret123' }).expect(400);
  });
});

describe('token checks', () => {
  const me = (header?: string) => {
    const req = request(app).get('/api/users/me');
    return header === undefined ? req : req.set('Authorization', header);
  };
  const secret = () => process.env.JWT_SECRET as string;

  it.each([
    ['missing header', () => undefined],
    ['wrong scheme', () => 'Basic abc'],
    ['garbage token', () => 'Bearer abc'],
    ['wrong secret', () => `Bearer ${jwt.sign({ role: 'user' }, 'bad', { subject: 'x' })}`],
    ['a non-ObjectId sub', () => `Bearer ${jwt.sign({}, secret(), { subject: 'x' })}`],
  ])('returns 401 for %s', async (_name, header) => {
    const res = await me(header()).expect(401);
    expect(res.body).toEqual(errorBody('UNAUTHORIZED'));
  });

  it('returns 401 for an expired token', async () => {
    const { id } = await createUser();
    await me(`Bearer ${jwt.sign({}, secret(), { subject: id, expiresIn: -1 })}`).expect(401);
  });

  it('returns 401 for an unsigned token', async () => {
    const { id } = await createUser();
    await me(`Bearer ${jwt.sign({}, '', { subject: id, algorithm: 'none' })}`).expect(401);
  });

  it('returns 401 once the user is deleted', async () => {
    const { auth, id } = await createUser();
    await User.deleteOne({ _id: id });
    await me(auth).expect(401);
  });

  it('applies a role change to an existing token immediately', async () => {
    const { auth, id } = await createUser();
    await request(app).get('/api/users').set('Authorization', auth).expect(403);
    await User.updateOne({ _id: id }, { role: 'admin' });
    await request(app).get('/api/users').set('Authorization', auth).expect(200);
  });
});
