import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { AuthProvider } from '@/context/AuthContext';
import { LibraryProvider } from '@/context/LibraryContext';
import { ToastProvider } from '@/context/ToastContext';

// Renders inside the same providers _app.js uses. `user` seeds the auth context the way a
// server-rendered page would (null = logged out); leave it undefined to make the provider
// ask /api/auth/me instead. `libraryEntries` seeds the library the way the Library page
// does; it defaults to an empty library so tests don't make an unplanned /api/library
// request. Pass `libraryEntries: undefined` explicitly to test that request.
export function renderWithProviders(ui, options = {}) {
  const { user } = options;
  const libraryEntries = 'libraryEntries' in options ? options.libraryEntries : [];
  // A wrapper rather than plain nesting, so the rerender() it returns keeps the providers.
  function Providers({ children }) {
    return (
      <AuthProvider initialUser={user}>
        <ToastProvider>
          <LibraryProvider initialEntries={libraryEntries}>{children}</LibraryProvider>
        </ToastProvider>
      </AuthProvider>
    );
  }
  return render(ui, { wrapper: Providers });
}

// Replaces fetch with a function that answers each call from `responses` in order.
// Each response is { status, body }. Returns the mock so tests can inspect its calls.
export function mockFetch(...responses) {
  const queue = [...responses];
  const fn = vi.fn(async () => {
    const next = queue.shift() ?? { status: 500, body: null };
    return {
      ok: next.status >= 200 && next.status < 300,
      status: next.status,
      json: async () => {
        if (next.body === null) throw new SyntaxError('Unexpected end of JSON input');
        return next.body;
      },
    };
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

export const sampleUser = {
  id: 7,
  username: 'mapmaker',
  role: 'user',
  avatarIcon: null,
  platforms: [],
};
