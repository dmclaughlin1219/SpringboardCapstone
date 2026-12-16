# Gaming Atlas – API Planning Outline

A rough draft of the pages, API routes, and expected responses for Gaming Atlas. These routes are NOT set in stone: add, remove, and alter them as the project comes along. Routes in square brackets like `[slug]` are URL parameters (Next.js Pages Router file names).

---

## What changed from the Good Games version

1. **Renamed** to Gaming Atlas.
2. **Pages and API are now separate.** In Next.js (Pages Router), pages live in `pages/` and data routes live under `pages/api/`. Your original plan mixed both under one name (e.g. `GET /login` page and `POST /login` result), so each route is now listed as a **page** or an **API** route. The behavior you described is unchanged.
3. **API routes never redirect.** They return JSON and a status code, and the front-end navigates. *Pages* do the redirecting (for example, a protected page sends a logged-out visitor to `/login?next=...`).
4. **Login errors:** "wrong password" and "user not found" now both return the same `401` with a generic message, so nobody can use the form to discover which emails/usernames exist. `400` is kept for malformed input, and `429` was added for too many attempts.
5. **Register** now also logs the user in (sets the session cookie) and returns `201`.
6. **IDs → slugs/usernames in URLs.** Game URLs use the slug (`/games/elden-ring`) and profiles use the username (`/u/david`). Library routes use the numeric `gameId`.
7. **Library add/move is `PUT`** (idempotent upsert) instead of `POST`; status codes are the same (201 added, 200 moved).
8. **Platform-aware review sorting** is now fully defined (`sort=my_platforms`).
9. **Reviewing auto-adds** the game to *Played* if it isn't on any of the user's lists (existing list status is never changed).
10. **New routes:** `GET /api/auth/me`, `PATCH /api/me`, `PUT /api/me/platforms`, editorial review routes, `GET /api/health`.
11. **Pagination** (`page`, `limit`) on list routes, plus one standard error shape.
12. **Page route names:** `/my_games` → `/library`, `/my_profile` → `/profile` (redirects to your `/u/[username]`).

---

## Conventions

* All API routes live under `/api` and return JSON.
* **JSON field names are camelCase** (`platformId`, `avgUserRating`); database columns stay snake_case. The query layer converts between them.
* **Standard error shape** for every failure:
  `{ "error": { "code": "VALIDATION_ERROR", "message": "Human readable", "fields": { "rating": "Must be 1-5" } } }` (`fields` only on validation errors)
* **Error codes**, one per status:

  | Status | Code |
  |---|---|
  | 400 | `VALIDATION_ERROR` |
  | 401 | `UNAUTHORIZED` |
  | 403 | `FORBIDDEN` |
  | 404 | `NOT_FOUND` |
  | 405 | `METHOD_NOT_ALLOWED` (response includes an `Allow` header listing the supported methods) |
  | 409 | `CONFLICT` |
  | 413 | `PAYLOAD_TOO_LARGE` (request body over 100 KB) |
  | 429 | `RATE_LIMITED` |
  | 500 | `INTERNAL_ERROR` (generic message; details are only logged on the server) |
  | 503 | `SERVICE_UNAVAILABLE` |

* **Request bodies** are JSON objects sent with `Content-Type: application/json`. A body that is malformed, not an object, or sent as another type gets **400** `VALIDATION_ERROR` with the problem under `fields._`.
* **Pagination:** list routes accept `?page=1&limit=24` (max 48) and return `{ "items": [...], "page": 1, "limit": 24, "total": 312 }`. Exception: `GET /api/library` (your own library) is returned in full; see that route.
* **Repeated filter params:** values of the same param are combined with OR, different params with AND. `?platform=ps5&platform=switch&genre=rpg` means "RPGs available on PS5 or Switch".
* Auth is a signed JWT in an httpOnly cookie. Data routes return **401** when not logged in; pages **redirect** to `/login?next=<path>`.
* Any route may respond with **500** IF a "general server error happened".

---

# Part 1: Pages (what the user sees)

