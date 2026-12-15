import { describe, expect, it } from 'vitest';
import { clientIp, createAttemptLimiter } from '@/lib/auth/rateLimit';
import { safeNextPath } from '@/lib/auth/pageAuth';

describe('createAttemptLimiter', () => {
  function setup() {
    const clock = { time: 0 };
    const limiter = createAttemptLimiter({ maxAttempts: 3, windowMs: 1000, now: () => clock.time });
    return { clock, limiter };
  }

  it('blocks once the limit is reached', () => {
    const { limiter } = setup();
    limiter.recordFailure('ip');
    limiter.recordFailure('ip');
    expect(limiter.check('ip')).toEqual({ blocked: false });
    limiter.recordFailure('ip');
    expect(limiter.check('ip')).toEqual({ blocked: true, retryAfterSeconds: 1 });
  });

  it('unblocks as old failures leave the window', () => {
    const { clock, limiter } = setup();
    limiter.recordFailure('ip');
    clock.time = 500;
    limiter.recordFailure('ip');
    limiter.recordFailure('ip');
    expect(limiter.check('ip').blocked).toBe(true);

    clock.time = 1001; // the first failure is now older than the window
    expect(limiter.check('ip')).toEqual({ blocked: false });
  });

  it('tracks each key separately', () => {
    const { limiter } = setup();
    for (let i = 0; i < 3; i += 1) limiter.recordFailure('a');
    expect(limiter.check('a').blocked).toBe(true);
    expect(limiter.check('b').blocked).toBe(false);
  });
});

describe('clientIp', () => {
  it('uses the first X-Forwarded-For address', () => {
    expect(clientIp({ headers: { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' } })).toBe(
      '203.0.113.7',
    );
  });

  it('falls back to the socket address', () => {
    expect(clientIp({ headers: {}, socket: { remoteAddress: '127.0.0.1' } })).toBe('127.0.0.1');
  });
});

describe('safeNextPath', () => {
  it.each(['/library', '/games/hades?tab=reviews', '/u/someone#reviews'])('allows %s', (path) => {
    expect(safeNextPath(path)).toBe(path);
  });

  it.each([
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    'javascript:alert(1)',
    'library',
    '/ok\nLocation: https://evil.example',
    '/back\\slash',
    undefined,
    ['/library'],
  ])('replaces %j with the fallback', (path) => {
    expect(safeNextPath(path)).toBe('/library');
  });

  it('uses a custom fallback', () => {
    expect(safeNextPath('//x', '/')).toBe('/');
  });
});
