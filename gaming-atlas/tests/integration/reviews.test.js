import { beforeEach, describe, expect, it } from 'vitest';
import { query } from '@/lib/db';
import { createSessionToken } from '@/lib/auth/session';
import gameReviewsHandler from '@/pages/api/games/[slug]/reviews';
import reviewHandler from '@/pages/api/reviews/[id]';
import { callApi } from '../helpers/api.js';
import { truncateAll } from '../helpers/db.js';
import {
  addGameToPlatform,
  createGame,
  createPlatform,
  createReview,
  createUser,
  setListStatus,
} from '../helpers/fixtures.js';

let author;
let session;
let hades;
let ps5;
let sw;
let pc;

beforeEach(async () => {
  await truncateAll();
  author = await createUser({ username: 'author' });
  session = await createSessionToken(author.id);
  hades = await createGame({ title: 'Hades', slug: 'hades' });
  ps5 = await createPlatform({ name: 'PlayStation 5', slug: 'ps5', family: 'PlayStation' });
  sw = await createPlatform({ name: 'Nintendo Switch', slug: 'switch', family: 'Nintendo' });
  pc = await createPlatform({ name: 'PC', slug: 'pc', family: 'PC' }); // Hades is NOT on this one here
  await addGameToPlatform(hades.id, ps5.id);
  await addGameToPlatform(hades.id, sw.id);
});

const post = (body, opts = {}) =>
  callApi(gameReviewsHandler, { method: 'POST', query: { slug: 'hades' }, body, session, ...opts });
const list = (query = {}, opts = {}) =>
  callApi(gameReviewsHandler, { query: { slug: 'hades', ...query }, ...opts });
const put = (id, body, opts = {}) =>
  callApi(reviewHandler, { method: 'PUT', query: { id: String(id) }, body, session, ...opts });
const remove = (id, opts = {}) =>
  callApi(reviewHandler, { method: 'DELETE', query: { id: String(id) }, session, ...opts });

describe('POST /api/games/[slug]/reviews', () => {
  it('creates the review and auto-adds the game to Played', async () => {
    const res = await post({ rating: 5, body: '  One more run.  ', platformId: sw.id });

    expect(res.status).toBe(201);
    expect(res.body.review).toMatchObject({
      gameId: hades.id,
      rating: 5,
      body: 'One more run.',
      platform: { id: sw.id, name: 'Nintendo Switch', slug: 'switch' },
      user: { username: 'author', avatarIcon: null },
    });
    expect(res.body.libraryEntry).toMatchObject({ gameId: hades.id, status: 'played' });
  });

  it('keeps an existing list status (Playing stays Playing)', async () => {
    await setListStatus(author.id, hades.id, 'playing');
    const res = await post({ rating: 4 });
    expect(res.body.libraryEntry.status).toBe('playing');
  });

  it('accepts a rating alone; blank text and missing platform become null', async () => {
    const res = await post({ rating: 3, body: '   ' });
    expect(res.status).toBe(201);
    expect(res.body.review).toMatchObject({ rating: 3, body: null, platform: null });
  });

  it('rejects a platform the game was not released on', async () => {
    const res = await post({ rating: 4, platformId: pc.id });
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toEqual({
      platformId: "This game wasn't released on that platform.",
    });
    const { rowCount } = await query('SELECT 1 FROM reviews');
    expect(rowCount).toBe(0);
  });

  it('returns 409 for a second review of the same game', async () => {
    await post({ rating: 4 });
    const res = await post({ rating: 2 });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/already reviewed/);
  });

  it.each([
    [{}, 'rating'],
    [{ rating: 0 }, 'rating'],
    [{ rating: 6 }, 'rating'],
    [{ rating: 4.5 }, 'rating'],
    [{ rating: '5' }, 'rating'],
    [{ rating: 4, body: 'x'.repeat(5001) }, 'body'],
    [{ rating: 4, platformId: 'switch' }, 'platformId'],
  ])('returns 400 for %j', async (body, field) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toHaveProperty(field);
  });

  it('counts the 5,000-character limit in characters, like the database', async () => {
    const res = await post({ rating: 4, body: '🎮'.repeat(5000) });
    expect(res.status).toBe(201);
  });

  it('returns 401 when logged out and 404 for an unknown game', async () => {
    expect((await post({ rating: 4 }, { session: undefined })).status).toBe(401);
    const missing = await callApi(gameReviewsHandler, {
      method: 'POST',
      query: { slug: 'no-such-game' },
      body: { rating: 4 },
      session,
    });
    expect(missing.status).toBe(404);
  });
});

