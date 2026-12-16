import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ListStatusControl from '@/components/ListStatusControl/ListStatusControl';
import ReviewForm from '@/components/ReviewForm/ReviewForm';
import { mockFetch, renderWithProviders, sampleUser } from '../helpers/render.js';
import { resetRouter } from '../helpers/router.js';

vi.mock('next/router', () => import('../helpers/router.js'));

beforeEach(() => resetRouter({ asPath: '/games/hades' }));

const switchPlatform = { id: 9, name: 'Nintendo Switch', slug: 'switch', family: 'Nintendo' };
const pc = { id: 6, name: 'PC (Microsoft Windows)', slug: 'win', family: 'PC' };
const hades = { id: 49, slug: 'hades', title: 'Hades', platforms: [pc, switchPlatform] };

const myReview = {
  id: 301,
  rating: 4,
  body: 'Every run teaches you something.',
  platform: switchPlatform,
  createdAt: '2026-12-01T12:00:00.000Z',
};

describe('ReviewForm', () => {
  it('offers log in and sign up links to a visitor', () => {
    renderWithProviders(<ReviewForm game={hades} myReview={null} onSaved={vi.fn()} />, {
      user: null,
    });
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login?next=%2Fgames%2Fhades',
    );
    expect(screen.getByRole('link', { name: 'create an account' })).toHaveAttribute(
      'href',
      '/register?next=%2Fgames%2Fhades',
    );
  });

  it("lists the viewer's own platforms first", () => {
    renderWithProviders(<ReviewForm game={hades} myReview={null} onSaved={vi.fn()} />, {
      user: { ...sampleUser, platforms: [switchPlatform] },
    });
    const select = screen.getByRole('combobox', { name: 'Played on (optional)' });
    const [mine, others] = within(select).getAllByRole('group');
    expect(mine).toHaveAttribute('label', 'Your platforms');
    expect(
      within(mine)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Nintendo Switch']);
    expect(others).toHaveAttribute('label', 'Other platforms');
  });

  it('needs a rating before it sends anything', async () => {
    const fetchMock = mockFetch();
    renderWithProviders(<ReviewForm game={hades} myReview={null} onSaved={vi.fn()} />, {
      user: sampleUser,
    });
    await userEvent.click(screen.getByRole('button', { name: 'Post review' }));
    expect(screen.getByText('Rating is required (1-5).')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /^1 out of 5/ })).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('posts a review and tells the library the game is now on Played', async () => {
    const fetchMock = mockFetch({
      status: 201,
      body: { review: { id: 302 }, libraryEntry: { gameId: 49, status: 'played' } },
    });
    const onSaved = vi.fn();
    renderWithProviders(
      <>
        <ListStatusControl game={hades} />
        <ReviewForm game={hades} myReview={null} onSaved={onSaved} />
      </>,
      { user: sampleUser },
    );

    await userEvent.click(screen.getByRole('radio', { name: /^5 out of 5/ }));
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Played on (optional)' }),
      'Nintendo Switch',
    );
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Your review (optional)' }),
      '  One more run.  ',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Post review' }));

    expect(await screen.findByText('Review posted.')).toBeInTheDocument();
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/games/hades/reviews');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ rating: 5, body: 'One more run.', platformId: 9 });
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Played' })).toHaveAttribute('aria-pressed', 'true');
  });

  it("shows the API's field message next to the field", async () => {
    mockFetch({
      status: 400,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Check the highlighted fields.',
          fields: { platformId: "Hades isn't on that platform." },
        },
      },
    });
    renderWithProviders(<ReviewForm game={hades} myReview={null} onSaved={vi.fn()} />, {
      user: sampleUser,
    });
    await userEvent.click(screen.getByRole('radio', { name: /^3 out of 5/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Post review' }));
    expect(
      await screen.findByRole('combobox', { name: 'Played on (optional)' }),
    ).toHaveAccessibleDescription("Hades isn't on that platform.");
  });

  it("shows the viewer's saved review and edits it in place", async () => {
    const fetchMock = mockFetch({ status: 200, body: { review: { id: 301 } } });
    const onSaved = vi.fn();
    renderWithProviders(<ReviewForm game={hades} myReview={myReview} onSaved={onSaved} />, {
      user: sampleUser,
    });
    expect(screen.getByText('Every run teaches you something.')).toBeInTheDocument();
    expect(screen.getByText(/Nintendo Switch \//)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Edit review' }));
    const body = screen.getByRole('textbox', { name: 'Your review (optional)' });
    expect(body).toHaveValue('Every run teaches you something.');
    await userEvent.clear(body);
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Review updated.')).toBeInTheDocument();
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/reviews/301');
    expect(options.method).toBe('PUT');
    expect(JSON.parse(options.body)).toEqual({ rating: 4, body: null, platformId: 9 });
    expect(onSaved).toHaveBeenCalled();
  });

  it('cancelling an edit puts the saved values back', async () => {
    renderWithProviders(<ReviewForm game={hades} myReview={myReview} onSaved={vi.fn()} />, {
      user: sampleUser,
    });
    await userEvent.click(screen.getByRole('button', { name: 'Edit review' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Your review (optional)' }), '!!!');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Every run teaches you something.')).toBeInTheDocument();
  });

  it('asks before deleting, and deletes on confirm', async () => {
    const fetchMock = mockFetch({ status: 204, body: {} });
    const onSaved = vi.fn();
    renderWithProviders(<ReviewForm game={hades} myReview={myReview} onSaved={onSaved} />, {
      user: sampleUser,
    });

    await userEvent.click(screen.getByRole('button', { name: 'Delete review' }));
    const confirm = screen.getByRole('group', { name: 'Confirm delete' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Keep it' }));
    expect(fetchMock).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Delete review' }));
    await userEvent.click(
      within(screen.getByRole('group', { name: 'Confirm delete' })).getByRole('button', {
        name: 'Delete review',
      }),
    );
    expect(await screen.findByText('Review deleted.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/reviews/301',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(onSaved).toHaveBeenCalled();
  });
});
