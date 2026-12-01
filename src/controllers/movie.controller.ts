import type { RequestHandler } from 'express';
import { currentUser } from '../middleware/auth';
import { valid } from '../middleware/validate';
import * as movieService from '../services/movie.service';
import type {
  createMovieRequest,
  listMoviesRequest,
  movieByTitleRequest,
  movieIdRequest,
  updateMovieRequest,
} from '../validation/movie.schemas';

export const search: RequestHandler = async (_req, res) => {
  const { query } = valid<typeof listMoviesRequest>(res);
  res.json(await movieService.search(query));
};

export const findByTitle: RequestHandler = async (_req, res) => {
  const { params } = valid<typeof movieByTitleRequest>(res);
  res.json(await movieService.findByTitle(params.title));
};

export const getById: RequestHandler = async (_req, res) => {
  const { params } = valid<typeof movieIdRequest>(res);
  res.json(await movieService.getById(params.id));
};

export const getRating: RequestHandler = async (_req, res) => {
  const { params } = valid<typeof movieIdRequest>(res);
  res.json(await movieService.getRating(params.id));
};

export const create: RequestHandler = async (_req, res) => {
  const { body } = valid<typeof createMovieRequest>(res);
  const { id, movie } = await movieService.create(body, currentUser(res)._id);
  res.status(201).location(`/api/movies/${id}`).json(movie);
};

export const update: RequestHandler = async (_req, res) => {
  const { params, body } = valid<typeof updateMovieRequest>(res);
  res.json(await movieService.update(params.id, body));
};

export const remove: RequestHandler = async (_req, res) => {
  const { params } = valid<typeof movieIdRequest>(res);
  await movieService.remove(params.id);
  res.status(204).end();
};