describe('GET /api/games/[slug]/reviews', () => {
  let users;

  // Four reviews with known ratings, platforms, and ages (oldest first).
  beforeEach(async () => {
    users = await Promise.all([createUser(), createUser(), createUser(), createUser()]);
    const specs = [
      { rating: 5, platformId: ps5.id },
      { rating: 2, platformId: sw.id },
      { rating: 4, platformId: null },
      { rating: 3, platformId: sw.id },
    ];
    for (const [i, spec] of specs.entries()) {
      const review = await createReview({ userId: users[i].id, gameId: hades.id, ...spec });
      await query(
        `UPDATE reviews SET created_at = now() - make_interval(days => $2) WHERE id = $1`,
        [review.id, 10 - i],
      );
    }
  });

  const ratings = (res) => res.body.items.map((r) => r.rating);

  it('defaults to newest first', async () => {
    const res = await list();
    expect(res.status).toBe(200);
    expect(ratings(res)).toEqual([3, 4, 2, 5]);
    expect(res.body).toMatchObject({ page: 1, limit: 24, total: 4 });
    expect(res.body).not.toHaveProperty('viewerHasPlatforms');
  });

  it('sorts by highest and lowest rating', async () => {
    expect(ratings(await list({ sort: 'highest' }))).toEqual([5, 4, 3, 2]);
    expect(ratings(await list({ sort: 'lowest' }))).toEqual([2, 3, 4, 5]);
  });

  it("puts reviews from the viewer's platforms first, then newest, with no-platform reviews in the rest", async () => {
    const viewer = await createUser();
    await query('INSERT INTO user_platforms (user_id, platform_id) VALUES ($1, $2)', [
      viewer.id,
      sw.id,
    ]);

    const res = await list(
      { sort: 'my_platforms' },
      { session: await createSessionToken(viewer.id) },
    );
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.body.viewerHasPlatforms).toBe(true);
    expect(res.body.items.map((r) => [r.rating, r.onMyPlatform])).toEqual([
      [3, true], // Switch, newest
      [2, true], // Switch
      [4, false], // no platform: must not sort ahead of the Switch reviews
      [5, false], // PS5
    ]);
  });

  it('falls back to newest and says so when the viewer has no platforms', async () => {
    const viewer = await createUser();
    const res = await list(
      { sort: 'my_platforms' },
      { session: await createSessionToken(viewer.id) },
    );
    expect(res.body.viewerHasPlatforms).toBe(false);
    expect(ratings(res)).toEqual([3, 4, 2, 5]);
  });

  it('requires login for my_platforms', async () => {
    const res = await list({ sort: 'my_platforms' });
    expect(res.status).toBe(401);
  });

  it('filters by platform', async () => {
    const res = await list({ platform: 'switch' });
    expect(ratings(res)).toEqual([3, 2]);
    expect(res.body.total).toBe(2);
  });

  it('paginates', async () => {
    const res = await list({ limit: '3', page: '2' });
    expect(ratings(res)).toEqual([5]);
    expect(res.body.total).toBe(4);
  });

  it('returns 400 for a bad sort and 404 for an unknown game', async () => {
    expect((await list({ sort: 'helpful' })).status).toBe(400);
    expect((await callApi(gameReviewsHandler, { query: { slug: 'nope' } })).status).toBe(404);
  });

  it('returns an empty list for a game with no reviews', async () => {
    await createGame({ title: 'Quiet', slug: 'quiet' });
    const res = await callApi(gameReviewsHandler, { query: { slug: 'quiet' } });
    expect(res.body).toMatchObject({ items: [], total: 0 });
  });
});

describe('PUT /api/reviews/[id]', () => {
  let review;
  beforeEach(async () => {
    review = (await post({ rating: 3, body: 'Fine.', platformId: sw.id })).body.review;
  });

  it('replaces the whole review', async () => {
    const res = await put(review.id, { rating: 5 });
    expect(res.status).toBe(200);
    // Omitted fields are cleared: PUT replaces, it doesn't merge.
    expect(res.body.review).toMatchObject({ id: review.id, rating: 5, body: null, platform: null });
  });

  it("validates the platform against the review's game", async () => {
    const res = await put(review.id, { rating: 4, platformId: pc.id });
    expect(res.status).toBe(400);
    expect(res.body.error.fields.platformId).toMatch(/wasn't released/);
  });

  it("returns 403 for someone else's review, even for an admin", async () => {
    const admin = await createUser({ role: 'admin' });
    const res = await put(
      review.id,
      { rating: 1 },
      { session: await createSessionToken(admin.id) },
    );
    expect(res.status).toBe(403);
    const { rows } = await query('SELECT rating FROM reviews WHERE id = $1', [review.id]);
    expect(rows[0].rating).toBe(3);
  });

  it('returns 404, 400, and 401 where they apply', async () => {
    expect((await put(999999, { rating: 4 })).status).toBe(404);
    expect((await put('abc', { rating: 4 })).status).toBe(404);
    expect((await put(review.id, { rating: 9 })).status).toBe(400);
    expect((await put(review.id, { rating: 4 }, { session: undefined })).status).toBe(401);
  });
});

describe('DELETE /api/reviews/[id]', () => {
  let review;
  beforeEach(async () => {
    review = (await post({ rating: 3 })).body.review;
  });

  it('lets the author delete it and keeps the game on their list', async () => {
    const res = await remove(review.id);
    expect(res.status).toBe(200);
    expect((await query('SELECT 1 FROM reviews')).rowCount).toBe(0);
    const { rows } = await query('SELECT status FROM game_list_entries WHERE user_id = $1', [
      author.id,
    ]);
    expect(rows).toEqual([{ status: 'played' }]);
  });

  it("lets an admin delete anyone's review", async () => {
    const admin = await createUser({ role: 'admin' });
    const res = await remove(review.id, { session: await createSessionToken(admin.id) });
    expect(res.status).toBe(200);
  });

  it('returns 403 for other users, including editors', async () => {
    const editor = await createUser({ role: 'editor' });
    const res = await remove(review.id, { session: await createSessionToken(editor.id) });
    expect(res.status).toBe(403);
    expect((await query('SELECT 1 FROM reviews')).rowCount).toBe(1);
  });

  it('returns 404 for a missing review and 401 when logged out', async () => {
    expect((await remove(999999)).status).toBe(404);
    expect((await remove(review.id, { session: undefined })).status).toBe(401);
  });
});
