import { beforeEach, describe, expect, it } from 'vitest';
import { createSessionToken } from '@/lib/auth/session';
import listHandler from '@/pages/api/games/index';
import detailHandler from '@/pages/api/games/[slug]/index';
import genresHandler from '@/pages/api/genres';
import platformsHandler from '@/pages/api/platforms';
import { callApi } from '../helpers/api.js';
import { truncateAll } from '../helpers/db.js';
import {
  addGameToGenre,
  addGameToPlatform,
  createEditorialReview,
  createGame,
  createGenre,
  createPlatform,
  createReview,
  createUser,
  setListStatus,
} from '../helpers/fixtures.js';

// A small catalog with known ratings, platforms, and genres, so each expected order can be
// worked out by hand.
let c;
async function buildCatalog() {
  const ps5 = await createPlatform({ name: 'PlayStation 5', slug: 'ps5', family: 'PlayStation' });
  const sw = await createPlatform({ name: 'Nintendo Switch', slug: 'switch', family: 'Nintendo' });
  const pc = await createPlatform({ name: 'PC (Microsoft Windows)', slug: 'win', family: 'PC' });
  const rpg = await createGenre({ name: 'Role-playing (RPG)', slug: 'role-playing-rpg' });
  const indie = await createGenre({ name: 'Indie', slug: 'indie' });

  const games = {
    portal: await createGame({
      title: 'Portal',
      slug: 'portal',
      releaseDate: '2007-10-10',
      coverImageId: 'coay61',
    }),
    portal2: await createGame({ title: 'Portal 2', slug: 'portal-2', releaseDate: '2011-04-18' }),
    zelda: await createGame({
      title: 'The Legend of Zelda: Breath of the Wild',
      slug: 'botw',
      releaseDate: '2017-03-03',
    }),
    hades: await createGame({ title: 'Hades', slug: 'hades', releaseDate: '2020-09-17' }),
    percent: await createGame({
      title: '100% Orange Juice',
      slug: 'orange-juice',
      releaseDate: null,
    }),
    snow: await createGame({
      title: '1080° Snowboarding',
      slug: 'snowboarding',
      releaseDate: '1998-02-28',
    }),
  };

  await addGameToPlatform(games.portal.id, pc.id);
  await addGameToPlatform(games.portal2.id, pc.id);
  await addGameToPlatform(games.zelda.id, sw.id);
  await addGameToPlatform(games.hades.id, sw.id);
  await addGameToPlatform(games.hades.id, ps5.id);
  await addGameToPlatform(games.hades.id, pc.id);
  await addGameToPlatform(games.percent.id, pc.id);
  await addGameToGenre(games.zelda.id, rpg.id);
  await addGameToGenre(games.hades.id, rpg.id);
  await addGameToGenre(games.hades.id, indie.id);
  await addGameToGenre(games.portal.id, indie.id);

  // Ratings: Hades 5.0 (2 reviews), Portal 2 5.0 (1 review), Zelda 4.0, Portal 3.0.
  const users = await Promise.all([createUser(), createUser()]);
  await createReview({ userId: users[0].id, gameId: games.hades.id, rating: 5 });
  await createReview({ userId: users[1].id, gameId: games.hades.id, rating: 5 });
  await createReview({ userId: users[0].id, gameId: games.portal2.id, rating: 5 });
  await createReview({ userId: users[0].id, gameId: games.zelda.id, rating: 4 });
  await createReview({ userId: users[0].id, gameId: games.portal.id, rating: 3 });

  c = { games, platforms: { ps5, sw, pc }, genres: { rpg, indie }, users };
}

const list = async (query) => {
  const res = await callApi(listHandler, { query });
  return { ...res, titles: res.body.items?.map((g) => g.title) };
};

beforeEach(async () => {
  await truncateAll();
  await buildCatalog();
});

