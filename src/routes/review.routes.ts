import { Router } from 'express';
import * as controller from '../controllers/review.controller';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { reviewIdRequest, updateReviewRequest } from '../validation/review.schemas';

export const reviewRouter = Router();

/**
 * @openapi
 * /api/reviews/{id}:
 *   get:
 *     tags: [Reviews]
 *     summary: One review
 *     parameters: [{ $ref: '#/components/parameters/id' }]
 *     responses:
 *       200:
 *         description: The review
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Review' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *   patch:
 *     tags: [Reviews]
 *     summary: Edit a review (its author or an admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/id' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ReviewUpdate' }
 *     responses:
 *       200:
 *         description: The updated review
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Review' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *   delete:
 *     tags: [Reviews]
 *     summary: Delete a review (its author or an admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/id' }]
 *     responses:
 *       204: { description: Deleted }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
reviewRouter.get('/:id', validate(reviewIdRequest), controller.getById);
reviewRouter.patch('/:id', authenticate, validate(updateReviewRequest), controller.update);
reviewRouter.delete('/:id', authenticate, validate(reviewIdRequest), controller.remove);
