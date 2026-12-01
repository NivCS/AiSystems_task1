import { Types } from 'mongoose';
import { Genre, Movie, MovieRating, Review, User } from '../../../src/models';
import { clearTestDb, closeTestDb, connectTestDb } from '../../helpers/db';

const DUPLICATE_KEY = 11000;

beforeAll(connectTestDb, 120_000);
afterEach(clearTestDb);
afterAll(closeTestDb);

const movieData = (overrides: Record<string, unknown> = {}) => ({
  title: 'Dune',
  releaseYear: 2021,
  genres: [new Types.ObjectId()],
  director: 'Denis Villeneuve',
  createdBy: new Types.ObjectId(),
  ...overrides,
});

describe('Genre indexes', () => {
  it('rejects a duplicate name in a different case', async () => {
    await Genre.create({ name: 'drama' });
    await expect(Genre.create({ name: 'DRAMA' })).rejects.toMatchObject({ code: DUPLICATE_KEY });
  });
});

describe('User indexes', () => {
  const user = (username: string, email: string) => ({
    username,
    email,
    passwordHash: 'hash',
  });

  it('rejects a duplicate username in a different case', async () => {
    await User.create(user('noam', 'a@example.com'));
    await expect(User.create(user('NOAM', 'b@example.com'))).rejects.toMatchObject({
      code: DUPLICATE_KEY,
    });
  });

  it('rejects a duplicate email in a different case', async () => {
    await User.create(user('first', 'same@example.com'));
    await expect(User.create(user('second', 'SAME@example.com'))).rejects.toMatchObject({
      code: DUPLICATE_KEY,
    });
  });

  it('does not return passwordHash from queries unless asked', async () => {
    await User.create(user('noam', 'noam@example.com'));
    const found = await User.findOne({ username: 'noam' });
    expect(found?.passwordHash).toBeUndefined();
    const withHash = await User.findOne({ username: 'noam' }).select('+passwordHash');
    expect(withHash?.passwordHash).toBe('hash');
  });
});

describe('Movie indexes', () => {
  it('rejects the same title (any case) in the same year', async () => {
    await Movie.create(movieData());
    await expect(Movie.create(movieData({ title: 'dune' }))).rejects.toMatchObject({
      code: DUPLICATE_KEY,
    });
  });

  it('allows the same title in a different year (remakes)', async () => {
    await Movie.create(movieData());
    await expect(Movie.create(movieData({ releaseYear: 1984, director: 'David Lynch' }))).resolves.toBeDefined();
  });

  it('supports full-text search over title, director, actors and description', async () => {
    await Movie.create(movieData({ actors: ['Timothée Chalamet'], description: 'Desert planet epic' }));
    await Movie.create(movieData({ title: 'Inception', releaseYear: 2010, director: 'Christopher Nolan' }));

    for (const term of ['villeneuve', 'chalamet', 'desert']) {
      const found = await Movie.find({ $text: { $search: term } });
      expect(found.map((m) => m.title)).toEqual(['Dune']);
    }
  });

  it('finds movies by genre', async () => {
    const sciFi = new Types.ObjectId();
    await Movie.create(movieData({ genres: [sciFi] }));
    await Movie.create(movieData({ title: 'Other', genres: [new Types.ObjectId()] }));
    const found = await Movie.find({ genres: sciFi });
    expect(found.map((m) => m.title)).toEqual(['Dune']);
  });
});

describe('Review indexes', () => {
  it('allows only one review per user per movie', async () => {
    const movie = new Types.ObjectId();
    const user = new Types.ObjectId();
    await Review.create({ movie, user, rating: 8, text: 'Great' });
    await expect(Review.create({ movie, user, rating: 3, text: 'Changed my mind' })).rejects.toMatchObject({
      code: DUPLICATE_KEY,
    });
  });

  it('lets the same user review different movies', async () => {
    const user = new Types.ObjectId();
    await Review.create({ movie: new Types.ObjectId(), user, rating: 8, text: 'Great' });
    await expect(
      Review.create({ movie: new Types.ObjectId(), user, rating: 6, text: 'Fine' }),
    ).resolves.toBeDefined();
  });
});

describe('MovieRating', () => {
  it('keeps exactly one stats document per movie', async () => {
    const movieId = new Types.ObjectId();
    await MovieRating.create({ _id: movieId, averageRating: 8, reviewCount: 1 });
    await expect(
      MovieRating.create({ _id: movieId, averageRating: 6, reviewCount: 2 }),
    ).rejects.toMatchObject({ code: DUPLICATE_KEY });
  });

  it('records updatedAt but not createdAt', async () => {
    const stats = await MovieRating.create({ _id: new Types.ObjectId(), averageRating: 8, reviewCount: 1 });
    expect(stats.updatedAt).toBeInstanceOf(Date);
    expect(stats.toObject()).not.toHaveProperty('createdAt');
  });
});
