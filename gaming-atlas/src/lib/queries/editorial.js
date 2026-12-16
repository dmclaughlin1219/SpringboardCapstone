import { query } from '@/lib/db';

// The site's own review of a game (at most one per game; game_id is UNIQUE), with the
// member who saved it last. author is null if that account has since been deleted.
export async function getEditorial(gameId) {
  const { rows } = await query(
    `SELECT er.score::float8 AS score, er.headline, er.body, er.published_at, er.updated_at,
            u.username, u.avatar_icon
     FROM editorial_reviews er
     LEFT JOIN users u ON u.id = er.author_id
     WHERE er.game_id = $1`,
    [gameId],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    score: row.score,
    headline: row.headline,
    body: row.body,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    author: row.username ? { username: row.username, avatarIcon: row.avatar_icon } : null,
  };
}

// Writes the game's editorial review, replacing the existing one if there is one. Whoever
// saves becomes the author, so the byline always matches the text; the original publish
// date is kept. Returns { created } so the API can answer 201 or 200.
export async function saveEditorial(gameId, authorId, { score, headline, body }) {
  // xmax is 0 on a row this statement inserted and non-zero on one it updated, which is
  // the standard way to tell the two apart after an upsert.
  const { rows } = await query(
    `INSERT INTO editorial_reviews (game_id, author_id, score, headline, body)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (game_id) DO UPDATE
       SET author_id = EXCLUDED.author_id,
           score = EXCLUDED.score,
           headline = EXCLUDED.headline,
           body = EXCLUDED.body
     RETURNING (xmax = 0) AS created`,
    [gameId, authorId, score, headline, body],
  );
  return { created: rows[0].created };
}

// Returns true if there was a review to delete.
export async function deleteEditorial(gameId) {
  const { rowCount } = await query('DELETE FROM editorial_reviews WHERE game_id = $1', [gameId]);
  return rowCount > 0;
}
