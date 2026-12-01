import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDb } from '../src/config/db';

/** Runs a maintenance task against the configured database, then disconnects. */
export async function run(task: () => Promise<string>): Promise<void> {
  try {
    await connectDb();
    console.log(await task());
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
