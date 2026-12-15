# Gaming Atlas

A place to chart the games you've played. Rate games from 1 to 5, write reviews, and keep three lists: **Played**, **Playing**, and **Want to Play**. Community reviews can be sorted so that reviews from people on your own platforms come first.

> **Status:** under active development. The project foundation is in place: the Next.js app, the local database, the health check, design tokens, and the test setup. Features are being added in stages; this README grows with them.

## Tech stack

- **Next.js 16 (Pages Router)** for pages and the REST API (API routes replace a separate Express server)
- **React 19**
- **PostgreSQL 16** with hand-written, parameterized SQL through `pg` (no ORM)
- **zod** for request validation
- **CSS Modules** and CSS custom properties (no CSS framework, no component library)
- **Vitest**, React Testing Library, and node-mocks-http for tests
- **Docker Compose** for the local database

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

5. Start the app:

   ```bash
   npm run dev
   ```

   Visit [http://localhost:3000/api/health](http://localhost:3000/api/health). It returns `{ "status": "ok" }` when the app can reach the database.

## Environment variables

| Variable                                                | Used by       | Purpose                                                  |
| ------------------------------------------------------- | ------------- | -------------------------------------------------------- |
| `DATABASE_URL`                                          | app, scripts  | Postgres connection string                               |
| `TEST_DATABASE_URL`                                     | tests         | Separate database the test suite resets                  |
| `JWT_SECRET`                                            | app           | Signs session tokens; a long random string               |
| `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`              | import script | IGDB API credentials (IGDB authenticates through Twitch) |
| `ADMIN_*`, `EDITOR_*` (`USERNAME`, `EMAIL`, `PASSWORD`) | seed script   | The admin and editor accounts created by the seed script |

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
- `tests/integration` runs against `gaming_atlas_test`. Each test run rebuilds that database from the migrations, and every test starts with empty tables. These tests cover the database rules (one review per user per game, a review's platform must be one the game shipped on, auto-adding a reviewed game to Played, the stats view) and call API route handlers directly. The test setup refuses to run unless `TEST_DATABASE_URL` points at a database on your own machine.

The database container must be running for integration tests (`docker compose up -d`).

## Game data

Game information and cover art are provided by [IGDB](https://www.igdb.com/).
