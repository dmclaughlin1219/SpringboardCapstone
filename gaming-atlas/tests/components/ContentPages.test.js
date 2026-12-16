import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GamePage from '@/pages/games/[slug]';
import HomePage from '@/pages/index';
import ProfilePage from '@/pages/u/[username]';
import UsersPage from '@/pages/users/index';
import { mockFetch, renderWithProviders, sampleUser } from '../helpers/render.js';
import { resetRouter } from '../helpers/router.js';

vi.mock('next/router', () => import('../helpers/router.js'));

beforeEach(() => resetRouter({ asPath: '/games/hades' }));

const hades = {
  id: 49,
  slug: 'hades',
  title: 'Hades',
  releaseDate: '2020-09-17',
  developer: 'Supergiant Games',
  publisher: 'Supergiant Games',
  description: 'A rogue-like dungeon crawler.',
  coverImageId: null,
  platforms: [{ id: 130, name: 'Nintendo Switch', slug: 'switch', family: 'Nintendo' }],
  genres: [{ id: 12, name: 'Role-playing (RPG)', slug: 'role-playing-rpg' }],
  avgUserRating: 4.5,
  reviewCount: 2,
  ratingHistogram: { 5: 1, 4: 1, 3: 0, 2: 0, 1: 0 },
  editorial: null,
  myListStatus: null,
  myReview: null,
};
const noReviews = { items: [], total: 0, page: 1, limit: 10 };

function excerpt(id, title, username) {
  return {
    id,
    rating: 5,
    body: `Loved ${title}.`,
    platform: { id: 130, name: 'Nintendo Switch', slug: 'switch' },
    createdAt: '2026-12-10T12:00:00.000Z',
    game: { id: id + 100, slug: title.toLowerCase(), title, coverImageId: null },
    user: { username, avatarIcon: null },
  };
}

