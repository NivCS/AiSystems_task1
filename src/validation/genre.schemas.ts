import { z } from 'zod';
import { GENRE_NAME_MAX, GENRE_NAME_PATTERN } from '../models';
import { idParams } from './common';

export const genreBody = z.strictObject({
  name: z
    .string()
    .trim()
    .toLowerCase()
    .min(1)
    .max(GENRE_NAME_MAX)
    .regex(GENRE_NAME_PATTERN, 'may contain only a-z, 0-9, spaces and hyphens'),
});

export const genreIdRequest = { params: idParams };
export const createGenreRequest = { body: genreBody };
export const updateGenreRequest = { params: idParams, body: genreBody };
