// Wipes the LOCAL development database and rebuilds it from the migrations.
//   npm run db:reset
// Refuses to run in production or against any database that isn't on this computer.
import { closePool, getPool } from '../src/lib/db.js';
import { describeDatabaseUrl, isLocalDatabaseUrl } from './lib/databaseUrl.js';
import { loadEnv } from './lib/env.js';
import { recreatePublicSchema, runMigrations } from './lib/migrations.js';

loadEnv();

const url = process.env.DATABASE_URL;
if (process.env.NODE_ENV === 'production' || !isLocalDatabaseUrl(url)) {
  console.error(
    `Refusing to reset ${describeDatabaseUrl(url)}: db:reset only runs against a local database.`,
  );
  process.exit(1);
}

console.log(`Resetting ${describeDatabaseUrl(url)} (all data will be deleted)`);

try {
  const pool = getPool();
  await recreatePublicSchema(pool);
  const applied = await runMigrations(pool);
  console.log(`Done: schema rebuilt with ${applied.length} migration(s).`);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
