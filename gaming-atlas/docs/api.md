# Gaming Atlas API

This is the API the site actually serves. Every route lives under `/api`, returns JSON, and uses camelCase field names. The pages under the same paths (for example `/games/hades`) are the website. They are not these routes.

A logged-out call to a protected route returns **401**. The website itself redirects that visitor to `/login?next=<path>` instead.

## Errors

Failures use one shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human readable",
    "fields": { "rating": "Must be 1-5" }
  }
}
```

`fields` is only present for validation errors.

| Status | Code                                                           |
| ------ | -------------------------------------------------------------- |
| 400    | `VALIDATION_ERROR`                                             |
| 401    | `UNAUTHORIZED`                                                 |
| 403    | `FORBIDDEN`                                                    |
| 404    | `NOT_FOUND`                                                    |
| 405    | `METHOD_NOT_ALLOWED` (the response includes an `Allow` header) |
| 409    | `CONFLICT`                                                     |
| 413    | `PAYLOAD_TOO_LARGE` (body over 100 KB)                         |
| 429    | `RATE_LIMITED`                                                 |
| 500    | `INTERNAL_ERROR`                                               |
| 503    | `SERVICE_UNAVAILABLE`                                          |

Send JSON bodies with `Content-Type: application/json`. A body that is malformed, not an object, or sent as another type is a **400**, with the problem under `fields._`.

List routes take `?page=1&limit=24` (max 48) and return `{ "items", "page", "limit", "total" }`. `GET /api/library` is the exception: it returns the whole library as `{ "items", "total" }`.

Repeated filter params combine with OR. Different params combine with AND. `?platform=ps5&platform=switch&genre=rpg` means RPGs that are on PS5 or Switch.

## Session

| Method | Path                 | Who      | Success                                                                |
| ------ | -------------------- | -------- | ---------------------------------------------------------------------- |
| POST   | `/api/auth/register` | everyone | **201**, sets the session cookie, returns the new user                 |
| POST   | `/api/auth/login`    | everyone | **200**, sets the session cookie, returns the user                     |
| POST   | `/api/auth/logout`   | everyone | **200** and clears the cookie, even if the session was already expired |
| GET    | `/api/auth/me`       | everyone | **200** `{ "user": { ... } }`, or `{ "user": null }` when logged out   |

Register body: `{ "username", "email", "password" }`.

- `username`: 3–30 letters, numbers, or underscores. This is the public handle.
- `email`: a valid address, at most 255 characters. Used only to log in.
- `password`: 8–72 bytes.

A taken username or email (compared without case) is **409**. Login takes `{ "email", "password" }`. A wrong password and an unknown email both return the same **401**. After 10 failed attempts from one IP within 15 minutes, login returns **429**.

## Games

| Method | Path                | Who      | Success                                                                                                                                   |
| ------ | ------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/games`        | everyone | **200** paginated games with cover, platforms, genres, average rating, and review count                                                   |
| GET    | `/api/games/[slug]` | everyone | **200** details, stats, star histogram, and the Wayfinder's Log if one exists. A logged-in member also gets `myListStatus` and `myReview` |
| GET    | `/api/genres`       | everyone | **200** genres                                                                                                                            |
| GET    | `/api/platforms`    | everyone | **200** platforms, each with its family                                                                                                   |

`GET /api/games` accepts:

- `q` searches the title. The last word may be a prefix.
- `platform` and `genre` filter by slug. Repeat either param to allow several values.
- `sort` is `relevance`, `rating`, `title`, or `release_date`. `relevance` is the default when `q` is present. Without `q` it falls back to `rating`. `rating` puts unrated games last, then breaks ties by review count and title. `release_date` is newest first.

An unknown slug is **404**. A bad query param is **400**. A search with no matches is **200** and an empty list.

## Reviews

| Method | Path                        | Who                     | Success                                                                         |
| ------ | --------------------------- | ----------------------- | ------------------------------------------------------------------------------- |
| GET    | `/api/games/[slug]/reviews` | everyone                | **200** paginated reviews                                                       |
| POST   | `/api/games/[slug]/reviews` | logged in               | **201** the review, plus the library entry if the game was auto-added to Played |
| PUT    | `/api/reviews/[id]`         | the author              | **200** the replaced review                                                     |
| DELETE | `/api/reviews/[id]`         | the author, or an admin | **200**. The game stays on the member's list                                    |

Review body: `{ "rating": 1-5, "body": "text or null", "platformId": 4 or null }`. `body` is at most 5,000 characters. A blank body is stored as no text. `platformId` has to be a platform the game was released on.

`sort` is `newest`, `highest`, `lowest`, or `my_platforms`. `my_platforms` requires login (**401** otherwise) and lists reviews from the viewer's platforms first. With no platforms chosen, it behaves like `newest`. `platform` filters by slug.

A second review of the same game is **409**. Edit with PUT. A review of another member is **403** on PUT, and on DELETE unless the caller is an admin.

## Wayfinder's Log

The role in the API is still `editor`. On the site that role is shown as Wayfinder.

| Method | Path                          | Who             | Success                             |
| ------ | ----------------------------- | --------------- | ----------------------------------- |
| PUT    | `/api/games/[slug]/editorial` | editor or admin | **201** created, or **200** updated |
| DELETE | `/api/games/[slug]/editorial` | admin           | **200**                             |

The score is 1–5 in whole or half points (4 or 4.5, not 4.3), plus a headline and a body. Whoever saves it last becomes the author. Reading the log does not have its own route. It is included in `GET /api/games/[slug]`.

## Library

| Method | Path                    | Who       | Success                                                                                               |
| ------ | ----------------------- | --------- | ----------------------------------------------------------------------------------------------------- |
| GET    | `/api/library`          | logged in | **200** `{ "items", "total" }` for every entry. Optional `?list=played`, `playing`, or `want_to_play` |
| PUT    | `/api/library/[gameId]` | logged in | **201** added, or **200** moved. Body: `{ "list": "played" \| "playing" \| "want_to_play" }`          |
| DELETE | `/api/library/[gameId]` | logged in | **200**. An existing review is kept                                                                   |

A game is on at most one of a member's three lists. Putting it on a list again with the same status changes nothing.

## Profiles, members, and settings

| Method | Path                            | Who       | Success                                                                                  |
| ------ | ------------------------------- | --------- | ---------------------------------------------------------------------------------------- |
| GET    | `/api/users/[username]`         | everyone  | **200** public profile: bio, avatar, member since, counts per list, average rating given |
| GET    | `/api/users/[username]/library` | everyone  | **200** that member's public library. Optional `?list=`                                  |
| GET    | `/api/users/[username]/reviews` | everyone  | **200** that member's reviews, newest first                                              |
| GET    | `/api/users`                    | logged in | **200** every member. `sort` is `username` (default), `reviews`, or `newest`             |
| PATCH  | `/api/me`                       | logged in | **200** updates only the fields sent: `bio` and `avatarIcon`                             |
| PUT    | `/api/me/platforms`             | logged in | **200** replaces the set. Body: `{ "platformIds": [1, 4, 9] }`                           |

Usernames match without case. `avatarIcon` is one of `compass`, `map`, `spyglass`, `ships-wheel`, `crossbow`, `bow`, `sword`, `shield`, `anchor`, `lantern`, `key`, `potion`, or `null` for the member's initial. The API does not accept an image URL.

An unknown username or game is **404**.

## Health

`GET /api/health` returns **200** `{ "status": "ok" }` when the app can query Postgres. It returns **503** when the database cannot be reached. Render uses this path as the health check.
