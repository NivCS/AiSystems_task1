# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

In progress. Built so far: the Mongoose models in `src/models/` (`Genre`, `User`, `Movie`, `Review`, `MovieRating`) with unit and integration tests. Not built yet: Express app, routes, services, auth, Swagger. Requirements source of truth: `info.txt` (Hebrew); design: `docs/API_SPEC.md`.

The development machine runs Node v24. `engines` says `>=18.12`, so check that new dependencies support it.

## Commands

- `npm test`: all tests (Jest + ts-jest)
- `npm run test:unit` / `test:integration` / `test:api`: one layer (by folder under `tests/`)
- Single file: `npx jest tests/unit/models/movie.model.test.ts`; single test: add `-t "rejects duplicate genres"`
- `npm run typecheck`: `tsc --noEmit` over `src`, `tests`, `scripts`
- `npm run build`: compiles `src` only, to `dist/` (`tsconfig.build.json`)

## Code conventions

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

MongoDB Atlas, database `MoviewReviews`. The connection string lives only in `.env` (gitignored); `.env.example` shows the variables. Tests must use `mongodb-memory-server`, never the Atlas DB.

## Submission

Done in pairs, with one partner submitting a file containing the students' names and IDs, a link to the **public** GitHub repository, and a link to a video showing the tests running and the Swagger UI. Tests and Swagger therefore need to be easy to run and demonstrate, and since the repo is public, student ID numbers should stay out of it.
