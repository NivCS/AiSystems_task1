import { NotFoundError, ValidationError } from '../errors/AppError';
import { Review, User, type Role } from '../models';
import type { Pagination } from '../validation/common';
import * as analysisService from './analysis.service';
import { skipOf, toPage } from './pagination';
import * as ratingService from './rating.service';

export async function list(pagination: Pagination) {
  const [users, total] = await Promise.all([
    User.find().sort({ _id: 1 }).skip(skipOf(pagination)).limit(pagination.limit),
    User.countDocuments(),
  ]);
  return toPage(users, total, pagination);
}

/** Admins can't demote themselves, so at least one admin always remains. */
export async function changeRole(id: string, role: Role, actorId: string) {
  if (id.toLowerCase() === actorId && role !== 'admin') {
    throw new ValidationError('You cannot demote yourself');
  }
  const user = await User.findByIdAndUpdate(id, { role }, { returnDocument: 'after', runValidators: true });
  if (!user) throw new NotFoundError('User');
  return user;
}

/** Deletes the user and their reviews, then recomputes every affected movie. */
export async function remove(id: string, actorId: string): Promise<void> {
  if (id.toLowerCase() === actorId) throw new ValidationError('You cannot delete yourself');
  const user = await User.findByIdAndDelete(id);
  if (!user) throw new NotFoundError('User');
  const reviews = await Review.find({ user: user._id }, 'movie').lean();
  await Review.deleteMany({ user: user._id });
  await analysisService.removeForReviews(reviews.map((review) => review._id));
  // One review per movie, so every movie appears once.
  for (const { movie } of reviews) await ratingService.recompute(movie);
}
