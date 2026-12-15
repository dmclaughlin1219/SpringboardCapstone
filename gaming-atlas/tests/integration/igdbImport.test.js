import { beforeEach, describe, expect, it } from 'vitest';
import { getPool, query } from '@/lib/db';
import { saveGames } from '../../scripts/lib/igdbImport.js';
import { toGameRecord } from '../../scripts/lib/igdbTransform.js';
import { truncateAll } from '../helpers/db.js';
import { createPlatform, createUser, createReview, createGame } from '../helpers/fixtures.js';

// IGDB-shaped objects, as the API returns them for the fields the import requests.
const ps4 = { id: 48, name: 'PlayStation 4', slug: 'ps4--1', platform_family: 1 };
const pc = { id: 6, name: 'PC (Microsoft Windows)', slug: 'win' };
const switchPlatform = { id: 130, name: 'Nintendo Switch', slug: 'switch', platform_family: 5 };
const rpg = { id: 12, name: 'Role-playing (RPG)', slug: 'role-playing-rpg' };
const indie = { id: 32, name: 'Indie', slug: 'indie' };

function igdbGame(overrides = {}) {
  return {
    id: 113112,
    name: 'Hades',
    summary: 'Defy the god of the dead.',
    first_release_date: 1600300800,
    cover: { image_id: 'cob9kr' },
    genres: [rpg, indie],
    platforms: [ps4, pc],
    involved_companies: [
      { developer: true, publisher: true, company: { name: 'Supergiant Games' } },
    ],
    ...overrides,
  };
}

const save = (...games) => saveGames(getPool(), games.map(toGameRecord));

async function gameByIgdbId(igdbId) {
  const { rows } = await query('SELECT * FROM games WHERE igdb_id = $1', [igdbId]);
  return rows[0];
}

const SLUGS_SQL = {
  genres: `SELECT g.slug FROM game_genres gg JOIN genres g ON g.id = gg.genre_id
           WHERE gg.game_id = $1 ORDER BY g.slug`,
  platforms: `SELECT p.slug FROM game_platforms gp JOIN platforms p ON p.id = gp.platform_id
              WHERE gp.game_id = $1 ORDER BY p.slug`,
};

async function slugsFor(table, gameId) {
  const { rows } = await query(SLUGS_SQL[table], [gameId]);
  return rows.map((row) => row.slug);
}

beforeEach(truncateAll);

describe('saveGames', () => {
  it('stores a game with its genres, platforms, and families', async () => {
    expect(await save(igdbGame())).toEqual({ inserted: 1, updated: 0, unchanged: 0 });

    const game = await gameByIgdbId(113112);
    expect(game).toMatchObject({
      title: 'Hades',
      slug: 'hades',
      description: 'Defy the god of the dead.',
      developer: 'Supergiant Games',
      publisher: 'Supergiant Games',
      cover_image_id: 'cob9kr',
    });
    expect(game.release_date.toISOString().slice(0, 10)).toBe('2020-09-17');
    expect(await slugsFor('genres', game.id)).toEqual(['indie', 'role-playing-rpg']);
    expect(await slugsFor('platforms', game.id)).toEqual(['ps4', 'win']);

    const { rows: platforms } = await query('SELECT slug, family FROM platforms ORDER BY slug');
    expect(platforms).toEqual([
      { slug: 'ps4', family: 'PlayStation' },
      { slug: 'win', family: 'PC' },
    ]);
  });

  it('is safe to run twice: nothing is duplicated or rewritten', async () => {
    await save(igdbGame());
    const before = await gameByIgdbId(113112);

    expect(await save(igdbGame())).toEqual({ inserted: 0, updated: 0, unchanged: 1 });

    const after = await gameByIgdbId(113112);
    expect(after.updated_at).toEqual(before.updated_at);
    const { rows } = await query(
      `SELECT (SELECT count(*) FROM games)::int AS games,
              (SELECT count(*) FROM genres)::int AS genres,
              (SELECT count(*) FROM platforms)::int AS platforms,
              (SELECT count(*) FROM game_platforms)::int AS game_platforms`,
    );
    expect(rows[0]).toEqual({ games: 1, genres: 2, platforms: 2, game_platforms: 2 });
  });

  it('updates changed details but keeps the original slug', async () => {
    await save(igdbGame());
    expect(await save(igdbGame({ name: 'Hades: Battle Out of Hell' }))).toEqual({
      inserted: 0,
      updated: 1,
      unchanged: 0,
    });

    const game = await gameByIgdbId(113112);
    expect(game.title).toBe('Hades: Battle Out of Hell');
    expect(game.slug).toBe('hades');
  });

  it('gives the plain slug to the first (most popular) game with a title', async () => {
    const older = igdbGame({ id: 80529, first_release_date: 799286400, platforms: [pc] });
    await save(igdbGame(), older);

    expect((await gameByIgdbId(113112)).slug).toBe('hades');
    expect((await gameByIgdbId(80529)).slug).toBe('hades-1995');
  });

  it('avoids slugs already used by games that did not come from IGDB', async () => {
    await createGame({ title: 'Hades', slug: 'hades' });
    await save(igdbGame());
    expect((await gameByIgdbId(113112)).slug).toBe('hades-2020');
  });

  it("falls back to IGDB's own slug when the cleaned platform slug is taken", async () => {
    await createPlatform({ name: 'Some Other PS4', slug: 'ps4' });
    await save(igdbGame());

    const game = await gameByIgdbId(113112);
    expect(await slugsFor('platforms', game.id)).toEqual(['ps4--1', 'win']);
  });

  it('never removes a platform from a game, so reviews on it survive', async () => {
    await save(igdbGame());
    const game = await gameByIgdbId(113112);
    const { rows } = await query('SELECT id FROM platforms WHERE igdb_id = $1', [ps4.id]);
    const user = await createUser();
    const review = await createReview({ userId: user.id, gameId: game.id, platformId: rows[0].id });

    // IGDB stops listing PS4 and adds Switch.
    await save(igdbGame({ platforms: [pc, switchPlatform] }));

    expect(await slugsFor('platforms', game.id)).toEqual(['ps4', 'switch', 'win']);
    const { rowCount } = await query('SELECT 1 FROM reviews WHERE id = $1', [review.id]);
    expect(rowCount).toBe(1);
  });

  it('removes genres IGDB no longer lists for the game', async () => {
    await save(igdbGame());
    await save(igdbGame({ genres: [indie] }));

    const game = await gameByIgdbId(113112);
    expect(await slugsFor('genres', game.id)).toEqual(['indie']);
  });

  it('saves nothing from a batch when one game fails', async () => {
    const good = toGameRecord(igdbGame());
    const bad = { ...toGameRecord(igdbGame({ id: 2, name: 'Broken' })), releaseDate: 'not-a-date' };

    await expect(saveGames(getPool(), [good, bad])).rejects.toMatchObject({ code: '22007' });

    const { rows } = await query(
      `SELECT (SELECT count(*) FROM games)::int AS games,
              (SELECT count(*) FROM platforms)::int AS platforms`,
    );
    expect(rows[0]).toEqual({ games: 0, platforms: 0 });
  });
});
