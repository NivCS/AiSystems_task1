import { Types } from 'mongoose';
import { Review } from '../../../src/models';

const valid = () => ({
  movie: new Types.ObjectId(),
  user: new Types.ObjectId(),
  rating: 9,
  text: '  Mind-bending and beautifully shot. ',
});

const errorsFor = (data: Record<string, unknown>) => new Review(data).validateSync()?.errors ?? {};

describe('Review model', () => {
  it('accepts a valid review and trims text', () => {
    const review = new Review(valid());
    expect(review.validateSync()).toBeUndefined();
    expect(review.text).toBe('Mind-bending and beautifully shot.');
  });

  it.each(['movie', 'user', 'rating', 'text'])('requires %s', (field) => {
    const data: Record<string, unknown> = valid();
    delete data[field];
    expect(errorsFor(data)[field]).toBeDefined();
  });

  it('accepts ratings 1 and 10', () => {
    expect(errorsFor({ ...valid(), rating: 1 }).rating).toBeUndefined();
    expect(errorsFor({ ...valid(), rating: 10 }).rating).toBeUndefined();
  });

  it.each([0, 11, 7.5])('rejects rating %p', (rating) => {
    expect(errorsFor({ ...valid(), rating }).rating).toBeDefined();
  });

  it('rejects blank or over-long text', () => {
    expect(errorsFor({ ...valid(), text: '   ' }).text).toBeDefined();
    expect(errorsFor({ ...valid(), text: 'x'.repeat(2001) }).text).toBeDefined();
  });

  it('serializes with id and without _id/__v', () => {
    const json = new Review(valid()).toJSON() as Record<string, unknown>;
    expect(typeof json.id).toBe('string');
    expect(json).not.toHaveProperty('_id');
    expect(json).not.toHaveProperty('__v');
  });
});
