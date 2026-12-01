import { model, Schema, Types } from 'mongoose';
import { RATING_MAX, RATING_MIN } from './Review';
import { isInteger } from './validators';

/**
 * Derived rating stats, one document per movie (ADR-0001).
 * `_id` is the movie's `_id`. Only RatingService writes this collection.
 * A missing document means the movie has no reviews.
 */
export interface IMovieRating {
  _id: Types.ObjectId;
  averageRating: number;
  reviewCount: number;
  updatedAt: Date;
}

const movieRatingSchema = new Schema<IMovieRating>(
  {
    // Declared explicitly so Mongoose never generates one: it must be the movie's id.
    _id: { type: Schema.Types.ObjectId, ref: 'Movie', required: true },
    averageRating: { type: Number, required: true, min: RATING_MIN, max: RATING_MAX },
    reviewCount: { type: Number, required: true, min: 1, validate: isInteger },
  },
  { timestamps: { createdAt: false, updatedAt: true }, collection: 'movieratings', versionKey: false },
);

export const MovieRating = model<IMovieRating>('MovieRating', movieRatingSchema);
