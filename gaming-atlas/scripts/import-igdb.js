// Imports well-known games from IGDB into the database in DATABASE_URL.
//   npm run db:import                  -> the 1,500 most-rated games
//   npm run db:import -- --limit=200   -> a smaller import
// Safe to run again: existing games are updated in place and nothing is deleted.
import { closePool, getPool } from '../src/lib/db.js';
import { describeDatabaseUrl } from './lib/databaseUrl.js';
import { loadEnv } from './lib/env.js';
import { createIgdbClient } from './lib/igdbClient.js';
import { saveGames } from './lib/igdbImport.js';
import { buildGamesQuery, toGameRecord } from './lib/igdbTransform.js';

const DEFAULT_LIMIT = 1500;
const MAX_LIMIT = 5000;
const PAGE_SIZE = 500; // the most IGDB returns per request

function parseLimit(argv) {
  const arg = argv.find((a) => a.startsWith('--limit='));
  if (!arg) return DEFAULT_LIMIT;
  const limit = Number(arg.slice('--limit='.length));
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new Error(`--limit must be a whole number from 1 to ${MAX_LIMIT}.`);
  }
  return limit;
}

loadEnv();

try {
  const limit = parseLimit(process.argv.slice(2));
  const igdb = createIgdbClient({
    clientId: process.env.TWITCH_CLIENT_ID,
    clientSecret: process.env.TWITCH_CLIENT_SECRET,
  });
  const pool = getPool();

  console.log(
    `Importing up to ${limit} games into ${describeDatabaseUrl(process.env.DATABASE_URL)}`,
  );
  const totals = { inserted: 0, updated: 0, unchanged: 0 };
  let fetched = 0;

  while (fetched < limit) {
    const pageSize = Math.min(PAGE_SIZE, limit - fetched);
    const games = await igdb.query('games', buildGamesQuery({ limit: pageSize, offset: fetched }));
    if (games.length === 0) break;

    const counts = await saveGames(pool, games.map(toGameRecord));
    for (const key of Object.keys(totals)) totals[key] += counts[key];
    fetched += games.length;
    console.log(
      `  ${fetched}/${limit} saved (${counts.inserted} new, ${counts.updated} updated, ` +
        `${counts.unchanged} unchanged)`,
    );
    if (games.length < pageSize) break; // IGDB has no more matching games
  }

  const { rows } = await pool.query(
    `SELECT (SELECT count(*) FROM games)::int     AS games,
            (SELECT count(*) FROM genres)::int    AS genres,
            (SELECT count(*) FROM platforms)::int AS platforms`,
  );
  console.log(
    `Done: ${totals.inserted} new, ${totals.updated} updated, ${totals.unchanged} unchanged. ` +
      `The database now has ${rows[0].games} games, ${rows[0].genres} genres, ` +
      `and ${rows[0].platforms} platforms.`,
  );
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
