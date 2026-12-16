import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import GameCard from '@/components/GameCard/GameCard';
import StatusChip from '@/components/StatusChip/StatusChip';

const hades = {
  id: 49,
  slug: 'hades',
  title: 'Hades',
  releaseDate: '2020-09-17',
  coverImageId: 'cob9kr',
  avgUserRating: 4.25,
  reviewCount: 12,
  platforms: [
    { id: 9, name: 'Nintendo Switch', slug: 'switch', family: 'Nintendo' },
    { id: 6, name: 'PC (Microsoft Windows)', slug: 'win', family: 'PC' },
    { id: 48, name: 'PlayStation 4', slug: 'ps4', family: 'PlayStation' },
    { id: 167, name: 'PlayStation 5', slug: 'ps5', family: 'PlayStation' },
  ],
  genres: [],
};

describe('GameCard', () => {
  it('links the title to the game page', () => {
    render(<GameCard game={hades} />);
    const link = screen.getByRole('link', { name: 'Hades' });
    expect(link).toHaveAttribute('href', '/games/hades');
    expect(screen.getByRole('heading', { level: 3, name: 'Hades' })).toBeInTheDocument();
  });

  it('shows the year and each platform family once, PC first', () => {
    render(<GameCard game={hades} />);
    expect(screen.getByText('2020 / PC, PlayStation, Nintendo')).toBeInTheDocument();
  });

  it('shows the average rating and how many ratings it comes from', () => {
    render(<GameCard game={hades} />);
    expect(screen.getByRole('img', { name: 'Average rating 4.3 out of 5' })).toBeInTheDocument();
    expect(screen.getByText('12 ratings')).toBeInTheDocument();
  });

  it('says when a game has no ratings yet', () => {
    render(<GameCard game={{ ...hades, avgUserRating: null, reviewCount: 0 }} />);
    expect(screen.getByText('No ratings yet')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /out of 5/ })).not.toBeInTheDocument();
  });

  it('uses the IGDB cover with an empty alt, since the title is right beside it', () => {
    const { container } = render(<GameCard game={hades} />);
    const img = container.querySelector('img');
    expect(img).toHaveAttribute('alt', '');
    expect(decodeURIComponent(img.getAttribute('src'))).toContain(
      'images.igdb.com/igdb/image/upload/t_cover_big_2x/cob9kr.jpg',
    );
  });

  it('draws a placeholder with the title when there is no cover', () => {
    const { container } = render(
      <GameCard game={{ ...hades, coverImageId: null, releaseDate: null }} />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('Unreleased / PC, PlayStation, Nintendo')).toBeInTheDocument();
  });

  it("shows the viewer's list status when given one", () => {
    render(<GameCard game={hades} status="playing" />);
    expect(screen.getByText('Playing')).toBeInTheDocument();
  });
});

describe('StatusChip', () => {
  it.each([
    ['played', 'Played'],
    ['playing', 'Playing'],
    ['want_to_play', 'Want to Play'],
  ])('labels %s as "%s" next to its icon', (status, label) => {
    const { container } = render(<StatusChip status={status} />);
    const chip = container.firstChild;
    expect(within(chip).getByText(label)).toBeInTheDocument();
    expect(chip.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('renders nothing for an unknown status', () => {
    const { container } = render(<StatusChip status="abandoned" />);
    expect(container).toBeEmptyDOMElement();
  });
});
