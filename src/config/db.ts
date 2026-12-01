import mongoose from 'mongoose';
import '../models';
import { getEnv } from './env';

/** Connects and waits for the indexes that the uniqueness rules depend on. */
export async function connectDb(): Promise<void> {
  const { MONGODB_URI, MONGODB_DB_NAME } = getEnv();
  await mongoose.connect(MONGODB_URI, { dbName: MONGODB_DB_NAME });
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}
