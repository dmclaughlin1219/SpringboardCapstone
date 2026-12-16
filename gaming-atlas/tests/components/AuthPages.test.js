import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from '@/pages/login';
import RegisterPage from '@/pages/register';
import { mockFetch, renderWithProviders, sampleUser } from '../helpers/render.js';
import { resetRouter, router } from '../helpers/router.js';

vi.mock('next/router', () => import('../helpers/router.js'));

beforeEach(() => resetRouter());

describe('Login page', () => {
  const renderLogin = (next = '/library') =>
    renderWithProviders(<LoginPage next={next} />, { user: null });

  it('shows inline errors and focuses the first field when submitted empty', async () => {
    const fetchMock = mockFetch();
    renderLogin();
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    const email = screen.getByRole('textbox', { name: 'Email' });
    expect(email).toHaveAccessibleDescription('Email is required.');
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('Password is required.');
    expect(email).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('clears a field error as soon as the field is fixed', async () => {
    mockFetch();
    renderLogin();
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'a');
    expect(screen.queryByText('Email is required.')).not.toBeInTheDocument();
  });

  it('shows the API message when the credentials are wrong', async () => {
    mockFetch({
      status: 401,
      body: { error: { code: 'UNAUTHORIZED', message: 'Incorrect email or password.' } },
    });
    renderLogin();
    await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'map@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong password');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.');
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('goes to the requested page after logging in', async () => {
    const fetchMock = mockFetch({ status: 200, body: { user: sampleUser } });
    renderLogin('/games/hades');
    await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), '  Map@Example.com ');
    await userEvent.type(screen.getByLabelText('Password'), 'right password');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(router.replace).toHaveBeenCalledWith('/games/hades');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).email).toBe('Map@Example.com');
  });

  it('keeps the destination when switching to Create an account', () => {
    renderLogin('/games/hades');
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/register?next=%2Fgames%2Fhades',
    );
  });
});

describe('Register page', () => {
  const renderRegister = () =>
    renderWithProviders(<RegisterPage next="/library" />, { user: null });

  it('checks the username rules when the field is left', async () => {
    mockFetch();
    renderRegister();
    const username = screen.getByRole('textbox', { name: 'Username' });
    await userEvent.type(username, 'ab');
    await userEvent.tab();
    expect(username).toHaveAttribute('aria-invalid', 'true');
    expect(
      screen.getByText('3-30 letters, numbers, or underscores.', { selector: '[id$="-error"]' }),
    ).toBeInTheDocument();
  });

  it('applies the password rules before sending anything', async () => {
    const fetchMock = mockFetch();
    renderRegister();
    await userEvent.type(screen.getByRole('textbox', { name: 'Username' }), 'mapmaker');
    await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'map@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByText('Password must be at least 8 characters.')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows a taken username or email from the API', async () => {
    mockFetch({
      status: 409,
      body: { error: { code: 'CONFLICT', message: 'That username is already taken.' } },
    });
    renderRegister();
    await userEvent.type(screen.getByRole('textbox', { name: 'Username' }), 'mapmaker');
    await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'map@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'long enough');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('That username is already taken.');
  });

  it('creates the account, welcomes the user, and moves on', async () => {
    mockFetch({ status: 201, body: { user: sampleUser } });
    renderRegister();
    await userEvent.type(screen.getByRole('textbox', { name: 'Username' }), 'mapmaker');
    await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'map@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'long enough');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Account created. Welcome, mapmaker.')).toBeInTheDocument();
    expect(router.replace).toHaveBeenCalledWith('/library');
  });
});
