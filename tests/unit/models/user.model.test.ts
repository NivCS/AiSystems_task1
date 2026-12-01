import { User } from '../../../src/models';

const valid = () => ({
  username: 'noam_h',
  email: 'Noam@Example.com ',
  passwordHash: '$2b$10$abcdefghijklmnopqrstuv',
});

describe('User model', () => {
  it('accepts a valid user, lowercases email, and defaults role to "user"', () => {
    const user = new User(valid());
    expect(user.validateSync()).toBeUndefined();
    expect(user.email).toBe('noam@example.com');
    expect(user.role).toBe('user');
  });

  it.each(['username', 'email', 'passwordHash'])('requires %s', (field) => {
    const data: Record<string, unknown> = valid();
    delete data[field];
    const err = new User(data).validateSync();
    expect(err?.errors[field]).toBeDefined();
  });

  it.each(['ab', 'a'.repeat(31), 'has space', 'bad-char'])('rejects username %p', (username) => {
    const err = new User({ ...valid(), username }).validateSync();
    expect(err?.errors.username).toBeDefined();
  });

  it('rejects an invalid email', () => {
    const err = new User({ ...valid(), email: 'not-an-email' }).validateSync();
    expect(err?.errors.email).toBeDefined();
  });

  it('accepts role "admin" and rejects unknown roles', () => {
    expect(new User({ ...valid(), role: 'admin' }).validateSync()).toBeUndefined();
    const err = new User({ ...valid(), role: 'superuser' }).validateSync();
    expect(err?.errors.role).toBeDefined();
  });

  it('never serializes passwordHash, _id or __v', () => {
    const json = new User(valid()).toJSON() as Record<string, unknown>;
    expect(json).not.toHaveProperty('passwordHash');
    expect(json).not.toHaveProperty('_id');
    expect(json).not.toHaveProperty('__v');
    expect(typeof json.id).toBe('string');
  });
});