describe('Game page', () => {
  const renderGame = (game = hades, user = null) =>
    renderWithProviders(<GamePage game={game} reviews={noReviews} />, { user });

  it('shows the survey sheet with links into Browse', () => {
    renderGame();
    expect(screen.getByRole('heading', { level: 1, name: 'Hades' })).toBeInTheDocument();
    expect(screen.getByText('2020 / Supergiant Games')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Nintendo Switch' })).toHaveAttribute(
      'href',
      '/games?platform=switch',
    );
    expect(screen.getByRole('link', { name: 'Role-playing (RPG)' })).toHaveAttribute(
      'href',
      '/games?genre=role-playing-rpg',
    );
    expect(screen.getByText('A rogue-like dungeon crawler.')).toBeInTheDocument();
  });

  it('shows the member rating with its spread', () => {
    renderGame();
    const panel = screen.getByRole('region', { name: 'Member rating' });
    expect(within(panel).getByRole('img', { name: 'Average rating 4.5 out of 5' })).toBeVisible();
    expect(within(panel).getByText('From 2 ratings')).toBeInTheDocument();
    expect(within(panel).getByRole('list', { name: 'How members rated it' })).toBeInTheDocument();
  });

  it('invites the first rating on an unrated, unreleased game', () => {
    renderGame({
      ...hades,
      releaseDate: null,
      developer: null,
      publisher: null,
      platforms: [],
      genres: [],
      description: null,
      avgUserRating: null,
      reviewCount: 0,
    });
    expect(screen.getByText('Unreleased')).toBeInTheDocument();
    expect(screen.getByText('No release date yet')).toBeInTheDocument();
    expect(screen.getByText('No ratings yet. Yours would be the first.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'About the game' })).not.toBeInTheDocument();
  });

  it('asks a visitor to log in to rate, and hides the Wayfinder’s Log when there is none', () => {
    renderGame();
    expect(screen.getByRole('heading', { name: 'Rate and review' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Log in' })[0]).toHaveAttribute(
      'href',
      '/login?next=%2Fgames%2Fhades',
    );
    expect(screen.queryByRole('region', { name: 'Wayfinder’s Log' })).not.toBeInTheDocument();
  });

  it('links the Wayfinder score on the plate to the log', () => {
    renderGame({
      ...hades,
      editorial: {
        score: 4,
        headline: null,
        body: 'Worth every escape.',
        publishedAt: '2026-12-01T12:00:00.000Z',
        updatedAt: '2026-12-01T12:00:00.000Z',
        author: { username: 'atlaseditor', avatarIcon: null },
      },
    });
    expect(screen.getByRole('link', { name: 'Wayfinder score 4.0 out of 5' })).toHaveAttribute(
      'href',
      '#wayfinders-log',
    );
    expect(screen.getByRole('region', { name: 'Wayfinder’s Log' })).toHaveAttribute(
      'id',
      'wayfinders-log',
    );
  });

  it('labels the form "Your review" once the viewer has one', () => {
    renderGame(
      {
        ...hades,
        myReview: {
          id: 5,
          rating: 4,
          body: null,
          platform: null,
          createdAt: '2026-12-01T12:00:00.000Z',
          updatedAt: '2026-12-01T12:00:00.000Z',
        },
      },
      sampleUser,
    );
    expect(screen.getByRole('heading', { name: 'Your review' })).toBeInTheDocument();
  });
});

describe('Profile page', () => {
  const profile = {
    id: 12,
    username: 'marisol_plays',
    role: 'editor',
    bio: 'Mostly metroidvanias.',
    avatarIcon: null,
    memberSince: '2026-03-04T12:00:00.000Z',
    listCounts: { played: 1, playing: 0, wantToPlay: 0, total: 1 },
    reviewCount: 6,
    avgRatingGiven: 4.5,
  };
  const shelves = {
    played: {
      items: [
        {
          gameId: 49,
          status: 'played',
          rating: 5,
          game: { id: 49, slug: 'hades', title: 'Hades', coverImageId: null },
        },
      ],
      total: 1,
    },
    playing: { items: [], total: 0 },
    want_to_play: { items: [], total: 0 },
  };
  const reviews = { items: [excerpt(1, 'Hades', 'marisol_plays')], total: 6 };

  it("shows a member's identity, stats, shelves, and reviews", () => {
    renderWithProviders(<ProfilePage profile={profile} shelves={shelves} reviews={reviews} />, {
      user: null,
    });
    expect(screen.getByRole('heading', { level: 1, name: 'marisol_plays' })).toBeInTheDocument();
    expect(screen.getByText(/^Member since/)).toHaveTextContent(
      'Member since Mar 2026 / 1 game charted',
    );
    expect(screen.getByText('Wayfinder')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Average 4.5 out of 5' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Played 1 game' })).toBeInTheDocument();
    expect(screen.getByText('marisol_plays isn’t playing anything right now.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit profile' })).not.toBeInTheDocument();
  });

  it('speaks to the member on their own profile', () => {
    renderWithProviders(
      <ProfilePage
        profile={{ ...profile, bio: null, role: 'user', avgRatingGiven: null, reviewCount: 0 }}
        shelves={shelves}
        reviews={{ items: [], total: 0 }}
      />,
      { user: { ...sampleUser, id: 12, username: 'marisol_plays' } },
    );
    expect(screen.getByText('You haven’t written a bio yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit profile' })).toHaveAttribute('href', '/settings');
    expect(screen.getByText('Nothing on your Playing list right now.')).toBeInTheDocument();
    expect(screen.getByText('None yet')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'You haven’t reviewed anything yet.' }),
    ).toBeInTheDocument();
  });

  it('loads more reviews on request', async () => {
    const fetchMock = mockFetch({
      status: 200,
      body: { items: [excerpt(2, 'Celeste', 'marisol_plays')], total: 6 },
    });
    renderWithProviders(<ProfilePage profile={profile} shelves={shelves} reviews={reviews} />, {
      user: null,
    });
    await userEvent.click(screen.getByRole('button', { name: 'Show more reviews' }));
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/users/marisol_plays/reviews?page=2&limit=5',
      expect.anything(),
    );
    expect(await screen.findByRole('link', { name: 'Celeste' })).toBeInTheDocument();
  });

  it('says so when more reviews fail to load', async () => {
    mockFetch({ status: 500, body: null });
    renderWithProviders(<ProfilePage profile={profile} shelves={shelves} reviews={reviews} />, {
      user: null,
    });
    await userEvent.click(screen.getByRole('button', { name: 'Show more reviews' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The next reviews didn’t load.');
  });
});

describe('Members directory', () => {
  const member = (username, role = 'user') => ({
    username,
    role,
    avatarIcon: null,
    memberSince: '2026-01-15T12:00:00.000Z',
    reviewCount: 1200,
    libraryCount: 3,
  });

  it('lists members with their role, counts, and the current sort', () => {
    renderWithProviders(
      <UsersPage
        users={[member('atlaseditor', 'editor'), member('marisol_plays')]}
        total={45}
        sort="reviews"
        page={1}
      />,
      { user: sampleUser },
    );
    expect(screen.getByText('45 members charting games on the atlas')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Most reviews' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Username' })).toHaveAttribute('href', '/users');
    expect(screen.getByText('Wayfinder')).toBeInTheDocument();
    expect(screen.getAllByText('1,200')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Next page' })).toHaveAttribute(
      'href',
      '/users?sort=reviews&page=2',
    );
  });

  it('links back to the first page from a page with no members', () => {
    renderWithProviders(<UsersPage users={[]} total={45} sort="username" page={9} />, {
      user: sampleUser,
    });
    expect(screen.getByRole('link', { name: 'Back to the first page' })).toHaveAttribute(
      'href',
      '/users',
    );
  });
});

