/**
 * Fills the database with demo data: genres, users (one admin), movies and reviews.
 * Safe to run repeatedly: existing users, movies and reviews are left alone.
 * All demo accounts share DEMO_PASSWORD; these are not real credentials.
 */
import { Movie, Review, User, type Role } from '../src/models';
import { hashPassword } from '../src/services/auth.service';
import * as movieService from '../src/services/movie.service';
import * as reviewService from '../src/services/review.service';
import { seedGenres } from '../src/services/seed.service';
import type { CreateMovieInput } from '../src/validation/movie.schemas';
import { run } from './run';

const DEMO_PASSWORD = 'Demo1234';

const USERS: { username: string; email: string; role: Role }[] = [
  { username: 'demo_admin', email: 'admin@demo.local', role: 'admin' },
  { username: 'alice', email: 'alice@demo.local', role: 'user' },
  { username: 'bob', email: 'bob@demo.local', role: 'user' },
  { username: 'carol', email: 'carol@demo.local', role: 'user' },
  { username: 'dave', email: 'dave@demo.local', role: 'user' },
];

const MOVIES: CreateMovieInput[] = [
  {
    title: 'The Shawshank Redemption', releaseYear: 1994, genres: ['drama'], director: 'Frank Darabont',
    actors: ['Tim Robbins', 'Morgan Freeman'], durationMinutes: 142,
    description: 'Two imprisoned men bond over a number of years, finding solace and eventual redemption.',
  },
  {
    title: 'The Godfather', releaseYear: 1972, genres: ['crime', 'drama'], director: 'Francis Ford Coppola',
    actors: ['Marlon Brando', 'Al Pacino', 'James Caan'], durationMinutes: 175,
    description: 'The aging patriarch of a crime dynasty transfers control to his reluctant son.',
  },
  {
    title: 'The Dark Knight', releaseYear: 2008, genres: ['action', 'crime', 'drama'], director: 'Christopher Nolan',
    actors: ['Christian Bale', 'Heath Ledger', 'Aaron Eckhart'], durationMinutes: 152,
    description: 'Batman faces the Joker, a criminal mastermind who wants to plunge Gotham into anarchy.',
  },
  {
    title: 'Inception', releaseYear: 2010, genres: ['action', 'sci-fi', 'thriller'], director: 'Christopher Nolan',
    actors: ['Leonardo DiCaprio', 'Joseph Gordon-Levitt', 'Elliot Page'], durationMinutes: 148,
    description: 'A thief who steals secrets through dream-sharing is asked to plant an idea instead.',
  },
  {
    title: 'Spirited Away', releaseYear: 2001, genres: ['animation', 'family', 'fantasy'], director: 'Hayao Miyazaki',
    actors: ['Rumi Hiiragi', 'Miyu Irino'], durationMinutes: 125,
    description: 'A girl wanders into a world of spirits and must work in a bathhouse to free her parents.',
  },
  {
    title: 'Pulp Fiction', releaseYear: 1994, genres: ['crime', 'drama'], director: 'Quentin Tarantino',
    actors: ['John Travolta', 'Uma Thurman', 'Samuel L. Jackson'], durationMinutes: 154,
    description: 'The lives of two mob hitmen, a boxer and a pair of robbers intertwine in four tales.',
  },
  {
    title: 'Interstellar', releaseYear: 2014, genres: ['adventure', 'drama', 'sci-fi'], director: 'Christopher Nolan',
    actors: ['Matthew McConaughey', 'Anne Hathaway', 'Jessica Chastain'], durationMinutes: 169,
    description: 'Explorers travel through a wormhole in search of a new home for humanity.',
  },
  {
    title: 'Toy Story', releaseYear: 1995, genres: ['animation', 'comedy', 'family'], director: 'John Lasseter',
    actors: ['Tom Hanks', 'Tim Allen'], durationMinutes: 81,
    description: 'A cowboy doll feels threatened when a new space ranger toy arrives in the bedroom.',
  },
  {
    title: 'Get Out', releaseYear: 2017, genres: ['horror', 'mystery', 'thriller'], director: 'Jordan Peele',
    actors: ['Daniel Kaluuya', 'Allison Williams'], durationMinutes: 104,
    description: "A young man uncovers a disturbing secret when he visits his girlfriend's family.",
  },
  {
    title: 'The Good, the Bad and the Ugly', releaseYear: 1966, genres: ['western'], director: 'Sergio Leone',
    actors: ['Clint Eastwood', 'Eli Wallach', 'Lee Van Cleef'], durationMinutes: 178,
    description: 'Three gunslingers compete to find a fortune in buried Confederate gold.',
  },
  {
    title: 'Mad Max: Fury Road', releaseYear: 2015, genres: ['action', 'adventure', 'sci-fi'], director: 'George Miller',
    actors: ['Tom Hardy', 'Charlize Theron'], durationMinutes: 120,
    description: 'In a post-apocalyptic wasteland, a woman rebels against a tyrant with the help of a drifter.',
  },
  {
    title: 'Paddington 2', releaseYear: 2017, genres: ['adventure', 'comedy', 'family'], director: 'Paul King',
    actors: ['Ben Whishaw', 'Hugh Grant'], durationMinutes: 103,
    description: 'Paddington is framed for the theft of a pop-up book and must clear his name.',
  },
];

