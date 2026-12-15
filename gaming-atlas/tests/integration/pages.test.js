import { beforeEach, describe, expect, it } from 'vitest';
import { createSessionToken, SESSION_COOKIE } from '@/lib/auth/session';
import { listRecentReviews } from '@/lib/queries/reviews';
import { getServerSideProps as homeProps } from '@/pages/index';
import { getServerSideProps as loginProps } from '@/pages/login';
import { getServerSideProps as registerProps } from '@/pages/register';
import { truncateAll } from '../helpers/db.js';
import { createGame, createReview, createUser, setListStatus } from '../helpers/fixtures.js';
import { query } from '@/lib/db';

// getServerSideProps receives a context with the request; only cookies matter here.
const context = ({ session, query: params = {}, url = '/' } = {}) => ({
  req: { cookies: session ? { [SESSION_COOKIE]: session } : {}, headers: {} },
  res: {},
  query: params,
  resolvedUrl: url,
});

async function backdate(reviewId, isoTime) {
  await query('UPDATE reviews SET created_at = $2 WHERE id = $1', [reviewId, isoTime]);
}

beforeEach(truncateAll);

describe('listRecentReviews', () => {
  it('returns the newest written reviews with their game, skipping rating-only ones', async () => {
    const reader = await createUser({ username: 'reader' });
    const [a, b, c] = await Promise.all([
      createGame({ title: 'Alpha', slug: 'alpha', coverImageId: 'co1' }),
      createGame({ title: 'Beta', slug: 'beta' }),
      createGame({ title: 'Gamma', slug: 'gamma' }),
    ]);
    const older = await createReview({
      userId: reader.id,
      gameId: a.id,
      rating: 5,
      body: 'Older.',
    });
    const newer = await createReview({
      userId: reader.id,
      gameId: b.id,
      rating: 3,
      body: 'Newer.',
    });
    const silent = await createReview({ userId: reader.id, gameId: c.id, rating: 4 });
    await backdate(older.id, '2026-12-01T00:00:00Z');
    await backdate(newer.id, '2026-12-02T00:00:00Z');
    await backdate(silent.id, '2026-12-03T00:00:00Z');

    const reviews = await listRecentReviews({ limit: 6 });
    expect(reviews.map((r) => r.body)).toEqual(['Newer.', 'Older.']);
    expect(reviews[1]).toMatchObject({
      rating: 5,
      user: { username: 'reader' },
      game: {
        slug: 'alpha',
        title: 'Alpha',
        coverUrl: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co1.jpg',
      },
    });
  });

  it('honors the limit', async () => {
    const reader = await createUser();
    for (let i = 0; i < 4; i += 1) {
      const game = await createGame();
      await createReview({ userId: reader.id, gameId: game.id, body: `Review ${i}` });
    }
    expect(await listRecentReviews({ limit: 3 })).toHaveLength(3);
  });
});

describe('home page data', () => {
  it('gives a visitor the top-rated games, recent reviews, and no Playing strip', async () => {
    const reader = await createUser({ username: 'reader' });
    const good = await createGame({ title: 'Good', slug: 'good' });
    const better = await createGame({ title: 'Better', slug: 'better' });
    await createGame({ title: 'Unrated', slug: 'unrated' });
    await createReview({ userId: reader.id, gameId: good.id, rating: 3, body: 'Fine.' });
    await createReview({ userId: reader.id, gameId: better.id, rating: 5 });

    const { props } = await homeProps(context());
    expect(props.sessionUser).toBeNull();
    expect(props.continuePlaying).toBeNull();
    expect(props.gameCount).toBe(3);
    expect(props.topRated.map((g) => g.slug)).toEqual(['better', 'good', 'unrated']);
    expect(props.recentReviews.map((r) => r.body)).toEqual(['Fine.']);
    // Plain JSON only: Next can't serialize Date objects.
    expect(typeof props.recentReviews[0].createdAt).toBe('string');
  });

  it("adds the signed-in user's Playing list", async () => {
    const player = await createUser({ username: 'player' });
    const now = await createGame({ title: 'Now Playing', slug: 'now-playing' });
    const done = await createGame({ title: 'Finished', slug: 'finished' });
    await setListStatus(player.id, now.id, 'playing');
    await setListStatus(player.id, done.id, 'played');

    const { props } = await homeProps(context({ session: await createSessionToken(player.id) }));
    expect(props.sessionUser).toMatchObject({ username: 'player' });
    expect(props.continuePlaying.map((e) => e.game.slug)).toEqual(['now-playing']);
    expect(typeof props.continuePlaying[0].updatedAt).toBe('string');
  });

  it('shows an empty Playing strip (not none) to a user with nothing on it', async () => {
    const player = await createUser();
    const { props } = await homeProps(context({ session: await createSessionToken(player.id) }));
    expect(props.continuePlaying).toEqual([]);
  });
});

describe('login and register pages', () => {
  it('render for visitors, with a safe destination', async () => {
    const result = await loginProps(context({ query: { next: '//evil.example' } }));
    expect(result).toEqual({ props: { sessionUser: null, next: '/library' } });

    const kept = await registerProps(context({ query: { next: '/games/hades' } }));
    expect(kept.props.next).toBe('/games/hades');
  });

  it('send a signed-in user straight on to where they were going', async () => {
    const player = await createUser();
    const session = await createSessionToken(player.id);
    const result = await loginProps(context({ session, query: { next: '/games/hades' } }));
    expect(result).toEqual({ redirect: { destination: '/games/hades', permanent: false } });
  });
});
