# ADR-0003: Genres are a managed collection, referenced by id

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

The first draft of the spec hard-coded 18 genres as an enum on `Movie.genres`. Adding, renaming, or removing a genre would then need a code change and a redeploy, even though admins already manage the rest of the catalog through the API.

## Decision

1. **A `genres` collection.** Each document has a `name`: trimmed, stored lowercase, 1-30 characters from `[a-z0-9 -]`, and unique. Admins create, rename, and delete genres through `/api/genres`; reading is public.
2. **Movies reference genres by id.** `Movie.genres` is `ObjectId[] → Genre`, with 1-10 items and no duplicates. A rename is one update, and every movie shows the new name immediately.
3. **Names in, objects out.**
   - Movie request bodies send genre **names** (`"genres": ["sci-fi", "thriller"]`). `MovieService` lowercases them, removes duplicates, and resolves them to ids. Any unknown name returns 400 `VALIDATION_ERROR`, listing the unknown names in `details`.
   - Movie responses return `"genres": [{ "id": "...", "name": "sci-fi" }]`.
   - The search filter `?genre=<name>` resolves the name first. An unknown name returns an empty page, not an error.
4. **A genre in use can't be deleted.** `DELETE /api/genres/:id` returns 409 while any movie references the genre, and the message says how many movies use it. Removing the genre from those movies automatically could leave a movie with zero genres, and it would silently change catalog data.
5. **Seeding.** `npm run seed:genres` upserts the initial 18 genres by name, so it's safe to run repeatedly. Tests insert the genres they need in setup.
6. `GET /api/genres` returns a plain array sorted by name, not paginated. The list is small and only admins add to it, per ADR-0002's rule that bounded lookups aren't paginated.

## Alternatives considered

**Hard-coded enum.** No extra collection or joins. Rejected because editing genres would need a deploy, and genres are catalog data that admins should manage.

**Collection used only for validation; movies store the names.** No join on read. Rejected because renaming a genre would have to rewrite every movie that uses it, and a failure halfway through would leave inconsistent names.

**Genre ids in request bodies.** The most canonical REST option, with no name resolution on write. Rejected because ids are awkward to use from Swagger, curl, or scripts. Names are unique, so they work as the public identifier in movie bodies.

## Consequences

- Every movie read adds one `$lookup` on `genres` (or a `populate` for details). This is cheap: the collection is tiny and lookups are by `_id`.
- Every movie write resolves names with one `find({ name: { $in } })`.
- Admins must re-tag movies before deleting a genre they use.
- A fresh database needs `seed:genres` (and `seed:admin`) before movies can be created.
