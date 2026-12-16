import { query } from '@/lib/db';

// Small builders that insert one row and return it. Defaults are unique per call, so a
// test only spells out the values it actually cares about.
let sequence = 0;
const next = () => {
  sequence += 1;
  return sequence;
};

export async function createUser({ username, email, role = 'user', bio = null } = {}) {
  const n = next();
  const { rows } = await query(
    `INSERT INTO users (username, email, password_hash, role, bio)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [username ?? `player${n}`, email ?? `player${n}@example.com`, 'not-a-real-hash', role, bio],
  );
  return rows[0];
}

export async function createGame({ title, slug, releaseDate = null, coverImageId = null } = {}) {
  const n = next();
  const { rows } = await query(
    `INSERT INTO games (title, slug, release_date, cover_image_id)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [title ?? `Test Game ${n}`, slug ?? `test-game-${n}`, releaseDate, coverImageId],
  );
  return rows[0];
}

export async function createGenre({ name, slug } = {}) {
  const n = next();
  const { rows } = await query(`INSERT INTO genres (name, slug) VALUES ($1, $2) RETURNING *`, [
    name ?? `Genre ${n}`,
    slug ?? `genre-${n}`,
  ]);
  return rows[0];
}

export async function addGameToGenre(gameId, genreId) {
  await query('INSERT INTO game_genres (game_id, genre_id) VALUES ($1, $2)', [gameId, genreId]);
}

export async function createPlatform({ name, slug, family = 'Other' } = {}) {
  const n = next();
  const { rows } = await query(
    `INSERT INTO platforms (name, slug, family) VALUES ($1, $2, $3) RETURNING *`,
    [name ?? `Platform ${n}`, slug ?? `platform-${n}`, family],
  );
  return rows[0];
}

export async function addGameToPlatform(gameId, platformId) {
  await query('INSERT INTO game_platforms (game_id, platform_id) VALUES ($1, $2)', [
    gameId,
    platformId,
  ]);
}

export async function createReview({ userId, gameId, platformId = null, rating = 4, body = null }) {
  const { rows } = await query(
    `INSERT INTO reviews (user_id, game_id, platform_id, rating, body)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [userId, gameId, platformId, rating, body],
  );
  return rows[0];
}

export async function setListStatus(userId, gameId, status) {
  const { rows } = await query(
    `INSERT INTO game_list_entries (user_id, game_id, status) VALUES ($1, $2, $3) RETURNING *`,
    [userId, gameId, status],
  );
  return rows[0];
}

export async function createEditorialReview({ gameId, authorId = null, score = 4, body = 'Text' }) {
  const { rows } = await query(
    `INSERT INTO editorial_reviews (game_id, author_id, score, body)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [gameId, authorId, score, body],
  );
  return rows[0];
}
