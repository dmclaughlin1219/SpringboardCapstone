import { beforeEach, describe, expect, it } from 'vitest';
import { query } from '@/lib/db';
import login from '@/pages/api/auth/login';
import { loginLimiter } from '@/lib/auth/rateLimit';
import { loadDemoData, removeAllDemoContent, seedDemoContent } from '../../scripts/lib/seedDemo.js';
import { callApi } from '../helpers/api.js';
import { truncateAll } from '../helpers/db.js';
import { addGameToPlatform, createGame, createPlatform, createUser } from '../helpers/fixtures.js';

const quiet = { log: () => {}, warn: () => {} };

const data = {
  users: [
    { username: 'demo_one', bio: 'First.', platforms: ['switch'] },
    { username: 'demo_two', bio: 'Second.', platforms: ['ps5', 'missing-platform'] },
  ],
  reviews: [
    { user: 'demo_one', game: 'hades', rating: 5, platform: 'switch', body: 'Great.' },
    { user: 'demo_two', game: 'hades', rating: 3, platform: 'pc', body: 'Fine.' },
    { user: 'demo_two', game: 'not-imported', rating: 4, platform: null, body: 'Skipped.' },
  ],
  ratings: [{ user: 'demo_one', game: 'portal', rating: 4 }],
  lists: [
    { user: 'demo_two', game: 'portal', status: 'want_to_play' },
    { user: 'demo_one', game: 'hades', status: 'playing' },
  ],
};

beforeEach(async () => {
  await truncateAll();
  loginLimiter.clear();
  const hades = await createGame({ title: 'Hades', slug: 'hades' });
  await createGame({ title: 'Portal', slug: 'portal' });
  const sw = await createPlatform({ name: 'Nintendo Switch', slug: 'switch', family: 'Nintendo' });
  await createPlatform({ name: 'PlayStation 5', slug: 'ps5', family: 'PlayStation' });
  await createPlatform({ name: 'PC', slug: 'pc', family: 'PC' });
  await addGameToPlatform(hades.id, sw.id);
});

async function snapshot() {
  const { rows } = await query(
    `SELECT u.username, g.slug, r.rating, p.slug AS platform, r.body
     FROM reviews r JOIN users u ON u.id = r.user_id JOIN games g ON g.id = r.game_id
     LEFT JOIN platforms p ON p.id = r.platform_id ORDER BY u.username, g.slug`,
  );
  return rows;
}

describe('seedDemoContent', () => {
  it('creates demo users, reviews, and lists, skipping what this database lacks', async () => {
    const warnings = [];
    const counts = await seedDemoContent(data, { log: () => {}, warn: (m) => warnings.push(m) });

    expect(counts).toEqual({ users: 2, reviews: 3, listEntries: 2 });
    expect(await snapshot()).toEqual([
      { username: 'demo_one', slug: 'hades', rating: 5, platform: 'switch', body: 'Great.' },
      { username: 'demo_one', slug: 'portal', rating: 4, platform: null, body: null },
      // Hades isn't on PC in this database, so the platform is dropped, not the review.
      { username: 'demo_two', slug: 'hades', rating: 3, platform: null, body: 'Fine.' },
    ]);
    expect(warnings.join('\n')).toMatch(/not-imported/);
    expect(warnings.join('\n')).toMatch(/not released on pc/);

    // An explicit list entry overrides the Played status the review trigger added.
    const { rows } = await query(
      `SELECT u.username, g.slug, le.status FROM game_list_entries le
       JOIN users u ON u.id = le.user_id JOIN games g ON g.id = le.game_id ORDER BY 1, 2`,
    );
    expect(rows).toEqual([
      { username: 'demo_one', slug: 'hades', status: 'playing' },
      { username: 'demo_one', slug: 'portal', status: 'played' },
      { username: 'demo_two', slug: 'hades', status: 'played' },
      { username: 'demo_two', slug: 'portal', status: 'want_to_play' },
    ]);
  });

  it('spreads review dates over the past and never in the future', async () => {
    await seedDemoContent(data, quiet);
    const { rows } = await query(
      'SELECT max(created_at) < now() AS past, count(DISTINCT created_at)::int AS n FROM reviews',
    );
    expect(rows[0]).toEqual({ past: true, n: 3 });
  });

  it('replaces the demo content on a second run instead of duplicating it', async () => {
    await seedDemoContent(data, quiet);
    await seedDemoContent(data, quiet);
    const { rows } = await query('SELECT count(*)::int AS users FROM users');
    expect(rows[0].users).toBe(2);
    expect(await snapshot()).toHaveLength(3);
  });

  it('creates accounts that cannot be logged into', async () => {
    await seedDemoContent(data, quiet);
    const res = await callApi(login, {
      method: 'POST',
      body: { email: 'demo_one@demo.gaming-atlas.invalid', password: '!demo-account-no-login' },
    });
    expect(res.status).toBe(401);
  });

  it('removes only demo accounts', async () => {
    const real = await createUser({ username: 'real_person' });
    await seedDemoContent(data, quiet);

    expect(await removeAllDemoContent()).toBe(2);
    const { rows } = await query('SELECT id FROM users');
    expect(rows).toEqual([{ id: real.id }]);
    expect(await snapshot()).toEqual([]);
  });

  it("refuses to take over a real account's username and changes nothing", async () => {
    await createUser({ username: 'demo_two' });
    await expect(seedDemoContent(data, quiet)).rejects.toThrow(/real account already uses/);
    expect((await query('SELECT 1 FROM users')).rowCount).toBe(1);
  });

  it('stops when none of the games have been imported', async () => {
    await query('TRUNCATE games CASCADE');
    await expect(seedDemoContent(data, quiet)).rejects.toThrow(/db:import/);
  });

  it('ships a demo data file that passes validation', async () => {
    const shipped = await loadDemoData();
    expect(shipped.users.length).toBeGreaterThanOrEqual(10);
    expect(shipped.reviews.every((r) => r.body.trim().length > 0)).toBe(true);
    // One review per user per game across written reviews and ratings.
    const keys = [...shipped.reviews, ...shipped.ratings].map((r) => `${r.user}:${r.game}`);
    expect(new Set(keys).size).toBe(keys.length);
    const names = new Set(shipped.users.map((u) => u.username));
    expect(
      [...shipped.reviews, ...shipped.ratings, ...shipped.lists].every((e) => names.has(e.user)),
    ).toBe(true);
  });
});
