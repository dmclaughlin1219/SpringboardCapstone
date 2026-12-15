import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import CommunityReviews from '@/components/CommunityReviews/CommunityReviews';
import RatingHistogram from '@/components/RatingHistogram/RatingHistogram';
import ReviewCard from '@/components/ReviewCard/ReviewCard';
import { mockFetch } from '../helpers/render.js';

const platforms = [
  { id: 6, name: 'PC (Microsoft Windows)', slug: 'win' },
  { id: 130, name: 'Nintendo Switch', slug: 'switch' },
];

function review(id, overrides = {}) {
  return {
    id,
    rating: 4,
    body: `Review number ${id}.`,
    platform: { id: 130, name: 'Nintendo Switch', slug: 'switch' },
    user: { username: `player${id}`, avatarIcon: null },
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    ...overrides,
  };
}

function page(items, total = items.length, extra = {}) {
  return { items, total, page: 1, limit: 2, ...extra };
}

const reviewTexts = () => screen.getAllByText(/^Review number/).map((el) => el.textContent);

describe('ReviewCard', () => {
  it('shows the author, platform, date, rating, and text', () => {
    render(<ReviewCard review={review(1)} />);
    expect(screen.getByRole('link', { name: 'player1' })).toHaveAttribute('href', '/u/player1');
    expect(screen.getByText('Dec 1, 2026').parentElement).toHaveTextContent(
      'Nintendo Switch / Dec 1, 2026',
    );
    expect(screen.getByRole('img', { name: 'Rated 4 out of 5' })).toBeInTheDocument();
    expect(screen.getByText('Great')).toBeInTheDocument();
    expect(screen.getByText('Review number 1.')).toBeInTheDocument();
  });

  it('marks an edited review and a rating with no text', () => {
    render(
      <ReviewCard
        review={review(2, { body: null, platform: null, updatedAt: '2026-12-03T09:00:00.000Z' })}
      />,
    );
    expect(screen.getByText('Dec 1, 2026').parentElement).toHaveTextContent('Dec 1, 2026 / edited');
    expect(screen.getByText('Rated without a written review.')).toBeInTheDocument();
  });

  it('folds a long review until asked to show all of it', async () => {
    render(<ReviewCard review={review(3, { body: 'A'.repeat(900) })} />);
    const toggle = screen.getByRole('button', { name: 'Read the full review' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('tags reviews from the viewer’s platforms only when asked to', () => {
    const mine = review(4, { onMyPlatform: true });
    const { rerender } = render(<ReviewCard review={mine} />);
    expect(screen.queryByText('Your platform')).not.toBeInTheDocument();
    rerender(<ReviewCard review={mine} showPlatformMatch />);
    expect(screen.getByText('Your platform')).toBeInTheDocument();
  });
});

describe('RatingHistogram', () => {
  it('reads each row as a sentence with its share of the ratings', () => {
    render(<RatingHistogram histogram={{ 5: 3, 4: 1, 3: 0, 2: 0, 1: 0 }} total={4} />);
    const rows = within(screen.getByRole('list', { name: 'How members rated it' }))
      .getAllByRole('listitem')
      .map((row) => row.querySelector('.visually-hidden').textContent);
    expect(rows).toEqual([
      '5 out of 5: 3 ratings, 75%',
      '4 out of 5: 1 rating, 25%',
      '3 out of 5: 0 ratings, 0%',
      '2 out of 5: 0 ratings, 0%',
      '1 out of 5: 0 ratings, 0%',
    ]);
  });

  it('leaves out percentages when nobody has rated the game', () => {
    render(<RatingHistogram histogram={{ 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }} total={0} />);
    expect(screen.getByText('5 out of 5: 0 ratings')).toBeInTheDocument();
  });
});

describe('CommunityReviews', () => {
  const renderReviews = (initial, loggedIn = true) =>
    render(
      <CommunityReviews slug="hades" platforms={platforms} initial={initial} loggedIn={loggedIn} />,
    );

  it('shows the first page, then appends the next one from the API', async () => {
    const fetchMock = mockFetch({ status: 200, body: page([review(3)], 3, { page: 2 }) });
    renderReviews(page([review(1), review(2)], 3));
    expect(screen.getByRole('status')).toHaveTextContent('3 reviews');

    await userEvent.click(screen.getByRole('button', { name: 'Show more reviews' }));
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/games/hades/reviews?sort=newest&page=2&limit=2',
      expect.anything(),
    );
    expect(await screen.findByText('Review number 3.')).toBeInTheDocument();
    expect(reviewTexts()).toEqual(['Review number 1.', 'Review number 2.', 'Review number 3.']);
    expect(screen.queryByRole('button', { name: 'Show more reviews' })).not.toBeInTheDocument();
  });

  it('reloads from page one when the sort or platform changes', async () => {
    const fetchMock = mockFetch(
      { status: 200, body: page([review(9, { rating: 1 })], 1) },
      { status: 200, body: page([], 0) },
    );
    renderReviews(page([review(1)], 1));

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'lowest');
    expect(await screen.findByText('Review number 9.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/games/hades/reviews?sort=lowest&page=1&limit=2',
      expect.anything(),
    );

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Platform' }), 'win');
    expect(await screen.findByText('No reviews from that platform yet.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/games/hades/reviews?sort=lowest&page=1&limit=2&platform=win',
      expect.anything(),
    );
  });

  it('offers "Most relevant to you" only to a signed-in viewer', () => {
    renderReviews(page([review(1)]), false);
    const options = within(screen.getByRole('combobox', { name: 'Sort' }))
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(options).toEqual(['Newest', 'Highest rated', 'Lowest rated']);
  });

  it('suggests choosing platforms when "Most relevant to you" has none to go on', async () => {
    mockFetch({ status: 200, body: page([review(1)], 1, { viewerHasPlatforms: false }) });
    renderReviews(page([review(1)]));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'my_platforms');
    expect(await screen.findByRole('link', { name: 'Choose your platforms' })).toHaveAttribute(
      'href',
      '/settings',
    );
  });

  it('shows an error with a retry when a new sort fails to load', async () => {
    mockFetch({ status: 500, body: null }, { status: 200, body: page([review(5)], 1) });
    renderReviews(page([review(1)]));

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'highest');
    expect(await screen.findByText('The reviews didn’t load.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Review number 5.')).toBeInTheDocument();
  });

  it('keeps what is shown and says so when "Show more" fails', async () => {
    mockFetch({ status: 500, body: null });
    renderReviews(page([review(1), review(2)], 3));
    await userEvent.click(screen.getByRole('button', { name: 'Show more reviews' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The next reviews didn’t load.');
    expect(reviewTexts()).toEqual(['Review number 1.', 'Review number 2.']);
    expect(screen.getByRole('button', { name: 'Show more reviews' })).toBeEnabled();
  });

  it('ignores an older request that answers after a newer one', async () => {
    const answers = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise((resolve) => answers.push(resolve))),
    );
    renderReviews(page([review(1)]));
    const sort = screen.getByRole('combobox', { name: 'Sort' });
    await userEvent.selectOptions(sort, 'highest');
    await userEvent.selectOptions(sort, 'lowest');

    const respond = (resolve, body) => resolve({ ok: true, status: 200, json: async () => body });
    respond(answers[1], page([review(8)], 1));
    expect(await screen.findByText('Review number 8.')).toBeInTheDocument();
    respond(answers[0], page([review(7)], 1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByText('Review number 7.')).not.toBeInTheDocument();
  });

  it('starts over when the page hands it fresh reviews', async () => {
    mockFetch({ status: 200, body: page([review(9)], 1) });
    const { rerender } = renderReviews(page([review(1)]));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'lowest');
    await screen.findByText('Review number 9.');

    rerender(
      <CommunityReviews
        slug="hades"
        platforms={platforms}
        initial={page([review(2), review(1)])}
        loggedIn
      />,
    );
    expect(screen.getByRole('combobox', { name: 'Sort' })).toHaveValue('newest');
    expect(reviewTexts()).toEqual(['Review number 2.', 'Review number 1.']);
  });
});
