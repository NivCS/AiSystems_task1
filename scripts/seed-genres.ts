import { seedGenres } from '../src/services/seed.service';
import { run } from './run';

void run(async () => {
  await seedGenres();
  return 'Genres seeded';
});
