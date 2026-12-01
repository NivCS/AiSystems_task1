import type { Types } from 'mongoose';
import { MovieRating, Review } from '../models';

/** The only writer of `movieratings` (ADR-0001). */

export interface RatingStats {
  averageRating: number | null;
  reviewCount: number;
}

type MovieId = Types.ObjectId | string;

const toStats = (doc?: { averageRating: number; reviewCount: number } | null): RatingStats =>
  doc
    ? { averageRating: Math.round(doc.averageRating * 10) / 10, reviewCount: doc.reviewCount }
    : { averageRating: null, reviewCount: 0 };

export async function getStats(movieId: MovieId): Promise<RatingStats> {
  return toStats(await MovieRating.findById(movieId).lean());
}

/** Looks up stats for many movies at once; returns a reader that defaults to "no reviews". */
export async function getStatsFor(movieIds: MovieId[]): Promise<(movieId: MovieId) => RatingStats> {
  const docs = await MovieRating.find({ _id: { $in: movieIds } }).lean();
  const byId = new Map(docs.map((doc) => [String(doc._id), doc]));
  return (movieId) => toStats(byId.get(String(movieId)));
}

/** Rebuilds one movie's stats from its reviews. Call after every review write. */
export async function recompute(movieId: Types.ObjectId): Promise<void> {
  const [stats] = await Review.aggregate<{ averageRating: number; reviewCount: number }>([
    { $match: { movie: movieId } },
    { $group: { _id: null, averageRating: { $avg: '$rating' }, reviewCount: { $sum: 1 } } },
  ]);
  if (!stats) {
    await removeForMovie(movieId);
    return;
  }
  const { averageRating, reviewCount } = stats;
  await MovieRating.updateOne({ _id: movieId }, { $set: { averageRating, reviewCount } }, { upsert: true });
}

export async function removeForMovie(movieId: Types.ObjectId): Promise<void> {
  await MovieRating.deleteOne({ _id: movieId });
}

/** Regenerates the whole collection; returns how many movies have stats. */
export async function rebuildAll(): Promise<number> {
  const movieIds = await Review.distinct('movie');
  await MovieRating.deleteMany({});
  for (const movieId of movieIds) await recompute(movieId);
  return movieIds.length;
}
