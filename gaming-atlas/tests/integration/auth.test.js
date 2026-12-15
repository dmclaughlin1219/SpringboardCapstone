import { beforeEach, describe, expect, it } from 'vitest';
import { query } from '@/lib/db';
import { loginLimiter } from '@/lib/auth/rateLimit';
import { createSessionToken } from '@/lib/auth/session';
import { requirePageUser, redirectIfLoggedIn } from '@/lib/auth/pageAuth';
import register from '@/pages/api/auth/register';
import login from '@/pages/api/auth/login';
import logout from '@/pages/api/auth/logout';
import me from '@/pages/api/auth/me';
import { callApi, sessionFrom } from '../helpers/api.js';
import { truncateAll } from '../helpers/db.js';
import { createPlatform } from '../helpers/fixtures.js';

const newUser = { username: 'mapmaker', email: 'Mapmaker@Example.com', password: 'correct horse' };

const registerUser = (body = newUser) => callApi(register, { method: 'POST', body });
const loginAs = (email, password, headers) =>
  callApi(login, { method: 'POST', body: { email, password }, headers });

beforeEach(async () => {
  await truncateAll();
  loginLimiter.clear();
});

describe('POST /api/auth/register', () => {
  it('creates the user, logs them in, and returns 201', async () => {
    const res = await registerUser();

    expect(res.status).toBe(201);
    expect(res.body.user).toEqual({
      id: expect.any(Number),
      username: 'mapmaker',
      role: 'user',
      avatarIcon: null,
      platforms: [],
    });
    expect(res.setCookie).toMatch(/HttpOnly/);
    expect(res.setCookie).toMatch(/SameSite=Lax/);
    expect(res.setCookie).toMatch(/Max-Age=604800/);
    expect(res.setCookie).not.toMatch(/Secure/); // only in production

    const session = sessionFrom(res);
    const meRes = await callApi(me, { session });
    expect(meRes.body.user.username).toBe('mapmaker');
  });

  it('stores a bcrypt hash and a lowercased email, never the password', async () => {
    await registerUser();
    const { rows } = await query('SELECT email, password_hash FROM users');
    expect(rows[0].email).toBe('mapmaker@example.com');
    expect(rows[0].password_hash).toMatch(/^\$2[ab]\$/);
    expect(rows[0].password_hash).not.toContain('correct horse');
  });

  it('never returns the email or password hash', async () => {
    const res = await registerUser();
    expect(JSON.stringify(res.body)).not.toMatch(/mapmaker@example\.com|password|\$2[ab]\$/i);
  });

  it('returns 400 with a message per field for bad input', async () => {
    const res = await registerUser({
      username: 'no spaces!',
      email: 'not-an-email',
      password: 'short',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(res.body.error.fields).sort()).toEqual(['email', 'password', 'username']);
  });

  it('returns 400 for a missing body', async () => {
    const res = await callApi(register, { method: 'POST' });
    expect(res.status).toBe(400);
    expect(res.body.error.fields.username).toBe('Username is required.');
  });

  it('returns 409 when the username is taken, ignoring case', async () => {
    await registerUser();
    const res = await registerUser({
      ...newUser,
      username: 'MAPMAKER',
      email: 'other@example.com',
    });

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: 'CONFLICT',
      message: 'That username is already taken.',
    });
    expect(res.setCookie).toBeUndefined();
  });

  it('returns 409 when the email is taken, ignoring case', async () => {
    await registerUser();
    const res = await registerUser({
      ...newUser,
      username: 'someone_else',
      email: 'MAPMAKER@example.com',
    });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('An account with that email already exists.');
  });

  it('only accepts POST', async () => {
    const res = await callApi(register, { method: 'GET' });
    expect(res.status).toBe(405);
    expect(res.headers.allow).toBe('POST');
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(() => registerUser());

  it('logs in with email (any case) and password', async () => {
    const res = await loginAs('MAPMAKER@example.com', 'correct horse');

    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe('mapmaker');
    expect(sessionFrom(res)).toBeTruthy();
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    const wrongPassword = await loginAs('mapmaker@example.com', 'wrong password');
    const unknownEmail = await loginAs('nobody@example.com', 'correct horse');

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body.error.message).toBe('Incorrect email or password.');
    expect(wrongPassword.setCookie).toBeUndefined();
  });

  it('does not log in with the username', async () => {
    const res = await loginAs('mapmaker', 'correct horse');
    expect(res.status).toBe(401);
  });

  it('returns 400 when a field is missing', async () => {
    const res = await callApi(login, { method: 'POST', body: { email: 'mapmaker@example.com' } });
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toEqual({ password: 'Password is required.' });
  });

  it('returns 429 after 10 failed attempts from one IP, even with the right password', async () => {
    for (let i = 0; i < 10; i += 1) {
      expect((await loginAs('mapmaker@example.com', 'nope')).status).toBe(401);
    }

    const blocked = await loginAs('mapmaker@example.com', 'correct horse');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(800);

    // A different IP is unaffected.
    const otherIp = await loginAs('mapmaker@example.com', 'correct horse', {
      'x-forwarded-for': '198.51.100.20',
    });
    expect(otherIp.status).toBe(200);
  });

  it('does not count successful logins toward the limit', async () => {
    for (let i = 0; i < 12; i += 1) {
      expect((await loginAs('mapmaker@example.com', 'correct horse')).status).toBe(200);
    }
  });
});

