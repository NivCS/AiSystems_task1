import { model, Schema } from 'mongoose';
import { toJSONPlugin } from './plugins/toJSON';

/** Genres are admin-managed data; movies reference them by id (ADR-0003). */
export interface IGenre {
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

export const GENRE_NAME_MAX = 30;
export const GENRE_NAME_PATTERN = /^[a-z0-9 -]+$/;

const genreSchema = new Schema<IGenre>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: GENRE_NAME_MAX,
      match: [GENRE_NAME_PATTERN, '{PATH} may contain only a-z, 0-9, spaces and hyphens'],
    },
  },
  { timestamps: true, collection: 'genres' },
);

// Names are stored lowercase, so a plain unique index is case-insensitive in practice.
genreSchema.index({ name: 1 }, { unique: true });
genreSchema.plugin(toJSONPlugin);

export const Genre = model<IGenre>('Genre', genreSchema);
