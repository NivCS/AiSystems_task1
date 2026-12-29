# Movie Reviews REST API: Specification

Status: draft v1. Source of requirements: `info.txt`. This document records the design decisions the brief leaves open; change it here first, then in code and Swagger.

## 1. Conventions

| Item | Decision |
|---|---|
| Base path | `/api` (e.g. `POST /api/movies`) |
| Format | JSON in and out (`Content-Type: application/json`) |
| Auth | `Authorization: Bearer <JWT>` |
| IDs | MongoDB ObjectId strings, exposed as `id` (not `_id`); `__v` and `passwordHash` are never returned |
| Timestamps | `createdAt`, `updatedAt` as ISO-8601 strings on every resource |
| Partial update | `PATCH` with only the fields being changed |
| Docs | Swagger UI at `GET /api-docs`, raw OpenAPI JSON at `GET /api-docs.json` |
| Health | `GET /api/health` returns `200 { "status": "ok", "db": "connected" }`, or `503 { "status": "error", "db": "disconnected" }` |

### Pagination

See [ADR-0002](adr/0002-pagination.md). The three endpoints whose results can grow are paginated: `GET /api/movies`, `GET /api/movies/:movieId/reviews`, and `GET /api/users`. They accept `page` (default 1, min 1, max 1,000,000) and `limit` (default 20, min 1, max 100). Out-of-range values return 400; they are not clamped. Responses use this envelope:

```json
{ "data": [ ... ], "page": 1, "limit": 20, "total": 57 }
```

`total` counts every match across all pages. A page past the end returns an empty `data` array with the correct `total`.

Bounded lookups aren't paginated and return a plain array: `GET /api/movies/by-title/:title` (exact-title matches are only ever a handful) and `GET /api/genres` (a small, admin-curated list).

### Errors

