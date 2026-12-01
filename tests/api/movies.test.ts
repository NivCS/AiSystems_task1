import request from 'supertest';
import { createApp } from '../../src/app';
import { Movie, MovieRating, Review } from '../../src/models';
import * as ratingService from '../../src/services/rating.service';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/db';
import { createGenre, createMovie, createReview, createUser, errorBody, MISSING_ID } from '../helpers/fixtures';

const app = createApp();
beforeAll(connectTestDb, 120_000);
afterEach(clearTestDb);
afterAll(closeTestDb);

const inception = {
  title: 'Inception',
  releaseYear: 2010,
  genres: ['sci-fi', 'thriller'],
  director: 'Christopher Nolan',
};
const titles = (res: request.Response): string[] => res.body.data.map((m: { title: string }) => m.title);
const list = (query: Record<string, string | number> = {}) =>
  request(app).get('/api/movies').query(query);

describe('permissions', () => {
  it.each([
    ['post', '/api/movies'],
    ['patch', `/api/movies/${MISSING_ID}`],
    ['delete', `/api/movies/${MISSING_ID}`],
  ] as const)('%s %s: 401 anonymous, 403 regular user', async (method, url) => {
    const { auth } = await createUser();
    const anon = await request(app)[method](url).send(inception).expect(401);
    expect(anon.body).toEqual(errorBody('UNAUTHORIZED'));
    const user = await request(app)[method](url).set('Authorization', auth).send(inception).expect(403);
    expect(user.body).toEqual(errorBody('FORBIDDEN'));
  });
});

describe('POST /api/movies', () => {
  let admin: Awaited<ReturnType<typeof createUser>>;
  beforeEach(async () => {
    admin = await createUser('admin');
    await createGenre('sci-fi');
    await createGenre('thriller');
  });
  const post = (body: object) =>
    request(app).post('/api/movies').set('Authorization', admin.auth).send(body);

  it('creates a movie with empty stats, Location and createdBy from the token', async () => {
    const res = await post({ ...inception, actors: ['Elliot Page'], durationMinutes: 148 }).expect(201);
    expect(res.headers.location).toBe(`/api/movies/${res.body.id}`);
    expect(res.body).toMatchObject({
      title: 'Inception',
      actors: ['Elliot Page'],
      durationMinutes: 148,
      averageRating: null,
      reviewCount: 0,
      createdBy: { id: admin.id, username: admin.user.username },
    });
    expect(res.body.genres).toEqual([
      { id: expect.any(String), name: 'sci-fi' },
      { id: expect.any(String), name: 'thriller' },
    ]);
    expect(await MovieRating.countDocuments()).toBe(0);
  });

  it('lowercases and de-duplicates genre names', async () => {
    const res = await post({ ...inception, genres: ['Sci-Fi', 'sci-fi '] }).expect(201);
    expect(res.body.genres).toHaveLength(1);
  });

  it('returns 400 listing unknown genres', async () => {
    const res = await post({ ...inception, genres: ['sci-fi', 'nope', 'nada'] }).expect(400);
    expect(res.body).toEqual(errorBody('VALIDATION_ERROR'));
    const text = JSON.stringify(res.body.error.details);
    expect(text).toContain('nope');
    expect(text).toContain('nada');
    expect(text).not.toContain('sci-fi');
  });

  it.each([
    ['missing title', { ...inception, title: undefined }],
    ['blank title', { ...inception, title: '  ' }],
    ['year too early', { ...inception, releaseYear: 1887 }],
    ['year too late', { ...inception, releaseYear: new Date().getFullYear() + 6 }],
    ['string year', { ...inception, releaseYear: '2010' }],
    ['no genres', { ...inception, genres: [] }],
    ['too many actors', { ...inception, actors: Array(51).fill('x') }],
    ['zero duration', { ...inception, durationMinutes: 0 }],
    ['long description', { ...inception, description: 'x'.repeat(2001) }],
    ['averageRating', { ...inception, averageRating: 10 }],
    ['reviewCount', { ...inception, reviewCount: 1 }],
    ['createdBy', { ...inception, createdBy: MISSING_ID }],
  ])('rejects %s', async (_name, body) => {
    const res = await post(body).expect(400);
    expect(res.body).toEqual(errorBody('VALIDATION_ERROR'));
  });

  it('returns 409 for the same title (any case) and year, but allows remakes', async () => {
    await post(inception).expect(201);
    const res = await post({ ...inception, title: 'INCEPTION' }).expect(409);
    expect(res.body).toEqual(errorBody('CONFLICT'));
    await post({ ...inception, releaseYear: 2020 }).expect(201);
  });
});

