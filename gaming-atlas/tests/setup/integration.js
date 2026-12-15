import { afterAll } from 'vitest';
import nextEnv from '@next/env';
import { closePool } from '@/lib/db';

// Load .env the same way Next does, then point the app's pool at the TEST database.
// This guard makes it impossible for the test suite to touch development data.
nextEnv.loadEnvConfig(process.cwd());

if (!process.env.TEST_DATABASE_URL) {
  throw new Error('TEST_DATABASE_URL is not set. Copy .env.example to .env first.');
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

afterAll(async () => {
  await closePool();
});
