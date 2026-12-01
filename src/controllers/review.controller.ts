import type { RequestHandler } from 'express';
import { currentActor } from '../middleware/auth';
import { valid } from '../middleware/validate';
import * as reviewService from '../services/review.service';
import type {
  createReviewRequest,
  listReviewsRequest,
  reviewIdRequest,
  updateReviewRequest,
} from '../validation/review.schemas';

export const listForMovie: RequestHandler = async (_req, res) => {
  const { params, query } = valid<typeof listReviewsRequest>(res);
  res.json(await reviewService.listForMovie(params.movieId, query));
};

export const create: RequestHandler = async (_req, res) => {
  const { params, body } = valid<typeof createReviewRequest>(res);
  const review = await reviewService.create(params.movieId, currentActor(res), body);
  res.status(201).location(`/api/reviews/${review.id}`).json(review);
};

export const getById: RequestHandler = async (_req, res) => {
  const { params } = valid<typeof reviewIdRequest>(res);
  res.json(await reviewService.getById(params.id));
};

export const update: RequestHandler = async (_req, res) => {
  const { params, body } = valid<typeof updateReviewRequest>(res);
  res.json(await reviewService.update(params.id, currentActor(res), body));
};

export const remove: RequestHandler = async (_req, res) => {
  const { params } = valid<typeof reviewIdRequest>(res);
  await reviewService.remove(params.id, currentActor(res));
  res.status(204).end();
};
