import { ForbiddenError, NotFoundError } from '../errors/AppError';
import { Movie, Review, type Role } from '../models';
import type { CreateReviewInput, ListReviewsQuery, UpdateReviewInput } from '../validation/review.schemas';
import { skipOf, toPage, toSort } from './pagination';
import * as ratingService from './rating.service';

export interface Actor {
  id: string;
  role: Role;
}

const AUTHOR = { path: 'user', select: 'username' };

async function assertMovieExists(movieId: string): Promise<void> {
  if (!(await Movie.exists({ _id: movieId }))) throw new NotFoundError('Movie');
}

/**
 * Loads a review the actor may change. Only its author may edit it; an admin may also
 * delete it (moderation), but never rewrite someone else's words or rating.
 */
async function getChangeable(id: string, actor: Actor, action: 'edit' | 'delete') {
  const review = await Review.findById(id);
  if (!review) throw new NotFoundError('Review');
  const isAuthor = String(review.user) === actor.id;
  if (action === 'edit' && !isAuthor) {
    throw new ForbiddenError('Only the author can edit this review');
  }
  if (action === 'delete' && !isAuthor && actor.role !== 'admin') {
    throw new ForbiddenError('Only the author or an admin can delete this review');
  }
  return review;
}

export async function listForMovie(movieId: string, query: ListReviewsQuery) {
  await assertMovieExists(movieId);
  const filter = { movie: movieId };
  const [reviews, total] = await Promise.all([
    Review.find(filter).sort(toSort(query.sort)).skip(skipOf(query)).limit(query.limit).populate(AUTHOR),
    Review.countDocuments(filter),
  ]);
  return toPage(reviews, total, query);
}

/** One review per user per movie, enforced by the unique index (409). */
export async function create(movieId: string, actor: Actor, input: CreateReviewInput) {
  await assertMovieExists(movieId);
  const review = await Review.create({ ...input, movie: movieId, user: actor.id });
  await ratingService.recompute(review.movie);
  return review.populate(AUTHOR);
}

export async function getById(id: string) {
  const review = await Review.findById(id).populate(AUTHOR);
  if (!review) throw new NotFoundError('Review');
  return review;
}

export async function update(id: string, actor: Actor, input: UpdateReviewInput) {
  const review = await getChangeable(id, actor, 'edit');
  review.set(input);
  await review.save();
  await ratingService.recompute(review.movie);
  return review.populate(AUTHOR);
}

export async function remove(id: string, actor: Actor): Promise<void> {
  const review = await getChangeable(id, actor, 'delete');
  await review.deleteOne();
  await ratingService.recompute(review.movie);
}
