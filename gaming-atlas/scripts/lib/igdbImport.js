import { uniqueGameSlug } from './igdbTransform.js';

// Saves game records (from toGameRecord) plus their genres and platforms, keyed on
// igdb_id so running the import again updates rows instead of duplicating them.
// The whole batch is one transaction: if anything fails, none of it is saved.
//
// Slugs are only chosen when a row is first created and are never changed afterwards,
// so /games/<slug> and ?platform=<slug> URLs stay stable across re-imports.
export async function saveGames(pool, records) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const genreIds = await upsertLookup(
      client,
      'genres',
      uniqueBy(records.flatMap((r) => r.genres)),
    );
    const platformIds = await upsertLookup(
      client,
      'platforms',
      uniqueBy(records.flatMap((r) => r.platforms)),
    );

    const { rows: existing } = await client.query('SELECT igdb_id, slug FROM games');
    const slugByIgdbId = new Map(existing.map((row) => [row.igdb_id, row.slug]));
    const takenSlugs = new Set(existing.map((row) => row.slug));

    const counts = { inserted: 0, updated: 0, unchanged: 0 };
    for (const record of records) {
      let slug = slugByIgdbId.get(record.igdbId);
      if (!slug) {
        slug = uniqueGameSlug(record, takenSlugs);
        takenSlugs.add(slug);
      }

      const { id, outcome } = await upsertGame(client, record, slug);
      counts[outcome] += 1;

      const gameGenreIds = record.genres.map((genre) => genreIds.get(genre.igdbId));
      await client.query(
        `INSERT INTO game_genres (game_id, genre_id)
         SELECT $1, unnest($2::int[]) ON CONFLICT DO NOTHING`,
        [id, gameGenreIds],
      );
      // Genres IGDB no longer lists for this game are removed so the filters stay accurate.
      await client.query(
        'DELETE FROM game_genres WHERE game_id = $1 AND genre_id <> ALL($2::int[])',
        [id, gameGenreIds],
      );

      // Platforms are only ever added, never removed: reviews point at (game, platform)
      // pairs, and deleting one would fail or wipe out a user's review.
      await client.query(
        `INSERT INTO game_platforms (game_id, platform_id)
         SELECT $1, unnest($2::int[]) ON CONFLICT DO NOTHING`,
        [id, record.platforms.map((platform) => platformIds.get(platform.igdbId))],
      );
    }

    await client.query('COMMIT');
    return counts;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

function uniqueBy(items) {
  return [...new Map(items.map((item) => [item.igdbId, item])).values()];
}

const LOOKUP_TABLES = {
  genres: {
    selectSql: 'SELECT id, igdb_id, slug FROM genres',
    upsertSql: `INSERT INTO genres (igdb_id, name, slug) VALUES ($1, $2, $3)
                ON CONFLICT (igdb_id) DO UPDATE SET name = EXCLUDED.name
                RETURNING id`,
    params: (item, slug) => [item.igdbId, item.name, slug],
  },
  platforms: {
    selectSql: 'SELECT id, igdb_id, slug FROM platforms',
    upsertSql: `INSERT INTO platforms (igdb_id, name, slug, family) VALUES ($1, $2, $3, $4)
                ON CONFLICT (igdb_id) DO UPDATE SET name = EXCLUDED.name, family = EXCLUDED.family
                RETURNING id`,
    params: (item, slug) => [item.igdbId, item.name, slug, item.family],
  },
};

// Upserts genres or platforms and returns a Map of igdb_id -> our id. A new row gets the
// cleaned slug unless a different row already has it, in which case IGDB's original
// (always unique) slug is used.
async function upsertLookup(client, table, items) {
  const { selectSql, upsertSql, params } = LOOKUP_TABLES[table];
  const { rows: existing } = await client.query(selectSql);
  const idByIgdbId = new Map(existing.map((row) => [row.igdb_id, row.id]));
  const takenSlugs = new Set(existing.map((row) => row.slug));

  for (const item of items) {
    const isNew = !idByIgdbId.has(item.igdbId);
    const slug = isNew && takenSlugs.has(item.slug) ? item.rawSlug : item.slug;
    takenSlugs.add(slug);

    const { rows } = await client.query(upsertSql, params(item, slug));
    idByIgdbId.set(item.igdbId, rows[0].id);
  }
  return idByIgdbId;
}

async function upsertGame(client, record, slug) {
  const values = [
    record.igdbId,
    record.title,
    slug,
    record.description,
    record.releaseDate,
    record.developer,
    record.publisher,
    record.coverImageId,
  ];

  // The WHERE clause skips the update when nothing changed, so re-imports don't bump
  // updated_at on every row. In that case RETURNING gives no row and we look the id up.
  // (xmax = 0) is true only for a freshly inserted row: Postgres sets xmax on update.
  const { rows } = await client.query(
    `INSERT INTO games
       (igdb_id, title, slug, description, release_date, developer, publisher, cover_image_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (igdb_id) DO UPDATE SET
       title = EXCLUDED.title,
       description = EXCLUDED.description,
       release_date = EXCLUDED.release_date,
       developer = EXCLUDED.developer,
       publisher = EXCLUDED.publisher,
       cover_image_id = EXCLUDED.cover_image_id
     WHERE (games.title, games.description, games.release_date,
            games.developer, games.publisher, games.cover_image_id)
       IS DISTINCT FROM
           (EXCLUDED.title, EXCLUDED.description, EXCLUDED.release_date,
            EXCLUDED.developer, EXCLUDED.publisher, EXCLUDED.cover_image_id)
     RETURNING id, (xmax = 0) AS inserted`,
    values,
  );

  if (rows.length > 0) {
    return { id: rows[0].id, outcome: rows[0].inserted ? 'inserted' : 'updated' };
  }
  const { rows: found } = await client.query('SELECT id FROM games WHERE igdb_id = $1', [
    record.igdbId,
  ]);
  return { id: found[0].id, outcome: 'unchanged' };
}
