import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MIGRATIONS_DIR = fileURLToPath(new URL('../../db/migrations/', import.meta.url));

// Any fixed number works here; every runner just has to use the same one.
const MIGRATION_LOCK_ID = 4242001;

// Applies every .sql file in db/migrations that hasn't been applied yet, in filename order
// (so names are zero-padded: 001_, 002_, ...). Returns the filenames applied this run.
//
// Each file runs inside its own transaction together with the row that records it in
// schema_migrations. If any statement fails, the whole file rolls back and nothing is
// recorded, so a half-applied migration can't happen. `dir` exists so tests can point the
// runner at their own files.
export async function runMigrations(pool, { log = console.log, dir = MIGRATIONS_DIR } = {}) {
  const client = await pool.connect();
  try {
    // An advisory lock is a named lock Postgres holds for this connection. If two runners
    // start at the same time, the second waits here until the first one finishes.
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_ID]);

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename    TEXT        PRIMARY KEY,
        applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    const { rows } = await client.query('SELECT filename FROM schema_migrations');
    const alreadyApplied = new Set(rows.map((row) => row.filename));

    const files = (await readdir(dir)).filter((name) => name.endsWith('.sql')).sort();
    const appliedNow = [];

    for (const file of files) {
      if (alreadyApplied.has(file)) continue;

      const sql = await readFile(path.join(dir, file), 'utf8');
      try {
        await client.query('BEGIN');
        // A query with no parameters may contain many statements, so the whole file runs here.
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${file} failed and was rolled back: ${err.message}`, {
          cause: err,
        });
      }

      log(`  applied ${file}`);
      appliedNow.push(file);
    }

    return appliedNow;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_ID]).catch(() => {});
    client.release();
  }
}

// Deletes every table, view, type, and function by dropping the whole "public" schema,
// then recreates it empty. Only ever called after an isLocalDatabaseUrl check.
export async function recreatePublicSchema(pool) {
  await pool.query('DROP SCHEMA public CASCADE');
  await pool.query('CREATE SCHEMA public');
}