| Page route | File | Who | Notes |
|---|---|---|---|
| `/` | `pages/index.js` | everyone | Landing page: featured/top-rated/recently reviewed games, search entry, Login/Register prompt. A logged-in user sees a "Continue playing" strip from their Playing list. |
| `/login` | `pages/login.js` | logged out | Redirects to `/library` if already logged in. Honors `?next=`. |
| `/register` | `pages/register.js` | logged out | Redirects to `/library` after success. |
| `/games` | `pages/games/index.js` | everyone | Search + filters + sort + pagination. Filters live in the URL query so searches are shareable. |
| `/games/[slug]` | `pages/games/[slug].js` | everyone | Game details, stats, editorial review, community reviews, list-status control, review form. `404` page if the slug doesn't exist. |
| `/library` | `pages/library.js` | **login required** | Played / Playing / Want to Play. Redirects to `/login?next=/library` when logged out. |
| `/profile` | `pages/profile.js` | **login required** | Redirects to `/u/[your username]`. Redirects to `/login` when logged out. |
| `/u/[username]` | `pages/u/[username].js` | everyone | Public profile organized around the game library, plus their reviews. `404` if not found. |
| `/users` | `pages/users/index.js` | **login required** | All users, sortable by review count. |
| `/settings` | `pages/settings.js` | **login required** | Bio, avatar icon, platforms I play on. |

---

# Part 2: API routes

## Login / Register / Session

**API Endpoint = POST => "/api/auth/register" => Result**

* Body: `{ "username", "email", "password" }`
  * `username`: 3-30 letters, numbers, or underscores (the public handle used in `/u/[username]` and on reviews)
  * `email`: a valid email address, at most 255 characters (used to log in; never shown publicly)
  * `password`: 8-72 bytes (bcrypt ignores anything past 72 bytes, so longer passwords are rejected rather than silently truncated)
* A successful response will respond with **201**, set the session cookie, and return the new user (the page then navigates to `/library`)
* An error response will respond with **400** and show Register errors (missing fields, invalid email, weak password, bad username format)
* A response may respond with **409** IF the username or email is already taken (both checks are case-insensitive)

**API Endpoint = POST => "/api/auth/login" => Result**

* Body: `{ "email", "password" }` (users log in with their email address)
* A successful response will respond with **200**, set the session cookie, and return the user (the page then navigates to the `next` path or `/library`)
* An error response will respond with **400** IF the input is malformed (missing fields)
* A response may respond with **401** IF the credentials are wrong (the message is deliberately generic and does not say whether the user exists)
* A response may respond with **429** IF there were too many failed login attempts from one IP (10 per 15 minutes)

**API Endpoint = POST => "/api/auth/logout" => Result**

* A successful response will always respond with **200** and clear the cookie, even if the session had already expired, so logging out can never fail (the page then navigates to the Landing Page)

**API Endpoint = GET => "/api/auth/me" => Result**

* A successful response will respond with **200** and `{ "user": { ... } }` for a logged-in user (id, username, role, avatar, and the platforms they play on)
* A logged-out visitor also gets **200**, with `{ "user": null }`. Being logged out is a normal state for this route, not an error (the front-end uses this to build its Auth context on page load)

---

## Game Routes

**API Endpoint = GET => "/api/games" => Result**

* A successful response will show a paginated list of games with cover, platforms, genres, average rating, and review count
* We can search by title with `?q=<title>` (ranked full-text search, plus prefix matching for partial words)
* We can filter with `?platform=<slug>` and `?genre=<slug>` (repeat the param to filter by several)
* We can sort with `?sort=<relevance | rating | title | release_date>`; the Browse page has a control to change it
  * `relevance`: best full-text match first. It is the default when `q` is present; without `q` it falls back to `rating`
  * `rating` (default without `q`): highest average user rating first; games with no ratings come last; ties go to the game with more reviews, then by title
  * `title`: A to Z
  * `release_date`: newest first; games with no release date come last
* A response may respond with **200** and an empty list IF no games match the search or filters
* A response may respond with **400** IF a query param is invalid

**API Endpoint = GET => "/api/games/[slug]" => Result**

