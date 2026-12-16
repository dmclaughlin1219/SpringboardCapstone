import { act, render, screen, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from '@/context/AuthContext';
import { useAuth } from '@/hooks/useAuth';
import { ApiRequestError } from '@/lib/apiClient';
import { mockFetch, sampleUser } from '../helpers/render.js';

// Exposes the context to the test through a variable, and shows the state on screen.
let auth;
function Probe() {
  const context = useAuth();
  useEffect(() => {
    auth = context;
  });
  if (context.loading) return <p>loading</p>;
  return <p>{context.user ? `signed in as ${context.user.username}` : 'signed out'}</p>;
}

function renderAuth(initialUser) {
  return render(
    <AuthProvider initialUser={initialUser}>
      <Probe />
    </AuthProvider>,
  );
}

describe('AuthContext', () => {
  it('uses the user from the server-rendered page without a request', () => {
    const fetchMock = mockFetch();
    renderAuth(sampleUser);
    expect(screen.getByText('signed in as mapmaker')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('treats a null initial user as logged out without a request', () => {
    const fetchMock = mockFetch();
    renderAuth(null);
    expect(screen.getByText('signed out')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks /api/auth/me when the page did not provide the user', async () => {
    const fetchMock = mockFetch({ status: 200, body: { user: sampleUser } });
    renderAuth(undefined);
    expect(screen.getByText('loading')).toBeInTheDocument();
    expect(await screen.findByText('signed in as mapmaker')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/me',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('falls back to logged out if the session lookup fails', async () => {
    mockFetch({ status: 500, body: null });
    renderAuth(undefined);
    expect(await screen.findByText('signed out')).toBeInTheDocument();
  });

  it('logs in: posts the credentials and stores the user', async () => {
    const fetchMock = mockFetch({ status: 200, body: { user: sampleUser } });
    renderAuth(null);
    await act(() => auth.login({ email: 'map@example.com', password: 'secret pass' }));
    expect(screen.getByText('signed in as mapmaker')).toBeInTheDocument();
    const [path, options] = fetchMock.mock.calls[0];
    expect(path).toBe('/api/auth/login');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ email: 'map@example.com', password: 'secret pass' });
  });

  it('passes on the API error when login fails and stays logged out', async () => {
    mockFetch({
      status: 401,
      body: { error: { code: 'UNAUTHORIZED', message: 'Incorrect email or password.' } },
    });
    renderAuth(null);
    let caught;
    await act(async () => {
      caught = await auth.login({ email: 'a@example.com', password: 'x' }).catch((err) => err);
    });
    expect(caught).toBeInstanceOf(ApiRequestError);
    expect(caught).toMatchObject({ status: 401, message: 'Incorrect email or password.' });
    expect(screen.getByText('signed out')).toBeInTheDocument();
  });

  it('registers and stores the new user', async () => {
    mockFetch({ status: 201, body: { user: { ...sampleUser, username: 'newcomer' } } });
    renderAuth(null);
    await act(() =>
      auth.register({ username: 'newcomer', email: 'n@example.com', password: 'long enough' }),
    );
    expect(screen.getByText('signed in as newcomer')).toBeInTheDocument();
  });

  it('logs out locally even if the request fails', async () => {
    mockFetch({ status: 500, body: null });
    renderAuth(sampleUser);
    await act(() => auth.logout().catch(() => {}));
    expect(screen.getByText('signed out')).toBeInTheDocument();
  });

  it('takes the fresh user from each server-rendered page', async () => {
    const { rerender } = renderAuth(sampleUser);
    rerender(
      <AuthProvider initialUser={null}>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByText('signed out')).toBeInTheDocument());
  });
});
