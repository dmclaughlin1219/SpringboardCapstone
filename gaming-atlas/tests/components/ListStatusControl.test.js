import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ListStatusControl from '@/components/ListStatusControl/ListStatusControl';
import { mockFetch, renderWithProviders, sampleUser } from '../helpers/render.js';
import { resetRouter } from '../helpers/router.js';

vi.mock('next/router', () => import('../helpers/router.js'));

beforeEach(() => resetRouter({ asPath: '/games/hades' }));

const hades = { id: 49, title: 'Hades' };
const button = (name) => screen.getByRole('button', { name });

describe('ListStatusControl', () => {
  it('asks a visitor to log in, coming back to this page afterwards', () => {
    renderWithProviders(<ListStatusControl game={hades} />, { user: null });
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login?next=%2Fgames%2Fhades',
    );
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  it("marks the list the game is on as pressed, from the viewer's library", () => {
    renderWithProviders(<ListStatusControl game={hades} />, {
      user: sampleUser,
      libraryEntries: [{ gameId: 49, status: 'playing' }],
    });
    expect(screen.getByRole('group', { name: 'List for Hades' })).toBeInTheDocument();
    expect(button('Playing')).toHaveAttribute('aria-pressed', 'true');
    expect(button('Played')).toHaveAttribute('aria-pressed', 'false');
    expect(button('Remove Hades from library')).toBeInTheDocument();
  });

  it('adds the game, showing the change before the API answers', async () => {
    let answer;
    const fetchMock = vi.fn(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    renderWithProviders(<ListStatusControl game={hades} />, { user: sampleUser });

    await userEvent.click(button('Want to Play'));
    expect(button('Want to Play')).toHaveAttribute('aria-pressed', 'true');
    expect(button('Played')).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/library/49',
      expect.objectContaining({ method: 'PUT', body: JSON.stringify({ list: 'want_to_play' }) }),
    );

    answer({ ok: true, status: 200, json: async () => ({ gameId: 49, status: 'want_to_play' }) });
    expect(await screen.findByText('Added Hades to Want to Play.')).toBeInTheDocument();
    expect(button('Played')).toBeEnabled();
  });

  it('says "moved" when the game was already on another list', async () => {
    mockFetch({ status: 200, body: { gameId: 49, status: 'played' } });
    renderWithProviders(<ListStatusControl game={hades} />, {
      user: sampleUser,
      libraryEntries: [{ gameId: 49, status: 'playing' }],
    });
    await userEvent.click(button('Played'));
    expect(await screen.findByText('Moved Hades to Played.')).toBeInTheDocument();
  });

  it('puts the old list back and shows the reason when the API refuses', async () => {
    mockFetch({
      status: 404,
      body: { error: { code: 'NOT_FOUND', message: 'Game not found.' } },
    });
    renderWithProviders(<ListStatusControl game={hades} />, {
      user: sampleUser,
      libraryEntries: [{ gameId: 49, status: 'playing' }],
    });

    await userEvent.click(button('Played'));
    expect(await screen.findByText('Game not found.')).toBeInTheDocument();
    expect(button('Playing')).toHaveAttribute('aria-pressed', 'true');
    expect(button('Played')).toHaveAttribute('aria-pressed', 'false');
  });

  it('keeps every control for the same game in step', async () => {
    mockFetch({ status: 200, body: { gameId: 49, status: 'played' } });
    renderWithProviders(
      <>
        <ListStatusControl game={hades} />
        <ListStatusControl game={hades} compact />
      </>,
      { user: sampleUser },
    );
    await userEvent.click(screen.getAllByRole('button', { name: 'Played' })[0]);
    for (const played of screen.getAllByRole('button', { name: 'Played' })) {
      expect(played).toHaveAttribute('aria-pressed', 'true');
    }
  });

  it('removes the game from the library', async () => {
    const fetchMock = mockFetch({ status: 204, body: {} });
    const onChange = vi.fn();
    renderWithProviders(<ListStatusControl game={hades} onChange={onChange} />, {
      user: sampleUser,
      libraryEntries: [{ gameId: 49, status: 'played' }],
    });

    await userEvent.click(button('Remove Hades from library'));
    expect(onChange).toHaveBeenCalledWith(null);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/library/49',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(await screen.findByText('Removed Hades from your library.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument();
  });

  it('ignores a click on the list the game is already on', async () => {
    const fetchMock = mockFetch();
    renderWithProviders(<ListStatusControl game={hades} />, {
      user: sampleUser,
      libraryEntries: [{ gameId: 49, status: 'played' }],
    });
    await userEvent.click(button('Played'));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
