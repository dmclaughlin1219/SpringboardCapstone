import { vi } from 'vitest';

// A stand-in for next/router's router. Use it from a test file with:
//   vi.mock('next/router', () => import('../helpers/router.js'));
// and reset it in beforeEach with resetRouter().
export const router = {
  pathname: '/',
  asPath: '/',
  query: {},
  push: vi.fn(),
  replace: vi.fn(),
  prefetch: vi.fn(() => Promise.resolve()),
  events: { on: vi.fn(), off: vi.fn(), emit: vi.fn() },
};

export function resetRouter(overrides = {}) {
  Object.assign(router, { pathname: '/', asPath: '/', query: {} }, overrides);
  router.push = vi.fn(() => Promise.resolve(true));
  router.replace = vi.fn(() => Promise.resolve(true));
}

export function useRouter() {
  return router;
}

export default router;
