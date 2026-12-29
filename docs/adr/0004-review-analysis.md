# ADR-0004: Analyze reviews in the background and store results separately

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

Each review must be analyzed when it is created or edited, by one of three interchangeable versions (see [ANALYSIS_PLAN.md](../ANALYSIS_PLAN.md)). Two of them will call a local model, which can be slow, unavailable, or return an invalid answer. The review must be saved in all of these cases.

## Decision

1. **Background.** Saving a review stores a `pending` analysis and responds. The analysis then runs in the same process, one review at a time, because a local model on a small machine can't serve several calls at once.
2. **Separate collection.** Results live in `reviewanalyses`, one document per review, with the review's `_id` as its `_id`. Only `AnalysisService` writes it, as in ADR-0001. The author's own words and `updatedAt` on the review stay untouched.
3. **Status.** `pending` → `done` or `failed`. A failed analysis stores the error for us; the API shows only the status. We don't fall back to another version, because that would mix versions in the results.
4. **No stale results.** Each save gives the analysis a new `jobId`, and the job reads the review only after that. A result is written only if its `jobId` is still current, so an edit or delete during the analysis can't leave an outdated result.
5. **Same check for every version.** Each result must pass the Zod schema, and each quote must appear in the review.
6. **Summary on read.** The movie's aspect summary is aggregated from `done` analyses when requested, one query per page of movies.

## Alternatives considered

- **Analyze before responding.** Simpler, but every save would wait for the model.
- **Fields on the review document.** One less query, but it mixes user content with derived data.
- **External job queue.** Survives restarts, but adds a server to run for a small project.

## Consequences

- A client that just posted a review sees `pending` and has to read it again for the result.
- Jobs waiting in memory are lost on restart and stay `pending`. A retry script is planned after version C.
- Reviews saved before this feature have no analysis (`analysis: null`) until they are edited or that script runs.