describe('GET /api/games', () => {
  it('returns a page of games with their details', async () => {
    const res = await list({ q: 'portal', limit: '1' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, limit: 1, total: 2 });
    expect(res.body.items[0]).toEqual({
      id: c.games.portal.id,
      slug: 'portal',
      title: 'Portal',
      releaseDate: '2007-10-10',
      coverImageId: 'coay61',
      coverUrl: 'https://images.igdb.com/igdb/image/upload/t_cover_big/coay61.jpg',
      avgUserRating: 3,
      reviewCount: 1,
      platforms: [
        { id: c.platforms.pc.id, name: 'PC (Microsoft Windows)', slug: 'win', family: 'PC' },
      ],
      genres: [{ id: c.genres.indie.id, name: 'Indie', slug: 'indie' }],
    });
  });

  describe('sorting', () => {
    it('defaults to rating: highest first, more reviews break ties, unrated last', async () => {
      const { titles } = await list({});
      expect(titles).toEqual([
        'Hades', // 5.0 from 2 reviews
        'Portal 2', // 5.0 from 1 review
        'The Legend of Zelda: Breath of the Wild',
        'Portal',
        '100% Orange Juice', // unrated games last, by title
        '1080° Snowboarding',
      ]);
    });

    it('sorts by title A to Z', async () => {
      const { titles } = await list({ sort: 'title' });
      expect(titles.slice(0, 3)).toEqual(['100% Orange Juice', '1080° Snowboarding', 'Hades']);
    });

    it('sorts by release date, newest first, undated last', async () => {
      const { titles } = await list({ sort: 'release_date' });
      expect(titles).toEqual([
        'Hades',
        'The Legend of Zelda: Breath of the Wild',
        'Portal 2',
        'Portal',
        '1080° Snowboarding',
        '100% Orange Juice',
      ]);
    });
  });

  describe('search', () => {
    it('puts the exact title before longer ones', async () => {
      expect((await list({ q: 'portal' })).titles).toEqual(['Portal', 'Portal 2']);
    });

    it('matches the start of a word anywhere in the title', async () => {
      expect((await list({ q: 'zel' })).titles).toEqual([
        'The Legend of Zelda: Breath of the Wild',
      ]);
      expect((await list({ q: 'breath wi' })).titles).toEqual([
        'The Legend of Zelda: Breath of the Wild',
      ]);
    });

    it('ignores case and word forms', async () => {
      expect((await list({ q: 'BREATHS' })).titles).toEqual([
        'The Legend of Zelda: Breath of the Wild',
      ]);
    });

    it('treats % and _ as ordinary characters', async () => {
      // "100" is also the start of "1080", but the title that literally starts with
      // "100%" ranks first.
      expect((await list({ q: '100%' })).titles[0]).toBe('100% Orange Juice');
      // Unescaped, "1_80" would be a LIKE pattern matching "1080° Snowboarding".
      expect((await list({ q: '1_80' })).titles).toEqual([]);
    });

    it('finds titles by their start even when full-text search would not', async () => {
      expect((await list({ q: '1080°' })).titles).toEqual(['1080° Snowboarding']);
    });

    it('returns an empty page, not an error, when nothing matches', async () => {
      const res = await list({ q: 'no such game anywhere' });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ items: [], total: 0 });
    });

    it('can combine a search with another sort', async () => {
      expect((await list({ q: 'portal', sort: 'release_date' })).titles).toEqual([
        'Portal 2',
        'Portal',
      ]);
    });
  });

  describe('filters', () => {
    it('filters by platform', async () => {
      expect((await list({ platform: 'switch' })).titles).toEqual([
        'Hades',
        'The Legend of Zelda: Breath of the Wild',
      ]);
    });

    it('combines repeated platforms with OR', async () => {
      const { titles } = await list({ platform: ['ps5', 'switch'] });
      expect(titles).toEqual(['Hades', 'The Legend of Zelda: Breath of the Wild']);
    });

    it('combines different filters with AND', async () => {
      expect((await list({ platform: 'win', genre: 'role-playing-rpg' })).titles).toEqual([
        'Hades',
      ]);
      expect((await list({ platform: 'win', genre: 'indie', q: 'port' })).titles).toEqual([
        'Portal',
      ]);
    });

    it('lists a game once even when it matches several selected platforms', async () => {
      const res = await list({ platform: ['ps5', 'switch', 'win'] });
      expect(res.titles.filter((t) => t === 'Hades')).toHaveLength(1);
      expect(res.body.total).toBe(5);
    });

    it('returns nothing for a platform that does not exist', async () => {
      expect((await list({ platform: 'dreamcast' })).body.total).toBe(0);
    });
  });

  describe('pagination', () => {
    it('pages through results without repeats', async () => {
      const pages = await Promise.all(
        ['1', '2', '3'].map((page) => list({ sort: 'title', limit: '2', page })),
      );
      const titles = pages.flatMap((p) => p.titles);
      expect(new Set(titles).size).toBe(6);
      expect(pages[2].body).toMatchObject({ page: 3, limit: 2, total: 6 });
    });

    it('returns an empty page past the end but still reports the total', async () => {
      const res = await list({ page: '9' });
      expect(res.body).toMatchObject({ items: [], page: 9, total: 6 });
    });
  });

  it('returns 400 with field messages for invalid params', async () => {
    const res = await list({ sort: 'popular', limit: '100' });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields).sort()).toEqual(['limit', 'sort']);
  });

  it('only accepts GET', async () => {
    const res = await callApi(listHandler, { method: 'POST' });
    expect(res.status).toBe(405);
  });
});

