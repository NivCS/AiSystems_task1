import mongoose from 'mongoose';
import { ConflictError, NotFoundError } from '../../../src/errors/AppError';
import { errorHandler } from '../../../src/middleware/errorHandler';
import { Genre } from '../../../src/models';

function handle(err: unknown) {
  const res = { headersSent: false, status: jest.fn().mockReturnThis(), json: jest.fn() };
  errorHandler(err, {} as never, res as never, jest.fn());
  return { status: res.status.mock.calls[0][0], error: res.json.mock.calls[0][0].error };
}

describe('errorHandler', () => {
  it('maps AppErrors', () => {
    expect(handle(new NotFoundError('Movie'))).toMatchObject({ status: 404, error: { code: 'NOT_FOUND' } });
    expect(handle(new ConflictError('taken'))).toMatchObject({ status: 409, error: { message: 'taken' } });
  });

  it('maps Mongoose CastError and ValidationError to 400', () => {
    expect(handle(new mongoose.Error.CastError('ObjectId', 'x', 'id')).status).toBe(400);
    const { status, error } = handle(new Genre({}).validateSync());
    expect(status).toBe(400);
    expect(error.details[0].field).toBe('name');
  });

  it('maps duplicate keys to 409, naming the fields', () => {
    const { status, error } = handle({ code: 11000, keyPattern: { email: 1 } });
    expect(status).toBe(409);
    expect(error.message).toContain('email');
  });

  it('hides unexpected errors', () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const { status, error } = handle(new Error('secret detail'));
    expect(status).toBe(500);
    expect(error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(error)).not.toContain('secret detail');
    log.mockRestore();
  });
});
