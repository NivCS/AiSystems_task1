import { paginationQuery } from '../../../src/validation/common';
import { createMovieBody, listMoviesQuery, updateMovieBody } from '../../../src/validation/movie.schemas';

describe('paginationQuery', () => {
  it('applies defaults and parses numbers', () => {
    expect(paginationQuery.parse({})).toEqual({ page: 1, limit: 20 });
    expect(paginationQuery.parse({ page: '3', limit: '100' })).toEqual({ page: 3, limit: 100 });
  });
  it.each(['0', '-1', '1.5', '1e2', '', 'x'])('rejects page=%s', (page) => {
    expect(paginationQuery.safeParse({ page }).success).toBe(false);
  });
});

describe('movie schemas', () => {
  const movie = { title: ' A ', releaseYear: 2000, genres: [' Drama '], director: 'D' };
  it('normalizes input', () => {
    expect(createMovieBody.parse(movie)).toMatchObject({ title: 'A', genres: ['drama'] });
  });
  it('requires at least one field to update, and no unknown ones', () => {
    expect(updateMovieBody.safeParse({}).success).toBe(false);
    expect(updateMovieBody.safeParse({ titel: 'x' }).success).toBe(false);
    expect(updateMovieBody.parse({ title: 'B' })).toEqual({ title: 'B' });
  });
  it('defaults sort to -createdAt', () => {
    expect(listMoviesQuery.parse({}).sort).toBe('-createdAt');
  });
});
