import { query } from '@/lib/db';

// Empties every app table so each test starts from a blank database.
// RESTART IDENTITY resets id counters to 1; CASCADE follows foreign keys.
// The table names come from Postgres's own catalog (never from user input), which is why
// building this one statement from strings is safe.
export async function truncateAll() {
  const { rows } = await query(
    `SELECT tablename FROM pg_tables
     WHERE schemaname = 'public' AND tablename <> 'schema_migrations'`,
  );
  const tables = rows.map((row) => `"${row.tablename}"`).join(', ');
  await query(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
}