Every error uses one shape:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed", "details": [ { "field": "releaseYear", "message": "must be <= 2031" } ] } }
```

| HTTP | `code` | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Body, query, or path param fails validation (incl. malformed ObjectId) |
| 401 | `UNAUTHORIZED` | Missing, malformed, or expired token; wrong login credentials |
| 403 | `FORBIDDEN` | Authenticated but not allowed (e.g. a regular user writing a movie, or editing someone else's review) |
| 404 | `NOT_FOUND` | Resource does not exist |
| 409 | `CONFLICT` | Uniqueness violation (email taken, duplicate movie, second review by same user) |
| 500 | `INTERNAL_ERROR` | Anything unexpected; no stack trace in the response |

Unknown routes return 404 `NOT_FOUND`. Unknown body fields are rejected with 400 (strict validation) so typos don't silently do nothing.

## 2. Roles and permissions

Two roles: `user` (default on registration) and `admin`.

| Action | Anonymous | User | Admin |
|---|---|---|---|
| Register, log in | yes | yes | yes |
| List / search / view movies and genres, view reviews and ratings | yes | yes | yes |
| Create / edit / delete a movie | | | yes |
| Create / rename / delete a genre | | | yes |
| Create a review | | yes (one per movie) | yes (one per movie) |
| Edit a review | | only if author | only if author |
| Delete a review | | only if author | any (moderation) |
| View own profile | | yes | yes |
| List users, change role, delete user | | | yes |

Rationale: reading is public, like any review site. The movie catalog is curated, so only admins manage it; regular users contribute only reviews. Writing a review requires identity, so we can store its author and enforce one review per user per movie. An admin is a user with extra rights, so admins can also review. Admins moderate reviews by deleting them, but they can't edit them: a review must stay in its author's own words, so an admin can't put words in someone's mouth or change their rating. `createdBy` on a movie records which admin added it, for auditing; it doesn't grant any permissions.

**Admin bootstrap:** no endpoint can create the first admin. A seed script (`npm run seed:admin`) promotes or creates the user named by `ADMIN_EMAIL` / `ADMIN_PASSWORD` env vars. After that, admins promote others via the API. A fresh database also needs `npm run seed:genres` before any movie can be created.

## 3. Data model

### User (`users`)

| Field | Type | Rules |
|---|---|---|
| `username` | string | required, 3-30 chars, `[a-zA-Z0-9_]`, unique (case-insensitive) |
| `email` | string | required, valid email, stored lowercase, unique |
| `passwordHash` | string | bcrypt hash; the plain password must be 8-72 chars (and at most 72 UTF-8 bytes, bcrypt's limit) with at least one letter and one digit |
| `role` | `"user" \| "admin"` | default `"user"` |

### Movie (`movies`)

| Field | Type | Rules |
|---|---|---|
| `title` | string | required, trimmed, 1-200 chars |
| `releaseYear` | integer | required, 1888 to current year + 5 |
| `genres` | ObjectId[] → Genre | required, 1-10 items, no duplicates; sent as genre names, returned as `{ id, name }` |
| `director` | string | required, 1-100 chars |
| `actors` | string[] | optional, default `[]`, max 50 items, each 1-100 chars |
| `description` | string | optional, max 2000 chars |
| `durationMinutes` | integer | optional, 1-1000 |
| `createdBy` | ObjectId → User | the admin who added it; set from the token, never from the body |

The movie document doesn't store rating stats. Responses add `averageRating` and `reviewCount` from `movieratings` (see below).

Unique compound index on (`title` case-insensitive, `releaseYear`): adding the same movie twice returns 409. Text index on `title`, `director`, `actors`, `description` for search. Index on `genres` for the genre filter and the "is this genre in use" check.

### Genre (`genres`)

Genres are data managed by admins, not a hard-coded list. See [ADR-0003](adr/0003-genres-collection.md).

| Field | Type | Rules |
|---|---|---|
| `name` | string | required, trimmed, stored lowercase, 1-30 chars, `[a-z0-9 -]`, unique |

`npm run seed:genres` upserts the initial genres: `action, adventure, animation, comedy, crime, documentary, drama, family, fantasy, history, horror, music, mystery, romance, sci-fi, thriller, war, western`.

Movie bodies refer to genres by **name**. `MovieService` lowercases the names, removes duplicates, and resolves them to ids. An unknown name → 400 `VALIDATION_ERROR`, with `details` listing the unknown names.

### Review (`reviews`)

| Field | Type | Rules |
|---|---|---|
| `movie` | ObjectId → Movie | from the URL, required |
| `user` | ObjectId → User | from the token |
| `rating` | integer | required, 1-10 |
| `text` | string | required, trimmed, 1-2000 chars |

Unique compound index on (`movie`, `user`): one review per user per movie; a second `POST` returns 409 (edit the existing one instead).

### MovieRating (`movieratings`)

Derived rating stats, one document per movie. See [ADR-0001](adr/0001-movie-rating-stats-collection.md).

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | equals the movie's `_id` (a 1:1 key) |
| `averageRating` | number | average of the movie's review ratings; rounded to 1 decimal in responses |
| `reviewCount` | integer | ≥ 1 (a movie with no reviews has no document) |
| `updatedAt` | Date | time of the last recompute |

### ReviewAnalysis (`reviewanalyses`)

Automatic analysis of a review, one document per review. See [ADR-0004](adr/0004-review-analysis.md); label definitions are in [ANALYSIS_PLAN.md](ANALYSIS_PLAN.md).

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | equals the review's `_id` |
| `movie` | ObjectId → Movie | for the movie summary |
| `status` | `"pending" \| "done" \| "failed"` | |
| `version` | string | the `ANALYZER` that ran |
| `aspects` | object | `acting`, `plot`, `directing`, `cinematography`, `music`, each `{ sentiment, quote }`. `sentiment` is `positive`, `negative`, `mixed` or `not_mentioned`; `quote` is text from the review, or `null` when not mentioned |
| `spoiler` | object | `{ isSpoiler, reason }` |
| `mismatch` | boolean | the rating contradicts the text |
| `jobId`, `error` | | internal, never returned |

`aspects`, `spoiler` and `mismatch` exist only when `status` is `done`.

### Rating calculation

- `RatingService` is the only code that writes `movieratings`.
- After every review create, update, or delete, `RatingService.recompute(movieId)` aggregates the movie's reviews (`$match` movie → `$group` avg/count) and upserts the result. If the count is 0, it deletes the document.
- A missing document means no reviews: responses show `averageRating: null`, `reviewCount: 0`. Creating a movie doesn't create a stats document.
- Movie details read the movie and then its stats by `_id`. A list that filters or sorts by rating uses an aggregation that joins the stats (`$lookup` on `_id`, then `$ifNull` defaults).
- `npm run ratings:rebuild` regenerates the whole collection from `reviews`.

### Cascades

- Deleting a review deletes its analysis.
- Deleting a movie deletes all of its reviews, their analyses and its `movieratings` document.
- Deleting a user deletes their reviews with their analyses and recomputes the stats of each affected movie. Movies the user added stay; their `createdBy` then refers to a missing user and is returned as `null`.
- A genre can't be deleted while any movie references it (409). Re-tag those movies first.

## 4. Endpoints

`🔓` public, `🔑` any logged-in user, `👑` admin only (a regular user gets 403). "Author" means the user who wrote the review.

### 4.1 Auth

#### `POST /api/auth/register` 🔓

```json
{ "username": "noam", "email": "noam@example.com", "password": "secret123" }
```

`201` → `{ "user": { "id", "username", "email", "role", "createdAt", "updatedAt" }, "token": "<jwt>" }`
Errors: 400, 409 (email or username taken).

#### `POST /api/auth/login` 🔓

```json
{ "email": "noam@example.com", "password": "secret123" }
```

`200` → same shape as register. Errors: 400, 401 (same message for unknown email and wrong password).

JWT payload: `{ "sub": "<userId>", "role": "user" }`, signed HS256 with `JWT_SECRET`, expires after `JWT_EXPIRES_IN` (default `1h`). The auth middleware loads the user from the DB on each request, so a deleted user's token stops working and a role change takes effect immediately.

### 4.2 Users

| Method & path | Access | Body | Success |
|---|---|---|---|
| `GET /api/users/me` | 🔑 | | `200` user |
| `GET /api/users` | 👑 | | `200` paginated users (`?page&limit`) |
| `PATCH /api/users/:id/role` | 👑 | `{ "role": "admin" }` | `200` updated user |
| `DELETE /api/users/:id` | 👑 | | `204` |

An admin cannot demote or delete themselves (400), so the system always keeps at least one admin.

### 4.3 Movies

#### `GET /api/movies` 🔓: list and search

| Query param | Meaning |
|---|---|
| `q` | full-text search over title, director, actors, description |
| `title` | case-insensitive partial match on title |
| `genre` | movies having this genre, by name (case-insensitive); an unknown name gives an empty page |
| `director` | case-insensitive partial match |
| `actor` | case-insensitive partial match on any actor |
| `yearFrom`, `yearTo` | inclusive release-year range |
| `minRating` | `averageRating >= minRating` (1-10) |
| `sort` | `title`, `releaseYear`, `averageRating`, `reviewCount`, `createdAt`; prefix `-` for descending. Default `-createdAt` |
| `page`, `limit` | pagination |

All filters combine with AND. `200` → paginated movie summaries: every movie field (with `genres` as `{ id, name }` objects), plus `averageRating` and `reviewCount` joined from `movieratings` (`null` / `0` when the movie has no reviews).

#### `GET /api/movies/by-title/:title` 🔓: exact title lookup

Returns every movie whose title equals `:title`, ignoring case and surrounding whitespace. Several movies can share a title (remakes, same-name films from different years), so the result is always an array.

- Exact, not partial: `/by-title/dune` matches "Dune" (1984) and "Dune" (2021), but not "Dune: Part Two". For partial matching use `GET /api/movies?title=`.
- The client URL-encodes the title: `GET /api/movies/by-title/The%20Matrix`.
- `:title` must be 1-200 characters after trimming, else 400.

`200` → plain array (not paginated; exact matches are naturally few, see ADR-0002) of movie summaries in the same shape as list items, sorted by `releaseYear` descending:

```json
[
  { "id": "6660...", "title": "Dune", "releaseYear": 2021, "genres": [{ "id": "6650...", "name": "sci-fi" }], "director": "Denis Villeneuve", "averageRating": 8.1, "reviewCount": 12, "...": "..." },
  { "id": "6661...", "title": "Dune", "releaseYear": 1984, "genres": [{ "id": "6650...", "name": "sci-fi" }], "director": "David Lynch", "averageRating": null, "reviewCount": 0, "...": "..." }
]
```

No match → `200 []`, not 404: this is a collection query, and an empty result is a valid answer. Errors: 400.

#### `GET /api/movies/:id` 🔓: details

`200` →

```json
{
  "id": "665f...", "title": "Inception", "releaseYear": 2010,
  "genres": [{ "id": "6650...", "name": "sci-fi" }, { "id": "6651...", "name": "thriller" }],
  "director": "Christopher Nolan",
  "actors": ["Leonardo DiCaprio", "Elliot Page"], "description": "...", "durationMinutes": 148,
  "averageRating": 8.7, "reviewCount": 3,
  "aspectSummary": {
    "analyzedReviews": 3,
    "aspects": { "acting": { "positive": 2, "negative": 1, "mixed": 0 }, "plot": { "...": 0 }, "...": {} }
  },
  "createdBy": { "id": "665e...", "username": "noam" },
  "createdAt": "...", "updatedAt": "..."
}
```

`aspectSummary` counts the opinions in all analyzed reviews of the movie. All five aspects are always present, with zeros when nobody mentioned them. `analyzedReviews` can be lower than `reviewCount` while analyses are pending or failed. Movie lists return the same field.

Errors: 400 (bad id), 404.

#### `POST /api/movies` 👑

Body: the writable movie fields (`title`, `releaseYear`, `genres`, `director`, `actors?`, `description?`, `durationMinutes?`), with `genres` as an array of genre names:

```json
{ "title": "Inception", "releaseYear": 2010, "genres": ["sci-fi", "thriller"], "director": "Christopher Nolan" }
```

`averageRating`, `reviewCount`, `createdBy` in the body are rejected with 400. An unknown genre name → 400.
`201` → movie details (`averageRating: null`, `reviewCount: 0`), with a `Location: /api/movies/:id` header. Errors: 400, 401, 403, 409.

#### `PATCH /api/movies/:id` 👑

Body: any subset of the writable fields (at least one). A `genres` value replaces the whole list. `200` → updated details. Errors: 400, 401, 403, 404, 409.

#### `DELETE /api/movies/:id` 👑

`204`; the movie's reviews and its `movieratings` document are deleted. Errors: 401, 403, 404.

#### `GET /api/movies/:id/rating` 🔓

Reads the movie's `movieratings` document.
`200` → `{ "movieId": "665f...", "averageRating": 8.7, "reviewCount": 3 }`, or `{ "movieId": "...", "averageRating": null, "reviewCount": 0 }` when there are no reviews. Errors: 400, 404 (the movie doesn't exist).

### 4.4 Genres

| Method & path | Access | Body | Success | Errors |
|---|---|---|---|---|
| `GET /api/genres` | 🔓 | | `200` plain array of `{ id, name, createdAt, updatedAt }`, sorted by name | |
| `GET /api/genres/:id` | 🔓 | | `200` genre | 400, 404 |
| `POST /api/genres` | 👑 | `{ "name": "noir" }` | `201` genre, with a `Location` header | 400, 401, 403, 409 (name exists, any case) |
| `PATCH /api/genres/:id` | 👑 | `{ "name": "film noir" }` | `200` genre; movies show the new name immediately | 400, 401, 403, 404, 409 |
| `DELETE /api/genres/:id` | 👑 | | `204` | 401, 403, 404, 409 (used by N movies) |

`GET /api/genres` isn't paginated: the list is small and only admins add to it (ADR-0002). Delete is refused while any movie uses the genre, per ADR-0003.

### 4.5 Reviews

#### `GET /api/movies/:movieId/reviews` 🔓

Query: `page`, `limit`, `sort` (`createdAt` or `rating`, `-` prefix for descending; default `-createdAt`).
`200` → paginated reviews, each `{ "id", "movie": "<movieId>", "user": { "id", "username" }, "rating", "text", "analysis", "createdAt", "updatedAt" }`. Errors: 400, 404 (movie).

`analysis` is `{ "status", "version", "aspects"?, "spoiler"?, "mismatch"? }`, or `null` for a review saved before this feature existed. Every endpoint that returns a review includes it.

#### `POST /api/movies/:movieId/reviews` 🔑

```json
{ "rating": 9, "text": "Mind-bending and beautifully shot." }
```

Any logged-in user, admins included. `201` → review, with a `Location` header; the movie's rating is recomputed. The response has `analysis.status: "pending"`; read the review again for the result. A failed analysis never affects saving. Errors: 400, 401, 404 (movie), 409 (already reviewed).

#### `GET /api/reviews/:id` 🔓

`200` → review. Errors: 400, 404.

#### `PATCH /api/reviews/:id` 🔑 author only

Body: `rating` and/or `text`. `200` → updated review; rating recomputed and the review analyzed again. Errors: 400, 401, 403 (not the author, admins included), 404.

#### `DELETE /api/reviews/:id` 🔑 author or 👑

`204`; rating recomputed. Errors: 401, 403, 404.

## 5. Architecture

Layered, one direction of dependency: `routes → middleware → controllers → services → models`.

```
src/
  app.ts              # builds the Express app (no listen), used by tests
  server.ts           # connects to MongoDB and listens
  config/env.ts       # reads and validates env vars at startup
  routes/             # URL → middleware chain → controller; Swagger JSDoc lives here
                      #   movies: register /by-title/:title before /:id
  middleware/         # authenticate, requireRole, validate(schema), errorHandler, notFound
  controllers/        # HTTP only: read req, call a service, shape the response
  services/           # business rules: review authorship checks, cascades
                      #   rating.service.ts is the only writer of movieratings (ADR-0001)
                      #   genre.service.ts resolves genre names to ids and guards deletes (ADR-0003)
                      #   analysis.service.ts is the only writer of reviewanalyses (ADR-0004)
  analysis/           # review analyzers behind one interface, result schema, version registry
  models/             # Mongoose schemas and indexes: User, Movie, Genre, Review, MovieRating, ReviewAnalysis
  validation/         # request schemas (zod) per endpoint
  errors/AppError.ts  # typed errors (NotFoundError, ForbiddenError, ...) mapped by errorHandler
  docs/swagger.ts     # OpenAPI definition