describe('GET /api/games/[slug]', () => {
  const detail = (slug, session) => callApi(detailHandler, { query: { slug }, session });

  it('returns the game with stats, histogram, and editorial review', async () => {
    const editor = await createUser({ username: 'atlas_editor', role: 'editor' });
    await createEditorialReview({
      gameId: c.games.hades.id,
      authorId: editor.id,
      score: 4.5,
      body: 'A triumph.',
    });

    const res = await detail('hades');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBeUndefined();
    expect(res.body.game).toMatchObject({
      title: 'Hades',
      avgUserRating: 5,
      reviewCount: 2,
      ratingHistogram: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 2 },
      editorial: {
        score: 4.5,
        body: 'A triumph.',
        author: { username: 'atlas_editor', avatarIcon: null },
      },
      myListStatus: null,
      myReview: null,
    });
    expect(res.body.game.platforms.map((p) => p.slug)).toEqual(['switch', 'win', 'ps5']);
  });

  it("includes the viewer's list status and review when logged in", async () => {
    const viewer = c.users[0];
    const session = await createSessionToken(viewer.id);

    const res = await detail('hades', session);
    expect(res.headers['cache-control']).toBe('private, no-store');
    // Reviewing auto-added the game to Played.
    expect(res.body.game.myListStatus).toBe('played');
    expect(res.body.game.myReview).toMatchObject({ rating: 5, body: null, platform: null });
  });

  it("shows the platform on the viewer's review", async () => {
    const viewer = await createUser();
    await setListStatus(viewer.id, c.games.hades.id, 'playing');
    await createReview({
      userId: viewer.id,
      gameId: c.games.hades.id,
      platformId: c.platforms.sw.id,
      rating: 4,
      body: 'Great',
    });

    const res = await detail('hades', await createSessionToken(viewer.id));
    expect(res.body.game.myListStatus).toBe('playing');
    expect(res.body.game.myReview.platform).toEqual({
      id: c.platforms.sw.id,
      name: 'Nintendo Switch',
      slug: 'switch',
    });
  });

  it('shows no editorial review and an empty histogram for an unreviewed game', async () => {
    const res = await detail('orange-juice');
    expect(res.body.game).toMatchObject({
      avgUserRating: null,
      reviewCount: 0,
      ratingHistogram: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      editorial: null,
    });
  });

  it('returns 404 for an unknown or malformed slug', async () => {
    expect((await detail('no-such-game')).status).toBe(404);
    expect((await detail('../etc/passwd')).body.error.code).toBe('NOT_FOUND');
  });
});

describe('GET /api/genres and /api/platforms', () => {
  it('lists genres A to Z with game counts', async () => {
    const res = await callApi(genresHandler);
    expect(res.body.genres).toEqual([
      { id: c.genres.indie.id, name: 'Indie', slug: 'indie', gameCount: 2 },
      { id: c.genres.rpg.id, name: 'Role-playing (RPG)', slug: 'role-playing-rpg', gameCount: 2 },
    ]);
  });

  it('lists platforms grouped by family in filter order', async () => {
    const res = await callApi(platformsHandler);
    expect(res.body.platforms.map((p) => [p.family, p.slug, p.gameCount])).toEqual([
      ['PC', 'win', 4],
      ['PlayStation', 'ps5', 1],
      ['Nintendo', 'switch', 2],
    ]);
  });
});
