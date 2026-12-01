import { ForbiddenError, UnauthorizedError } from '../../../src/errors/AppError';
import { authenticate, requireRole } from '../../../src/middleware/auth';
import { User } from '../../../src/models';
import { signToken } from '../../../src/services/token.service';

jest.mock('../../../src/models', () => ({ User: { findById: jest.fn() } }));
const findById = User.findById as jest.Mock;
const ID = '507f1f77bcf86cd799439011';
const req = (authorization?: string) => ({ headers: { authorization } }) as never;

describe('authenticate', () => {
  it('loads the user from the DB, not the token', async () => {
    const user = { id: ID, role: 'admin' };
    findById.mockResolvedValue(user);
    const res = { locals: {} as Record<string, unknown> };
    const next = jest.fn();
    await authenticate(req(`Bearer ${signToken(ID, 'user')}`), res as never, next);
    expect(res.locals.user).toBe(user);
    expect(next).toHaveBeenCalledWith();
  });

  it('rejects a missing user and never queries for a missing token', async () => {
    findById.mockResolvedValue(null);
    const run = (header?: string) => authenticate(req(header), { locals: {} } as never, jest.fn());
    await expect(run(`Bearer ${signToken(ID, 'user')}`)).rejects.toThrow(UnauthorizedError);
    findById.mockClear();
    await expect(run()).rejects.toThrow(UnauthorizedError);
    expect(findById).not.toHaveBeenCalled();
  });
});

describe('requireRole', () => {
  const run = (role: string) => {
    const next = jest.fn();
    requireRole('admin')({} as never, { locals: { user: { role } } } as never, next);
    return next;
  };
  it('passes the required role and rejects others', () => {
    expect(run('admin')).toHaveBeenCalledWith();
    expect(() => run('user')).toThrow(ForbiddenError);
  });
});
