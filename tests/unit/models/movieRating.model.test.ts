import { Types } from 'mongoose';
import { MovieRating } from '../../../src/models';

const errorsFor = (data: Record<string, unknown>) =>
  new MovieRating(data).validateSync()?.errors ?? {};

describe('MovieRating model (ADR-0001)', () => {
  it('uses the given movie id as its _id', () => {
    const movieId = new Types.ObjectId();
    const stats = new MovieRating({ _id: movieId, averageRating: 8.5, reviewCount: 2 });
    expect(stats.validateSync()).toBeUndefined();
    expect(stats._id.equals(movieId)).toBe(true);
  });

  it('does not invent an _id: one must be supplied', () => {
    expect(errorsFor({ averageRating: 8, reviewCount: 1 })._id).toBeDefined();
  });

  it.each(['averageRating', 'reviewCount'])('requires %s', (field) => {
    const data: Record<string, unknown> = {
      _id: new Types.ObjectId(),
      averageRating: 8,
      reviewCount: 1,
    };
    delete data[field];
    expect(errorsFor(data)[field]).toBeDefined();
  });

  it.each([0.9, 10.1])('rejects averageRating %p (outside 1-10)', (averageRating) => {
    expect(errorsFor({ _id: new Types.ObjectId(), averageRating, reviewCount: 1 }).averageRating).toBeDefined();
  });

  it.each([0, 1.5])('rejects reviewCount %p (a stored doc means at least one review)', (reviewCount) => {
    expect(errorsFor({ _id: new Types.ObjectId(), averageRating: 8, reviewCount }).reviewCount).toBeDefined();
  });

  it('stores into the "movieratings" collection', () => {
    expect(MovieRating.collection.collectionName).toBe('movieratings');
  });
});
