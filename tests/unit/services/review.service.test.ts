import { ForbiddenError } from '../../../src/errors/AppError';
import { Review } from '../../../src/models';
import * as analysisService from '../../../src/services/analysis.service';
import * as ratingService from '../../../src/services/rating.service';
import * as reviewService from '../../../src/services/review.service';

jest.mock('../../../src/models', () => ({
  Review: { findById: jest.fn() },
  Movie: { exists: jest.fn() },
}));
jest.mock('../../../src/services/rating.service');
jest.mock('../../../src/services/analysis.service');

const findById = Review.findById as jest.Mock;
const makeReview = () => ({
  _id: 'review1',
  user: 'author',
  movie: 'movie1',
  deleteOne: jest.fn(),
  set: jest.fn(),
  save: jest.fn(),
  populate: jest.fn().mockReturnThis(),
  toJSON: jest.fn(),
});
const actor = (id: string, role: 'user' | 'admin') => ({ id, role });

describe('review editing', () => {
  it.each([actor('other', 'user'), actor('other', 'admin')])('forbids %j and changes nothing', async (who) => {
    const review = makeReview();
    findById.mockResolvedValue(review);
    await expect(reviewService.update('r', who, { rating: 1 })).rejects.toThrow(ForbiddenError);
    expect(review.set).not.toHaveBeenCalled();
    expect(review.save).not.toHaveBeenCalled();
    expect(ratingService.recompute).not.toHaveBeenCalled();
    expect(analysisService.schedule).not.toHaveBeenCalled();
  });

  it('allows the author, recomputes and analyzes again', async () => {
    const review = makeReview();
    findById.mockResolvedValue(review);
    await reviewService.update('r', actor('author', 'user'), { rating: 1 });
    expect(review.save).toHaveBeenCalled();
    expect(ratingService.recompute).toHaveBeenCalledWith('movie1');
    expect(analysisService.schedule).toHaveBeenCalledWith('review1', 'movie1');
  });
});

describe('review deletion', () => {
  it('forbids a non-author and changes nothing', async () => {
    const review = makeReview();
    findById.mockResolvedValue(review);
    await expect(reviewService.remove('r', actor('other', 'user'))).rejects.toThrow(ForbiddenError);
    expect(review.deleteOne).not.toHaveBeenCalled();
    expect(ratingService.recompute).not.toHaveBeenCalled();
  });

  it.each([actor('author', 'user'), actor('other', 'admin')])('allows %j and recomputes', async (who) => {
    const review = makeReview();
    findById.mockResolvedValue(review);
    await reviewService.remove('r', who);
    expect(review.deleteOne).toHaveBeenCalled();
    expect(analysisService.removeForReviews).toHaveBeenCalledWith(['review1']);
    expect(ratingService.recompute).toHaveBeenCalledWith('movie1');
  });
});
