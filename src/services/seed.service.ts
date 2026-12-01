import { Genre, User } from '../models';
import { registerBody } from '../validation/auth.schemas';
import { hashPassword } from './auth.service';

export const INITIAL_GENRES = [
  'action', 'adventure', 'animation', 'comedy', 'crime', 'documentary', 'drama', 'family', 'fantasy',
  'history', 'horror', 'music', 'mystery', 'romance', 'sci-fi', 'thriller', 'war', 'western',
];

/** Safe to run repeatedly: existing genres are left alone. */
export async function seedGenres(): Promise<void> {
  await Genre.bulkWrite(
    INITIAL_GENRES.map((name) => ({
      updateOne: { filter: { name }, update: { $setOnInsert: { name } }, upsert: true },
    })),
  );
}

/** Creates the first admin, or promotes the existing user with that email (password unchanged). */
export async function seedAdmin(rawEmail: string, rawPassword: string): Promise<'created' | 'promoted'> {
  const { username, email, password } = registerBody.parse({
    username: 'admin',
    email: rawEmail,
    password: rawPassword,
  });
  const promoted = await User.findOneAndUpdate({ email }, { role: 'admin' });
  if (promoted) return 'promoted';
  await User.create({ username, email, passwordHash: await hashPassword(password), role: 'admin' });
  return 'created';
}
