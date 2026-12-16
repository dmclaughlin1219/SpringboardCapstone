import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '@/lib/apiClient';

export const AuthContext = createContext(null);

// The signed-in user for the whole app, plus the actions that change it.
//
// Pages rendered with getServerSideProps already know the user, and pass it as the
// `sessionUser` prop (null when logged out); _app hands that to this provider as
// initialUser, so the header is right on first paint. Pages without it (the 404 page,
// for example) leave initialUser undefined and the provider asks /api/auth/me instead.
//
// user is undefined while that request is in flight, then a user object or null.
export function AuthProvider({ initialUser, children }) {
  const [user, setUser] = useState(initialUser);
  const [lastInitialUser, setLastInitialUser] = useState(initialUser);

  // Each server-rendered page brings a fresh copy of the session; it wins over what
  // the browser had (for example after the session expired in another tab).
  if (initialUser !== undefined && initialUser !== lastInitialUser) {
    setLastInitialUser(initialUser);
    setUser(initialUser);
  }

  const needsLookup = user === undefined;
  useEffect(() => {
    if (!needsLookup) return undefined;
    let cancelled = false;
    apiRequest('/api/auth/me')
      .then((data) => !cancelled && setUser(data.user))
      // If the lookup fails the visitor is treated as logged out; any action that needs
      // a session will get a 401 from the API and say so.
      .catch(() => !cancelled && setUser(null));
    return () => {
      cancelled = true;
    };
  }, [needsLookup]);

  const login = useCallback(async ({ email, password }) => {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async ({ username, email, password }) => {
    const data = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: { username, email, password },
    });
    setUser(data.user);
    return data.user;
  }, []);

  // The API always clears the cookie, so the browser forgets the user even if the
  // request itself fails.
  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
    }
  }, []);

  // After the user changes their own details (Settings), so the rest of the page agrees.
  const updateUser = useCallback((changes) => {
    setUser((current) => (current ? { ...current, ...changes } : current));
  }, []);

  const value = useMemo(
    () => ({
      user: user ?? null,
      loading: user === undefined,
      login,
      register,
      logout,
      updateUser,
    }),
    [user, login, register, logout, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
