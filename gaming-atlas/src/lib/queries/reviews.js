import { query } from '@/lib/db';
import { conflict, validationError } from '@/lib/errors';
import { igdbImageUrl } from '@/lib/igdbImages';

// A review with its author and the platform it was played on (LEFT JOIN: optional).
const REVIEW_COLUMNS = `
  r.id, r.game_id, r.rating, r.body, r.created_at, r.updated_at,
  u.username, u.avatar_icon,
  p.id AS platform_id, p.name AS platform_name, p.slug AS platform_slug`;
const REVIEW_FROM = `
  FROM reviews r
  JOIN users u ON u.id = r.user_id
  LEFT JOIN platforms p ON p.id = r.platform_id`;
const REVIEW_SELECT = `SELECT ${REVIEW_COLUMNS} ${REVIEW_FROM}`;

function toReview(row) {
  const review = {
    id: row.id,
    gameId: row.game_id,
    rating: row.rating,
    body: row.body,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    platform: row.platform_id
      ? { id: row.platform_id, name: row.platform_name, slug: row.platform_slug }
      : null,
    user: { username: row.username, avatarIcon: row.avatar_icon },
  };
  if (row.on_my_platform !== undefined) review.onMyPlatform = row.on_my_platform;
  return review;
}

// ORDER BY for each sort; fixed strings chosen by name. Ties fall back to newest, then id,
// so paging is stable.
const REVIEW_ORDER_BY = {
  newest: 'r.created_at DESC, r.id DESC',
  highest: 'r.rating DESC, r.created_at DESC, r.id DESC',
  lowest: 'r.rating ASC, r.created_at DESC, r.id DESC',
  my_platforms: 'on_my_platform DESC, r.created_at DESC, r.id DESC',
};

