import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProfileShelf from '@/components/ProfileShelf/ProfileShelf';
import { usePageUpdating } from '@/hooks/usePageUpdating';
import LibraryPage from '@/pages/library';
import SettingsPage from '@/pages/settings';
import { mockFetch, renderWithProviders, sampleUser } from '../helpers/render.js';
import { resetRouter, router } from '../helpers/router.js';

vi.mock('next/router', () => import('../helpers/router.js'));

beforeEach(() => resetRouter());

function entry(gameId, title, status, rating = null) {
  return {
    gameId,
    status,
    rating,
    addedAt: '2026-12-01T12:00:00.000Z',
    game: { id: gameId, slug: title.toLowerCase().replace(/\s+/g, '-'), title, coverImageId: null },
  };
}

const platforms = [
  { id: 6, name: 'PC (Microsoft Windows)', slug: 'win', family: 'PC', gameCount: 1097 },
  { id: 130, name: 'Nintendo Switch', slug: 'switch', family: 'Nintendo', gameCount: 314 },
];

describe('Library page', () => {
  const entries = [
    entry(49, 'Hades', 'played', 5),
    entry(50, 'Celeste', 'playing'),
    entry(51, 'Outer Wilds', 'want_to_play'),
  ];
  const renderLibrary = (libraryEntries = entries) =>
    renderWithProviders(<LibraryPage libraryEntries={libraryEntries} />, {
      user: sampleUser,
      libraryEntries,
    });
  const list = (name) => screen.getByRole('region', { name: new RegExp(`^${name}`) });

  it('sorts each game under its list, with counts', () => {
    renderLibrary();
    expect(screen.getByText(/^3 games/)).toHaveTextContent(
      '3 games / 1 played / 1 playing / 1 want to play',
    );
    expect(within(list('Played')).getByRole('link', { name: 'Hades' })).toBeInTheDocument();
    expect(
      within(list('Played')).getByRole('img', { name: 'You rated it 5 out of 5' }),
    ).toBeVisible();
    expect(
      within(list('Playing')).getByRole('link', { name: 'Rate it (Celeste)' }),
    ).toHaveAttribute('href', '/games/celeste#your-review');
    expect(list('Want to Play')).toHaveAccessibleName('Want to Play 1 game');
  });

  it('moves a game to its new list and focuses that list', async () => {
    mockFetch({ status: 200, body: { gameId: 50, status: 'played' } });
    renderLibrary();
    await userEvent.click(within(list('Playing')).getByRole('button', { name: 'Played' }));

    expect(within(list('Played')).getByRole('link', { name: 'Celeste' })).toBeInTheDocument();
    expect(within(list('Playing')).getByText(/Nothing in progress/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('heading', { name: /^Played/ })).toHaveFocus());
    expect(await screen.findByText('Moved Celeste to Played.')).toBeInTheDocument();
  });

  it('drops a removed game from the page', async () => {
    mockFetch({ status: 204, body: {} });
    renderLibrary();
    await userEvent.click(screen.getByRole('button', { name: 'Remove Outer Wilds from library' }));
    expect(screen.queryByRole('link', { name: 'Outer Wilds' })).not.toBeInTheDocument();
    expect(screen.getByText(/^2 games/)).toBeInTheDocument();
  });

  it('points an empty library at Browse', () => {
    renderLibrary([]);
    expect(screen.getByRole('heading', { name: 'Nothing charted here yet.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse games' })).toHaveAttribute('href', '/games');
  });
});

