import { model, Schema, Types } from 'mongoose';
import { toJSONPlugin } from './plugins/toJSON';
import { CASE_INSENSITIVE, isInteger } from './validators';

/**
 * Catalog data, written only by admins. Rating stats are NOT stored here;
 * they live in `movieratings` (ADR-0001).
 */
export interface IMovie {
  title: string;
  releaseYear: number;
  genres: Types.ObjectId[];
  director: string;
  actors: string[];
  description?: string;
  durationMinutes?: number;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export const FIRST_FILM_YEAR = 1888;
export const maxReleaseYear = (): number => new Date().getFullYear() + 5;

const movieSchema = new Schema<IMovie>(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    releaseYear: {
      type: Number,
      required: true,
      min: FIRST_FILM_YEAR,
      validate: [
        isInteger,
        {
          // Evaluated on every validation so the bound moves with the calendar.
          validator: (year: number) => year <= maxReleaseYear(),
          message: () => `releaseYear must be <= ${maxReleaseYear()}`,
        },
      ],
    },
    genres: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Genre' }],
      validate: [
        {
          validator: (ids: Types.ObjectId[]) => ids.length >= 1 && ids.length <= 10,
          message: 'genres must contain 1-10 items',
        },
        {
          validator: (ids: Types.ObjectId[]) => new Set(ids.map(String)).size === ids.length,
          message: 'genres must not contain duplicates',
        },
      ],
    },
    director: { type: String, required: true, trim: true, maxlength: 100 },
    actors: {
      type: [{ type: String, trim: true, required: true, maxlength: 100 }],
      default: [],
      validate: {
        validator: (actors: string[]) => actors.length <= 50,
        message: 'actors must contain at most 50 items',
      },
    },
    description: { type: String, trim: true, maxlength: 2000 },
    durationMinutes: { type: Number, min: 1, max: 1000, validate: isInteger },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, collection: 'movies' },
);

// Same movie twice (title in any case + year) is a 409; remakes in other years are fine.
movieSchema.index({ title: 1, releaseYear: 1 }, { unique: true, collation: CASE_INSENSITIVE });
movieSchema.index(
  { title: 'text', director: 'text', actors: 'text', description: 'text' },
  { name: 'movie_text_search' },
);
// Genre filter, and the "is this genre in use" check before deleting a genre (ADR-0003).
movieSchema.index({ genres: 1 });
movieSchema.plugin(toJSONPlugin);

export const Movie = model<IMovie>('Movie', movieSchema);
