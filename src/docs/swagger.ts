import path from 'node:path';
import swaggerJsdoc from 'swagger-jsdoc';
import { ANALYZER_NAMES } from '../analysis';
import { ASPECTS, OPINIONS, SENTIMENTS } from '../analysis/result';
import { ANALYSIS_STATUSES } from '../models';

const str = (example?: string, extra: object = {}) => ({ type: 'string', ...(example && { example }), ...extra });
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const object = (properties: object, required?: string[]) => ({
  type: 'object',
  properties,
  ...(required && { required }),
});
const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: ref('Error') } },
});

const id = str('665f1c2ab1e8a3d4c5f60718');
const timestamps = {
  createdAt: str(undefined, { format: 'date-time' }),
  updatedAt: str(undefined, { format: 'date-time' }),
};
const userRef = object({ id, username: str('noam') });
const rating = { type: 'integer', minimum: 1, maximum: 10, example: 9 };
const reviewText = str('Mind-bending and beautifully shot.', { minLength: 1, maxLength: 2000 });
const averageRating = { type: 'number', nullable: true, example: 8.7, description: 'null when there are no reviews' };
const reviewCount = { type: 'integer', example: 3 };

const perAspect = (schema: object) => object(Object.fromEntries(ASPECTS.map((aspect) => [aspect, schema])));

const movieFields = {
  title: str('Inception', { maxLength: 200 }),
  releaseYear: { type: 'integer', minimum: 1888, example: 2010 },
  director: str('Christopher Nolan', { maxLength: 100 }),
  actors: { type: 'array', maxItems: 50, items: str('Elliot Page') },
  description: str('A thief who steals secrets through dreams.', { maxLength: 2000 }),
  durationMinutes: { type: 'integer', minimum: 1, maximum: 1000, example: 148 },
};
const movieInput = {
  ...movieFields,
  genres: { type: 'array', minItems: 1, maxItems: 10, items: str(), example: ['sci-fi', 'thriller'] },
};

const definition = {
  openapi: '3.0.3',
  info: { title: 'Movie Reviews API', version: '1.0.0' },
  tags: ['Auth', 'Users', 'Movies', 'Genres', 'Reviews', 'Health'].map((name) => ({ name })),
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    parameters: {
      id: { name: 'id', in: 'path', required: true, schema: str() },
      movieId: { name: 'movieId', in: 'path', required: true, schema: str() },
      page: { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
      limit: { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
    },
    responses: {
      BadRequest: errorResponse('Validation failed'),
      Unauthorized: errorResponse('Missing or invalid credentials'),
      Forbidden: errorResponse('Not allowed'),
      NotFound: errorResponse('Not found'),
      Conflict: errorResponse('Conflicts with existing data'),
    },
    schemas: {
      Error: object({
        error: object({
          code: str('VALIDATION_ERROR'),
          message: str('Request validation failed'),
          details: { type: 'array', items: object({ field: str('title'), message: str('is required') }) },
        }),
      }),
      Page: object({
        data: { type: 'array', items: {} },
        page: { type: 'integer', example: 1 },
        limit: { type: 'integer', example: 20 },
        total: { type: 'integer', example: 57 },
      }),
      User: object({
        id,
        username: str('noam'),
        email: str('noam@example.com'),
        role: str('user', { enum: ['user', 'admin'] }),
        ...timestamps,
      }),
      RegisterInput: object(
        {
          username: str('noam', { minLength: 3, maxLength: 30, pattern: '^[a-zA-Z0-9_]+$' }),
          email: str('noam@example.com'),
          password: str('secret123', { minLength: 8, maxLength: 72, description: 'At least one letter and one digit' }),
        },
        ['username', 'email', 'password'],
      ),
      LoginInput: object({ email: str('noam@example.com'), password: str('secret123') }, ['email', 'password']),
      AuthResult: object({ user: ref('User'), token: str() }),
      RoleInput: object({ role: str('admin', { enum: ['user', 'admin'] }) }, ['role']),
      Genre: object({ id, name: str('sci-fi'), ...timestamps }),
      GenreInput: object({ name: str('noir', { minLength: 1, maxLength: 30 }) }, ['name']),
      Movie: object({
        id,
        ...movieFields,
        genres: { type: 'array', items: object({ id, name: str('sci-fi') }) },
        averageRating,
        reviewCount,
        aspectSummary: ref('AspectSummary'),
        createdBy: { ...userRef, nullable: true },
        ...timestamps,
      }),
      MovieInput: object(movieInput, ['title', 'releaseYear', 'genres', 'director']),
      MovieUpdate: { ...object(movieInput), minProperties: 1 },
      MovieRating: object({ movieId: id, averageRating, reviewCount }),
      Review: object({ id, movie: id, user: userRef, rating, text: reviewText, analysis: ref('ReviewAnalysis'), ...timestamps }),
      ReviewAnalysis: {
        ...object(
          {
            status: str('done', { enum: ANALYSIS_STATUSES }),
            version: str('rules', { enum: ANALYZER_NAMES }),
            aspects: perAspect(
              object({
                sentiment: str('positive', { enum: SENTIMENTS }),
                quote: str('beautifully shot', { nullable: true, description: 'null when not mentioned' }),
              }),
            ),
            spoiler: object({ isSpoiler: { type: 'boolean', example: false }, reason: str('No plot event is revealed.') }),
            mismatch: { type: 'boolean', example: false, description: 'The rating contradicts the text' },
          },
          ['status', 'version'],
        ),
        nullable: true,
        description:
          'Runs in the background after each save. The result fields appear when status is done. null for a review that was never analyzed.',
      },
      AspectSummary: object({
        analyzedReviews: { type: 'integer', example: 3 },
        aspects: perAspect(object(Object.fromEntries(OPINIONS.map((o) => [o, { type: 'integer', example: 1 }])))),
      }),
      ReviewInput: object({ rating, text: reviewText }, ['rating', 'text']),
      ReviewUpdate: { ...object({ rating, text: reviewText }), minProperties: 1 },
    },
  },
};

// Paths come from the @openapi comments in routes/ (.ts in dev and tests, .js in dist).
const routes = path.join(__dirname, '../routes/*.{ts,js}').replace(/\\/g, '/');

export const openApiSpec = swaggerJsdoc({ definition, apis: [routes], failOnErrors: true });
