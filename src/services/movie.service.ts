import type { HydratedDocument, PipelineStage, Types } from 'mongoose';
import { NotFoundError } from '../errors/AppError';
import { Movie, MovieRating, Review, type IMovie } from '../models';
import { CASE_INSENSITIVE } from '../models/validators';
import type { CreateMovieInput, ListMoviesQuery, UpdateMovieInput } from '../validation/movie.schemas';
import * as analysisService from './analysis.service';
import * as genreService from './genre.service';
import { skipOf, toPage, toSort, type Page } from './pagination';
import * as ratingService from './rating.service';

const REFS = [
  { path: 'genres', select: 'name' },
  { path: 'createdBy', select: 'username' },
];

/** Movie JSON with genres and creator expanded, plus the rating stats and aspect summary. */
async function present(movies: HydratedDocument<IMovie>[]) {
  const ids = movies.map((movie) => movie._id);
  const [, statsOf, summaryOf] = await Promise.all([
    Movie.populate(movies, REFS),
    ratingService.getStatsFor(ids),
    analysisService.getSummariesFor(ids),
  ]);
  return movies.map((movie) => ({
    ...movie.toJSON(),
    ...statsOf(movie._id),
    aspectSummary: summaryOf(movie._id),
  }));
}
export type MovieView = Awaited<ReturnType<typeof present>>[number];

const presentOne = async (movie: HydratedDocument<IMovie>): Promise<MovieView> =>
  (await present([movie]))[0];

async function find(id: string): Promise<HydratedDocument<IMovie>> {
  const movie = await Movie.findById(id);
  if (!movie) throw new NotFoundError('Movie');
  return movie;
}

/** Case-insensitive "contains", with user input matched literally. */
const contains = (text: string) => ({
  $regex: text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  $options: 'i',
});

function toFilter(query: ListMoviesQuery, genreId?: Types.ObjectId) {
  const { q, title, director, actor, yearFrom, yearTo } = query;
  const year = {
    ...(yearFrom !== undefined && { $gte: yearFrom }),
    ...(yearTo !== undefined && { $lte: yearTo }),
  };
  return {
    ...(q && { $text: { $search: q } }),
    ...(title && { title: contains(title) }),
    ...(director && { director: contains(director) }),
    ...(actor && { actors: contains(actor) }),
    ...(genreId && { genres: genreId }),
    ...(Object.keys(year).length > 0 && { releaseYear: year }),
  };
}

/** Joins the stats before paginating so they can be filtered and sorted on (ADR-0001). */
export async function search(query: ListMoviesQuery): Promise<Page<MovieView>> {
  let genreId: Types.ObjectId | undefined;
  if (query.genre) {
    const found = await genreService.findIdByName(query.genre);
    if (!found) return toPage<MovieView>([], 0, query);
    genreId = found;
  }

  const pipeline: PipelineStage[] = [
    { $match: toFilter(query, genreId) },
    { $lookup: { from: MovieRating.collection.name, localField: '_id', foreignField: '_id', as: 'stats' } },
    {
      $project: {
        releaseYear: 1,
        createdAt: 1,
        title: { $toLower: '$title' }, // sort key only; documents are loaded below
        averageRating: { $ifNull: [{ $first: '$stats.averageRating' }, null] },
        reviewCount: { $ifNull: [{ $first: '$stats.reviewCount' }, 0] },
      },
    },
    ...(query.minRating !== undefined ? [{ $match: { averageRating: { $gte: query.minRating } } }] : []),
    { $sort: toSort(query.sort) },
    {
      $facet: {
        ids: [{ $skip: skipOf(query) }, { $limit: query.limit }, { $project: { _id: 1 } }],
        count: [{ $count: 'total' }],
      },
    },
  ];
  const [result] = await Movie.aggregate<{ ids: { _id: Types.ObjectId }[]; count: { total: number }[] }>(
    pipeline,
  );

  const ids = result.ids.map((row) => row._id);
  const byId = new Map((await Movie.find({ _id: { $in: ids } })).map((movie) => [movie.id, movie]));
  // A movie deleted since the aggregation is simply left out.
  const movies = ids.flatMap((id) => byId.get(String(id)) ?? []);
  return toPage(await present(movies), result.count[0]?.total ?? 0, query);
}

export async function findByTitle(title: string): Promise<MovieView[]> {
  return present(await Movie.find({ title }).collation(CASE_INSENSITIVE).sort({ releaseYear: -1 }));
}

export async function getById(id: string): Promise<MovieView> {
  return presentOne(await find(id));
}

export async function getRating(id: string) {
  const movie = await find(id);
  return { movieId: movie.id as string, ...(await ratingService.getStats(movie._id)) };
}

export async function create(input: CreateMovieInput, createdBy: Types.ObjectId) {
  const genres = await genreService.resolveNames(input.genres);
  const movie = await Movie.create({ ...input, genres, createdBy });
  return { id: movie.id as string, movie: await presentOne(movie) };
}

export async function update(id: string, input: UpdateMovieInput): Promise<MovieView> {
  const movie = await find(id);
  const { genres, ...fields } = input;
  movie.set(fields);
  if (genres) movie.set('genres', await genreService.resolveNames(genres));
  await movie.save();
  return presentOne(movie);
}

export async function remove(id: string): Promise<void> {
  const movie = await find(id);
  await movie.deleteOne();
  await Review.deleteMany({ movie: movie._id });
  await analysisService.removeForMovie(movie._id);
  await ratingService.removeForMovie(movie._id);
}