describe('Home page', () => {
  const top = [
    { ...hades, avgUserRating: 4.8 },
    { ...hades, id: 50, slug: 'celeste', title: 'Celeste', avgUserRating: 4.6 },
  ];

  it('ranks the top games and quotes recent reviews for a visitor', () => {
    renderWithProviders(
      <HomePage
        gameCount={1500}
        topRated={top}
        recentReviews={[excerpt(1, 'Portal', 'marisol_plays')]}
        continuePlaying={null}
      />,
      { user: null },
    );
    expect(screen.getByText(/^1,500 games in the atlas/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(screen.getByText('No. 1')).toBeInTheDocument();
    expect(screen.getByText('No. 2')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse all 1,500 games' })).toBeInTheDocument();
    expect(screen.getByText('Loved Portal.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'marisol_plays' }).parentElement).toHaveTextContent(
      'marisol_plays Nintendo Switch / Dec 10, 2026',
    );
    expect(screen.queryByRole('heading', { name: 'Continue playing' })).not.toBeInTheDocument();
  });

  it("shows a member's Playing strip, or a nudge when it is empty", () => {
    const { unmount } = renderWithProviders(
      <HomePage
        gameCount={1500}
        topRated={top}
        recentReviews={[]}
        continuePlaying={[
          {
            gameId: 49,
            updatedAt: '2026-12-05T12:00:00.000Z',
            game: { id: 49, slug: 'hades', title: 'Hades', coverImageId: null },
          },
        ]}
      />,
      { user: sampleUser },
    );
    expect(screen.getByRole('heading', { name: 'Continue playing' })).toBeInTheDocument();
    expect(screen.getByText('Dec 5, 2026')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'No reviews written yet.' })).toBeInTheDocument();
    unmount();

    renderWithProviders(
      <HomePage gameCount={0} topRated={[]} recentReviews={[]} continuePlaying={[]} />,
      { user: sampleUser },
    );
    expect(screen.getByText(/Nothing on your Playing list/)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'The atlas has no games yet.' }),
    ).toBeInTheDocument();
  });
});
