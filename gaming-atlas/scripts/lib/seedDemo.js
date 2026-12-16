import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { getPool } from '../../src/lib/db.js';
import { usernameSchema } from '../../src/lib/validators/auth.js';

export const DEMO_DATA_FILE = new URL('../../db/seeds/demo.json', import.meta.url);

// Demo accounts are recognized by this email domain. ".invalid" is reserved and can never
// receive mail, so these addresses can't belong to a real person.
export const DEMO_EMAIL_DOMAIN = 'demo.gaming-atlas.invalid';

// Not a bcrypt hash, so no password can ever match it: demo accounts can't be logged into.
const NO_LOGIN_PASSWORD_HASH = '!demo-account-no-login';

const slug = z.string().regex(/^[a-z0-9-]+$/);
const demoDataSchema = z.object({
  users: z.array(
    z.object({ username: usernameSchema, bio: z.string().max(500), platforms: z.array(slug) }),
  ),
  reviews: z.array(
    z.object({
      user: z.string(),
      game: slug,
      rating: z.number().int().min(1).max(5),
      platform: slug.nullable(),
      body: z.string().min(1).max(5000),
    }),
  ),
  ratings: z.array(
    z.object({ user: z.string(), game: slug, rating: z.number().int().min(1).max(5) }),
  ),
  lists: z.array(
    z.object({
      user: z.string(),
      game: slug,
      status: z.enum(['played', 'playing', 'want_to_play']),
    }),
  ),
});

export async function loadDemoData(file = DEMO_DATA_FILE) {
  return demoDataSchema.parse(JSON.parse(await readFile(file, 'utf8')));
}

const DAY_MS = 24 * 60 * 60 * 1000;

// Spreads timestamps over the past few months so "recently reviewed" and "newest" sorts
// have something to show. Deterministic: the same data always gets the same offsets
// relative to the moment the seed runs.
function daysAgo(now, days, hour = 0) {
  return new Date(now - days * DAY_MS - hour * 60 * 60 * 1000);
}

// Deletes every demo account. Their reviews, list entries, and platforms go with them
// through ON DELETE CASCADE.
export async function removeDemoContent(client) {
  const { rowCount } = await client.query(`DELETE FROM users WHERE email LIKE '%@' || $1`, [
    DEMO_EMAIL_DOMAIN,
  ]);
  return rowCount;
}

// Replaces all demo content in one transaction: either the whole demo set is in place
// afterwards or nothing changed. Games come from the IGDB import, so entries naming a game
// that isn't in this database are skipped with a warning instead of failing the run.
export async function seedDemoContent(
  data,
  { log = console.log, warn = console.warn, now = Date.now() } = {},
) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await removeDemoContent(client);

    const gameSlugs = [
      ...new Set([...data.reviews, ...data.ratings, ...data.lists].map((e) => e.game)),
    ];
    const { rows: gameRows } = await client.query(
      'SELECT id, slug FROM games WHERE slug = ANY($1)',
      [gameSlugs],
    );
    const gameIds = new Map(gameRows.map((row) => [row.slug, row.id]));
    if (gameIds.size === 0) {
      throw new Error('None of the demo games are in this database. Run npm run db:import first.');
    }
    const { rows: platformRows } = await client.query('SELECT id, slug FROM platforms');
    const platformIds = new Map(platformRows.map((row) => [row.slug, row.id]));
    const { rows: pairs } = await client.query(
      'SELECT game_id, platform_id FROM game_platforms WHERE game_id = ANY($1)',
      [[...gameIds.values()]],
    );
    const releasedOn = new Set(pairs.map((row) => `${row.game_id}:${row.platform_id}`));

    const userIds = new Map();
    for (const [i, user] of data.users.entries()) {
      const { rows } = await client.query(
        `INSERT INTO users (username, email, password_hash, bio, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $5) RETURNING id`,
        [
          user.username,
          `${user.username}@${DEMO_EMAIL_DOMAIN}`,
          NO_LOGIN_PASSWORD_HASH,
          user.bio,
          daysAgo(now, 300 - i * 12),
        ],
      );
      userIds.set(user.username, rows[0].id);
      const ids = user.platforms.map((s) => platformIds.get(s)).filter(Boolean);
      await client.query(
        'INSERT INTO user_platforms (user_id, platform_id) SELECT $1, unnest($2::int[])',
        [rows[0].id, ids],
      );
    }

    const userId = (name) => {
      const id = userIds.get(name);
      if (!id) throw new Error(`Demo data refers to unknown demo user "${name}".`);
      return id;
    };
    const skipped = new Set();
    const gameId = (gameSlug) => {
      const id = gameIds.get(gameSlug);
      if (!id && !skipped.has(gameSlug)) {
        skipped.add(gameSlug);
        warn(`  skipping "${gameSlug}": not in this database`);
      }
      return id;
    };

    // Written reviews are the most recent; rating-only reviews are spread further back.
    const reviews = [
      ...data.reviews.map((r, i) => ({
        ...r,
        createdAt: daysAgo(now, 1 + Math.floor(i * 1.4), i % 9),
      })),
      ...data.ratings.map((r, i) => ({
        ...r,
        platform: null,
        body: null,
        createdAt: daysAgo(now, 4 + ((i * 7) % 110), i % 13),
      })),
    ];
    let reviewCount = 0;
    for (const review of reviews) {
      const game = gameId(review.game);
      if (!game) continue;
      let platform = review.platform ? platformIds.get(review.platform) : null;
      if (platform && !releasedOn.has(`${game}:${platform}`)) {
        warn(
          `  ${review.game} was not released on ${review.platform}; saving that review without a platform`,
        );
        platform = null;
      }
      // The insert fires reviews_autoadd_played, which puts the game on the user's Played list.
      await client.query(
        `INSERT INTO reviews (user_id, game_id, platform_id, rating, body, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $6)`,
        [userId(review.user), game, platform, review.rating, review.body, review.createdAt],
      );
      reviewCount += 1;
    }

    let listCount = 0;
    for (const entry of data.lists) {
      const game = gameId(entry.game);
      if (!game) continue;
      await client.query(
        `INSERT INTO game_list_entries (user_id, game_id, status) VALUES ($1, $2, $3)
         ON CONFLICT (user_id, game_id) DO UPDATE SET status = EXCLUDED.status`,
        [userId(entry.user), game, entry.status],
      );
      listCount += 1;
    }

    await client.query('COMMIT');
    const counts = { users: userIds.size, reviews: reviewCount, listEntries: listCount };
    log(
      `  ${counts.users} demo users, ${counts.reviews} reviews, ${counts.listEntries} extra list entries`,
    );
    return counts;
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505' && err.constraint === 'users_username_lower_idx') {
      throw new Error(`A real account already uses one of the demo usernames (${err.detail}).`, {
        cause: err,
      });
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function removeAllDemoContent() {
  const client = await getPool().connect();
  try {
    return await removeDemoContent(client);
  } finally {
    client.release();
  }
}
