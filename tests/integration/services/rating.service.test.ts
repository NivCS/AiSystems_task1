import { Types } from 'mongoose';
import { MovieRating, Review } from '../../../src/models';
import * as ratingService from '../../../src/services/rating.service';
import { clearTestDb, closeTestDb, connectTestDb } from '../../helpers/db';
import { createReview } from '../../helpers/fixtures';

beforeAll(connectTestDb, 120_000);
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('rating.service', () => {
  it('keeps stats equal to the reviews through create, update and delete', async () => {
    const movie = new Types.ObjectId();
    const first = await createReview(movie, new Types.ObjectId(), 4);
    await createReview(movie, new Types.ObjectId(), 9);
    await ratingService.recompute(movie);
    expect(await MovieRating.findById(movie)).toMatchObject({ averageRating: 6.5, reviewCount: 2 });
    await Review.updateOne({ _id: first._id }, { rating: 10 });
    await ratingService.recompute(movie);
    expect(await MovieRating.findById(movie)).toMatchObject({ averageRating: 9.5, reviewCount: 2 });
    await Review.deleteMany({ movie });
    await ratingService.recompute(movie);
    expect(await MovieRating.findById(movie)).toBeNull();
  });

  it('reads a missing document as null / 0', async () => {
    expect(await ratingService.getStats(new Types.ObjectId())).toEqual({ averageRating: null, reviewCount: 0 });
  });

  it('survives concurrent first recomputes', async () => {
    const movie = new Types.ObjectId();
    await createReview(movie, new Types.ObjectId(), 5);
    await Promise.all(Array.from({ length: 10 }, () => ratingService.recompute(movie)));
    expect(await MovieRating.findById(movie)).toMatchObject({ averageRating: 5, reviewCount: 1 });
  });

  it('rebuildAll recreates everything and drops stale documents', async () => {
    const movie = new Types.ObjectId();
    const stale = new Types.ObjectId();
    await createReview(movie, new Types.ObjectId(), 3);
    await MovieRating.create({ _id: stale, averageRating: 9, reviewCount: 4 });
    expect(await ratingService.rebuildAll()).toBe(1);
    expect(await MovieRating.findById(stale)).toBeNull();
    expect(await MovieRating.findById(movie)).toMatchObject({ averageRating: 3, reviewCount: 1 });
  });
});
