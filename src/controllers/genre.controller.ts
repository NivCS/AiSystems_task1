import type { RequestHandler } from 'express';
import { valid } from '../middleware/validate';
import * as genreService from '../services/genre.service';
import type { createGenreRequest, genreIdRequest, updateGenreRequest } from '../validation/genre.schemas';

export const list: RequestHandler = async (_req, res) => {
  res.json(await genreService.list());
};

export const getById: RequestHandler = async (_req, res) => {
  const { params } = valid<typeof genreIdRequest>(res);
  res.json(await genreService.getById(params.id));
};

export const create: RequestHandler = async (_req, res) => {
  const { body } = valid<typeof createGenreRequest>(res);
  const genre = await genreService.create(body.name);
  res.status(201).location(`/api/genres/${genre.id}`).json(genre);
};

export const rename: RequestHandler = async (_req, res) => {
  const { params, body } = valid<typeof updateGenreRequest>(res);
  res.json(await genreService.rename(params.id, body.name));
};

export const remove: RequestHandler = async (_req, res) => {
  const { params } = valid<typeof genreIdRequest>(res);
  await genreService.remove(params.id);
  res.status(204).end();
};
