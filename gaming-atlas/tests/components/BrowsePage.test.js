import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BrowsePage from '@/pages/games/index';
import { renderWithProviders, sampleUser } from '../helpers/render.js';
import { resetRouter, router } from '../helpers/router.js';

vi.mock('next/router', () => import('../helpers/router.js'));

const platforms = [
  { id: 6, name: 'PC (Microsoft Windows)', slug: 'win', family: 'PC', gameCount: 1097 },
  { id: 130, name: 'Nintendo Switch', slug: 'switch', family: 'Nintendo', gameCount: 314 },
];
const genres = [{ id: 12, name: 'Role-playing (RPG)', slug: 'role-playing-rpg', gameCount: 397 }];

function game(id, title) {
  return {
    id,
    slug: title.toLowerCase().replace(/\s+/g, '-'),
    title,
    releaseDate: '2020-09-17',
    coverImageId: null,
    avgUserRating: null,
    reviewCount: 0,
    platforms: [],
    genres: [],
  };
}

const defaultFilters = { q: null, platform: [], genre: [], sort: 'rating', page: 1 };

function renderBrowse({ filters = {}, results, invalidQuery = false } = {}) {
  const props = {
    genres,
    platforms,
    invalidQuery,
    filters: { ...defaultFilters, ...filters },
    results: results ?? { items: [game(1, 'Hades'), game(2, 'Celeste')], total: 2 },
  };
  const view = renderWithProviders(<BrowsePage {...props} />, { user: sampleUser });
  return {
    ...view,
    rerenderWith: (next) =>
      view.rerender(
        <BrowsePage {...props} {...next} filters={{ ...props.filters, ...next.filters }} />,
      ),
  };
}

const searchBox = () => screen.getByRole('searchbox', { name: 'Search games by title' });

beforeEach(() => resetRouter({ pathname: '/games', asPath: '/games' }));

describe('Browse page', () => {
  it('lists the results with a count and page position', () => {
    renderBrowse({
      filters: { page: 2 },
      results: { items: [game(1, 'Hades')], total: 30 },
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Browse games' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('30 games / page 2 of 2');
    expect(screen.getByRole('link', { name: 'Hades' })).toHaveAttribute('href', '/games/hades');
    expect(screen.getByRole('navigation', { name: 'Result pages' })).toBeInTheDocument();
  });

  it('searches once typing pauses, replacing the history entry', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderBrowse();

    await user.type(searchBox(), 'zel');
    expect(router.replace).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith('/games?q=zel', undefined, { scroll: false });
    expect(router.push).not.toHaveBeenCalled();
  });

  it('adds a history entry when the search is submitted with Enter', async () => {
    renderBrowse();
    await userEvent.type(searchBox(), 'celeste{Enter}');
    expect(router.push).toHaveBeenCalledWith('/games?q=celeste', undefined, { scroll: false });
  });

  it('keeps a deliberate sort across a new search but drops "Highest rated"', async () => {
    const { unmount } = renderBrowse({ filters: { sort: 'title' } });
    await userEvent.type(searchBox(), 'metroid{Enter}');
    expect(router.push).toHaveBeenLastCalledWith('/games?q=metroid&sort=title', undefined, {
      scroll: false,
    });
    unmount();

    renderBrowse({ filters: { sort: 'rating' } });
    await userEvent.type(searchBox(), 'metroid{Enter}');
    expect(router.push).toHaveBeenLastCalledWith('/games?q=metroid', undefined, { scroll: false });
  });

  it('takes a new search from the URL, such as the header search or Back', () => {
    const { rerenderWith } = renderBrowse({ filters: { q: 'hades' } });
    expect(searchBox()).toHaveValue('hades');
    rerenderWith({ filters: { q: 'celeste' } });
    expect(searchBox()).toHaveValue('celeste');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Results for “celeste”');
  });

  it('offers "Best match" only for a search, and changing the sort returns to page 1', async () => {
    const { unmount } = renderBrowse();
    const sort = screen.getByRole('combobox', { name: 'Sort by' });
    expect(within(sort).queryByRole('option', { name: 'Best match' })).not.toBeInTheDocument();
    unmount();

    renderBrowse({ filters: { q: 'zelda', sort: 'relevance', page: 3 } });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort by' }), 'title');
    expect(router.push).toHaveBeenCalledWith('/games?q=zelda&sort=title', undefined, {
      scroll: false,
    });
  });

  it('shows active filters as chips that remove themselves', async () => {
    renderBrowse({ filters: { platform: ['switch', 'win'], genre: ['role-playing-rpg'] } });
    const chips = screen.getByRole('list', { name: 'Active filters' });
    expect(
      within(chips)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual([
      'Nintendo Switch (remove filter)',
      'PC (Microsoft Windows) (remove filter)',
      'Role-playing (RPG) (remove filter)',
    ]);
    await userEvent.click(within(chips).getByRole('button', { name: /Nintendo Switch/ }));
    expect(router.push).toHaveBeenCalledWith(
      '/games?platform=win&genre=role-playing-rpg',
      undefined,
      { scroll: false },
    );
    expect(screen.getByRole('button', { name: /Show filters/ })).toHaveTextContent('3 on');
  });

  it('opens and closes the filter panel on small screens', async () => {
    renderBrowse();
    const toggle = screen.getByRole('button', { name: 'Show filters' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Hide filters' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('explains an empty search and how to widen it', () => {
    renderBrowse({ filters: { q: 'zzzz' }, results: { items: [], total: 0 } });
    expect(screen.getByRole('heading', { name: 'Nothing found for “zzzz”.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Clear search and filters' })).toHaveAttribute(
      'href',
      '/games',
    );
  });

  it('explains filters that match nothing', () => {
    renderBrowse({ filters: { genre: ['role-playing-rpg'] }, results: { items: [], total: 0 } });
    expect(screen.getByText(/Try fewer filters/)).toBeInTheDocument();
  });

  it('links back to the last page from a page past the end', () => {
    renderBrowse({ filters: { page: 9 }, results: { items: [], total: 30 } });
    expect(screen.getByRole('link', { name: 'Go to page 2' })).toHaveAttribute(
      'href',
      '/games?page=2',
    );
  });

  it('explains a broken search link instead of showing results', () => {
    renderBrowse({ invalidQuery: true, results: { items: [], total: 0 } });
    expect(screen.getByRole('alert')).toHaveTextContent('That search link has a problem.');
    expect(screen.queryByText('No games match those filters.')).not.toBeInTheDocument();
  });

  it('marks the results as updating while a new search loads', () => {
    renderBrowse();
    const start = router.events.on.mock.calls.findLast(([name]) => name === 'routeChangeStart')[1];
    act(() => start('/games?q=hollow'));
    expect(screen.getByRole('status')).toHaveTextContent('Updating results...');
    expect(screen.getByRole('region', { name: 'Updating results...' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });
});
