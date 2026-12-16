import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Footer from '@/components/Layout/Footer';
import Header from '@/components/Layout/Header';
import { mockFetch, renderWithProviders, sampleUser } from '../helpers/render.js';
import { resetRouter, router } from '../helpers/router.js';

vi.mock('next/router', () => import('../helpers/router.js'));

beforeEach(() => resetRouter());

describe('Header', () => {
  it('offers Log in and Create account to visitors, and hides login-only links', () => {
    renderWithProviders(<Header />, { user: null });
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Create account' })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(screen.queryByRole('link', { name: 'Library' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
  });

  it('shows the signed-in user, their pages, and Log out', () => {
    renderWithProviders(<Header />, { user: sampleUser });
    expect(screen.getByRole('link', { name: /mapmaker/ })).toHaveAttribute('href', '/u/mapmaker');
    expect(screen.getByRole('link', { name: 'Library' })).toHaveAttribute('href', '/library');
    expect(screen.getByRole('link', { name: 'Users' })).toHaveAttribute('href', '/users');
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument();
  });

  it('marks the current page in the nav', () => {
    resetRouter({ pathname: '/games/[slug]', asPath: '/games/hades' });
    renderWithProviders(<Header />, { user: null });
    expect(screen.getByRole('link', { name: 'Browse' })).toHaveAttribute('aria-current', 'page');
  });

  it('has a search form that sends ?q= to the Browse page', () => {
    renderWithProviders(<Header />, { user: null });
    const search = screen.getByRole('searchbox', { name: 'Search games' });
    expect(search).toHaveAttribute('name', 'q');
    expect(search.closest('form')).toHaveAttribute('action', '/games');
  });

  it('logs out: calls the API, confirms with a toast, and goes home', async () => {
    const fetchMock = mockFetch({ status: 200, body: { user: null } });
    renderWithProviders(<Header />, { user: sampleUser });
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(await screen.findByText('Logged out.')).toBeInTheDocument();
    expect(router.push).toHaveBeenCalledWith('/');
    expect(screen.getByRole('link', { name: 'Log in' })).toBeInTheDocument();
  });

  it('toggles the small-screen menu and reports its state', async () => {
    renderWithProviders(<Header />, { user: null });
    const button = screen.getByRole('button', { name: 'Menu' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('Footer', () => {
  it('credits IGDB in a new tab and says so', () => {
    renderWithProviders(<Footer />, { user: null });
    const igdb = screen.getByRole('link', { name: 'IGDB.com, opens in a new tab' });
    expect(igdb).toHaveAttribute('target', '_blank');
    expect(igdb).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('offers Create account to visitors and the library to members', () => {
    const { unmount } = renderWithProviders(<Footer />, { user: null });
    const footerNav = () => screen.getByRole('navigation', { name: 'Footer' });
    expect(footerNav()).toHaveTextContent('Create account');
    unmount();

    renderWithProviders(<Footer />, { user: sampleUser });
    expect(footerNav()).toHaveTextContent('Your library');
    expect(footerNav()).not.toHaveTextContent('Create account');
  });
});
