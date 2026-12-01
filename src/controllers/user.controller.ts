import type { RequestHandler } from 'express';
import { currentUser } from '../middleware/auth';
import { valid } from '../middleware/validate';
import * as userService from '../services/user.service';
import type { changeRoleRequest, listUsersRequest, userIdRequest } from '../validation/user.schemas';

export const me: RequestHandler = (_req, res) => {
  res.json(currentUser(res));
};

export const list: RequestHandler = async (_req, res) => {
  const { query } = valid<typeof listUsersRequest>(res);
  res.json(await userService.list(query));
};

export const changeRole: RequestHandler = async (_req, res) => {
  const { params, body } = valid<typeof changeRoleRequest>(res);
  res.json(await userService.changeRole(params.id, body.role, currentUser(res).id));
};

export const remove: RequestHandler = async (_req, res) => {
  const { params } = valid<typeof userIdRequest>(res);
  await userService.remove(params.id, currentUser(res).id);
  res.status(204).end();
};
