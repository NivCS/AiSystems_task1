import { seedAdmin } from '../src/services/seed.service';
import { run } from './run';

void run(async () => {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD are required');
  return `Admin ${await seedAdmin(ADMIN_EMAIL, ADMIN_PASSWORD)}`;
});
