import { beforeEach, describe, expect, it } from 'vitest';
import { createSessionToken, SESSION_COOKIE } from '@/lib/auth/session';
import { getServerSideProps as browseProps } from '@/pages/games/index';
import { getServerSideProps as gameProps } from '@/pages/games/[slug]';
import { getServerSideProps as libraryProps } from '@/pages/library';
import { getServerSideProps as profileRedirect } from '@/pages/profile';
import { getServerSideProps as settingsProps } from '@/pages/settings';
import { getServerSideProps as publicProfileProps } from '@/pages/u/[username]';
import { getServerSideProps as usersProps } from '@/pages/users/index';
import { truncateAll } from '../helpers/db.js';
import {
  addGameToGenre,
  addGameToPlatform,
  createGame,
  createGenre,
  createPlatform,
  createReview,
  createUser,
  setListStatus,
} from '../helpers/fixtures.js';

const context = ({ session, query = {}, params = {}, url = '/' } = {}) => ({
  req: { cookies: session ? { [SESSION_COOKIE]: session } : {}, headers: {} },
  res: {},
  query,
  params,
  resolvedUrl: url,
});

const signedIn = async (user) => createSessionToken(user.id);

beforeEach(truncateAll);

describe('browse page data', () => {
  async function catalog() {
    const pc = await createPlatform({ name: 'PC', slug: 'win', family: 'PC' });
    const nsw = await createPlatform({
      name: 'Nintendo Switch',
      slug: 'switch',
      family: 'Nintendo',
    });
    const indie = await createGenre({ name: 'Indie', slug: 'indie' });
    const celeste = await createGame({ title: 'Celeste', slug: 'celeste' });
    const doom = await createGame({ title: 'Doom', slug: 'doom' });
    await addGameToPlatform(celeste.id, pc.id);
    await addGameToPlatform(celeste.id, nsw.id);
    await addGameToPlatform(doom.id, pc.id);
    await addGameToGenre(celeste.id, indie.id);
    return { celeste, doom };
  }

  it('lists games with the filter options and the default sort', async () => {
    await catalog();
    const { props } = await browseProps(context());
    expect(props.invalidQuery).toBe(false);
    expect(props.filters).toEqual({ q: null, platform: [], genre: [], sort: 'rating', page: 1 });
    expect(props.results.total).toBe(2);
    expect(props.platforms.map((p) => p.slug).sort()).toEqual(['switch', 'win']);
    expect(props.genres.map((g) => g.slug)).toEqual(['indie']);
    expect(props.sessionUser).toBeNull();
  });

  it('applies search, platform, and genre filters from the URL', async () => {
    await catalog();
    const { props } = await browseProps(
      context({ query: { platform: 'switch', genre: 'indie', sort: 'title' } }),
    );
    expect(props.filters).toMatchObject({ platform: ['switch'], genre: ['indie'], sort: 'title' });
    expect(props.results.items.map((g) => g.slug)).toEqual(['celeste']);

    const search = await browseProps(context({ query: { q: 'doom' } }));
    expect(search.props.filters).toMatchObject({ q: 'doom', sort: 'relevance' });
    expect(search.props.results.items.map((g) => g.slug)).toEqual(['doom']);
  });

  it('shows an empty, flagged result for a malformed URL instead of failing', async () => {
    await catalog();
    const { props } = await browseProps(context({ query: { sort: 'loudest', page: '-2' } }));
    expect(props.invalidQuery).toBe(true);
    expect(props.results).toEqual({ items: [], total: 0 });
    expect(props.platforms).toHaveLength(2);
  });
});

describe('game page data', () => {
  it('is a 404 for an unknown or malformed slug', async () => {
    expect(await gameProps(context({ params: { slug: 'no-such-game' } }))).toEqual({
      notFound: true,
    });
    expect(await gameProps(context({ params: { slug: 'Bad Slug!' } }))).toEqual({
      notFound: true,
    });
  });

  it('includes the reviews and, for a signed-in viewer, their list and review', async () => {
    const game = await createGame({ title: 'Hades', slug: 'hades' });
    const viewer = await createUser({ username: 'viewer' });
    const other = await createUser({ username: 'other' });
    await setListStatus(viewer.id, game.id, 'playing');
    await createReview({ userId: viewer.id, gameId: game.id, rating: 5, body: 'Mine.' });
    await createReview({ userId: other.id, gameId: game.id, rating: 3, body: 'Theirs.' });

    const visitor = await gameProps(context({ params: { slug: 'hades' } }));
    expect(visitor.props.game).toMatchObject({ slug: 'hades', myListStatus: null, myReview: null });
    expect(visitor.props.reviews).toMatchObject({ total: 2, page: 1 });

    const { props } = await gameProps(
      context({ session: await signedIn(viewer), params: { slug: 'hades' } }),
    );
    expect(props.sessionUser).toMatchObject({ username: 'viewer' });
    expect(props.game.myListStatus).toBe('playing');
    expect(props.game.myReview).toMatchObject({ rating: 5, body: 'Mine.' });
    expect(typeof props.game.myReview.createdAt).toBe('string');
  });
});

