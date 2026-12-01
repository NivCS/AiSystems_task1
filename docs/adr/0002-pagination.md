# ADR-0002: Offset pagination on growable list endpoints

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

This project is an API with no UI; its clients are Swagger, curl, tests, and scripts. That raises the question of whether list endpoints need pagination at all, since page buttons are a UI concern.

Three endpoints return collections that grow without limit:

- `GET /api/movies`: the whole catalog. Per ADR-0001, this is an aggregation with a `$lookup` into `movieratings` for each movie.
- `GET /api/movies/:movieId/reviews`: grows with every review.
- `GET /api/users` (admin): grows with every registration.

## Decision

Paginate those three endpoints with offset paging.

- Query: `page` (default 1, min 1) and `limit` (default 20, min 1, max 100). Out-of-range values return 400 `VALIDATION_ERROR`; they are not silently clamped.
- Response envelope:

  ```json
  { "data": [ ... ], "page": 1, "limit": 20, "total": 57 }
  ```

- `total` is the number of items matching the filters, across all pages. No `totalPages`: the client can derive it as `ceil(total / limit)`.
- Endpoints that return a single resource are not wrapped.

The reason is response size and database work, not presentation. An unbounded list is a liability whatever the client is. Changing a bare array into an envelope later would break every client, so the shape is fixed now.

## Alternatives considered

**No pagination.** Simplest to build and test. Rejected because responses and aggregation cost grow with the data, and adding pagination later would break the response shape.

**`limit`/`offset` without `total`.** Saves one count query per request. Rejected because a client can't tell how many items are left. The count is cheap: a `countDocuments`, or a `$facet` branch in the search aggregation.

**Cursor-based (`after=<id>`).** Stable when items are inserted while a client is paging, and faster on large offsets. Rejected because it's more complex to implement, test, and demo in Swagger, and its benefits only appear at a scale this project won't reach.

## Consequences

- Lookups whose results are naturally bounded aren't paginated and return a plain array (e.g. `GET /api/movies/by-title/:title`, an exact-title match).
- Every list response has the same envelope, so one shared helper and one Swagger schema cover all three endpoints.
- Search runs one `$facet` with two branches: `$skip`/`$limit` for the page and `$count` for the total.
- Offset paging can skip or repeat an item if data changes between page requests. That's acceptable here.
- Tests cover the defaults, the upper bound (`limit=101` → 400), `page=0` → 400, a page past the end returning an empty `data` with the correct `total`, and `total` staying the same across pages.