// Community reviews for one game. For "my_platforms", each review is flagged by whether it
// was played on one of the viewer's platforms and those come first. COALESCE matters: a
// review with no platform gives NULL for the IN test, and Postgres sorts NULL before true
// in DESC order, so NULL is turned into false.
export async function listGameReviews(
  gameId,
  { sort = 'newest', platform, page = 1, limit = 24, viewerId = null },
) {
  const params = [gameId];
  let where = 'WHERE r.game_id = $1';
  if (platform) {
    params.push(platform);
    where += ` AND p.slug = $${params.length}`;
  }

  let flag = '';
  if (sort === 'my_platforms') {
    params.push(viewerId);
    flag = `, COALESCE(r.platform_id IN (SELECT platform_id FROM user_platforms
                                         WHERE user_id = $${params.length}), false) AS on_my_platform`;
  }
  const filterParams = params.slice(0, platform ? 2 : 1);

  const [pageResult, countResult] = await Promise.all([
    query(
      `SELECT ${REVIEW_COLUMNS}${flag} ${REVIEW_FROM}
       ${where}
       ORDER BY ${REVIEW_ORDER_BY[sort] ?? REVIEW_ORDER_BY.newest}
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, (page - 1) * limit],
    ),
    query(
      `SELECT count(*)::int AS total FROM reviews r LEFT JOIN platforms p ON p.id = r.platform_id ${where}`,
      filterParams,
    ),
  ]);
  return { items: pageResult.rows.map(toReview), total: countResult.rows[0].total };
}

export async function getReview(reviewId) {
  const { rows } = await query(`${REVIEW_SELECT} WHERE r.id = $1`, [reviewId]);
  return rows[0] ? toReview(rows[0]) : null;
}

// For ownership checks: who wrote it and which game it's for.
export async function getReviewOwner(reviewId) {
  const { rows } = await query('SELECT user_id, game_id FROM reviews WHERE id = $1', [reviewId]);
  return rows[0] ? { userId: rows[0].user_id, gameId: rows[0].game_id } : null;
}

const INVALID_PLATFORM = "This game wasn't released on that platform.";

// The API checks the platform up front to give a clear field error. The composite foreign
// key review_platform_is_valid_for_game enforces the same rule in the database; if the
// game's platforms change between this check and the insert, that constraint still refuses
// the row and we answer with the same message.
async function assertPlatformForGame(gameId, platformId) {
  if (platformId === null) return;
  const { rowCount } = await query(
    'SELECT 1 FROM game_platforms WHERE game_id = $1 AND platform_id = $2',
    [gameId, platformId],
  );
  if (rowCount === 0) throw validationError({ platformId: INVALID_PLATFORM });
}

function translateWriteError(err) {
  if (err.code === '23503' && err.constraint === 'review_platform_is_valid_for_game') {
    return validationError({ platformId: INVALID_PLATFORM });
  }
  if (err.code === '23505' && err.constraint === 'one_review_per_user_per_game') {
    return conflict("You've already reviewed this game. Edit your existing review instead.");
  }
  return err;
}

// Inserting a review also fires the reviews_autoadd_played trigger, which puts the game on
// the user's Played list unless it is already on one of their lists.
export async function createReview(userId, gameId, { rating, body, platformId }) {
  await assertPlatformForGame(gameId, platformId);
  try {
    const { rows } = await query(
      `INSERT INTO reviews (user_id, game_id, platform_id, rating, body)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [userId, gameId, platformId, rating, body],
    );
    return getReview(rows[0].id);
  } catch (err) {
    throw translateWriteError(err);
  }
}

// Replaces the whole review (PUT): fields that are omitted become null.
export async function updateReview(reviewId, gameId, { rating, body, platformId }) {
  await assertPlatformForGame(gameId, platformId);
  try {
    await query('UPDATE reviews SET rating = $2, body = $3, platform_id = $4 WHERE id = $1', [
      reviewId,
      rating,
      body,
      platformId,
    ]);
  } catch (err) {
    throw translateWriteError(err);
  }
  return getReview(reviewId);
}

// The game stays on the user's list; only the review goes.
export async function deleteReview(reviewId) {
  await query('DELETE FROM reviews WHERE id = $1', [reviewId]);
}

export async function userHasPlatforms(userId) {
  const { rowCount } = await query('SELECT 1 FROM user_platforms WHERE user_id = $1 LIMIT 1', [
    userId,
  ]);
  return rowCount > 0;
}

// The newest written reviews across the site, for the home page. Rating-only reviews are
// left out because there's nothing to quote.
export async function listRecentReviews({ limit = 6 } = {}) {
  const { rows } = await query(
    `SELECT ${REVIEW_COLUMNS}, g.slug AS game_slug, g.title AS game_title,
            g.cover_image_id AS game_cover_image_id
     ${REVIEW_FROM}
     JOIN games g ON g.id = r.game_id
     WHERE r.body IS NOT NULL
     ORDER BY r.created_at DESC, r.id DESC
     LIMIT $1`,
    [limit],
  );
  return rows.map((row) => ({
    ...toReview(row),
    game: {
      id: row.game_id,
      slug: row.game_slug,
      title: row.game_title,
      coverImageId: row.game_cover_image_id,
      coverUrl: igdbImageUrl(row.game_cover_image_id),
    },
  }));
}

// A user's reviews for their profile page, newest first, each with the game it's about
// and the platform it was played on (LEFT JOIN: the platform is optional).
export async function listReviewsByUser(userId, { page = 1, limit = 24 }) {
  const [pageResult, countResult] = await Promise.all([
    query(
      `SELECT r.id, r.rating, r.body, r.created_at, r.updated_at,
              g.id AS game_id, g.slug, g.title, g.cover_image_id,
              p.id AS platform_id, p.name AS platform_name, p.slug AS platform_slug
       FROM reviews r
       JOIN games g ON g.id = r.game_id
       LEFT JOIN platforms p ON p.id = r.platform_id
       WHERE r.user_id = $1
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, (page - 1) * limit],
    ),
    query('SELECT count(*)::int AS total FROM reviews WHERE user_id = $1', [userId]),
  ]);

  return {
    items: pageResult.rows.map((row) => ({
      id: row.id,
      rating: row.rating,
      body: row.body,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      platform: row.platform_id
        ? { id: row.platform_id, name: row.platform_name, slug: row.platform_slug }
        : null,
      game: {
        id: row.game_id,
        slug: row.slug,
        title: row.title,
        coverImageId: row.cover_image_id,
        coverUrl: igdbImageUrl(row.cover_image_id),
      },
    })),
    total: countResult.rows[0].total,
  };
}
