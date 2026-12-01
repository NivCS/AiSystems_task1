import { rebuildAll } from '../src/services/rating.service';
import { run } from './run';

void run(async () => `Rebuilt ratings for ${await rebuildAll()} movie(s)`);
