import { beforeEach, describe, expect, it } from 'vitest';
import { query } from '@/lib/db';
import { createSessionToken } from '@/lib/auth/session';
import libraryHandler from '@/pages/api/library/index';
import entryHandler from '@/pages/api/library/[gameId]';
import { callApi } from '../helpers/api.js';
import { truncateAll } from '../helpers/db.js';
import { createGame, createReview, createUser, setListStatus } from '../helpers/fixtures.js';

let user;
let session;
let hades;
let portal;

beforeEach(async () => {
  await truncateAll();
  user = await createUser();
  session = await createSessionToken(user.id);
  hades = await createGame({ title: 'Hades', slug: 'hades', coverImageId: 'cob9kr' });
  portal = await createGame({ title: 'Portal', slug: 'portal' });
});

const put = (gameId, body, opts = {}) =>
  callApi(entryHandler, {
    method: 'PUT',
    query: { gameId: String(gameId) },
    body,
    session,
    ...opts,
  });
const remove = (gameId, opts = {}) =>
  callApi(entryHandler, { method: 'DELETE', query: { gameId: String(gameId) }, session, ...opts });
const getLibrary = (query = {}, opts = {}) => callApi(libraryHandler, { query, session, ...opts });

describe('PUT /api/library/[gameId]', () => {
  it('adds a game with 201 and returns the entry', async () => {
    const res = await put(hades.id, { list: 'want_to_play' });

    expect(res.status).toBe(201);
    expect(res.body.entry).toMatchObject({
      gameId: hades.id,
      status: 'want_to_play',
      rating: null,
      game: {
        id: hades.id,
        slug: 'hades',
        title: 'Hades',
        coverUrl: 'https://images.igdb.com/igdb/image/upload/t_cover_big/cob9kr.jpg',
      },
    });
  });

  it('moves a game to another list with 200, keeping one entry', async () => {
    await put(hades.id, { list: 'want_to_play' });
    const res = await put(hades.id, { list: 'playing' });

    expect(res.status).toBe(200);
    expect(res.body.entry.status).toBe('playing');
    const { rows } = await query('SELECT status FROM game_list_entries WHERE user_id = $1', [
      user.id,
    ]);
    expect(rows).toEqual([{ status: 'playing' }]);
  });

  it('treats repeating the same request as a no-op', async () => {
    const first = await put(hades.id, { list: 'played' });
    const again = await put(hades.id, { list: 'played' });

    expect(again.status).toBe(200);
    expect(again.body.entry.updatedAt).toEqual(first.body.entry.updatedAt);
  });

  it('returns 400 for a missing or unknown list name', async () => {
    expect((await put(hades.id, {})).body.error.fields).toEqual({ list: 'List is required.' });
    const res = await put(hades.id, { list: 'finished' });
    expect(res.status).toBe(400);
    expect(res.body.error.fields.list).toMatch(/must be one of/);
  });

  it('returns 404 for a game that does not exist or a malformed id', async () => {
    expect((await put(999999, { list: 'played' })).status).toBe(404);
    expect((await put('abc', { list: 'played' })).body.error).toEqual({
      code: 'NOT_FOUND',
      message: 'Game not found.',
    });
    expect((await put('-1', { list: 'played' })).status).toBe(404);
  });

  it('returns 401 when logged out', async () => {
    const res = await put(hades.id, { list: 'played' }, { session: undefined });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});

describe('DELETE /api/library/[gameId]', () => {
  it('removes the game but keeps the review', async () => {
    await createReview({ userId: user.id, gameId: hades.id, rating: 5 }); // auto-adds to Played

    const res = await remove(hades.id);
    expect(res.status).toBe(200);
    expect((await getLibrary()).body.total).toBe(0);
    const { rowCount } = await query('SELECT 1 FROM reviews WHERE user_id = $1', [user.id]);
    expect(rowCount).toBe(1);
  });

  it('returns 404 when the game is not in the library', async () => {
    const res = await remove(hades.id);
    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('That game is not in your library.');
  });

  it("only touches the logged-in user's library", async () => {
    const other = await createUser();
    await setListStatus(other.id, hades.id, 'playing');

    expect((await remove(hades.id)).status).toBe(404);
    const { rowCount } = await query('SELECT 1 FROM game_list_entries WHERE user_id = $1', [
      other.id,
    ]);
    expect(rowCount).toBe(1);
  });

  it('returns 401 when logged out', async () => {
    expect((await remove(hades.id, { session: undefined })).status).toBe(401);
  });
});

describe('GET /api/library', () => {
  it("returns every entry, newest change first, with the user's ratings", async () => {
    await setListStatus(user.id, portal.id, 'want_to_play');
    await new Promise((resolve) => setTimeout(resolve, 10));
    await createReview({ userId: user.id, gameId: hades.id, rating: 4 });

    const res = await getLibrary();
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.body.total).toBe(2);
    expect(res.body).not.toHaveProperty('page');
    expect(res.body.items.map((e) => [e.game.title, e.status, e.rating])).toEqual([
      ['Hades', 'played', 4],
      ['Portal', 'want_to_play', null],
    ]);
  });

  it('filters by list', async () => {
    await setListStatus(user.id, portal.id, 'want_to_play');
    await setListStatus(user.id, hades.id, 'playing');

    const res = await getLibrary({ list: 'playing' });
    expect(res.body.items.map((e) => e.game.title)).toEqual(['Hades']);
    expect((await getLibrary({ list: 'nope' })).status).toBe(400);
  });

  it("never includes other users' entries", async () => {
    const other = await createUser();
    await setListStatus(other.id, hades.id, 'playing');
    expect((await getLibrary()).body).toEqual({ items: [], total: 0 });
  });

  it('returns 401 when logged out', async () => {
    expect((await getLibrary({}, { session: undefined })).status).toBe(401);
  });
});
