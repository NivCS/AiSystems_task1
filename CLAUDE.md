# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

Every endpoint in `docs/API_SPEC.md` is implemented, with unit, integration and API tests, JWT auth, Swagger and seed scripts. Requirements source of truth: `info.txt` (Hebrew); design: `docs/API_SPEC.md`.

The development machine runs Node v24. `engines` says `>=18.12`, so check that new dependencies support it.

## Commands

- `npm test`: all tests (Jest + ts-jest)
- `npm run test:unit` / `test:integration` / `test:api`: one layer (by folder under `tests/`)
- Single file: `npx jest tests/unit/models/movie.model.test.ts`; single test: add `-t "rejects duplicate genres"`
- `npm run dev`: server with reload (needs `.env`); `npm run build && npm start`: compiled server
- `npm run seed:admin`, `npm run seed:genres`, `npm run seed:demo` (demo users/movies/reviews, password `Demo1234`), `npm run ratings:rebuild`: maintenance scripts; they write to the database in `.env` (Atlas)
- `npm run eval -- --version=A [--split=dev]`: scores a review analysis version on `evals/dataset.json`; no database. Tune on `dev` only, report `test`
- `npm run typecheck`: `tsc --noEmit` over `src`, `tests`, `scripts`, `evals`
- `npm run build`: compiles `src` only, to `dist/` (`tsconfig.build.json`)

## Code conventions

- Request flow: `routes` (with `@openapi` comments) → `authenticate` / `requireRole` → `validate(schemas)` → controller → service → model. Controllers read validated input with `valid<typeof someRequest>(res)` and the user with `currentUser(res)`; never read `req.body` or `req.query` directly.
- Services throw `AppError` subclasses. Uniqueness is left to the indexes; `errorHandler` maps duplicate keys to 409.
- Only `rating.service.ts` writes `movieratings`; call `recompute(movieId)` after any review write (ADR-0001).
- Only `analysis.service.ts` writes `reviewanalyses`; call `schedule(reviewId, movieId)` after a review save (ADR-0004). It runs in the background, so tests await `idle()` before checking results. Analyzer versions live in `src/analysis/`; see `docs/ANALYSIS_PLAN.md`.
- `tests/api/app.test.ts` lists every documented operation; update it when adding an endpoint.
- ts-jest runs with `isolatedModules` (no type checking), so run `npm run typecheck` as well as the tests. Jest uses one worker because parallel `mongod` instances starve small machines.
- `swagger-jsdoc` is pinned to 6.2.8: newer versions pull in a `lru-cache` that crashes on Node 18.12.

- Every model applies `toJSONPlugin` (`src/models/plugins/toJSON.ts`): `_id` becomes `id`, `__v` is dropped, and sensitive paths are hidden (`passwordHash`).
- Case-insensitive uniqueness uses an index with `CASE_INSENSITIVE` collation (`src/models/validators.ts`). Queries that should use those indexes (title lookup) must pass the same collation.
- `User.passwordHash` is `select: false`; auth code must request it with `.select('+passwordHash')`.
- Integration tests use `tests/helpers/db.ts` (`connectTestDb` / `clearTestDb` / `closeTestDb`), which starts `mongodb-memory-server` and syncs all model indexes. The first run downloads a MongoDB binary.

## What is being built

College assignment: a Movie Reviews REST API.

- **Movies**: add, edit, delete, search, and view details. Fields include (non-exhaustively) title, release year, genre, director, actors, and description. Movie details must show the number of reviews for that movie.
- **Reviews**: add, edit, delete, and view reviews of a movie, with a numeric rating and free text.
- **Ratings**: calculate and show each movie's average rating and review count.
- **Users**: JWT-based user management with a permissions system.

## Mandated by the brief

- Node.js, Express, TypeScript
- MongoDB through Mongoose
- Separation of responsibilities between components
- REST API documented with Swagger
- Unit, integration, **and** API tests, written following TDD (failing test before implementation)
- Orderly project structure, error handling, and data validation

## Open design decisions

The brief leaves many details open on purpose and expects reasoned choices; filling the gaps sensibly is part of the assignment. It names two examples: which operations require authentication, and whether the ID of the user who created a movie is stored with it. The proposed decisions (roles, permissions, data model, endpoints, error format, rating calculation) are in `docs/API_SPEC.md`; keep that file as the single record and update it before changing behavior. Significant architectural decisions also get an ADR in `docs/adr/`, numbered `NNNN-short-title.md` (e.g. `0001-movie-rating-stats-collection.md`).

## Database

MongoDB Atlas, database `MovieReviews`. The connection string lives only in `.env` (gitignored); `.env.example` shows the variables. Tests must use `mongodb-memory-server`, never the Atlas DB.

## Submission

Done in pairs, with one partner submitting a file containing the students' names and IDs, a link to the **public** GitHub repository, and a link to a video showing the tests running and the Swagger UI. Tests and Swagger therefore need to be easy to run and demonstrate, and since the repo is public, student ID numbers should stay out of it.
