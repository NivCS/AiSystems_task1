import type { HydratedDocument } from 'mongoose';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../errors/AppError';
import { User, type IUser, type Role } from '../models';
import { verifyToken } from '../services/token.service';

/**
 * Requires a valid Bearer token. The user is loaded on every request, so deleting a user
 * or changing their role takes effect immediately (spec §4.1).
 */
export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  const match = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '');
  if (!match) throw new UnauthorizedError();
  const user = await User.findById(verifyToken(match[1]));
  if (!user) throw new UnauthorizedError('Invalid or expired token');
  res.locals.user = user;
  next();
}

/** Use after `authenticate`. */
export const requireRole =
  (role: Role): RequestHandler =>
  (_req, res, next) => {
    if (currentUser(res).role !== role) throw new ForbiddenError();
    next();
  };

export const currentUser = (res: Response): HydratedDocument<IUser> => res.locals.user;

/** The minimal identity that services need for ownership checks. */
export const currentActor = (res: Response): { id: string; role: Role } => {
  const { id, role } = currentUser(res);
  return { id, role };
};
