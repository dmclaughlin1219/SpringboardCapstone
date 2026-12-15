import { query } from '@/lib/db';
import { conflict } from '@/lib/errors';

// The signed-in user as the app sees it: public profile fields plus the platforms they
// play on (used by the "my platforms first" review sort). Never includes the email or
// password hash.
//
// LEFT JOINs keep users who haven't picked any platforms; for them json_agg would build
// [null], so the FILTER drops the empty row and COALESCE turns "nothing" into [].
const SESSION_USER_SQL = `
  SELECT u.id, u.username, u.role, u.avatar_url,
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
    avatarUrl: row.avatar_url,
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
