import 'dotenv/config';
import { createApp } from './app';
import { connectDb } from './config/db';
import { getEnv } from './config/env';

async function main(): Promise<void> {
  const { PORT } = getEnv();
  await connectDb();
  createApp().listen(PORT, (err?: Error) => {
    if (err) throw err;
    console.log(`API: http://localhost:${PORT}/api  Swagger: http://localhost:${PORT}/api-docs`);
  });
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
