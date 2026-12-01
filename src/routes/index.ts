import { Router } from 'express';
import { health } from '../controllers/health.controller';
import { authRouter } from './auth.routes';
import { genreRouter } from './genre.routes';
import { movieRouter } from './movie.routes';
import { reviewRouter } from './review.routes';
import { userRouter } from './user.routes';

export const apiRouter = Router();

/**
 * @openapi
 * /api/health:
 *   get:
 *     tags: [Health]
 *     summary: Service and database status
 *     responses:
 *       200:
 *         description: Connected
 *         content:
 *           application/json:
 *             example: { status: ok, db: connected }
 *       503: { description: Database disconnected }
 */
apiRouter.get('/health', health);

apiRouter.use('/auth', authRouter);
apiRouter.use('/users', userRouter);
apiRouter.use('/genres', genreRouter);
apiRouter.use('/movies', movieRouter);
apiRouter.use('/reviews', reviewRouter);
