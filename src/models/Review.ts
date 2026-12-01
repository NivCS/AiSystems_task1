import { model, Schema, Types } from 'mongoose';
import { toJSONPlugin } from './plugins/toJSON';
import { isInteger } from './validators';

export interface IReview {
  movie: Types.ObjectId;
  user: Types.ObjectId;
  rating: number;
  text: string;
  createdAt: Date;
  updatedAt: Date;
}

export const RATING_MIN = 1;
export const RATING_MAX = 10;

const reviewSchema = new Schema<IReview>(
  {
    movie: { type: Schema.Types.ObjectId, ref: 'Movie', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: RATING_MIN, max: RATING_MAX, validate: isInteger },
    text: { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { timestamps: true, collection: 'reviews' },
);

// One review per user per movie; also serves "reviews of movie X" queries.
reviewSchema.index({ movie: 1, user: 1 }, { unique: true });
// Deleting a user deletes their reviews (spec §3 Cascades).
reviewSchema.index({ user: 1 });
reviewSchema.plugin(toJSONPlugin);

export const Review = model<IReview>('Review', reviewSchema);
