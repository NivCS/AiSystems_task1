import { z } from 'zod';

export const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'must be a valid email address');

export const password = z
  .string()
  .min(8)
  .max(72)
  .regex(/[a-zA-Z]/, 'must contain a letter')
  .regex(/\d/, 'must contain a digit')
  // bcrypt silently ignores everything after byte 72.
  .refine((value) => Buffer.byteLength(value) <= 72, 'must be at most 72 bytes');

export const registerBody = z.strictObject({
  username: z
    .string()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9_]+$/, 'may contain only letters, digits and underscores'),
  email,
  password,
});
export type RegisterInput = z.output<typeof registerBody>;

export const loginBody = z.strictObject({ email, password: z.string().min(1) });
export type LoginInput = z.output<typeof loginBody>;

export const registerRequest = { body: registerBody };
export const loginRequest = { body: loginBody };
