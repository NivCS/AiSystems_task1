import { z } from 'zod';

export const objectId = z.string().regex(/^[0-9a-f]{24}$/i, 'must be a valid id');
export const idParams = z.object({ id: objectId });
export const movieIdParams = z.object({ movieId: objectId });

/** A query-string integer. Stricter than z.coerce, which turns "" into 0. */
export const queryInt = (min: number, max: number) =>
  z
    .string()
    .regex(/^-?\d+$/, 'must be an integer')
    .transform(Number)
    .pipe(z.number().int().min(min).max(max));

/** Free-text query value. NUL is refused because BSON regexes cannot contain it. */
export const queryText = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((value) => !value.includes('\0'), 'must not contain NUL characters');

export const paginationQuery = z.object({
  page: queryInt(1, 1_000_000).default(1),
  limit: queryInt(1, 100).default(20),
});
export type Pagination = z.output<typeof paginationQuery>;

/** `field` or `-field` for each sortable field. */
export const sortQuery = (fields: readonly string[], fallback: string) =>
  z.enum(fields.flatMap((field) => [field, `-${field}`])).default(fallback);

export const atLeastOneField = (body: object) => Object.keys(body).length > 0;
export const AT_LEAST_ONE_FIELD = 'at least one field is required';
