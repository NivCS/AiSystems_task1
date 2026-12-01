import type { RequestHandler } from 'express';
import mongoose from 'mongoose';

export const health: RequestHandler = (_req, res) => {
  const connected = mongoose.connection.readyState === mongoose.ConnectionStates.connected;
  res
    .status(connected ? 200 : 503)
    .json({ status: connected ? 'ok' : 'error', db: connected ? 'connected' : 'disconnected' });
};