describe('GET /api/movies/:id', () => {
  it('shows stats rounded to one decimal', async () => {
    const movie = await createMovie();
    for (const rating of [8, 8, 9]) await createReview(movie._id, (await createUser()).id, rating);
    await ratingService.recompute(movie._id);
    const res = await request(app).get(`/api/movies/${movie.id}`).expect(200);
    expect(res.body).toMatchObject({ id: movie.id, averageRating: 8.3, reviewCount: 3 });
    expect(res.body).not.toHaveProperty('_id');
    expect(res.body).not.toHaveProperty('__v');
  });

  it('returns 400 / 404', async () => {
    await request(app).get('/api/movies/bad').expect(400);
    const res = await request(app).get(`/api/movies/${MISSING_ID}`).expect(404);
    expect(res.body).toEqual(errorBody('NOT_FOUND'));
  });
});

describe('PATCH /api/movies/:id', () => {
  let auth: string;
  beforeEach(async () => {
    ({ auth } = await createUser('admin'));
  });
  const patch = (id: string, body: object) =>
    request(app).patch(`/api/movies/${id}`).set('Authorization', auth).send(body);

  it('changes only the given fields', async () => {
    const movie = await createMovie({ description: 'keep' });
    const res = await patch(movie.id, { title: 'New' }).expect(200);
    expect(res.body).toMatchObject({ title: 'New', description: 'keep', releaseYear: 2000 });
  });

  it('replaces the whole genre list and keeps stats', async () => {
    const movie = await createMovie({}, ['drama', 'war']);
    await createReview(movie._id, (await createUser()).id, 7);
    await ratingService.recompute(movie._id);
    await createGenre('comedy');
    const res = await patch(movie.id, { genres: ['comedy'] }).expect(200);
    expect(res.body.genres.map((g: { name: string }) => g.name)).toEqual(['comedy']);
    expect(res.body).toMatchObject({ averageRating: 7, reviewCount: 1 });
  });

  it('reports errors', async () => {
    const movie = await createMovie({ title: 'A' });
    await createMovie({ title: 'B' });
    await patch(movie.id, {}).expect(400);
    await patch(movie.id, { createdBy: MISSING_ID }).expect(400);
    await patch(movie.id, { genres: ['nope'] }).expect(400);
    await patch(movie.id, { title: 'b' }).expect(409);
    await patch('bad', { title: 'x' }).expect(400);
    await patch(MISSING_ID, { title: 'x' }).expect(404);
  });
});

describe('DELETE /api/movies/:id', () => {
  it('cascades to reviews and stats of that movie only', async () => {
    const { auth, id } = await createUser('admin');
    const movie = await createMovie();
    const other = await createMovie();
    for (const m of [movie, other]) {
      await createReview(m._id, id);
      await ratingService.recompute(m._id);
    }
    await request(app).delete(`/api/movies/${movie.id}`).set('Authorization', auth).expect(204);
    expect(await Movie.countDocuments()).toBe(1);
    expect(await Review.countDocuments()).toBe(1);
    expect(await MovieRating.countDocuments()).toBe(1);
    await request(app).delete(`/api/movies/${movie.id}`).set('Authorization', auth).expect(404);
    await request(app).delete('/api/movies/bad').set('Authorization', auth).expect(400);
  });
});

describe('GET /api/movies/:id/rating', () => {
  it('returns stats, empty stats, 400 and 404', async () => {
    const movie = await createMovie();
    const url = `/api/movies/${movie.id}/rating`;
    const empty = await request(app).get(url).expect(200);
    expect(empty.body).toEqual({ movieId: movie.id, averageRating: null, reviewCount: 0 });
    await createReview(movie._id, (await createUser()).id, 9);
    await ratingService.recompute(movie._id);
    const full = await request(app).get(url).expect(200);
    expect(full.body).toEqual({ movieId: movie.id, averageRating: 9, reviewCount: 1 });
    await request(app).get('/api/movies/bad/rating').expect(400);
    await request(app).get(`/api/movies/${MISSING_ID}/rating`).expect(404);
  });
});

