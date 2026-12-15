import { act, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import BrowseFilters from '@/components/BrowseFilters/BrowseFilters';
import Pagination from '@/components/Pagination/Pagination';
import PlatformChecklist from '@/components/PlatformChecklist/PlatformChecklist';
import { useDebounce } from '@/hooks/useDebounce';

const platforms = [
  { id: 6, name: 'PC (Microsoft Windows)', slug: 'win', family: 'PC', gameCount: 1097 },
  { id: 9, name: 'Nintendo Switch', slug: 'switch', family: 'Nintendo', gameCount: 314 },
  { id: 48, name: 'PlayStation 4', slug: 'ps4', family: 'PlayStation', gameCount: 517 },
  { id: 32, name: 'Sega Saturn', slug: 'saturn', family: 'Other', gameCount: 3 },
  { id: 4, name: 'Nintendo 64', slug: 'n64', family: 'Nintendo', gameCount: 1 },
];
const genres = [
  { id: 12, name: 'Role-playing (RPG)', slug: 'role-playing-rpg', gameCount: 397 },
  { id: 32, name: 'Indie', slug: 'indie', gameCount: 1 },
];

describe('PlatformChecklist', () => {
  const renderChecklist = (checked = []) =>
    render(
      <PlatformChecklist
        platforms={platforms}
        isChecked={(p) => checked.includes(p.slug)}
        onToggle={vi.fn()}
        showCounts
      />,
    );

  it('groups platforms by family in a fixed order', () => {
    renderChecklist();
    const families = screen
      .getAllByRole('group')
      .slice(1)
      .map((group) => group.querySelector('legend').textContent);
    expect(families).toEqual(['PC', 'PlayStation', 'Nintendo']);
  });

  it('hides rare platforms until asked, then shows them all', async () => {
    renderChecklist();
    expect(screen.queryByRole('checkbox', { name: /Sega Saturn/ })).not.toBeInTheDocument();

    const more = screen.getByRole('button', { name: 'Show all 5 platforms' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(more);
    expect(screen.getByRole('checkbox', { name: 'Sega Saturn 3 games' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Nintendo 64 1 game' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show common platforms only' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('always shows a rare platform that is checked', () => {
    renderChecklist(['saturn']);
    expect(screen.getByRole('checkbox', { name: /Sega Saturn/ })).toBeChecked();
  });
});

describe('BrowseFilters', () => {
  const renderFilters = (selected, handlers = {}) =>
    render(
      <BrowseFilters
        platforms={platforms}
        genres={genres}
        selected={selected}
        onChange={handlers.onChange ?? vi.fn()}
        onClear={handlers.onClear ?? vi.fn()}
      />,
    );

  it('adds and removes platforms and genres', async () => {
    const onChange = vi.fn();
    renderFilters({ platform: ['win'], genre: [] }, { onChange });

    await userEvent.click(screen.getByRole('checkbox', { name: /Nintendo Switch/ }));
    expect(onChange).toHaveBeenLastCalledWith({ platform: ['win', 'switch'], genre: [] });

    await userEvent.click(screen.getByRole('checkbox', { name: /PC \(Microsoft Windows\)/ }));
    expect(onChange).toHaveBeenLastCalledWith({ platform: [], genre: [] });

    const genreGroup = screen.getByRole('group', { name: 'Genre' });
    await userEvent.click(within(genreGroup).getByRole('checkbox', { name: 'Indie 1 game' }));
    expect(onChange).toHaveBeenLastCalledWith({ platform: ['win'], genre: ['indie'] });
  });

  it('offers Clear all only when something is checked', async () => {
    const onClear = vi.fn();
    const { rerender } = renderFilters({ platform: [], genre: [] }, { onClear });
    expect(screen.queryByRole('button', { name: 'Clear all filters' })).not.toBeInTheDocument();

    rerender(
      <BrowseFilters
        platforms={platforms}
        genres={genres}
        selected={{ platform: [], genre: ['indie'] }}
        onChange={vi.fn()}
        onClear={onClear}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Clear all filters' }));
    expect(onClear).toHaveBeenCalled();
  });
});

describe('Pagination', () => {
  const hrefFor = (n) => `/games?page=${n}`;

  it('renders nothing for a single page', () => {
    const { container } = render(<Pagination page={1} totalPages={1} hrefFor={hrefFor} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('links each nearby page and marks the current one', () => {
    render(<Pagination page={5} totalPages={20} hrefFor={hrefFor} label="Result pages" />);
    const nav = screen.getByRole('navigation', { name: 'Result pages' });
    expect(within(nav).getByRole('link', { name: 'Page 5' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Previous page' })).toHaveAttribute(
      'href',
      '/games?page=4',
    );
    expect(within(nav).getByRole('link', { name: 'Next page' })).toHaveAttribute(
      'href',
      '/games?page=6',
    );
    expect(within(nav).getByRole('link', { name: 'Page 20' })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Page 10' })).not.toBeInTheDocument();
  });

  it('has no Previous link on the first page or Next link on the last', () => {
    const { rerender } = render(<Pagination page={1} totalPages={3} hrefFor={hrefFor} />);
    expect(screen.queryByRole('link', { name: 'Previous page' })).not.toBeInTheDocument();
    rerender(<Pagination page={3} totalPages={3} hrefFor={hrefFor} />);
    expect(screen.queryByRole('link', { name: 'Next page' })).not.toBeInTheDocument();
  });
});

describe('useDebounce', () => {
  it('returns a new value only after it has stopped changing for the delay', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ value }) => useDebounce(value, 300), {
      initialProps: { value: 'h' },
    });
    expect(result.current).toBe('h');

    rerender({ value: 'ha' });
    act(() => vi.advanceTimersByTime(200));
    rerender({ value: 'had' });
    act(() => vi.advanceTimersByTime(200));
    expect(result.current).toBe('h');

    act(() => vi.advanceTimersByTime(100));
    expect(result.current).toBe('had');
  });
});
