# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

Greenfield: the repo contains only the assignment brief (`info.txt`, in Hebrew, the source of truth for requirements) and a Node `.gitignore`. There is no `package.json`, source, or tests yet, so there are no build, lint, or test commands. When the project is scaffolded, add the real commands here (including how to run a single test) and replace the sections below with the architecture as built.

The development machine has Node v18.12.1; check dependency `engines` before choosing major versions.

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
