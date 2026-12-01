import { Genre, User } from '../../../src/models';
import * as authService from '../../../src/services/auth.service';
import { seedAdmin, seedGenres } from '../../../src/services/seed.service';
import { clearTestDb, closeTestDb, connectTestDb } from '../../helpers/db';

beforeAll(connectTestDb, 120_000);
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('seedGenres', () => {
  it('is idempotent', async () => {
    await seedGenres();
    await seedGenres();
    expect(await Genre.countDocuments()).toBe(18);
  });
});

describe('seedAdmin', () => {
  it('creates an admin who can log in', async () => {
    expect(await seedAdmin('Boss@example.com', 'secret123')).toBe('created');
    const { user } = await authService.login({ email: 'boss@example.com', password: 'secret123' });
    expect(user.role).toBe('admin');
  });

  it('promotes an existing user without changing the password', async () => {
    await authService.register({ username: 'noam', email: 'noam@example.com', password: 'secret123' });
    expect(await seedAdmin('noam@example.com', 'different1')).toBe('promoted');
    const { user } = await authService.login({ email: 'noam@example.com', password: 'secret123' });
    expect(user.role).toBe('admin');
    expect(await User.countDocuments()).toBe(1);
  });

  it('rejects a weak password', async () => {
    await expect(seedAdmin('a@example.com', 'weak')).rejects.toThrow();
  });
});
