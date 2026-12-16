// Applies pending database migrations.
//   npm run db:migrate         -> the database in DATABASE_URL
//   npm run db:migrate:test    -> the database in TEST_DATABASE_URL
import { closePool, getPool } from '../src/lib/db.js';
import { describeDatabaseUrl } from './lib/databaseUrl.js';
import { loadEnv } from './lib/env.js';
import { runMigrations } from './lib/migrations.js';

loadEnv();

if (process.argv.includes('--test')) {
  if (!process.env.TEST_DATABASE_URL) {
    console.error('TEST_DATABASE_URL is not set. Copy .env.example to .env first.');
    process.exit(1);
  }
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}

console.log(`Migrating ${describeDatabaseUrl(process.env.DATABASE_URL)}`);

try {
  const applied = await runMigrations(getPool());
  console.log(
    applied.length > 0
      ? `Done: ${applied.length} migration(s) applied.`
      : 'Already up to date: no pending migrations.',
  );
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
