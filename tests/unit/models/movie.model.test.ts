import { Types } from 'mongoose';
import { Movie } from '../../../src/models';

const currentYear = new Date().getFullYear();

const valid = () => ({
  title: '  Inception ',
  releaseYear: 2010,
  genres: [new Types.ObjectId()],
  director: 'Christopher Nolan',
  createdBy: new Types.ObjectId(),
});

const errorsFor = (data: Record<string, unknown>) => new Movie(data).validateSync()?.errors ?? {};

describe('Movie model', () => {
  it('accepts a valid movie, trims title, and defaults actors to []', () => {
    const movie = new Movie(valid());
    expect(movie.validateSync()).toBeUndefined();
    expect(movie.title).toBe('Inception');
    expect(movie.actors).toEqual([]);
  });

  it('accepts all optional fields', () => {
    const movie = new Movie({
      ...valid(),
      actors: ['Leonardo DiCaprio', 'Elliot Page'],
      description: 'A thief who steals corporate secrets through dreams.',
      durationMinutes: 148,
    });
    expect(movie.validateSync()).toBeUndefined();
  });

  it.each(['title', 'releaseYear', 'genres', 'director', 'createdBy'])('requires %s', (field) => {
    const data: Record<string, unknown> = valid();
    delete data[field];
    expect(errorsFor(data)[field]).toBeDefined();
  });

  it('rejects a title longer than 200 characters', () => {
    expect(errorsFor({ ...valid(), title: 'x'.repeat(201) }).title).toBeDefined();
  });

  describe('releaseYear', () => {
    it('accepts 1888 and current year + 5', () => {
      expect(errorsFor({ ...valid(), releaseYear: 1888 }).releaseYear).toBeUndefined();
      expect(errorsFor({ ...valid(), releaseYear: currentYear + 5 }).releaseYear).toBeUndefined();
    });

    it.each([1887, currentYear + 6, 2010.5])('rejects %p', (releaseYear) => {
      expect(errorsFor({ ...valid(), releaseYear }).releaseYear).toBeDefined();
    });
  });

  describe('genres', () => {
    it('rejects an empty list', () => {
      expect(errorsFor({ ...valid(), genres: [] }).genres).toBeDefined();
    });

    it('rejects more than 10 genres', () => {
      const genres = Array.from({ length: 11 }, () => new Types.ObjectId());
      expect(errorsFor({ ...valid(), genres }).genres).toBeDefined();
    });

    it('rejects duplicate genres', () => {
      const id = new Types.ObjectId();
      expect(errorsFor({ ...valid(), genres: [id, id] }).genres).toBeDefined();
    });
  });

  it('rejects a director longer than 100 characters', () => {
    expect(errorsFor({ ...valid(), director: 'd'.repeat(101) }).director).toBeDefined();
  });

  describe('actors', () => {
    it('rejects more than 50 actors', () => {
      const actors = Array.from({ length: 51 }, (_, i) => `Actor ${i}`);
      expect(errorsFor({ ...valid(), actors }).actors).toBeDefined();
    });

    it('rejects a blank or over-long actor name', () => {
      expect(Object.keys(errorsFor({ ...valid(), actors: ['  '] }))).toEqual(
        expect.arrayContaining([expect.stringMatching(/^actors/)]),
      );
      expect(Object.keys(errorsFor({ ...valid(), actors: ['a'.repeat(101)] }))).toEqual(
        expect.arrayContaining([expect.stringMatching(/^actors/)]),
      );
    });
  });

  it('rejects a description longer than 2000 characters', () => {
    expect(errorsFor({ ...valid(), description: 'x'.repeat(2001) }).description).toBeDefined();
  });

  it.each([0, 1001, 90.5])('rejects durationMinutes %p', (durationMinutes) => {
    expect(errorsFor({ ...valid(), durationMinutes }).durationMinutes).toBeDefined();
  });

  it('does not store rating stats on the movie (ADR-0001)', () => {
    const movie = new Movie({ ...valid(), averageRating: 9, reviewCount: 4 });
    const json = movie.toJSON() as Record<string, unknown>;
    expect(json).not.toHaveProperty('averageRating');
    expect(json).not.toHaveProperty('reviewCount');
  });

  it('serializes with id and without _id/__v', () => {
    const json = new Movie(valid()).toJSON() as Record<string, unknown>;
    expect(typeof json.id).toBe('string');
    expect(json).not.toHaveProperty('_id');
    expect(json).not.toHaveProperty('__v');
  });
});