scripts/
  seed-admin.ts       # npm run seed:admin
  seed-genres.ts      # npm run seed:genres (idempotent upsert)
  rebuild-ratings.ts  # npm run ratings:rebuild
tests/
  unit/               # services and middleware with models mocked
  integration/        # services + real Mongoose against an in-memory MongoDB
  api/                # supertest against app.ts + in-memory MongoDB
```

Services throw `AppError` subclasses; controllers never build error responses themselves. The single `errorHandler` also translates Mongoose `CastError` → 400, `ValidationError` → 400, and duplicate-key `11000` → 409.

Requests are checked in this order: authentication (401), role (403), validation (400), existence (404).

## 6. Configuration

| Variable | Required | Example / default |
|---|---|---|
| `MONGODB_URI` | yes | Atlas connection string (kept in `.env`, never committed) |
| `MONGODB_DB_NAME` | yes | `MovieReviews` |
| `JWT_SECRET` | yes | long random string |
| `JWT_EXPIRES_IN` | no | `1h` |
| `PORT` | no | `3000` |
| `ANALYZER` | no | `rules` (default), `basic` or `improved`: which review analysis version runs |
| `OLLAMA_URL` | no | `http://localhost:11434`: the Ollama server used by `basic` and `improved` |
| `OLLAMA_MODEL` | no | `llama3.2:3b` |
| `OLLAMA_TIMEOUT_MS` | no | `120000`: how long one model call may take |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | for seeding | |

