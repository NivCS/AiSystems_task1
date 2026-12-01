import { Router } from 'express';
import * as controller from '../controllers/movie.controller';
import * as reviewController from '../controllers/review.controller';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  createMovieRequest,
  listMoviesRequest,
  movieByTitleRequest,
  movieIdRequest,
  updateMovieRequest,
} from '../validation/movie.schemas';
import { createReviewRequest, listReviewsRequest } from '../validation/review.schemas';

export const movieRouter = Router();
const adminOnly = [authenticate, requireRole('admin')];

/**
 * @openapi
 * /api/movies:
 *   get:
 *     tags: [Movies]
 *     summary: List and search movies (filters combine with AND)
 *     parameters:
 *       - { name: q, in: query, schema: { type: string }, description: "Full-text search over title, director, actors, description" }
 *       - { name: title, in: query, schema: { type: string }, description: Partial match }
 *       - { name: genre, in: query, schema: { type: string }, description: Genre name }
 *       - { name: director, in: query, schema: { type: string }, description: Partial match }
 *       - { name: actor, in: query, schema: { type: string }, description: Partial match }
 *       - { name: yearFrom, in: query, schema: { type: integer } }
 *       - { name: yearTo, in: query, schema: { type: integer } }
 *       - { name: minRating, in: query, schema: { type: number, minimum: 1, maximum: 10 } }
 *       - name: sort
 *         in: query
 *         schema:
 *           type: string
 *           default: -createdAt
 *           enum: [title, -title, releaseYear, -releaseYear, averageRating, -averageRating, reviewCount, -reviewCount, createdAt, -createdAt]
 *       - $ref: '#/components/parameters/page'
 *       - $ref: '#/components/parameters/limit'
 *     responses:
 *       200:
 *         description: A page of movies
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/Page'
 *                 - properties: { data: { type: array, items: { $ref: '#/components/schemas/Movie' } } }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *   post:
 *     tags: [Movies]
 *     summary: Add a movie (admin)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/MovieInput' }
 *     responses:
 *       201:
 *         description: Created
 *         headers: { Location: { schema: { type: string } } }
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Movie' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       409: { $ref: '#/components/responses/Conflict' }
 */
movieRouter.get('/', validate(listMoviesRequest), controller.search);
movieRouter.post('/', adminOnly, validate(createMovieRequest), controller.create);

/**
 * @openapi
 * /api/movies/by-title/{title}:
 *   get:
 *     tags: [Movies]
 *     summary: Exact title lookup, ignoring case
 *     parameters:
 *       - { name: title, in: path, required: true, schema: { type: string, minLength: 1, maxLength: 200 } }
 *     responses:
 *       200:
 *         description: Matching movies, newest release first (may be empty)
 *         content:
 *           application/json:
 *             schema: { type: array, items: { $ref: '#/components/schemas/Movie' } }
 *       400: { $ref: '#/components/responses/BadRequest' }
 */
// Must stay before /:id.
movieRouter.get('/by-title/:title', validate(movieByTitleRequest), controller.findByTitle);

/**
 * @openapi
 * /api/movies/{id}:
 *   get:
 *     tags: [Movies]
 *     summary: Movie details, with average rating and review count
 *     parameters: [{ $ref: '#/components/parameters/id' }]
 *     responses:
 *       200:
 *         description: The movie
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Movie' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *   patch:
 *     tags: [Movies]
 *     summary: Edit a movie (admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/id' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/MovieUpdate' }
 *     responses:
 *       200:
 *         description: The updated movie
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Movie' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       409: { $ref: '#/components/responses/Conflict' }
 *   delete:
 *     tags: [Movies]
 *     summary: Delete a movie and its reviews (admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/id' }]
 *     responses:
 *       204: { description: Deleted }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
movieRouter.get('/:id', validate(movieIdRequest), controller.getById);
movieRouter.patch('/:id', adminOnly, validate(updateMovieRequest), controller.update);
movieRouter.delete('/:id', adminOnly, validate(movieIdRequest), controller.remove);

/**
 * @openapi
 * /api/movies/{id}/rating:
 *   get:
 *     tags: [Movies]
 *     summary: Average rating and review count
 *     parameters: [{ $ref: '#/components/parameters/id' }]
 *     responses:
 *       200:
 *         description: The stats
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/MovieRating' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
movieRouter.get('/:id/rating', validate(movieIdRequest), controller.getRating);

/**
 * @openapi
 * /api/movies/{movieId}/reviews:
 *   get:
 *     tags: [Reviews]
 *     summary: Reviews of a movie
 *     parameters:
 *       - $ref: '#/components/parameters/movieId'
 *       - name: sort
 *         in: query
 *         schema: { type: string, default: -createdAt, enum: [createdAt, -createdAt, rating, -rating] }
 *       - $ref: '#/components/parameters/page'
 *       - $ref: '#/components/parameters/limit'
 *     responses:
 *       200:
 *         description: A page of reviews
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/Page'
 *                 - properties: { data: { type: array, items: { $ref: '#/components/schemas/Review' } } }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *   post:
 *     tags: [Reviews]
 *     summary: Review a movie (any logged-in user, once per movie)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/movieId' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ReviewInput' }
 *     responses:
 *       201:
 *         description: Created
 *         headers: { Location: { schema: { type: string } } }
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Review' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       409: { $ref: '#/components/responses/Conflict' }
 */
movieRouter.get('/:movieId/reviews', validate(listReviewsRequest), reviewController.listForMovie);
movieRouter.post('/:movieId/reviews', authenticate, validate(createReviewRequest), reviewController.create);
