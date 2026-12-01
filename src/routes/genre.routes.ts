import { Router } from 'express';
import * as controller from '../controllers/genre.controller';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { createGenreRequest, genreIdRequest, updateGenreRequest } from '../validation/genre.schemas';

export const genreRouter = Router();
const adminOnly = [authenticate, requireRole('admin')];

/**
 * @openapi
 * /api/genres:
 *   get:
 *     tags: [Genres]
 *     summary: All genres, sorted by name
 *     responses:
 *       200:
 *         description: Genres
 *         content:
 *           application/json:
 *             schema: { type: array, items: { $ref: '#/components/schemas/Genre' } }
 *   post:
 *     tags: [Genres]
 *     summary: Create a genre (admin)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/GenreInput' }
 *     responses:
 *       201:
 *         description: Created
 *         headers: { Location: { schema: { type: string } } }
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Genre' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       409: { $ref: '#/components/responses/Conflict' }
 */
genreRouter.get('/', controller.list);
genreRouter.post('/', adminOnly, validate(createGenreRequest), controller.create);

/**
 * @openapi
 * /api/genres/{id}:
 *   get:
 *     tags: [Genres]
 *     summary: One genre
 *     parameters: [{ $ref: '#/components/parameters/id' }]
 *     responses:
 *       200:
 *         description: The genre
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Genre' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *   patch:
 *     tags: [Genres]
 *     summary: Rename a genre (admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/id' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/GenreInput' }
 *     responses:
 *       200:
 *         description: The renamed genre
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Genre' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       409: { $ref: '#/components/responses/Conflict' }
 *   delete:
 *     tags: [Genres]
 *     summary: Delete an unused genre (admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/id' }]
 *     responses:
 *       204: { description: Deleted }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       409: { $ref: '#/components/responses/Conflict' }
 */
genreRouter.get('/:id', validate(genreIdRequest), controller.getById);
genreRouter.patch('/:id', adminOnly, validate(updateGenreRequest), controller.rename);
genreRouter.delete('/:id', adminOnly, validate(genreIdRequest), controller.remove);
