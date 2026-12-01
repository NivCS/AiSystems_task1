import bcrypt from 'bcryptjs';
import type { HydratedDocument } from 'mongoose';
import { UnauthorizedError } from '../errors/AppError';
import { User, type IUser } from '../models';
import type { LoginInput, RegisterInput } from '../validation/auth.schemas';
import { signToken } from './token.service';

const BCRYPT_ROUNDS = 10;

export interface AuthResult {
  user: HydratedDocument<IUser>;
  token: string;
}

export const hashPassword = (password: string): Promise<string> => bcrypt.hash(password, BCRYPT_ROUNDS);

const withToken = (user: HydratedDocument<IUser>): AuthResult => ({
  user,
  token: signToken(user.id, user.role),
});

/** Uniqueness is enforced by the indexes; errorHandler turns a duplicate into 409. */
export async function register({ username, email, password }: RegisterInput): Promise<AuthResult> {
  const user = await User.create({ username, email, passwordHash: await hashPassword(password) });
  return withToken(user);
}

export async function login({ email, password }: LoginInput): Promise<AuthResult> {
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new UnauthorizedError('Invalid email or password');
  }
  return withToken(user);
}
