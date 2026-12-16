import { query } from '@/lib/db';
import { notFound } from '@/lib/errors';
import { igdbImageUrl } from '@/lib/igdbImages';

// One library entry joined to its game, plus the owner's rating for it if they reviewed
// it. The LEFT JOIN keeps games the user hasn't rated (rating comes back NULL).
const ENTRY_SELECT = `
  SELECT le.game_id, le.status, le.added_at, le.updated_at,
         g.slug, g.title, g.cover_image_id, g.release_date,
         r.rating
  FROM game_list_entries le
  JOIN games g ON g.id = le.game_id
  LEFT JOIN reviews r ON r.user_id = le.user_id AND r.game_id = le.game_id`;

function toEntry(row) {
  return {
    gameId: row.game_id,
    status: row.status,
    addedAt: row.added_at,
    updatedAt: row.updated_at,
    rating: row.rating,
    game: {
      id: row.game_id,
      slug: row.slug,
      title: row.title,
      releaseDate: row.release_date,
      coverImageId: row.cover_image_id,
      coverUrl: igdbImageUrl(row.cover_image_id),
    },
  };
}

// A user's library, most recently changed first. Without page/limit every entry is
// returned (the owner's own library, which the front-end keeps in memory); with them,
// one page plus the total (public profile pages).
// $2::list_status IS NULL means "no list filter".
export async function listLibrary(userId, { list = null, page, limit } = {}) {
  const where = 'WHERE le.user_id = $1 AND ($2::list_status IS NULL OR le.status = $2)';
  const order = 'ORDER BY le.updated_at DESC, le.game_id DESC';

  if (page === undefined) {
    const { rows } = await query(`${ENTRY_SELECT} ${where} ${order}`, [userId, list]);
    return { items: rows.map(toEntry), total: rows.length };
  }

  const [pageResult, countResult] = await Promise.all([
    query(`${ENTRY_SELECT} ${where} ${order} LIMIT $3 OFFSET $4`, [
      userId,
      list,
      limit,
      (page - 1) * limit,
    ]),
    query(`SELECT count(*)::int AS total FROM game_list_entries le ${where}`, [userId, list]),
  ]);
  return { items: pageResult.rows.map(toEntry), total: countResult.rows[0].total };
}

export async function getEntry(userId, gameId) {
  const { rows } = await query(`${ENTRY_SELECT} WHERE le.user_id = $1 AND le.game_id = $2`, [
    userId,
    gameId,
  ]);
  return rows[0] ? toEntry(rows[0]) : null;
}

// Puts a game on one of the user's lists. A game is on at most one list per user (the
// primary key is user + game), so "moving" it is an update of the same row.
// Returns { entry, created } where created says whether the game was new to the library.
export async function setListStatus(userId, gameId, status) {
  let rows;
  try {
    // The WHERE on the update skips rows already on that list, so repeating a request
    // changes nothing (not even updated_at). Then RETURNING is empty: "already there".
    // (xmax = 0) is true only for a freshly inserted row.
    ({ rows } = await query(
      `INSERT INTO game_list_entries (user_id, game_id, status) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, game_id) DO UPDATE SET status = EXCLUDED.status
       WHERE game_list_entries.status IS DISTINCT FROM EXCLUDED.status
       RETURNING (xmax = 0) AS created`,
      [userId, gameId, status],
    ));
  } catch (err) {
    // The game id doesn't exist: the foreign key to games refused the row.
    if (err.code === '23503' && err.constraint === 'game_list_entries_game_id_fkey') {
      throw notFound('Game not found.');
    }
    throw err;
  }
  return { entry: await getEntry(userId, gameId), created: rows[0]?.created === true };
}

// Removes a game from the user's library. Their review of it (if any) stays.
export async function removeFromLibrary(userId, gameId) {
  const { rowCount } = await query(
    'DELETE FROM game_list_entries WHERE user_id = $1 AND game_id = $2',
    [userId, gameId],
  );
  if (rowCount === 0) throw notFound('That game is not in your library.');
}
