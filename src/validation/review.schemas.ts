import { z } from 'zod';
import { RATING_MAX, RATING_MIN } from '../models';
import {
  AT_LEAST_ONE_FIELD,
  atLeastOneField,
  idParams,
  movieIdParams,
  paginationQuery,
  sortQuery,
} from './common';

const createReviewBody = z.strictObject({
  rating: z.number().int().min(RATING_MIN).max(RATING_MAX),
  text: z.string().trim().min(1).max(2000),
});
export type CreateReviewInput = z.output<typeof createReviewBody>;

const updateReviewBody = createReviewBody.partial().refine(atLeastOneField, AT_LEAST_ONE_FIELD);
export type UpdateReviewInput = z.output<typeof updateReviewBody>;

const listReviewsQuery = paginationQuery.extend({
  sort: sortQuery(['createdAt', 'rating'], '-createdAt'),
});
export type ListReviewsQuery = z.output<typeof listReviewsQuery>;

export const listReviewsRequest = { params: movieIdParams, query: listReviewsQuery };
export const createReviewRequest = { params: movieIdParams, body: createReviewBody };
export const reviewIdRequest = { params: idParams };
export const updateReviewRequest = { params: idParams, body: updateReviewBody };
