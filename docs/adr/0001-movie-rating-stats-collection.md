# ADR-0001: Store movie rating stats in a separate `movieratings` collection

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Each movie must show its average rating and its number of reviews (`info.txt`). Both values come from the `reviews` collection, and search should be able to filter and sort by them (`minRating`, `sort=averageRating`).

Two kinds of data are involved, and different parts of the system write them:

- **Catalog data** (title, year, genres, director, ...): only admins write it, through `MovieService`.
- **Derived stats** (average, count): change whenever any user creates, edits, or deletes a review, through the review flow.

The brief requires separation of responsibilities between components.

## Decision

Keep the stats in their own collection, `movieratings`, with one document per movie:

```ts
{ _id: ObjectId /* = movie._id */, averageRating: number, reviewCount: number, updatedAt: Date }
```

Rules:

1. **Single writer.** Only `RatingService` writes `movieratings`. `MovieService` never touches it, and `RatingService` never touches `movies`.
2. **Recompute, don't increment.** After every review create, update, or delete, `RatingService.recompute(movieId)` runs an aggregation over `reviews` (`$match { movie }` → `$group { avg: $avg rating, count: $sum 1 }`) and upserts the result. If the count is 0, it deletes the stats document.
3. **Missing means empty.** If a movie has no stats document, it has no reviews: `averageRating: null`, `reviewCount: 0`. Creating a movie therefore doesn't create a stats document, and no multi-document transaction is needed.
4. **Cascades.** Deleting a movie deletes its reviews and its stats document. Deleting a user deletes their reviews, then recomputes each affected movie.
5. **Rebuildable.** The collection is a cache of `reviews`. `npm run ratings:rebuild` drops it and recomputes every movie that has reviews.
6. **API shape unchanged.** Movie responses still include `averageRating` (rounded to 1 decimal) and `reviewCount`. Clients don't see the split.

Using the movie's `_id` as the stats `_id` gives a unique 1:1 key for free and makes the `$lookup` a plain `_id` match.

## Alternatives considered

**A. Store the fields on the Movie document.** Reads are simplest, and the rating fields can be indexed for search. Rejected because one document would mix admin-owned catalog data with derived data written by the review flow. A movie save could overwrite stale stats, and every review would bump the movie's `updatedAt`.

**B. Compute on every read.** Always correct and needs no storage. Rejected because every movie list request would aggregate the whole `reviews` collection, and filtering or sorting by rating would mean grouping all reviews before paginating.

## Consequences

- **Good:** clear ownership per collection. A movie edit can't corrupt the stats. Movie `updatedAt` reflects only catalog changes. The stats can be rebuilt from the source of truth at any time.
- **Cost:** movie details need two lookups (the movie, then its stats by `_id`), or one aggregation.
- **Cost:** search becomes an aggregation pipeline:
  `$match` on movie filters (`$text` first when `q` is given) → `$lookup` `movieratings` on `_id` → `$addFields` with `$ifNull` defaults (`null` / `0`) → `$match` on `minRating` → `$sort` → `$facet` for the page and the total.
  Filtering and sorting by rating happen after the `$lookup`, so they can't use an index. That's acceptable at this project's scale. If it ever stopped being acceptable, the fix would be to copy the stats onto the movie document as a read-only projection.
- **Risk:** the stats can drift from `reviews` if a recompute fails after the review write succeeds. Because every recompute starts from scratch, the next review on that movie fixes it, and the rebuild script fixes everything. Tests assert that the stats match the reviews after each operation.
