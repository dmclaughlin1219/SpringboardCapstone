import { Pool, types } from 'pg';

// Postgres BIGINT (type id 20) arrives as a string by default, because JavaScript numbers
// can't hold every 64-bit integer. Our ids and counts stay far below 2^53, so parsing them
// as numbers is safe and keeps API responses free of "42"-style string ids.
types.setTypeParser(20, (value) => parseInt(value, 10));

// Postgres DATE (type id 1082) would become a JavaScript Date at local midnight, which can
// show up as the previous day once converted to UTC for JSON. A release date is a calendar
// day, so it stays the plain "2020-09-17" string Postgres sends.
types.setTypeParser(1082, (value) => value);

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
  }

  const pool = new Pool({
    connectionString,
    // Render's managed Postgres expects SSL. Elsewhere the connection string decides:
    // the local Docker URL has no SSL, and a URL ending in ?sslmode=require (Render's
    // external URL, used when running scripts from a laptop) turns it on.
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined,
    max: 10,
  });

  // If the database drops an idle connection (a restart, maintenance), the pool emits
  // 'error'. Without a listener Node treats that as an uncaught exception and the whole
  // server exits. Logging it is enough: the pool opens a fresh connection on next use.
  pool.on('error', (err) => {
    console.error('Idle database connection closed unexpectedly:', err.message);
  });

  return pool;
}

// The pool is created on first use (not at import time) so that tests and scripts can set
// DATABASE_URL first. In development, Next re-runs modules on every edit; keeping the pool
// on globalThis stops each reload from opening a fresh set of connections.
export function getPool() {
  if (!globalThis.__gamingAtlasPool) {
    globalThis.__gamingAtlasPool = createPool();
  }
  return globalThis.__gamingAtlasPool;
}

// Every query in the app goes through here. `params` fills the $1, $2 ... placeholders,
// so user input is never concatenated into SQL text.
export function query(text, params = []) {
  return getPool().query(text, params);
}

export async function closePool() {
  if (globalThis.__gamingAtlasPool) {
    await globalThis.__gamingAtlasPool.end();
    globalThis.__gamingAtlasPool = undefined;
  }
}
