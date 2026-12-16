import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getPool, query } from '@/lib/db';
import { runMigrations } from '../../scripts/lib/migrations.js';
import { truncateAll } from '../helpers/db.js';
import {
  addGameToPlatform,
  createEditorialReview,
  createGame,
  createPlatform,
  createReview,
  createUser,
  setListStatus,
} from '../helpers/fixtures.js';

// Postgres error codes: https://www.postgresql.org/docs/current/errcodes-appendix.html
const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';
const CHECK_VIOLATION = '23514';

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

beforeEach(async () => {
  await truncateAll();
});

describe('migrations', () => {
  it('are recorded, and running them again applies nothing', async () => {
    const { rows } = await query('SELECT filename FROM schema_migrations ORDER BY filename');
    expect(rows.map((row) => row.filename)).toContain('001_init.sql');

    const appliedAgain = await runMigrations(getPool(), { log: () => {} });
    expect(appliedAgain).toEqual([]);
  });

  it('applies new files in order and rolls back a failing one completely', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'atlas-migrations-'));
    await writeFile(path.join(dir, '901_probe_good.sql'), 'CREATE TABLE probe_good (id int);');
    await writeFile(
      path.join(dir, '902_probe_broken.sql'),
      'CREATE TABLE probe_broken (id int);\nSELECT no_such_column FROM probe_broken;',
    );
    const log = vi.fn();
    try {
      await expect(runMigrations(getPool(), { log, dir })).rejects.toThrow(
        /Migration 902_probe_broken\.sql failed and was rolled back/,
      );
      expect(log).toHaveBeenCalledWith('  applied 901_probe_good.sql');

      const tables = await query(
        `SELECT tablename FROM pg_tables WHERE tablename IN ('probe_good', 'probe_broken')`,
      );
      expect(tables.rows.map((row) => row.tablename)).toEqual(['probe_good']);
      const recorded = await query(
        `SELECT filename FROM schema_migrations WHERE filename LIKE '90%' ORDER BY filename`,
      );
      expect(recorded.rows.map((row) => row.filename)).toEqual(['901_probe_good.sql']);
    } finally {
      await query('DROP TABLE IF EXISTS probe_good, probe_broken');
      await query(`DELETE FROM schema_migrations WHERE filename LIKE '90%'`);
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('users', () => {
  it('treats usernames as unique regardless of letter case', async () => {
    await createUser({ username: 'David' });
    await expect(createUser({ username: 'david' })).rejects.toMatchObject({
      code: UNIQUE_VIOLATION,
      constraint: 'users_username_lower_idx',
    });
  });

  it('treats emails as unique regardless of letter case', async () => {
    await createUser({ email: 'Player@Example.com' });
    await expect(createUser({ email: 'player@example.com' })).rejects.toMatchObject({
      code: UNIQUE_VIOLATION,
      constraint: 'users_email_lower_idx',
    });
  });

  it.each(['ab', 'has space', 'dash-name', 'player@example.com'])(
    'rejects the username %j',
    async (username) => {
      await expect(createUser({ username })).rejects.toMatchObject({
        code: CHECK_VIOLATION,
        constraint: 'username_format',
      });
    },
  );

  it('rejects a username longer than 30 characters (the column length stops it first)', async () => {
    await expect(createUser({ username: 'a'.repeat(31) })).rejects.toMatchObject({
      code: '22001', // string_data_right_truncation: value too long for VARCHAR(30)
    });
  });

  it('defaults new accounts to the "user" role', async () => {
    const { rows } = await query(
      `INSERT INTO users (username, email, password_hash) VALUES ('fresh', 'f@example.com', 'x')
       RETURNING role`,
    );
    expect(rows[0].role).toBe('user');
  });
});

describe('reviews', () => {
  it('allows one review per user per game', async () => {
    const user = await createUser();
    const game = await createGame();
    await createReview({ userId: user.id, gameId: game.id });

    await expect(createReview({ userId: user.id, gameId: game.id })).rejects.toMatchObject({
      code: UNIQUE_VIOLATION,
      constraint: 'one_review_per_user_per_game',
    });
  });

  it.each([0, 6])('rejects a rating of %i', async (rating) => {
    const user = await createUser();
    const game = await createGame();
    await expect(createReview({ userId: user.id, gameId: game.id, rating })).rejects.toMatchObject({
      code: CHECK_VIOLATION,
    });
  });

  it('rejects review text longer than 5,000 characters', async () => {
    const user = await createUser();
    const game = await createGame();
    await createReview({ userId: user.id, gameId: game.id, body: 'x'.repeat(5000) });

    const other = await createUser();
    await expect(
      createReview({ userId: other.id, gameId: game.id, body: 'x'.repeat(5001) }),
    ).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  it('accepts a platform the game was released on', async () => {
    const user = await createUser();
    const game = await createGame();
    const switchConsole = await createPlatform({ name: 'Nintendo Switch' });
    await addGameToPlatform(game.id, switchConsole.id);

    const review = await createReview({
      userId: user.id,
      gameId: game.id,
      platformId: switchConsole.id,
    });
    expect(review.platform_id).toBe(switchConsole.id);
  });

  it('rejects a platform the game was never released on', async () => {
    const user = await createUser();
    const game = await createGame();
    const ps5 = await createPlatform({ name: 'PlayStation 5' });
    const switchConsole = await createPlatform({ name: 'Nintendo Switch' });
    await addGameToPlatform(game.id, switchConsole.id);

    await expect(
      createReview({ userId: user.id, gameId: game.id, platformId: ps5.id }),
    ).rejects.toMatchObject({
      code: FOREIGN_KEY_VIOLATION,
      constraint: 'review_platform_is_valid_for_game',
    });
  });

  it('accepts a review with no platform at all', async () => {
    const user = await createUser();
    const game = await createGame();
    const review = await createReview({ userId: user.id, gameId: game.id, platformId: null });
    expect(review.platform_id).toBeNull();
  });
});

describe('auto-add to Played when reviewing', () => {
  it('adds the game to Played if it was on none of the user\u2019s lists', async () => {
    const user = await createUser();
    const game = await createGame();
    await createReview({ userId: user.id, gameId: game.id });

    const { rows } = await query(
      'SELECT status FROM game_list_entries WHERE user_id = $1 AND game_id = $2',
      [user.id, game.id],
    );
    expect(rows).toEqual([{ status: 'played' }]);
  });

  it.each(['playing', 'want_to_play'])(
    'leaves a game that is already on %s where it is',
    async (status) => {
      const user = await createUser();
      const game = await createGame();
      await setListStatus(user.id, game.id, status);
      await createReview({ userId: user.id, gameId: game.id });

      const { rows } = await query(
        'SELECT status FROM game_list_entries WHERE user_id = $1 AND game_id = $2',
        [user.id, game.id],
      );
      expect(rows).toEqual([{ status }]);
    },
  );

  it('does not re-add the game when an existing review is edited', async () => {
    const user = await createUser();
    const game = await createGame();
    const review = await createReview({ userId: user.id, gameId: game.id });
    await query('DELETE FROM game_list_entries WHERE user_id = $1', [user.id]);

    await query('UPDATE reviews SET rating = 2 WHERE id = $1', [review.id]);

    const { rows } = await query('SELECT * FROM game_list_entries WHERE user_id = $1', [user.id]);
    expect(rows).toHaveLength(0);
  });
});

describe('game list entries', () => {
  it('keeps a game on exactly one of a user\u2019s lists', async () => {
    const user = await createUser();
    const game = await createGame();
    await setListStatus(user.id, game.id, 'want_to_play');

    await expect(setListStatus(user.id, game.id, 'playing')).rejects.toMatchObject({
      code: UNIQUE_VIOLATION,
    });
  });

  it('rejects a list name that is not one of the three lists', async () => {
    const user = await createUser();
    const game = await createGame();
    await expect(setListStatus(user.id, game.id, 'abandoned')).rejects.toMatchObject({
      code: '22P02', // invalid input value for the list_status enum
    });
  });
});

describe('editorial reviews', () => {
  it.each([1, 3, 4.5, 5])('accepts a score of %s', async (score) => {
    const game = await createGame();
    const review = await createEditorialReview({ gameId: game.id, score });
    expect(Number(review.score)).toBe(score);
  });

  it.each([4.3, 2.7])('rejects %s because it is not a whole or half point', async (score) => {
    const game = await createGame();
    await expect(createEditorialReview({ gameId: game.id, score })).rejects.toMatchObject({
      code: CHECK_VIOLATION,
      constraint: 'editorial_score_half_steps',
    });
  });

  it.each([0.5, 5.5])('rejects %s because it is outside 1 to 5', async (score) => {
    const game = await createGame();
    await expect(createEditorialReview({ gameId: game.id, score })).rejects.toMatchObject({
      code: CHECK_VIOLATION,
    });
  });

  it('allows only one editorial review per game', async () => {
    const game = await createGame();
    await createEditorialReview({ gameId: game.id });
    await expect(createEditorialReview({ gameId: game.id })).rejects.toMatchObject({
      code: UNIQUE_VIOLATION,
    });
  });
});

describe('updated_at trigger', () => {
  // Each case: a table, how to create one row, and an UPDATE that touches it.
  const cases = [
    {
      table: 'users',
      create: async () => (await createUser()).id,
      update: (id) => query('UPDATE users SET bio = $2 WHERE id = $1', [id, 'New bio']),
      select: (id) => query('SELECT created_at, updated_at FROM users WHERE id = $1', [id]),
    },
    {
      table: 'games',
      create: async () => (await createGame()).id,
      update: (id) => query('UPDATE games SET title = $2 WHERE id = $1', [id, 'Renamed']),
      select: (id) => query('SELECT created_at, updated_at FROM games WHERE id = $1', [id]),
    },
    {
      table: 'editorial_reviews',
      create: async () => (await createEditorialReview({ gameId: (await createGame()).id })).id,
      update: (id) => query('UPDATE editorial_reviews SET body = $2 WHERE id = $1', [id, 'Edit']),
      select: (id) =>
        query(
          'SELECT published_at AS created_at, updated_at FROM editorial_reviews WHERE id = $1',
          [id],
        ),
    },
    {
      table: 'reviews',
      create: async () =>
        (await createReview({ userId: (await createUser()).id, gameId: (await createGame()).id }))
          .id,
      update: (id) => query('UPDATE reviews SET rating = 1 WHERE id = $1', [id]),
      select: (id) => query('SELECT created_at, updated_at FROM reviews WHERE id = $1', [id]),
    },
  ];

  it.each(cases)(
    'moves updated_at forward on $table, leaving the creation time alone',
    async (c) => {
      const id = await c.create();
      const before = (await c.select(id)).rows[0];

      // now() is fixed per statement, so wait a moment to get a visibly later timestamp.
      await pause(20);
      await c.update(id);
      const after = (await c.select(id)).rows[0];

      expect(after.updated_at.getTime()).toBeGreaterThan(before.updated_at.getTime());
      expect(after.created_at.getTime()).toBe(before.created_at.getTime());
    },
  );

  it('moves updated_at forward on game_list_entries, leaving added_at alone', async () => {
    const user = await createUser();
    const game = await createGame();
    const before = await setListStatus(user.id, game.id, 'want_to_play');

    await pause(20);
    const { rows } = await query(
      `UPDATE game_list_entries SET status = 'playing'
       WHERE user_id = $1 AND game_id = $2 RETURNING added_at, updated_at`,
      [user.id, game.id],
    );

    expect(rows[0].updated_at.getTime()).toBeGreaterThan(before.updated_at.getTime());
    expect(rows[0].added_at.getTime()).toBe(before.added_at.getTime());
  });
});

describe('game_stats view', () => {
  it('summarizes ratings as plain numbers, with a per-star histogram', async () => {
    const game = await createGame();
    for (const rating of [5, 4, 4]) {
      await createReview({ userId: (await createUser()).id, gameId: game.id, rating });
    }
    await createEditorialReview({ gameId: game.id, score: 4.5 });

    const { rows } = await query('SELECT * FROM game_stats WHERE game_id = $1', [game.id]);
    expect(rows[0]).toEqual({
      game_id: game.id,
      avg_user_rating: 4.33,
      review_count: 3,
      rating_1_count: 0,
      rating_2_count: 0,
      rating_3_count: 0,
      rating_4_count: 2,
      rating_5_count: 1,
      editorial_score: 4.5,
    });
  });

  it('reports zero reviews and no average for a game nobody has rated', async () => {
    const game = await createGame();
    const { rows } = await query('SELECT * FROM game_stats WHERE game_id = $1', [game.id]);
    expect(rows[0]).toMatchObject({
      avg_user_rating: null,
      review_count: 0,
      rating_5_count: 0,
      editorial_score: null,
    });
  });
});

describe('deleting rows', () => {
  it('removes a deleted user\u2019s reviews and list entries but keeps their editorial text', async () => {
    const editor = await createUser({ role: 'editor' });
    const game = await createGame();
    await createReview({ userId: editor.id, gameId: game.id });
    await createEditorialReview({ gameId: game.id, authorId: editor.id });

    await query('DELETE FROM users WHERE id = $1', [editor.id]);

    const reviews = await query('SELECT * FROM reviews WHERE user_id = $1', [editor.id]);
    const entries = await query('SELECT * FROM game_list_entries WHERE user_id = $1', [editor.id]);
    const editorial = await query('SELECT author_id FROM editorial_reviews WHERE game_id = $1', [
      game.id,
    ]);
    expect(reviews.rows).toHaveLength(0);
    expect(entries.rows).toHaveLength(0);
    expect(editorial.rows).toEqual([{ author_id: null }]);
  });

  it('removes everything attached to a deleted game', async () => {
    const user = await createUser();
    const game = await createGame();
    const platform = await createPlatform();
    await addGameToPlatform(game.id, platform.id);
    await createReview({ userId: user.id, gameId: game.id, platformId: platform.id });

    await query('DELETE FROM games WHERE id = $1', [game.id]);

    const leftovers = await query(
      `SELECT (SELECT count(*) FROM reviews)           AS reviews,
              (SELECT count(*) FROM game_list_entries) AS entries,
              (SELECT count(*) FROM game_platforms)    AS game_platforms`,
    );
    expect(leftovers.rows[0]).toEqual({ reviews: 0, entries: 0, game_platforms: 0 });
  });

  it('refuses to delete a platform that reviews still point at', async () => {
    const user = await createUser();
    const game = await createGame();
    const platform = await createPlatform();
    await addGameToPlatform(game.id, platform.id);
    await createReview({ userId: user.id, gameId: game.id, platformId: platform.id });

    await expect(query('DELETE FROM platforms WHERE id = $1', [platform.id])).rejects.toMatchObject(
      { code: FOREIGN_KEY_VIOLATION },
    );
  });
});
