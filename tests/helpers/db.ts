import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import * as analysisService from '../../src/services/analysis.service';

let mongo: MongoMemoryServer | undefined;

/** Starts an in-memory MongoDB and builds every registered model's indexes. Never touches Atlas. */
export async function connectTestDb(): Promise<void> {
  mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
  await mongoose.connect(mongo.getUri());
  await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));
}

/** Empties every collection but keeps indexes. Waits for background analyses first. */
export async function clearTestDb(): Promise<void> {
  await analysisService.idle();
  await Promise.all(Object.values(mongoose.models).map((model) => model.deleteMany({})));
}

export async function closeTestDb(): Promise<void> {
  await analysisService.idle();
  await mongoose.disconnect();
  await mongo?.stop();
  mongo = undefined;
}
