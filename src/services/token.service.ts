import jwt, { type SignOptions } from 'jsonwebtoken';
import { isValidObjectId } from 'mongoose';
import { getEnv } from '../config/env';
import { UnauthorizedError } from '../errors/AppError';
import type { Role } from '../models';

export function signToken(userId: string, role: Role): string {
  const { JWT_SECRET, JWT_EXPIRES_IN } = getEnv();
  return jwt.sign({ role }, JWT_SECRET, {
    subject: userId,
    algorithm: 'HS256',
    expiresIn: JWT_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

/** Returns the user id. The role claim is informational; the DB role is authoritative. */
export function verifyToken(token: string): string {
  try {
    const { sub } = jwt.verify(token, getEnv().JWT_SECRET, { algorithms: ['HS256'] });
    if (typeof sub === 'string' && isValidObjectId(sub)) return sub;
  } catch (err) {
    if (!(err instanceof jwt.JsonWebTokenError)) throw err;
  }
  throw new UnauthorizedError('Invalid or expired token');
}