// [movie title, username, rating, text]
const REVIEWS: [string, string, number, string][] = [
  ['The Shawshank Redemption', 'alice', 10, 'A masterpiece about hope. The ending gets me every time.'],
  ['The Shawshank Redemption', 'bob', 9, 'Morgan Freeman narration alone is worth it.'],
  ['The Shawshank Redemption', 'carol', 10, 'Perfect pacing and unforgettable characters.'],
  ['The Godfather', 'alice', 9, 'Slow burn, but every scene matters.'],
  ['The Godfather', 'dave', 10, 'The gold standard of crime films.'],
  ['The Dark Knight', 'bob', 10, "Heath Ledger's Joker is iconic."],
  ['The Dark Knight', 'carol', 8, 'Great action, a bit long in the last act.'],
  ['The Dark Knight', 'dave', 9, 'Best superhero movie ever made.'],
  ['Inception', 'alice', 8, 'Clever and stylish, needs a second watch.'],
  ['Inception', 'bob', 9, 'The hallway fight scene is incredible.'],
  ['Spirited Away', 'carol', 10, 'Beautiful, strange and full of heart.'],
  ['Spirited Away', 'dave', 9, 'Gorgeous animation and a wonderful story.'],
  ['Pulp Fiction', 'bob', 8, 'Sharp dialogue, fun non-linear structure.'],
  ['Pulp Fiction', 'carol', 6, 'Stylish, but not really my kind of movie.'],
  ['Interstellar', 'alice', 9, 'Huge ideas and an emotional core. That soundtrack!'],
  ['Interstellar', 'dave', 7, 'Visually stunning, the science talk drags a little.'],
  ['Toy Story', 'alice', 9, 'Still holds up decades later.'],
  ['Toy Story', 'carol', 8, 'Funny for kids and adults alike.'],
  ['Get Out', 'bob', 9, 'Tense, smart and darkly funny.'],
  ['Get Out', 'dave', 8, 'A horror movie with something to say.'],
  ['The Good, the Bad and the Ugly', 'dave', 9, 'The final standoff is legendary.'],
  ['Mad Max: Fury Road', 'alice', 9, 'Two hours of pure adrenaline.'],
  ['Mad Max: Fury Road', 'bob', 7, 'Amazing stunts, thin plot.'],
  ['Mad Max: Fury Road', 'carol', 8, 'Furiosa steals the show.'],
  // Paddington 2 is left without reviews so the zero-review case is visible.
];

async function seedUsers(): Promise<Map<string, { id: string; role: Role }>> {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const byName = new Map<string, { id: string; role: Role }>();
  for (const { username, email, role } of USERS) {
    const user =
      (await User.findOne({ email })) ?? (await User.create({ username, email, passwordHash, role }));
    byName.set(username, { id: String(user._id), role: user.role });
  }
  return byName;
}

async function seedMovies(adminId: string): Promise<Map<string, string>> {
  const byTitle = new Map<string, string>();
  for (const input of MOVIES) {
    const existing = await Movie.findOne({ title: input.title, releaseYear: input.releaseYear });
    const id = existing
      ? String(existing._id)
      : (await movieService.create(input, (await User.findById(adminId))!._id)).id;
    byTitle.set(input.title, id);
  }
  return byTitle;
}

async function seedReviews(users: Map<string, { id: string; role: Role }>, movies: Map<string, string>) {
  let created = 0;
  for (const [title, username, rating, text] of REVIEWS) {
    const actor = users.get(username)!;
    const movieId = movies.get(title)!;
    if (await Review.exists({ movie: movieId, user: actor.id })) continue;
    await reviewService.create(movieId, actor, { rating, text });
    created += 1;
  }
  return created;
}

void run(async () => {
  await seedGenres();
  const users = await seedUsers();
  const movies = await seedMovies(users.get('demo_admin')!.id);
  const reviews = await seedReviews(users, movies);
  return [
    `Demo data ready: ${users.size} users, ${movies.size} movies, ${reviews} new review(s).`,
    `Log in as admin@demo.local (admin) or alice@demo.local (user), password ${DEMO_PASSWORD}.`,
  ].join('\n');
});
