import { Types } from 'mongoose';
import { Genre, Movie, Review, User, type Role } from '../../src/models';
import { signToken } from '../../src/services/token.service';

export const MISSING_ID = '507f1f77bcf86cd799439011';

let counter = 0;

/** Creates a user directly (no bcrypt) and returns it with a ready Authorization header. */
export async function createUser(role: Role = 'user') {
  counter += 1;
  const user = await User.create({
    username: `${role}_${counter}`,
    email: `${role}${counter}@example.com`,
    passwordHash: 'not-a-real-hash',
    role,
  });
  return { user, id: user.id as string, auth: `Bearer ${signToken(user.id, role)}` };
}

export async function createGenre(name: string) {
  return (await Genre.findOne({ name })) ?? Genre.create({ name });
}

export async function createMovie(overrides: Record<string, unknown> = {}, genres = ['drama']) {
  counter += 1;
  const genreDocs = [];
  for (const name of genres) genreDocs.push(await createGenre(name));
  return Movie.create({
    title: `Movie ${counter}`,
    releaseYear: 2000,
    genres: genreDocs.map((g) => g._id),
    director: 'Some Director',
    createdBy: new Types.ObjectId(),
    ...overrides,
  });
}

/** Inserts a review only; call ratingService.recompute when stats matter. */
export function createReview(movie: unknown, user: unknown, rating = 8) {
  return Review.create({ movie, user, rating, text: 'Good' });
}

export const errorBody = (code: string) => ({
  error: expect.objectContaining({ code, message: expect.any(String) }),
});
