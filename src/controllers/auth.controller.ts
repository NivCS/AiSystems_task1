import type { RequestHandler } from 'express';
import { valid } from '../middleware/validate';
import * as authService from '../services/auth.service';
import type { loginRequest, registerRequest } from '../validation/auth.schemas';

export const register: RequestHandler = async (_req, res) => {
  const { body } = valid<typeof registerRequest>(res);
  res.status(201).json(await authService.register(body));
};

export const login: RequestHandler = async (_req, res) => {
  const { body } = valid<typeof loginRequest>(res);
  res.json(await authService.login(body));
};
