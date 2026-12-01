import type { Types } from 'mongoose';
import { ConflictError, NotFoundError, ValidationError } from '../errors/AppError';
import { Genre, Movie } from '../models';

export const list = () => Genre.find().sort({ name: 1 });

export async function getById(id: string) {
  const genre = await Genre.findById(id);
  if (!genre) throw new NotFoundError('Genre');
  return genre;
}

export const create = (name: string) => Genre.create({ name });

export async function rename(id: string, name: string) {
  const genre = await getById(id);
  genre.name = name;
  return genre.save();
}

/** Refused while any movie uses the genre (ADR-0003). */
export async function remove(id: string): Promise<void> {
  const genre = await getById(id);
  const used = await Movie.countDocuments({ genres: genre._id });
  if (used > 0) throw new ConflictError(`Genre is used by ${used} movie(s)`);
  await genre.deleteOne();
}

export async function findIdByName(name: string): Promise<Types.ObjectId | null> {
  const genre = await Genre.findOne({ name: name.toLowerCase() });
  return genre?._id ?? null;
}

/** Resolves genre names to ids, in the given order and without duplicates. */
export async function resolveNames(names: string[]): Promise<Types.ObjectId[]> {
  const unique = [...new Set(names.map((name) => name.trim().toLowerCase()))];
  const genres = await Genre.find({ name: { $in: unique } });
  const idByName = new Map(genres.map((genre) => [genre.name, genre._id]));
  const unknown = unique.filter((name) => !idByName.has(name));
  if (unknown.length > 0) {
    throw new ValidationError(
      undefined,
      unknown.map((name) => ({ field: 'genres', message: `unknown genre: ${name}` })),
    );
  }
  return unique.map((name) => idByName.get(name) as Types.ObjectId);
}
