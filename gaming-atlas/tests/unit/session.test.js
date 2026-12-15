import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignJWT } from 'jose';
import { createSessionToken, readSessionToken, serializeSessionCookie } from '@/lib/auth/session';

const SECRET = 'a'.repeat(64);

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const sign = (claims, { secret = SECRET, alg = 'HS256', expires = '1h' } = {}) =>
  new SignJWT(claims)
    .setProtectedHeader({ alg })
    .setExpirationTime(expires)
    .sign(new TextEncoder().encode(secret));

describe('session tokens', () => {
  it('round-trips a user id', async () => {
    const token = await createSessionToken(42);
    expect(await readSessionToken(token)).toBe(42);
  });

  it('expires after seven days', async () => {
    vi.useFakeTimers();
    try {
      const token = await createSessionToken(42);
      vi.advanceTimersByTime(6 * 24 * 60 * 60 * 1000);
      expect(await readSessionToken(token)).toBe(42);
      vi.advanceTimersByTime(2 * 24 * 60 * 60 * 1000);
      expect(await readSessionToken(token)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('rejects a token signed with a different secret', async () => {
    const token = await sign({ sub: '42' }, { secret: 'b'.repeat(64) });
    expect(await readSessionToken(token)).toBeNull();
  });

  it('rejects an edited payload', async () => {
    const [header, , signature] = (await createSessionToken(42)).split('.');
    const forged = Buffer.from(JSON.stringify({ sub: '1' })).toString('base64url');
    expect(await readSessionToken(`${header}.${forged}.${signature}`)).toBeNull();
  });

  it('rejects ids that are not positive whole numbers', async () => {
    expect(await readSessionToken(await sign({ sub: 'admin' }))).toBeNull();
    expect(await readSessionToken(await sign({ sub: '-3' }))).toBeNull();
    expect(await readSessionToken(await sign({}))).toBeNull();
  });

  it('treats a missing or garbage cookie as logged out', async () => {
    expect(await readSessionToken(undefined)).toBeNull();
    expect(await readSessionToken('not.a.jwt')).toBeNull();
  });

  it('refuses to work with a missing or short secret', async () => {
    vi.stubEnv('JWT_SECRET', 'too-short');
    await expect(createSessionToken(1)).rejects.toThrow(/at least 32 characters/);
  });
});

describe('serializeSessionCookie', () => {
  it('is httpOnly, SameSite=Lax, and site-wide', () => {
    expect(serializeSessionCookie('abc', 60)).toBe(
      'atlas_session=abc; Path=/; HttpOnly; SameSite=Lax; Max-Age=60',
    );
  });

  it('adds Secure in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(serializeSessionCookie('abc', 60)).toMatch(/; Secure$/);
  });
});