describe('library page data', () => {
  it('sends a visitor to log in, coming back afterwards', async () => {
    expect(await libraryProps(context({ url: '/library' }))).toEqual({
      redirect: { destination: '/login?next=%2Flibrary', permanent: false },
    });
  });

  it("hands over the viewer's whole library as libraryEntries", async () => {
    const viewer = await createUser();
    const a = await createGame({ slug: 'a-game' });
    const b = await createGame({ slug: 'b-game' });
    await setListStatus(viewer.id, a.id, 'played');
    await setListStatus(viewer.id, b.id, 'want_to_play');

    const { props } = await libraryProps(context({ session: await signedIn(viewer) }));
    expect(props.libraryEntries).toHaveLength(2);
    expect(Object.fromEntries(props.libraryEntries.map((e) => [e.game.slug, e.status]))).toEqual({
      'a-game': 'played',
      'b-game': 'want_to_play',
    });
  });
});

describe('profile pages', () => {
  it('/profile goes to your public profile, or to log in', async () => {
    const viewer = await createUser({ username: 'map_reader' });
    expect(await profileRedirect(context({ session: await signedIn(viewer) }))).toEqual({
      redirect: { destination: '/u/map_reader', permanent: false },
    });
    expect((await profileRedirect(context({ url: '/profile' }))).redirect.destination).toBe(
      '/login?next=%2Fprofile',
    );
  });

  it('is a 404 for a member who does not exist', async () => {
    expect(await publicProfileProps(context({ params: { username: 'nobody_here' } }))).toEqual({
      notFound: true,
    });
    expect(await publicProfileProps(context({ params: { username: 'x' } }))).toEqual({
      notFound: true,
    });
  });

  it("shows a member's shelves and reviews to anyone", async () => {
    const member = await createUser({ username: 'shelf_keeper', bio: 'Retro fan.' });
    const game = await createGame({ slug: 'shelved' });
    await setListStatus(member.id, game.id, 'playing');
    await createReview({ userId: member.id, gameId: game.id, rating: 4, body: 'Good.' });

    const { props } = await publicProfileProps(context({ params: { username: 'shelf_keeper' } }));
    expect(props.sessionUser).toBeNull();
    expect(props.profile).toMatchObject({ username: 'shelf_keeper', bio: 'Retro fan.' });
    expect(props.profile).not.toHaveProperty('email');
    expect(props.shelves.playing.items.map((e) => e.game.slug)).toEqual(['shelved']);
    expect(props.shelves.played.total).toBe(0);
    expect(props.reviews.items.map((r) => r.body)).toEqual(['Good.']);
  });
});

describe('members directory data', () => {
  it('is for signed-in members only', async () => {
    expect((await usersProps(context({ url: '/users' }))).redirect.destination).toBe(
      '/login?next=%2Fusers',
    );
  });

  it('sorts by the URL, falling back to username for a bad value', async () => {
    const viewer = await createUser({ username: 'zed' });
    await createUser({ username: 'amy' });
    const game = await createGame();
    await createReview({ userId: viewer.id, gameId: game.id, rating: 4 });
    const session = await signedIn(viewer);

    const byReviews = await usersProps(context({ session, query: { sort: 'reviews' } }));
    expect(byReviews.props).toMatchObject({ sort: 'reviews', page: 1, total: 2 });
    expect(byReviews.props.users.map((u) => u.username)).toEqual(['zed', 'amy']);

    const fallback = await usersProps(context({ session, query: { sort: 'loudest' } }));
    expect(fallback.props.sort).toBe('username');
    expect(fallback.props.users.map((u) => u.username)).toEqual(['amy', 'zed']);
  });
});

describe('settings page data', () => {
  it('is for signed-in members only', async () => {
    expect((await settingsProps(context({ url: '/settings' }))).redirect.destination).toBe(
      '/login?next=%2Fsettings',
    );
  });

  it("loads the viewer's bio and avatar plus every platform", async () => {
    const viewer = await createUser({ bio: 'Handheld only.' });
    await createPlatform({ name: 'Nintendo Switch', slug: 'switch', family: 'Nintendo' });
    const { props } = await settingsProps(context({ session: await signedIn(viewer) }));
    expect(props.profile).toEqual({ bio: 'Handheld only.', avatarIcon: null });
    expect(props.platforms.map((p) => p.slug)).toEqual(['switch']);
  });
});