* A successful response will return the game's details (title, description, developer, publisher, release date, platforms, genres, average rating, review count, star histogram, and the editorial review if any)
* A logged-in User will also get `myListStatus` (which list the game is on for them, if any) and `myReview` (their own review, if any)
* A response may respond with **404** IF the game is not found

**API Endpoint = GET => "/api/genres" and "/api/platforms" => Result**

* A successful response will return the available genres and platforms (with each platform's family) to populate the search filters

---

## Review Routes

**API Endpoint = GET => "/api/games/[slug]/reviews" => Result**

* A successful response will show paginated community reviews for a game (reviewer username/avatar, rating, text, platform played on, date)
* We can sort with `?sort=<newest | highest | lowest | my_platforms>`
* **`my_platforms`** (logged-in only; `401` otherwise) lists reviews from platforms the viewer plays on first, then everything else, newest first inside each group. The viewer's platforms come from Settings (`user_platforms`). If the viewer hasn't chosen any platforms, the result is the same as `newest`, and the page suggests setting platforms in Settings.
* We can filter by platform with `?platform=<slug>`
* A response may respond with **200** and an empty list IF the game has no reviews
* A response may respond with **404** IF the game is not found

**API Endpoint = POST => "/api/games/[slug]/reviews" => Result**

* Body: `{ "rating": 1-5, "body": "text or null", "platformId": 4 or null }`. `body` is at most 5,000 characters; a blank or whitespace-only `body` is saved as no text.
* A successful response will respond with **201** that you have SUCCESSFULLY posted a rating (1-5 stars), an optional written review, and an optional platform played on. The response includes the review **and** the user's list entry (if the game was not on any list, it was automatically added to *Played*; if it was already on a list, that list is unchanged)
* A response may respond with **401** IF a User is NOT Logged In (the front-end redirects to Login/Register)
* A response may respond with **400** IF a User input error occurred (rating outside 1-5, text too long, or a platform the game was not released on)
* A response may respond with **409** IF the User has already reviewed this game (use PUT to edit)
* A response may respond with **404** IF the game is not found

**API Endpoint = PUT => "/api/reviews/[id]" => Result**

* Replaces the whole review, with the same body as POST: `rating` is required; `body` and `platformId` may be `null`
* A successful response will respond with **200** that the review was updated
* A response may respond with **401** IF NOT Logged In
* A response may respond with **403** IF the review belongs to another User
* A response may respond with **400** IF a User input error occurred
* A response may respond with **404** IF the review is not found

**API Endpoint = DELETE => "/api/reviews/[id]" => Result**

* A successful response will respond with **200** that the review was deleted (the game stays on the user's list)
* A response may respond with **401** IF NOT Logged In
* A response may respond with **403** IF the review belongs to another User and the viewer is not an admin (admins can delete any review)
* A response may respond with **404** IF the review is not found

---

## Editorial Review Routes (site editors)

*On the site, the `editor` role is shown as **Wayfinder** and the editorial review as the **Wayfinder’s Log**. The role and route names stay `editor` / `editorial`.*

**API Endpoint = PUT => "/api/games/[slug]/editorial" => Result**

* A successful response will respond with **201** (created) or **200** (updated) with the Gaming Atlas editorial score (1-5 in whole or half points, e.g. 4 or 4.5, not 4.3), headline, and body
* Any editor or admin may update an existing editorial review; the author becomes whoever saved it last, so the byline always matches the text
* A response may respond with **401** IF NOT Logged In
* A response may respond with **403** IF the User's role is not `editor` or `admin`
* A response may respond with **400** IF a User input error occurred
* A response may respond with **404** IF the game is not found

**API Endpoint = DELETE => "/api/games/[slug]/editorial" => Result**

* A successful response will respond with **200** (admin only)
* A response may respond with **401** / **403** / **404** as above

*(Reading the editorial review needs no extra route: it is included in `GET /api/games/[slug]`.)*

---

## My Library Routes (Played / Playing / Want to Play)

**API Endpoint = GET => "/api/library" => Result**

* A successful response will return the User's full game library (each entry with the game's title, slug, cover, and the User's own rating if any)
* **Not paginated:** returns `{ "items": [...], "total": 87 }` with every entry, because the front-end keeps the whole library in memory to show each game's list status everywhere on the site
* We can filter by list with `?list=<played | playing | want_to_play>`
* A response may respond with **200** and an empty list IF the library is empty
* A response may respond with **401** IF NOT Logged In (the `/library` *page* redirects to `/login` instead)

**API Endpoint = PUT => "/api/library/[gameId]" => Result**

* The list name is sent in the request body: `{ "list": "played" | "playing" | "want_to_play" }`
* A successful response will respond with **201** that the game was added to a list
* A response may respond with **200** IF the game was already in the library and was moved to a different list
* A response may respond with **401** IF NOT Logged In
* A response may respond with **400** IF the list name is invalid
* A response may respond with **404** IF the game is not found

**API Endpoint = DELETE => "/api/library/[gameId]" => Result**

* A successful response will respond with **200** that the game was removed from the User's library (an existing review is kept)
* A response may respond with **401** IF NOT Logged In
* A response may respond with **404** IF the game is not in the User's library

---

## Profile / User Routes

**API Endpoint = GET => "/api/users/[username]" => Result**

* A successful response will show another User's public profile (bio, avatar, member since, counts per list, average rating given)
* A response may respond with **404** IF the User is not found

**API Endpoint = GET => "/api/users/[username]/library" => Result**

* A successful response will show that User's public game library (paginated); we can filter with `?list=<played | playing | want_to_play>`
* A response may respond with **404** IF the User is not found

**API Endpoint = GET => "/api/users/[username]/reviews" => Result**

* A successful response will show that User's reviews (newest first, paginated)
* A response may respond with **404** IF the User is not found

**API Endpoint = GET => "/api/users" => Result**

* A successful response will show all Users (paginated)
* We can sort with `?sort=<username | reviews | newest>`: `username` A to Z (default), `reviews` most reviews first, `newest` most recent members first
* A response may respond with **401** IF NOT Logged In (the `/users` *page* redirects to `/login`)

**API Endpoint = PATCH => "/api/me" => Result**

* A successful response will respond with **200** that the profile (bio, avatar icon) was updated
* `avatarIcon` is one of `compass`, `map`, `spyglass`, `ships-wheel`, `crossbow`, `bow`, `sword`, `shield`, `anchor`, `lantern`, `key`, `potion`, or `null` to show the member's initial. Members pick from that set; the API does not accept an image URL
* A response may respond with **401** IF NOT Logged In, or **400** IF a User input error occurred

**API Endpoint = PUT => "/api/me/platforms" => Result**

* Body: `{ "platformIds": [1, 4, 9] }` (replaces the whole set)
* A successful response will respond with **200** and the saved platforms
* A response may respond with **401** IF NOT Logged In, or **400** IF a platform id is invalid

---

## Utility

**API Endpoint = GET => "/api/health" => Result**

* Responds **200** `{ "status": "ok" }` and confirms the database connection works (used by Render's health check)
* Responds **503** `SERVICE_UNAVAILABLE` if the database can't be reached, so Render marks the service unhealthy

---

## Planned file layout (Pages Router)

```text
src/pages/
  _app.js  _document.js  404.js  index.js  login.js  register.js  library.js  profile.js  settings.js
  games/index.js            games/[slug].js
  u/[username].js           users/index.js
  api/
    health.js
    auth/register.js  auth/login.js  auth/logout.js  auth/me.js
    games/index.js
    games/[slug]/index.js  games/[slug]/reviews.js  games/[slug]/editorial.js
    genres.js  platforms.js
    reviews/[id].js
    library/index.js  library/[gameId].js
    users/index.js  users/[username]/index.js  users/[username]/library.js  users/[username]/reviews.js
    me/index.js  me/platforms.js
```

## General Notes

* Page routes redirect to Login when not logged in; data routes return 401
* Route names are only suggestions and can be renamed to fit the framework
* Likely later additions: review "helpful" votes/comments, following users, admin routes for adding games by hand, a "custom lists" feature
