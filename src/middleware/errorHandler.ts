import type { ErrorRequestHandler, RequestHandler } from 'express';
import mongoose from 'mongoose';
import { AppError, ConflictError, NotFoundError, ValidationError } from '../errors/AppError';

const DUPLICATE_KEY = 11000;

function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (err instanceof mongoose.Error.CastError) {
    return new ValidationError(undefined, [{ field: err.path, message: 'has an invalid value' }]);
  }
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return new ValidationError(undefined, details);
  }
  // The document was deleted between being read and saved.
  if (err instanceof mongoose.Error.DocumentNotFoundError) return new NotFoundError('Resource');

  const { code, keyPattern, status } = (err ?? {}) as {
    code?: unknown;
    keyPattern?: Record<string, unknown>;
    status?: unknown;
  };
  if (code === DUPLICATE_KEY) {
    const fields = Object.keys(keyPattern ?? {}).join(' + ');
    return new ConflictError(`Already exists: ${fields || 'duplicate value'}`);
  }
  // Errors from Express itself: malformed JSON, bad URL escapes, oversized bodies.
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return new ValidationError('Malformed request');
  }
  console.error(err);
  return new AppError(500, 'INTERNAL_ERROR', 'Internal server error');
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const { status, code, message, details } = toAppError(err);
  res.status(status).json({ error: { code, message, ...(details && { details }) } });
};

export const notFound: RequestHandler = () => {
  throw new NotFoundError('Route');
};
