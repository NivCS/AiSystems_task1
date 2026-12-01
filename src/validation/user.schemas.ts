import { z } from 'zod';
import { ROLES } from '../models';
import { idParams, paginationQuery } from './common';

export const listUsersRequest = { query: paginationQuery };
export const userIdRequest = { params: idParams };
export const changeRoleRequest = { params: idParams, body: z.strictObject({ role: z.enum(ROLES) }) };
