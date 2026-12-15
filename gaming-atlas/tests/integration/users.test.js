import { beforeEach, describe, expect, it } from 'vitest';
import { query } from '@/lib/db';
import { createSessionToken } from '@/lib/auth/session';
import usersHandler from '@/pages/api/users/index';
import profileHandler from '@/pages/api/users/[username]/index';
import userLibraryHandler from '@/pages/api/users/[username]/library';
import userReviewsHandler from '@/pages/api/users/[username]/reviews';
import meHandler from '@/pages/api/me/index';
import myPlatformsHandler from '@/pages/api/me/platforms';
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

let alice;
let bob;
let carol;
let games;
let switchPlatform;

beforeEach(async () => {
  await truncateAll();
  alice = await createUser({ username: 'alice', bio: 'Speedrunner.' });
  bob = await createUser({ username: 'Bob', role: 'editor' });
  carol = await createUser({ username: 'carol' });
  switchPlatform = await createPlatform({
    name: 'Nintendo Switch',
    slug: 'switch',
    family: 'Nintendo',
  });
  games = await Promise.all([
    createGame({ title: 'Hades', slug: 'hades' }),
    createGame({ title: 'Portal', slug: 'portal' }),
    createGame({ title: 'Celeste', slug: 'celeste' }),
  ]);
  await addGameToPlatform(games[0].id, switchPlatform.id);

  // Alice: 2 reviews (avg 4.5), lists: 2 played (from reviews), 1 want_to_play.
  await createReview({
    userId: alice.id,
    gameId: games[0].id,
    rating: 5,
    platformId: switchPlatform.id,
    body: 'Loved it',
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  await createReview({ userId: alice.id, gameId: games[1].id, rating: 4 });
  await setListStatus(alice.id, games[2].id, 'want_to_play');
  // Bob: 1 review. Carol: nothing.
  await createReview({ userId: bob.id, gameId: games[0].id, rating: 3 });
});

describe('GET /api/users/[username]', () => {
  it('returns the public profile with list counts and review stats', async () => {
    const res = await callApi(profileHandler, { query: { username: 'alice' } });

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({
      id: alice.id,
      username: 'alice',
      role: 'user',
      bio: 'Speedrunner.',
      avatarUrl: null,
      memberSince: expect.any(String),
      listCounts: { played: 2, playing: 0, wantToPlay: 1, total: 3 },
      reviewCount: 2,
      avgRatingGiven: 4.5,
    });
  });

  it('never exposes the email or password hash', async () => {
    const res = await callApi(profileHandler, { query: { username: 'alice' } });
    expect(JSON.stringify(res.body)).not.toMatch(/email|password|hash|@example\.com/i);
  });

  it('matches the username without regard to case', async () => {
    const res = await callApi(profileHandler, { query: { username: 'BOB' } });
    expect(res.body.user.username).toBe('Bob');
  });

  it('shows zeros and a null average for a user with no activity', async () => {
    const res = await callApi(profileHandler, { query: { username: 'carol' } });
    expect(res.body.user).toMatchObject({
      listCounts: { played: 0, playing: 0, wantToPlay: 0, total: 0 },
      reviewCount: 0,
      avgRatingGiven: null,
    });
  });

  it('returns 404 for unknown or malformed usernames', async () => {
    expect((await callApi(profileHandler, { query: { username: 'nobody' } })).status).toBe(404);
    expect((await callApi(profileHandler, { query: { username: 'no spaces' } })).status).toBe(404);
  });
});

describe('GET /api/users/[username]/library', () => {
  it("returns a page of the user's library and can filter by list", async () => {
    const all = await callApi(userLibraryHandler, { query: { username: 'alice', limit: '2' } });
    expect(all.body).toMatchObject({ page: 1, limit: 2, total: 3 });
    expect(all.body.items).toHaveLength(2);

    const want = await callApi(userLibraryHandler, {
      query: { username: 'alice', list: 'want_to_play' },
    });
    expect(want.body.items.map((e) => e.game.title)).toEqual(['Celeste']);
    expect(want.body.total).toBe(1);
  });

  it('returns 404 for an unknown user and 400 for a bad list', async () => {
    expect((await callApi(userLibraryHandler, { query: { username: 'nobody' } })).status).toBe(404);
    expect(
      (await callApi(userLibraryHandler, { query: { username: 'alice', list: 'x' } })).status,
    ).toBe(400);
  });
});

describe('GET /api/users/[username]/reviews', () => {
  it("returns the user's reviews newest first with game and platform", async () => {
    const res = await callApi(userReviewsHandler, { query: { username: 'alice' } });

    expect(res.body.total).toBe(2);
    expect(res.body.items.map((r) => r.game.title)).toEqual(['Portal', 'Hades']);
    expect(res.body.items[1]).toMatchObject({
      rating: 5,
      body: 'Loved it',
      platform: { id: switchPlatform.id, name: 'Nintendo Switch', slug: 'switch' },
      game: { slug: 'hades', title: 'Hades' },
    });
    expect(res.body.items[0].platform).toBeNull();
  });

  it('returns 404 for an unknown user', async () => {
    expect((await callApi(userReviewsHandler, { query: { username: 'nobody' } })).status).toBe(404);
  });
});

describe('GET /api/users', () => {
  const listUsers = async (query) =>
    callApi(usersHandler, { query, session: await createSessionToken(carol.id) });

  it('requires login', async () => {
    const res = await callApi(usersHandler, {});
    expect(res.status).toBe(401);
  });

  it('sorts by username A to Z by default, ignoring case', async () => {
    const res = await listUsers({});
    expect(res.body.items.map((u) => u.username)).toEqual(['alice', 'Bob', 'carol']);
    expect(res.body).toMatchObject({ page: 1, limit: 24, total: 3 });
    expect(res.body.items[0]).toEqual({
      username: 'alice',
      role: 'user',
      avatarUrl: null,
      memberSince: expect.any(String),
      reviewCount: 2,
      libraryCount: 3,
    });
  });

  it('sorts by most reviews', async () => {
    const res = await listUsers({ sort: 'reviews' });
    expect(res.body.items.map((u) => [u.username, u.reviewCount])).toEqual([
      ['alice', 2],
      ['Bob', 1],
      ['carol', 0],
    ]);
  });

  it('sorts by newest members', async () => {
    await query(`UPDATE users SET created_at = now() + interval '1 day' WHERE id = $1`, [alice.id]);
    const res = await listUsers({ sort: 'newest' });
    expect(res.body.items[0].username).toBe('alice');
  });

  it('paginates and rejects unknown sorts', async () => {
    const res = await listUsers({ limit: '1', page: '2' });
    expect(res.body.items.map((u) => u.username)).toEqual(['Bob']);
    expect((await listUsers({ sort: 'karma' })).status).toBe(400);
  });
});

describe('PATCH /api/me', () => {
  const patch = async (body, user = carol) =>
    callApi(meHandler, {
      method: 'PATCH',
      body,
      session: user && (await createSessionToken(user.id)),
    });

  it('updates the bio and avatar and returns the profile', async () => {
    const res = await patch({
      bio: '  Collector of RPGs.  ',
      avatarUrl: 'https://example.com/me.png',
    });

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      username: 'carol',
      bio: 'Collector of RPGs.',
      avatarUrl: 'https://example.com/me.png',
    });
  });

  it('only changes the fields that are sent', async () => {
    await patch({ bio: 'First', avatarUrl: 'https://example.com/a.png' });
    const res = await patch({ bio: 'Second' });
    expect(res.body.user).toMatchObject({ bio: 'Second', avatarUrl: 'https://example.com/a.png' });
  });

  it('clears fields with null, and a blank bio counts as none', async () => {
    await patch({ bio: 'Something', avatarUrl: 'https://example.com/a.png' });
    const res = await patch({ bio: '   ', avatarUrl: null });
    expect(res.body.user).toMatchObject({ bio: null, avatarUrl: null });
  });

  it.each([
    [{ avatarUrl: 'http://example.com/a.png' }, 'avatarUrl'],
    [{ avatarUrl: 'javascript:alert(1)' }, 'avatarUrl'],
    [{ avatarUrl: `https://example.com/${'a'.repeat(500)}` }, 'avatarUrl'],
    [{ bio: 'x'.repeat(501) }, 'bio'],
    [{ bio: 42 }, 'bio'],
    [{}, '_'],
  ])('rejects %j', async (body, field) => {
    const res = await patch(body);
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toHaveProperty(field);
  });

  it('ignores attempts to change other columns', async () => {
    await patch({ bio: 'hi', role: 'admin', username: 'hacker' });
    const { rows } = await query('SELECT username, role FROM users WHERE id = $1', [carol.id]);
    expect(rows[0]).toEqual({ username: 'carol', role: 'user' });
  });

  it('returns 401 when logged out', async () => {
    expect((await patch({ bio: 'x' }, null)).status).toBe(401);
  });
});