describe('POST /api/auth/logout', () => {
  it('clears the cookie and returns 200', async () => {
    const session = sessionFrom(await registerUser());
    const res = await callApi(logout, { method: 'POST', session });

    expect(res.status).toBe(200);
    expect(res.setCookie).toMatch(/^atlas_session=;/);
    expect(res.setCookie).toMatch(/Max-Age=0/);
  });

  it('still returns 200 with no session at all', async () => {
    const res = await callApi(logout, { method: 'POST' });
    expect(res.status).toBe(200);
  });
});

describe('GET /api/auth/me', () => {
  it('returns { user: null } with 200 when logged out', async () => {
    const res = await callApi(me);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: null });
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.setCookie).toBeUndefined();
  });

  it('includes the platforms the user plays on', async () => {
    const res = await registerUser();
    const switchPlatform = await createPlatform({
      name: 'Nintendo Switch',
      slug: 'switch',
      family: 'Nintendo',
    });
    await query('INSERT INTO user_platforms (user_id, platform_id) VALUES ($1, $2)', [
      res.body.user.id,
      switchPlatform.id,
    ]);

    const meRes = await callApi(me, { session: sessionFrom(res) });
    expect(meRes.body.user.platforms).toEqual([
      { id: switchPlatform.id, name: 'Nintendo Switch', slug: 'switch', family: 'Nintendo' },
    ]);
  });

  it('treats a tampered token as logged out and clears it', async () => {
    const session = sessionFrom(await registerUser());
    const tampered = `${session.slice(0, -2)}xx`;

    const res = await callApi(me, { session: tampered });
    expect(res.body).toEqual({ user: null });
    expect(res.setCookie).toMatch(/Max-Age=0/);
  });

  it('treats a token for a deleted user as logged out', async () => {
    const res = await registerUser();
    await query('DELETE FROM users WHERE id = $1', [res.body.user.id]);

    const meRes = await callApi(me, { session: sessionFrom(res) });
    expect(meRes.body).toEqual({ user: null });
  });

  it('reflects a role change immediately', async () => {
    const res = await registerUser();
    await query(`UPDATE users SET role = 'editor' WHERE id = $1`, [res.body.user.id]);

    const meRes = await callApi(me, { session: sessionFrom(res) });
    expect(meRes.body.user.role).toBe('editor');
  });
});

describe('page auth helpers', () => {
  const contextFor = async ({ userId, resolvedUrl = '/library', query: q = {} } = {}) => ({
    req: { cookies: userId ? { atlas_session: await createSessionToken(userId) } : {} },
    resolvedUrl,
    query: q,
  });

  it('requirePageUser returns the user when logged in', async () => {
    const { body } = await registerUser();
    const result = await requirePageUser(await contextFor({ userId: body.user.id }));
    expect(result.user.username).toBe('mapmaker');
  });

  it('requirePageUser redirects a logged-out visitor to login, remembering the page', async () => {
    const result = await requirePageUser(await contextFor({ resolvedUrl: '/library?tab=playing' }));
    expect(result.redirect).toEqual({
      destination: '/login?next=%2Flibrary%3Ftab%3Dplaying',
      permanent: false,
    });
  });

  it('redirectIfLoggedIn sends a logged-in visitor to a safe next path', async () => {
    const { body } = await registerUser();
    const safe = await redirectIfLoggedIn(
      await contextFor({ userId: body.user.id, query: { next: '/settings' } }),
    );
    expect(safe.redirect.destination).toBe('/settings');

    const unsafe = await redirectIfLoggedIn(
      await contextFor({ userId: body.user.id, query: { next: 'https://evil.example' } }),
    );
    expect(unsafe.redirect.destination).toBe('/library');
  });

  it('redirectIfLoggedIn does nothing for a logged-out visitor', async () => {
    expect(await redirectIfLoggedIn(await contextFor())).toEqual({});
  });
});