The app refuses to start if a required variable is missing.

## 7. Testing

- TDD: each endpoint and rule above starts as a failing test.
- Tests never touch the Atlas database. Integration and API tests use `mongodb-memory-server`, a fresh DB per test file, collections cleared between tests.
- Unit: validation schemas, auth/role middleware, services (review authorship, rating math, cascades) with models mocked.
- Integration: services + models. Covers unique indexes; `movieratings` matching the reviews after each create, update, and delete; the document being removed when the last review goes; a missing document reading as `null` / `0`; and cascades removing reviews and stats.
- API: every endpoint's success path plus each listed error code, including every 401/403 case in the section 2 table (e.g. a regular user gets 403 on `POST`, `PATCH`, and `DELETE /api/movies`). Pagination tests: the default page size; `limit=101` and `page=0` return 400; a page past the end is empty with the correct `total`; `total` is the same on every page. Title lookup tests: case-insensitive exact match; no partial matches; several movies with the same title, newest first; `[]` when nothing matches; a URL-encoded title with spaces; 400 for a blank or over-long title. Genre tests: CRUD with admin vs user vs anonymous permissions; a duplicate name in any case → 409; deleting a genre in use → 409; a movie with an unknown genre name → 400; a rename shows up in movie responses; `?genre=` filtering, including an unknown name giving an empty page.
- Review analysis: tests and evals are described in [ANALYSIS_PLAN.md](ANALYSIS_PLAN.md).
- Commands: `npm test`, `npm run test:unit`, `npm run test:integration`, `npm run test:api`, `npm run test:coverage`.