describe('PUT /api/me/platforms', () => {
  const putPlatforms = async (body, user = carol) =>
    callApi(myPlatformsHandler, {
      method: 'PUT',
      body,
      session: user && (await createSessionToken(user.id)),
    });

  it('replaces the whole set and returns it', async () => {
    const pc = await createPlatform({ name: 'PC', slug: 'pc', family: 'PC' });
    await putPlatforms({ platformIds: [pc.id] });
    const res = await putPlatforms({ platformIds: [switchPlatform.id, switchPlatform.id] });

    expect(res.status).toBe(200);
    expect(res.body.platforms).toEqual([
      { id: switchPlatform.id, name: 'Nintendo Switch', slug: 'switch', family: 'Nintendo' },
    ]);
  });

  it('clears the set with an empty list', async () => {
    await putPlatforms({ platformIds: [switchPlatform.id] });
    expect((await putPlatforms({ platformIds: [] })).body.platforms).toEqual([]);
  });

  it('rejects unknown platform ids and leaves the old set untouched', async () => {
    await putPlatforms({ platformIds: [switchPlatform.id] });
    const res = await putPlatforms({ platformIds: [switchPlatform.id, 99999] });

    expect(res.status).toBe(400);
    expect(res.body.error.fields).toEqual({ platformIds: 'Unknown platform id: 99999.' });
    const { rows } = await query('SELECT platform_id FROM user_platforms WHERE user_id = $1', [
      carol.id,
    ]);
    expect(rows).toEqual([{ platform_id: switchPlatform.id }]);
  });

  it('rejects a body that is not a list of ids', async () => {
    expect((await putPlatforms({ platformIds: 'switch' })).status).toBe(400);
    expect((await putPlatforms({ platformIds: [1.5] })).status).toBe(400);
    expect((await putPlatforms({})).status).toBe(400);
  });

  it('returns 401 when logged out', async () => {
    expect((await putPlatforms({ platformIds: [] }, null)).status).toBe(401);
  });
});
