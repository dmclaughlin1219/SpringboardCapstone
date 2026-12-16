import { getPool, query } from '@/lib/db';
import { conflict, validationError } from '@/lib/errors';

// The signed-in user as the app sees it: public profile fields plus the platforms they
// play on (used by the "my platforms first" review sort). Never includes the email or
// password hash.
//
// LEFT JOINs keep users who haven't picked any platforms; for them json_agg would build
// [null], so the FILTER drops the empty row and COALESCE turns "nothing" into [].
const SESSION_USER_SQL = `
  SELECT u.id, u.username, u.role, u.avatar_icon,
         COALESCE(
           json_agg(
             json_build_object('id', p.id, 'name', p.name, 'slug', p.slug, 'family', p.family)
             ORDER BY p.name
           ) FILTER (WHERE p.id IS NOT NULL),
           '[]'
         ) AS platforms
  FROM users u
  LEFT JOIN user_platforms up ON up.user_id = u.id
  LEFT JOIN platforms p ON p.id = up.platform_id
  WHERE u.id = $1
  GROUP BY u.id
`;

function toSessionUser(row) {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    avatarIcon: row.avatar_icon,
    platforms: row.platforms,
  };
}

export async function findSessionUser(userId) {
  const { rows } = await query(SESSION_USER_SQL, [userId]);
  return rows[0] ? toSessionUser(rows[0]) : null;
}

// For login only: the one place the password hash leaves the database.
export async function findLoginByEmail(email) {
  const { rows } = await query(
    'SELECT id, password_hash FROM users WHERE lower(email) = lower($1)',
    [email],
  );
  return rows[0] ?? null;
}

// The unique indexes on lower(username) and lower(email) make the database the final
// judge of "already taken", even if two people register the same name at the same moment.
// Their names tell us which one was hit.
const TAKEN_MESSAGES = {
  users_username_lower_idx: 'That username is already taken.',
  users_email_lower_idx: 'An account with that email already exists.',
};

// Usernames are matched without regard to case, so /u/David and /u/david are the same
// profile (the unique index on lower(username) guarantees there's only one).
export async function findUserIdByUsername(username) {
  const { rows } = await query('SELECT id FROM users WHERE lower(username) = lower($1)', [
    username,
  ]);
  return rows[0]?.id ?? null;
}

// A public profile: no email, no password hash. The two LATERAL subqueries compute the
// per-list counts and review stats for just this user; "LATERAL" lets each subquery
// refer to u.id from the row it's attached to.
export async function getPublicProfile(username) {
  const { rows } = await query(
    `SELECT u.id, u.username, u.role, u.bio, u.avatar_icon, u.created_at,
            l.played, l.playing, l.want_to_play, l.total AS library_total,
            r.review_count, r.avg_rating_given
     FROM users u
     CROSS JOIN LATERAL (
       SELECT (count(*) FILTER (WHERE status = 'played'))::int       AS played,
              (count(*) FILTER (WHERE status = 'playing'))::int      AS playing,
              (count(*) FILTER (WHERE status = 'want_to_play'))::int AS want_to_play,
              count(*)::int                                          AS total
       FROM game_list_entries WHERE user_id = u.id
     ) l
     CROSS JOIN LATERAL (
       SELECT count(*)::int AS review_count,
              ROUND(AVG(rating)::numeric, 2)::float8 AS avg_rating_given
       FROM reviews WHERE user_id = u.id
     ) r
     WHERE lower(u.username) = lower($1)`,
    [username],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    bio: row.bio,
    avatarIcon: row.avatar_icon,
    memberSince: row.created_at,
    listCounts: {
      played: row.played,
      playing: row.playing,
      wantToPlay: row.want_to_play,
      total: row.library_total,
    },
    reviewCount: row.review_count,
    avgRatingGiven: row.avg_rating_given,
  };
}

const USER_ORDER_BY = {
  username: 'lower(u.username), u.id',
  reviews: 'review_count DESC, lower(u.username), u.id',
  newest: 'u.created_at DESC, u.id DESC',
};

// The members directory. Counts come from grouped subqueries joined once, rather than a
// count per user row.
export async function listUsers({ sort = 'username', page = 1, limit = 24 }) {
  const [pageResult, countResult] = await Promise.all([
    query(
      `SELECT u.username, u.role, u.avatar_icon, u.created_at,
              COALESCE(rc.n, 0)::int AS review_count,
              COALESCE(lc.n, 0)::int AS library_count
       FROM users u
       LEFT JOIN (SELECT user_id, count(*) AS n FROM reviews GROUP BY user_id) rc ON rc.user_id = u.id
       LEFT JOIN (SELECT user_id, count(*) AS n FROM game_list_entries GROUP BY user_id) lc
              ON lc.user_id = u.id
       ORDER BY ${USER_ORDER_BY[sort] ?? USER_ORDER_BY.username}
       LIMIT $1 OFFSET $2`,
      [limit, (page - 1) * limit],
    ),
    query('SELECT count(*)::int AS total FROM users'),
  ]);
  return {
    items: pageResult.rows.map((row) => ({
      username: row.username,
      role: row.role,
      avatarIcon: row.avatar_icon,
      memberSince: row.created_at,
      reviewCount: row.review_count,
      libraryCount: row.library_count,
    })),
    total: countResult.rows[0].total,
  };
}

// Changes only the fields present in `changes`. Each CASE keeps the current value unless
// its flag says the field was sent, which lets one fixed, parameterized statement handle
// any combination, including setting a field to null.
export async function updateProfile(userId, changes) {
  await query(
    `UPDATE users SET
       bio        = CASE WHEN $2::boolean THEN $3 ELSE bio END,
       avatar_icon = CASE WHEN $4::boolean THEN $5 ELSE avatar_icon END
     WHERE id = $1`,
    [
      userId,
      changes.bio !== undefined,
      changes.bio ?? null,
      changes.avatarIcon !== undefined,
      changes.avatarIcon ?? null,
    ],
  );
}

// Replaces the set of platforms a user plays on. Runs in a transaction so the profile is
// never seen half-updated (old set deleted, new set not yet inserted).
export async function setUserPlatforms(userId, platformIds) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT id FROM platforms WHERE id = ANY($1::int[])', [
      platformIds,
    ]);
    const found = new Set(rows.map((row) => row.id));
    const unknown = platformIds.filter((id) => !found.has(id));
    if (unknown.length > 0) {
      throw validationError({ platformIds: `Unknown platform id: ${unknown.join(', ')}.` });
    }

    await client.query('DELETE FROM user_platforms WHERE user_id = $1', [userId]);
    await client.query(
      'INSERT INTO user_platforms (user_id, platform_id) SELECT $1, unnest($2::int[])',
      [userId, platformIds],
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return (await findSessionUser(userId)).platforms;
}

export async function createUser({ username, email, passwordHash, role = 'user' }) {
  try {
    const { rows } = await query(
      `INSERT INTO users (username, email, password_hash, role)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [username, email, passwordHash, role],
    );
    return findSessionUser(rows[0].id);
  } catch (err) {
    if (err.code === '23505' && TAKEN_MESSAGES[err.constraint]) {
      throw conflict(TAKEN_MESSAGES[err.constraint]);
    }
    throw err;
  }
}
