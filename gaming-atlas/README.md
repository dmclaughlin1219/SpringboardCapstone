# Gaming Atlas

I built Gaming Atlas as a place to chart the games I have played. You rate a game from 1 to 5, write a review if you want, and keep three lists: **Played**, **Playing**, and **Want to Play**. Community reviews can be sorted so that reviews from people on your own platforms come first.

The live site is [https://gaming-atlas.onrender.com/](https://gaming-atlas.onrender.com/). The code for this hand-in is on the `dev` branch. The pull request into `main` is left open on purpose.

## Screenshots

The home page, with the catalog size, a search box, and the highest-rated games.

![Gaming Atlas home page, showing the highest-rated games](docs/screenshots/home.png)

Browse keeps the search in the URL, so a results page can be shared.

![Browse results for a search for Zelda, with platform and genre filters](docs/screenshots/browse.png)

A game page shows the cover, the platforms it shipped on, the member rating, and the reviews.

![The Hades game page, with a 4.8 member rating and the rating histogram](docs/screenshots/game.png)

## Features

- Search and browse about 1,500 games, filter by platform and genre, and sort by match, rating, title, or release date.
- Open a game for its description, developer, publisher, release date, platforms, genres, average rating, and star histogram.
- Create an account, log in with email, and log out. The email is never shown publicly.
- Add a game to Played, Playing, or Want to Play, and move it between those lists. A game sits on only one list at a time.
- Rate a game from 1 to 5 and optionally write a review. The platform on a review has to be one the game was released on. Reviewing a game that is on none of your lists adds it to Played.
- Sort a game's reviews by newest, highest, lowest, or the platforms you play on.
- View a public profile organized around that member's library and reviews.
- Browse the member directory once you are logged in, sorted by username, review count, or newest.
- Set a bio, pick an avatar icon, and choose the platforms you play on.
- Editors (shown on the site as Wayfinders) and admins can write the Wayfinder's Log, the site's own editorial review. Only an admin can remove one, and an admin can delete any member review.

## Tech stack

- **Next.js 16 (Pages Router)** for pages and the REST API
- **React 19**
- **PostgreSQL 16** with hand-written, parameterized SQL through `pg` (no ORM)
- **zod** for request validation
- **CSS Modules** and CSS custom properties (no CSS framework, no component library)
- **Vitest**, React Testing Library, and node-mocks-http for tests
- **Docker Compose** for the local database
- **Render** for the hosted site and its Postgres database

## Technology decisions

I opted to use a PostgreSQL server instead of MongoDB because it matched the needs of the project better. Throughout the course both were taught, and I was told either was an option, so I chose the one that fit my project more. My mentor approved that choice.

Gaming Atlas's data is inherently relational. Users, games, reviews, genres, platforms, and lists are connected many-to-many. The "one review per user per game" and "valid platform per game" rules are enforced with constraints, and the average-rating stats are computed by SQL joins and a view.

Next.js API routes replace a separate Express server. The same app renders the pages and serves the JSON API, so I did not run a second Node process.

## Architecture

A page loads its data on the server. `getServerSideProps` checks the session when the page is private, then calls the query functions in `src/lib/queries/`. Those functions send parameterized SQL through the shared `pg` pool in `src/lib/db.js`.

The browser calls `/api/...` for anything the member does after the page is open: logging in, moving a game between lists, posting a review. Each route is wrapped by `apiHandler`, which checks the HTTP method, reads the JSON body, and turns a failure into the error shape in [docs/api.md](docs/api.md). Logged-in routes use `requireUser` or `requireRole`. zod checks the input before it reaches SQL.

```text
Browser
  ├─ page request → getServerSideProps → src/lib/queries → PostgreSQL
  └─ fetch /api  → apiHandler → auth + zod → src/lib/queries → PostgreSQL
```

Protected pages (`/library`, `/profile`, `/settings`, `/users`) redirect to `/login?next=<path>`. The API routes for those same actions return 401 instead of redirecting. The React side keeps the signed-in user in `AuthContext` and the signed-in member's lists in `LibraryContext`, so a list change shows up everywhere without waiting for a full reload.

## Local setup

You need [Node.js](https://nodejs.org/) 20.9 or newer and [Docker Desktop](https://www.docker.com/products/docker-desktop/).

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your environment file and fill in `JWT_SECRET` (at least 32 characters; the file explains how to generate one):

   ```bash
   cp .env.example .env
   ```

3. Start PostgreSQL. This creates two databases, `gaming_atlas` for development and `gaming_atlas_test` for the test suite:

   ```bash
   docker compose up -d
   ```

   The container listens on host port **5433** so it can't collide with a Postgres server already installed on your machine.

4. Create the tables in both databases:

   ```bash
   npm run db:migrate
   npm run db:migrate:test
   ```

5. Attach IGDB credentials, then import the games. IGDB signs in through Twitch. Add these to `.env` so `npm run db:import` can load the catalog the site's API serves (the same steps are under [Attaching IGDB credentials](#attaching-igdb-credentials)):

   - Turn on two-factor authentication for a Twitch account.
   - Register an application in the [Twitch Developer Console](https://dev.twitch.tv/console). Use any OAuth redirect URL, such as `http://localhost`, and choose the Confidential client type.
   - Copy the Client ID and a new Client Secret into `.env` as `TWITCH_CLIENT_ID` and `TWITCH_CLIENT_SECRET`.

   ```bash
   npm run db:import
   ```

6. Create the admin and editor accounts. Fill in the `ADMIN_*` and `EDITOR_*` values in `.env` first:

   ```bash
   npm run db:seed
   ```

7. Load mock users so a reviewer can see profiles, reviews, and lists. Run this after the game import (see [Mock users](#mock-users)):

   ```bash
   npm run db:seed:demo
   ```

8. Start the app:

   ```bash
   npm run dev
   ```

   Visit [http://localhost:3000/api/health](http://localhost:3000/api/health). It returns `{ "status": "ok" }` when the app can reach the database.

## Environment variables

| Variable                                                | Used by       | Purpose                                                                         |
| ------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------- |
| `DATABASE_URL`                                          | app, scripts  | Postgres connection string                                                      |
| `TEST_DATABASE_URL`                                     | tests         | Separate database the test suite resets                                         |
| `JWT_SECRET`                                            | app           | Signs session tokens. At least 32 characters                                    |
| `NODE_ENV`                                              | app           | `production` on Render. That turns on SSL to Postgres and the `Secure` cookie   |
| `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`              | import script | IGDB credentials. See [Attaching IGDB credentials](#attaching-igdb-credentials) |
| `ADMIN_*`, `EDITOR_*` (`USERNAME`, `EMAIL`, `PASSWORD`) | seed script   | The admin and editor accounts created by the seed script                        |

All secrets stay on the server. None are exposed to the browser. The Twitch keys and the staff-account values stay in the local `.env`. They are not set on the Render web service, because the running site does not call IGDB and does not create the staff accounts itself.

## Scripts

| Command                   | What it does                                                                                             |
| ------------------------- | -------------------------------------------------------------------------------------------------------- |
| `npm run dev`             | Start the development server                                                                             |
| `npm run build`           | Production build                                                                                         |
| `npm start`               | Serve the production build                                                                               |
| `npm run lint`            | ESLint                                                                                                   |
| `npm run format`          | Format the code with Prettier                                                                            |
| `npm test`                | Run all tests once                                                                                       |
| `npm run test:watch`      | Re-run tests as files change                                                                             |
| `npm run test:coverage`   | Run tests with a coverage report                                                                         |
| `npm run db:migrate`      | Apply pending migrations to `DATABASE_URL`                                                               |
| `npm run db:migrate:test` | Apply pending migrations to `TEST_DATABASE_URL`                                                          |
| `npm run db:reset`        | Delete everything in the local dev database and rebuild it (refuses to run against a non-local database) |
| `npm run db:import`       | Import the 1,500 most-rated games from IGDB into `DATABASE_URL` (add `-- --limit=200` for fewer)         |
| `npm run db:seed`         | Create or update the admin and editor accounts from `.env` in `DATABASE_URL`                             |
| `npm run db:seed:demo`    | Load mock users, reviews, and lists for a reviewer (`-- --remove` deletes them)                          |

## Mock users

For a reviewer: after `npm run db:import`, run `npm run db:seed:demo`. A fresh install has games but no reviews, which makes ratings, sorting, and profiles hard to evaluate. That command loads a small, clearly labeled demo community from `db/seeds/demo.json`. It never runs automatically.

- **12 demo accounts**, each with a bio and the platforms they play on. Nobody can log in to them: their emails use the reserved `.invalid` domain, and the stored password value isn't a real hash, so no password matches it.
- **About 105 reviews** of well-known games: 47 with written text and the rest rating-only. Every platform on a review is one the game was actually released on. Review dates are spread over the past few months.
- **Playing and Want to Play entries** for each account. Reviewed games are already on Played, through the same database trigger that real reviews use.

Running the command again replaces the demo content rather than adding duplicates. `npm run db:seed:demo -- --remove` deletes every demo account and everything it posted, and touches nothing else. The seed needs imported games (`npm run db:import`) and skips any game that isn't in the database.

## Accounts and sessions

People sign up with a public username, an email, and a password, and log in with their email. The email is never shown to anyone else. Passwords are stored only as bcrypt hashes (cost 12).

Logging in sets an `atlas_session` cookie holding a signed token (a JWT signed with `JWT_SECRET`) that contains the user id and expires after 7 days. The cookie is:

- `HttpOnly`, so page scripts can't read it.
- `SameSite=Lax`, so other sites can't make requests to our API with it attached.
- `Secure` in production, so it is only sent over HTTPS.

On every request the server reloads the user from the database, so a deleted account or a role change takes effect immediately.

A wrong password and an unknown email get the same "Incorrect email or password" answer, and take about the same time, so the login form can't be used to find out who has an account. After 10 failed attempts from one IP address within 15 minutes, login returns `429` until the oldest attempt is 15 minutes old.

There are three roles. `user` is everyone who registers. `editor` (shown on the site as **Wayfinder**) can write the site's own editorial review for each game, the Wayfinder’s Log. `admin` can do that, remove a log, and delete any user review. `npm run db:seed` creates one admin and one editor from the `ADMIN_*` and `EDITOR_*` variables. Running it again updates those two accounts to match `.env`, so it is also how you change their passwords.

## Database

The schema lives in numbered SQL files in `db/migrations/` (`001_init.sql`, ...). `npm run db:migrate` applies any file that hasn't run yet and records it in a `schema_migrations` table. Each file runs in its own transaction, so a failing migration leaves the database unchanged. Running it again when nothing is pending does nothing.

`docs/gaming_atlas_schema.sql` is the same schema in one readable file, and `docs/gaming_atlas_erd.html` is the entity-relationship diagram drawn out. The relationships look like this:

```mermaid
erDiagram
  users ||--o{ reviews : writes
  users ||--o{ game_list_entries : lists
  users ||--o{ user_platforms : plays
  users ||--o{ editorial_reviews : authors
  games ||--o{ reviews : receives
  games ||--o| editorial_reviews : "Wayfinder's Log"
  games ||--o{ game_list_entries : "listed on"
  games ||--o{ game_genres : tagged
  games ||--o{ game_platforms : "released on"
  genres ||--o{ game_genres : labels
  platforms ||--o{ game_platforms : "ships on"
  platforms ||--o{ user_platforms : selected
  platforms ||--o{ reviews : "played on"
```

A member has at most one review per game, and that review's platform has to appear on `game_platforms` for the same game. A game is on at most one of a member's three lists. `game_stats` is a view: it averages the ratings, counts each star, and carries the editorial score. I did not store those numbers on the game row, so they cannot drift from the reviews.

Scripts read `.env`, but a variable set in the shell wins. That lets you migrate another database without editing `.env`:

```bash
DATABASE_URL="postgres://..." npm run db:migrate
```

## API

The short version: session routes under `/api/auth`, the catalog under `/api/games`, `/api/genres`, and `/api/platforms`, reviews under `/api/games/[slug]/reviews` and `/api/reviews/[id]`, the library under `/api/library`, public profiles under `/api/users`, and the signed-in member's own settings under `/api/me`. `GET /api/health` checks the database.

The full list of methods, bodies, and status codes is in [docs/api.md](docs/api.md).

## Testing

Tests live in `tests/`:

- `tests/unit` covers individual functions, such as the API error handler and the color-contrast check that keeps every text color at WCAG AA.
- `tests/components` renders UI components and pages with React Testing Library in a simulated browser (jsdom). These tests find elements the way a screen reader would, by role and accessible name, and use the keyboard and mouse as a person would: the rating control, form validation and error focus, the header's signed-in and signed-out states, and toast messages.
- `tests/integration` runs against `gaming_atlas_test`. Each test run rebuilds that database from the migrations, and every test starts with empty tables. These tests cover the database rules (one review per user per game, a review's platform must be one the game shipped on, auto-adding a reviewed game to Played, the stats view) and the IGDB import's database writes, and they call API route handlers and page data loaders (`getServerSideProps`) directly. Tests never call IGDB: the IGDB client is tested against a fake server. The test setup refuses to run unless `TEST_DATABASE_URL` points at a database on your own machine.

The database container must be running for integration tests (`docker compose up -d`).

## Game data

Game information and cover art are provided by [IGDB](https://www.igdb.com/).

`npm run db:import` copies games into our own database, and the running app only ever reads from there. It never calls IGDB, so pages stay fast and the credentials stay out of the app. The import takes the 1,500 most-rated main games, remakes, and remasters (no DLC, ports, or bundles) that have a cover and at least one platform, along with their genres, platforms, developer, publisher, release date, and summary. It takes a few seconds.

Running it again is safe. Games are matched on their IGDB id and updated in place, and nothing is deleted. Platforms are never removed from a game, because reviews refer to them. A game's URL slug is chosen when it is first imported and never changes afterwards. When two games share a title, the more popular one gets the plain slug (`god-of-war`) and the other gets its release year (`god-of-war-2005`).

IGDB has its own console families (PlayStation, Xbox, Nintendo, ...). The import adds PC (Windows, Mac, Linux, DOS) and Mobile (iOS, Android, Windows Phone) and puts everything else in Other.

### Attaching IGDB credentials

IGDB signs in through Twitch. These are the values `npm run db:import` reads from `.env`:

1. Turn on two-factor authentication for a Twitch account.
2. Register an application in the [Twitch Developer Console](https://dev.twitch.tv/console). Use any OAuth redirect URL, such as `http://localhost`, and choose the Confidential client type.
3. Copy the Client ID and a new Client Secret into `.env` as `TWITCH_CLIENT_ID` and `TWITCH_CLIENT_SECRET`.

The import script waits at least 250 ms between requests to stay under IGDB's limit of 4 requests per second, and backs off and retries if IGDB still answers "too many requests".

## Deployment

I host the site on Render as a web service and a PostgreSQL database in the same region. The service is connected to this repository's `dev` branch, because that is the branch that contains the app. Render's root directory is `gaming-atlas`.

| Setting        | Value                          |
| -------------- | ------------------------------ |
| Branch         | `dev`                          |
| Root directory | `gaming-atlas`                 |
| Node           | 20.9 or newer                  |
| Build          | `npm install && npm run build` |
| Start          | `npm start`                    |
| Health check   | `/api/health`                  |

Environment variables on the web service:

- `DATABASE_URL` is the database's **Internal** Database URL.
- `JWT_SECRET` is a long random string, at least 32 characters, different from the one in the local `.env`.
- `NODE_ENV` is `production`. That turns on SSL to Postgres and the `Secure` session cookie.

`TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, and the `ADMIN_*` / `EDITOR_*` values stay on my computer. The hosted app does not use them.

Render's free web service has no shell, so I load the hosted database from my own machine. I copy the **External** Database URL (it ends in `sslmode=require`) and, in PowerShell from the `gaming-atlas` folder, I point one terminal at it. `NODE_ENV=production` is required here too, or Render rejects the connection with "SSL/TLS required".

```powershell
$env:DATABASE_URL = 'postgres://...external...'
$env:NODE_ENV = 'production'
npm run db:migrate
npm run db:import
npm run db:seed
npm run db:seed:demo
Remove-Item Env:DATABASE_URL
Remove-Item Env:NODE_ENV
```

The first line of each command must print a `render.com` host. `localhost` means the command hit the Docker database instead. After a successful import, refreshing the site is enough. I only redeploy when the service's own environment variables change.

On bash the same idea is `DATABASE_URL="postgres://..." NODE_ENV=production npm run db:migrate`, and the same prefix on the other three commands.

### Rebuilding the hosted database

Render's free Postgres expires after a limited time (30 days on the current free plan), and the free web service goes to sleep when nobody is visiting. The first request after a sleep can take about a minute. I created the database close to submission so it would still be up while the project is graded. If it expires, this is how I rebuild it:

1. Create a new Render Postgres database in the same region as the web service.
2. Set the web service's `DATABASE_URL` to the new **Internal** Database URL and redeploy.
3. From `gaming-atlas` on my computer, run migrate, import, seed, and seed:demo against the new **External** URL, with `NODE_ENV=production`, as shown above.
4. Open `https://<service>.onrender.com/api/health` and confirm `{ "status": "ok" }`. Then register, find a game, add it to a list, review it, and open the profile.

`npm run db:reset` refuses to run against a remote database, so a rebuild is migrate plus import plus seed, not a reset.

## Known limitations

- The failed-login limit is stored in memory. A restart, or the free service waking from sleep, clears it.
- The mock accounts cannot log in. They exist so a reviewer can see reviews and profiles. Signing in means creating your own account, or using the admin and editor accounts from `.env`.
- The catalog is the 1,500-game import, not every game IGDB knows. New games appear only after I run the import again.
- A member can have one review per game, and a game can be on only one of that member's lists.
- The member directory is only available after you log in.
- Avatars are a fixed set of icons, or the member's initial. There is no photo upload.
- On the free Render plan the site sleeps when idle, and the database expires, so a grader who waits too long will need the rebuild steps above.

## Future work

If I kept going I would add votes on reviews, following other members, custom lists beyond the three I have, an activity feed, and play-time tracking. I would also look at importing a library from Steam, an admin screen for adding a game by hand, and a light/dark switch. The site already follows the operating system's color scheme, and I left a manual switch out of this version.
