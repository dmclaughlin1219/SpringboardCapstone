import { afterAll } from 'vitest';
import nextEnv from '@next/env';
import { closePool } from '@/lib/db';
import { isLocalDatabaseUrl } from '../../scripts/lib/databaseUrl.js';

// Load .env the same way Next does, then point the app's pool at the TEST database.
// These guards make it impossible for the test suite to touch development or hosted data.
nextEnv.loadEnvConfig(process.cwd());

if (!process.env.TEST_DATABASE_URL) {
  throw new Error('TEST_DATABASE_URL is not set. Copy .env.example to .env first.');
}
if (!isLocalDatabaseUrl(process.env.TEST_DATABASE_URL)) {
  throw new Error('TEST_DATABASE_URL must point at a local database; tests delete its data.');
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

afterAll(async () => {
  await closePool();
});
