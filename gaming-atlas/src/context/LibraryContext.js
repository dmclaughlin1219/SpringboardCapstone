import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { apiRequest } from '@/lib/apiClient';

export const LibraryContext = createContext(null);

function toStatusMap(entries) {
  return Object.fromEntries(entries.map((entry) => [entry.gameId, entry.status]));
}

const emptyState = (userId, statuses = null) => ({
  userId,
  statuses,
  overrides: {},
  failed: false,
});

// The signed-in user's library as a gameId -> list map, so every list control on the site
// shows the same status and changes feel instant.
//
//   statuses:  what the server last said (loaded once per user from /api/library, or
//              handed over by a page that already loaded it, as `initialEntries`)
//   overrides: changes made since then. A change is written here first (optimistic),
//              then sent to the API; if the API refuses, the previous value comes back.
//
// statusOf(gameId, fallback) returns the game's list, or null when it's in no list.
// Until the library has loaded it returns `fallback`, which lets a server-rendered page
// show the status it already knows.
export function LibraryProvider({ initialEntries, children }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const userId = user?.id ?? null;

  const [state, setState] = useState(() =>
    emptyState(userId, initialEntries ? toStatusMap(initialEntries) : null),
  );
  const [lastEntries, setLastEntries] = useState(initialEntries);
  const [pending, setPending] = useState({});

  // A page that brings a fresh copy of the library (the Library page) replaces what we
  // had. A different user (log in, log out) starts from nothing.
  if (initialEntries !== undefined && initialEntries !== lastEntries) {
    setLastEntries(initialEntries);
    setState(emptyState(userId, toStatusMap(initialEntries)));
  } else if (state.userId !== userId) {
    setState(emptyState(userId));
  }

  const needsLoad =
    userId !== null && state.userId === userId && state.statuses === null && !state.failed;
  useEffect(() => {
    if (!needsLoad) return undefined;
    let cancelled = false;
    apiRequest('/api/library')
      .then((data) => {
        if (cancelled) return;
        setState((current) =>
          current.userId === userId
            ? { ...current, statuses: toStatusMap(data.items), failed: false }
            : current,
        );
      })
      // Controls keep showing what the page knew; a change still goes to the API.
      .catch(() => {
        if (cancelled) return;
        setState((current) => (current.userId === userId ? { ...current, failed: true } : current));
      });
    return () => {
      cancelled = true;
    };
  }, [needsLoad, userId]);

  // Event handlers need the latest state to know what to roll back to.
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  });

  const statusOf = useCallback(
    (gameId, fallback = null) => {
      if (gameId in state.overrides) return state.overrides[gameId];
      if (state.statuses) return state.statuses[gameId] ?? null;
      return fallback;
    },
    [state],
  );

  const writeOverride = useCallback((forUser, gameId, status) => {
    setState((current) =>
      current.userId === forUser
        ? { ...current, overrides: { ...current.overrides, [gameId]: status } }
        : current,
    );
  }, []);

  // Applies a change right away, then asks the API. On failure the previous value comes
  // back and the API's message is shown. Returns true when the change was saved.
  const change = useCallback(
    async (gameId, next, request) => {
      const current = latest.current;
      const previousOverride =
        gameId in current.overrides ? { value: current.overrides[gameId] } : null;
      const forUser = userId;

      writeOverride(forUser, gameId, next);
      setPending((now) => ({ ...now, [gameId]: true }));
      try {
        await request();
        return true;
      } catch (err) {
        // Without an earlier override, removing ours brings back the loaded status (or the
        // page's own fallback if the library never loaded).
        setState((now) => {
          if (now.userId !== forUser) return now;
          const overrides = { ...now.overrides };
          if (previousOverride) overrides[gameId] = previousOverride.value;
          else delete overrides[gameId];
          return { ...now, overrides };
        });
        showToast(err.message, { tone: 'error' });
        return false;
      } finally {
        setPending((now) => {
          const rest = { ...now };
          delete rest[gameId];
          return rest;
        });
      }
    },
    [userId, writeOverride, showToast],
  );

  const setStatus = useCallback(
    (gameId, list) =>
      change(gameId, list, () =>
        apiRequest(`/api/library/${gameId}`, { method: 'PUT', body: { list } }),
      ),
    [change],
  );

  const removeGame = useCallback(
    (gameId) =>
      change(gameId, null, () => apiRequest(`/api/library/${gameId}`, { method: 'DELETE' })),
    [change],
  );

  // For changes the server already made on its own, such as posting a review adding the
  // game to Played.
  const recordStatus = useCallback(
    (gameId, status) => writeOverride(userId, gameId, status),
    [userId, writeOverride],
  );

  const isPending = useCallback((gameId) => Boolean(pending[gameId]), [pending]);

  const value = useMemo(
    () => ({
      ready: state.statuses !== null,
      statusOf,
      setStatus,
      removeGame,
      recordStatus,
      isPending,
    }),
    [state.statuses, statusOf, setStatus, removeGame, recordStatus, isPending],
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}
