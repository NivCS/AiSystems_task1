import express, { type Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import { openApiSpec } from './docs/swagger';
import { errorHandler, notFound } from './middleware/errorHandler';
import { apiRouter } from './routes';

/** Builds the app without listening or connecting, so tests can use it directly. */
export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/api-docs.json', (_req, res) => {
    res.json(openApiSpec);
  });
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.use('/api', apiRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
