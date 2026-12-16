import nextEnv from '@next/env';
import pg from 'pg';
import { isLocalDatabaseUrl } from '../../scripts/lib/databaseUrl.js';
import { recreatePublicSchema, runMigrations } from '../../scripts/lib/migrations.js';

// Runs once before the integration tests: rebuilds the test database from the migrations,
// so every run starts from exactly the schema the app will use in production.
export default async function setup() {
  nextEnv.loadEnvConfig(process.cwd());
  const url = process.env.TEST_DATABASE_URL;

  if (!url) {
    throw new Error('TEST_DATABASE_URL is not set. Copy .env.example to .env first.');
  }
  if (!isLocalDatabaseUrl(url)) {
    throw new Error('TEST_DATABASE_URL must point at a local database; tests delete its data.');
  }

  const pool = new pg.Pool({ connectionString: url });
  try {
    await recreatePublicSchema(pool);
    await runMigrations(pool, { log: () => {} });
  } finally {
    await pool.end();
  }
}