describe('GET /api/movies', () => {
  it('paginates', async () => {
    for (let i = 0; i < 23; i += 1) await createMovie();
    const first = await list().expect(200);
    expect(first.body).toMatchObject({ page: 1, limit: 20, total: 23 });
    expect(first.body.data).toHaveLength(20);
    const second = await list({ page: 2 }).expect(200);
    expect(second.body.total).toBe(23);
    expect(new Set([...titles(first), ...titles(second)]).size).toBe(23);
    const past = await list({ page: 5 }).expect(200);
    expect(past.body).toEqual({ data: [], page: 5, limit: 20, total: 23 });
  });

  it('defaults to newest first, in the details shape', async () => {
    const { id, user } = await createUser('admin');
    await createMovie({ title: 'old' });
    await createMovie({ title: 'new', createdBy: id }, ['war', 'action']);
    const res = await list().expect(200);
    expect(titles(res)).toEqual(['new', 'old']);
    const details = await request(app).get(`/api/movies/${res.body.data[0].id}`);
    expect(res.body.data[0]).toEqual(details.body);
    expect(res.body.data[0].createdBy).toEqual({ id, username: user.username });
  });

  describe('filters', () => {
    beforeEach(async () => {
      const { id } = await createUser();
      const other = await createUser();
      const alien = await createMovie(
        { title: 'Alien', releaseYear: 1979, director: 'Ridley Scott', actors: ['Sigourney Weaver'] },
        ['sci-fi', 'horror'],
      );
      const dune = await createMovie(
        { title: 'Dune (2021)', releaseYear: 2021, director: 'Denis Villeneuve', description: 'A desert planet' },
        ['sci-fi'],
      );
      await createMovie({ title: 'blade', releaseYear: 1998, director: 'Stephen Norrington' }, ['action']);
      await createReview(alien._id, id, 9);
      await createReview(dune._id, id, 6);
      await createReview(dune._id, other.id, 7);
      await ratingService.recompute(alien._id);
      await ratingService.recompute(dune._id);
    });

    it.each<[Record<string, string | number>, string[]]>([
      [{ title: 'LI' }, ['Alien']],
      [{ title: '(2021)' }, ['Dune (2021)']],
      [{ title: '.*' }, []],
      [{ director: 'ridley' }, ['Alien']],
      [{ actor: 'weaver' }, ['Alien']],
      [{ genre: 'Sci-Fi' }, ['Alien', 'Dune (2021)']],
      [{ genre: 'unknown' }, []],
      [{ genre: 'sci-fi', yearFrom: 2000 }, ['Dune (2021)']],
      [{ yearFrom: 1979, yearTo: 1998 }, ['Alien', 'blade']],
      [{ minRating: 6.5 }, ['Alien', 'Dune (2021)']],
      [{ minRating: 7 }, ['Alien']],
      [{ q: 'desert' }, ['Dune (2021)']],
      [{ q: 'weaver', genre: 'horror', minRating: 5 }, ['Alien']],
      [{ q: 'weaver', genre: 'action' }, []],
    ])('%j', async (query, expected) => {
      const res = await list({ ...query, sort: 'title' }).expect(200);
      expect(titles(res)).toEqual(expected);
      expect(res.body.total).toBe(expected.length);
    });

    it.each([
      ['title', ['Alien', 'blade', 'Dune (2021)']],
      ['-title', ['Dune (2021)', 'blade', 'Alien']],
      ['releaseYear', ['Alien', 'blade', 'Dune (2021)']],
      ['-averageRating', ['Alien', 'Dune (2021)', 'blade']],
      ['-reviewCount', ['Dune (2021)', 'Alien', 'blade']],
      ['createdAt', ['Alien', 'Dune (2021)', 'blade']],
    ])('sorts by %s', async (sort, expected) => {
      expect(titles(await list({ sort }).expect(200))).toEqual(expected);
    });
  });

  it.each<Record<string, string | number>>([
    { page: 0 }, { limit: 101 }, { limit: 0 }, { sort: 'director' }, { minRating: 0 }, { minRating: 11 },
    { yearFrom: 'x' }, { q: ' ' }, { title: 'a\0b' }, { page: '9007199254740993' },
    { page: '9007199254740991' },
  ])('rejects %j', async (query) => {
    const res = await list(query).expect(400);
    expect(res.body).toEqual(errorBody('VALIDATION_ERROR'));
  });
});

describe('GET /api/movies/by-title/:title', () => {
  const get = (title: string) => request(app).get(`/api/movies/by-title/${encodeURIComponent(title)}`);

  it('matches exactly, any case, newest first', async () => {
    await createMovie({ title: 'Dune', releaseYear: 1984 });
    await createMovie({ title: 'Dune', releaseYear: 2021 });
    await createMovie({ title: 'Dune: Part Two', releaseYear: 2024 });
    const res = await get(' dUNE ').expect(200);
    expect(res.body.map((m: { releaseYear: number }) => m.releaseYear)).toEqual([2021, 1984]);
    expect(res.body[0]).toMatchObject({
      averageRating: null,
      reviewCount: 0,
      genres: [{ id: expect.any(String), name: 'drama' }],
    });
  });

  it('includes stats and decodes spaces', async () => {
    const movie = await createMovie({ title: 'The Matrix' });
    await createReview(movie._id, (await createUser()).id, 10);
    await ratingService.recompute(movie._id);
    const res = await get('The Matrix').expect(200);
    expect(res.body[0]).toMatchObject({ averageRating: 10, reviewCount: 1 });
  });

  it('returns [] when nothing matches and 400 for blank or long titles', async () => {
    expect((await get('zzz').expect(200)).body).toEqual([]);
    await get('  ').expect(400);
    await get('x'.repeat(201)).expect(400);
  });
});