describe('ProfileShelf', () => {
  const shelf = (props = {}) =>
    render(
      <ProfileShelf
        username="mapmaker"
        list="played"
        pageSize={2}
        emptyText="Nothing played yet."
        initial={{
          items: [entry(1, 'Hades', 'played', 4), entry(2, 'Celeste', 'played')],
          total: 3,
        }}
        {...props}
      />,
    );

  it('shows the empty text for an empty list', () => {
    shelf({ initial: { items: [], total: 0 } });
    expect(screen.getByText('Nothing played yet.')).toBeInTheDocument();
  });

  it("shows the member's rating under a cover", () => {
    shelf();
    expect(screen.getByRole('img', { name: 'mapmaker rated it 4 out of 5' })).toBeInTheDocument();
  });

  it('loads the next page and hides the button when everything is shown', async () => {
    const fetchMock = mockFetch({
      status: 200,
      body: { items: [entry(3, 'Outer Wilds', 'played')], total: 3 },
    });
    shelf();
    await userEvent.click(screen.getByRole('button', { name: 'Show more (1 left)' }));
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/users/mapmaker/library?list=played&page=2&limit=2',
      expect.anything(),
    );
    expect(await screen.findByRole('link', { name: 'Outer Wilds' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Show more/ })).not.toBeInTheDocument();
  });

  it('says so when the next page fails, and lets the visitor try again', async () => {
    mockFetch({ status: 500, body: null });
    shelf();
    await userEvent.click(screen.getByRole('button', { name: 'Show more (1 left)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The next games didn’t load.');
    expect(screen.getByRole('button', { name: 'Show more (1 left)' })).toBeEnabled();
  });
});

describe('Settings page', () => {
  const user = { ...sampleUser, platforms: [{ id: 130, name: 'Nintendo Switch', slug: 'switch' }] };
  const renderSettings = (profile = { bio: 'Metroidvanias, mostly.', avatarUrl: null }) =>
    renderWithProviders(<SettingsPage profile={profile} platforms={platforms} />, { user });

  it('saves the profile and confirms it', async () => {
    const fetchMock = mockFetch({ status: 200, body: { user: {} } });
    renderSettings();
    const avatar = screen.getByRole('textbox', { name: 'Avatar image URL' });
    await userEvent.type(avatar, 'https://images.example.com/me.png');
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

    expect(await screen.findByText('Profile saved.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/me',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({
          bio: 'Metroidvanias, mostly.',
          avatarUrl: 'https://images.example.com/me.png',
        }),
      }),
    );
  });

  it('refuses an avatar address that is not https before sending anything', async () => {
    const fetchMock = mockFetch();
    renderSettings();
    const avatar = screen.getByRole('textbox', { name: 'Avatar image URL' });
    await userEvent.type(avatar, 'http://images.example.com/me.png');
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(avatar).toHaveAccessibleDescription(/Avatar must be an https:\/\/ image URL\./);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('counts bio characters against the limit', async () => {
    renderSettings({ bio: '', avatarUrl: null });
    await userEvent.type(screen.getByRole('textbox', { name: 'Bio' }), 'Soulslikes');
    expect(screen.getByText(/^10 \/ 500/)).toBeInTheDocument();
  });

  it('saves platforms only once they change', async () => {
    const fetchMock = mockFetch({
      status: 200,
      body: { platforms: [platforms[0], { id: 130, name: 'Nintendo Switch', slug: 'switch' }] },
    });
    renderSettings();
    const save = screen.getByRole('button', { name: 'Save platforms' });
    expect(save).toBeDisabled();
    expect(screen.getByText('1 chosen')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('checkbox', { name: /PC \(Microsoft Windows\)/ }));
    expect(screen.getByText('2 chosen, not saved yet')).toBeInTheDocument();
    await userEvent.click(save);

    expect(await screen.findByText('Platforms saved.')).toBeInTheDocument();
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.platformIds.sort((a, b) => a - b)).toEqual([6, 130]);
    expect(screen.getByText('2 chosen')).toBeInTheDocument();
    expect(save).toBeDisabled();
  });

  it('shows the API message when saving platforms fails', async () => {
    mockFetch({
      status: 400,
      body: { error: { code: 'VALIDATION_ERROR', message: 'Unknown platform.' } },
    });
    renderSettings();
    await userEvent.click(screen.getByRole('checkbox', { name: /PC \(Microsoft Windows\)/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save platforms' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Unknown platform.');
  });
});

describe('usePageUpdating', () => {
  const handlers = () =>
    Object.fromEntries(router.events.on.mock.calls.map(([name, fn]) => [name, fn]));

  beforeEach(() => {
    router.events.on.mockClear();
    router.events.off.mockClear();
  });

  it('is true while the same page loads new results, and false once it lands', () => {
    const { result } = renderHook(() => usePageUpdating('/games'));
    const on = handlers();

    act(() => on.routeChangeStart('/games?q=zelda'));
    expect(result.current).toBe(true);
    act(() => on.routeChangeComplete('/games?q=zelda'));
    expect(result.current).toBe(false);

    act(() => on.routeChangeStart('/games?q=metroid'));
    act(() => on.routeChangeError(new Error('cancelled'), '/games?q=metroid'));
    expect(result.current).toBe(false);
  });

  it('ignores navigation to a different page', () => {
    const { result } = renderHook(() => usePageUpdating('/games'));
    act(() => handlers().routeChangeStart('/games/hades'));
    expect(result.current).toBe(false);
  });

  it('stops listening when unmounted', () => {
    const { unmount } = renderHook(() => usePageUpdating('/games'));
    unmount();
    expect(router.events.off).toHaveBeenCalledTimes(3);
  });
});
