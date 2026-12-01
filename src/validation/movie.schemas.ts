import { z } from 'zod';
import { FIRST_FILM_YEAR, maxReleaseYear, RATING_MAX, RATING_MIN } from '../models';
import {
  AT_LEAST_ONE_FIELD,
  atLeastOneField,
  idParams,
  paginationQuery,
  queryInt,
  queryText,
  sortQuery,
} from './common';

export const createMovieBody = z.strictObject({
  title: z.string().trim().min(1).max(200),
  releaseYear: z
    .number()
    .int()
    .min(FIRST_FILM_YEAR)
    .refine((year) => year <= maxReleaseYear(), { error: () => `must be <= ${maxReleaseYear()}` }),
  genres: z.array(z.string().trim().toLowerCase().min(1)).min(1).max(10),
  director: z.string().trim().min(1).max(100),
  actors: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  description: z.string().trim().max(2000).optional(),
  durationMinutes: z.number().int().min(1).max(1000).optional(),
});
export type CreateMovieInput = z.output<typeof createMovieBody>;

export const updateMovieBody = createMovieBody.partial().refine(atLeastOneField, AT_LEAST_ONE_FIELD);
export type UpdateMovieInput = z.output<typeof updateMovieBody>;

const SORT_FIELDS = ['title', 'releaseYear', 'averageRating', 'reviewCount', 'createdAt'] as const;

export const listMoviesQuery = paginationQuery.extend({
  q: queryText.optional(),
  title: queryText.optional(),
  genre: queryText.optional(),
  director: queryText.optional(),
  actor: queryText.optional(),
  yearFrom: queryInt(0, 9999).optional(),
  yearTo: queryInt(0, 9999).optional(),
  minRating: z
    .string()
    .regex(/^\d+(\.\d+)?$/, 'must be a number')
    .transform(Number)
    .pipe(z.number().min(RATING_MIN).max(RATING_MAX))
    .optional(),
  sort: sortQuery(SORT_FIELDS, '-createdAt'),
});
export type ListMoviesQuery = z.output<typeof listMoviesQuery>;

export const listMoviesRequest = { query: listMoviesQuery };
export const movieByTitleRequest = { params: z.object({ title: queryText }) };
export const movieIdRequest = { params: idParams };
export const createMovieRequest = { body: createMovieBody };
export const updateMovieRequest = { params: idParams, body: updateMovieBody };
