# Gaming Atlas

A place to chart the games you've played. Rate games from 1 to 5, write reviews, and keep three lists: **Played**, **Playing**, and **Want to Play**. Community reviews can be sorted so that reviews from people on your own platforms come first.

> **Status:** under active development. The project foundation, database schema, IGDB game import, account API (register, log in, log out), games API (browse, search, filter, sort, game details), library, profile, and settings API, reviews API, editorial reviews API, and demo content are in place, along with the design system, site layout, log-in and sign-up pages, home page, browse and search page, game pages with ratings, reviews, and the Wayfinder’s Log editorial review, library, public profiles, members directory, and settings. Features are being added in stages; this README grows with them.

## Tech stack

- **Next.js 16 (Pages Router)** for pages and the REST API (API routes replace a separate Express server)
- **React 19**
- **PostgreSQL 16** with hand-written, parameterized SQL through `pg` (no ORM)
- **zod** for request validation
- **CSS Modules** and CSS custom properties (no CSS framework, no component library)
- **Vitest**, React Testing Library, and node-mocks-http for tests
- **Docker Compose** for the local database

I opted to use a PostgreSQL server instead of MongoDB because it matched the needs of the project better. Throughout the course both were taught, and I was told either was an option, so I chose the one that fit my project more.

## Local setup

You need [Node.js](https://nodejs.org/) 20.9 or newer and [Docker Desktop](https://www.docker.com/products/docker-desktop/).

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your environment file and fill in `JWT_SECRET` (the file explains how to generate one):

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
| `JWT_SECRET`                                            | app           | Signs session tokens; a long random string                                      |
| `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`              | import script | IGDB credentials. See [Attaching IGDB credentials](#attaching-igdb-credentials) |
| `ADMIN_*`, `EDITOR_*` (`USERNAME`, `EMAIL`, `PASSWORD`) | seed script   | The admin and editor accounts created by the seed script                        |

All secrets stay on the server. None are exposed to the browser.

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

`docs/gaming_atlas_schema.sql` is the same schema in one readable file, and `docs/gaming_atlas_erd.html` is the entity-relationship diagram.

Scripts read `.env`, but a variable set in the shell wins. That lets you migrate another database without editing `.env`:

```bash
DATABASE_URL="postgres://..." npm run db:migrate
```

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
