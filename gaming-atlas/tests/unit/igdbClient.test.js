import { describe, expect, it } from 'vitest';
import { createIgdbClient, createRateLimiter } from '../../scripts/lib/igdbClient.js';

// A clock that only moves when sleep() is called, so timing tests run instantly.
function fakeClock() {
  const clock = { time: 0, sleeps: [] };
  clock.now = () => clock.time;
  clock.sleep = async (ms) => {
    clock.sleeps.push(ms);
    clock.time += ms;
  };
  return clock;
}

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

// Records every request and answers from a list of responses for the IGDB API.
function fakeFetch(apiResponses, { tokenStatus = 200 } = {}) {
  const calls = [];
  let tokenCount = 0;
  const impl = async (url, options) => {
    calls.push({ url, options });
    if (url.startsWith('https://id.twitch.tv/')) {
      tokenCount += 1;
      return jsonResponse(tokenStatus, { access_token: `token-${tokenCount}`, expires_in: 3600 });
    }
    return apiResponses.shift();
  };
  return { impl, calls };
}

const credentials = { clientId: 'id', clientSecret: 'secret' };

describe('createRateLimiter', () => {
  it('spaces task starts at least minIntervalMs apart', async () => {
    const clock = fakeClock();
    const schedule = createRateLimiter({ minIntervalMs: 250, ...clock });
    const starts = [];
    await Promise.all([1, 2, 3].map(() => schedule(async () => starts.push(clock.time))));
    expect(starts).toEqual([0, 250, 500]);
  });

  it('keeps going after a task fails', async () => {
    const clock = fakeClock();
    const schedule = createRateLimiter({ minIntervalMs: 250, ...clock });
    const failed = schedule(async () => {
      throw new Error('boom');
    });
    const next = schedule(async () => 'ok');
    await expect(failed).rejects.toThrow('boom');
    await expect(next).resolves.toBe('ok');
  });
});

describe('createIgdbClient', () => {
  it('requires both credentials', () => {
    expect(() => createIgdbClient({ clientId: 'id' })).toThrow(/TWITCH_CLIENT_SECRET/);
  });

  it('sends the client id and bearer token, and reuses the token', async () => {
    const clock = fakeClock();
    const fetch = fakeFetch([jsonResponse(200, [{ id: 1 }]), jsonResponse(200, [{ id: 2 }])]);
    const client = createIgdbClient({ ...credentials, fetchImpl: fetch.impl, ...clock });

    expect(await client.query('games', 'fields name;')).toEqual([{ id: 1 }]);
    expect(await client.query('games', 'fields name;')).toEqual([{ id: 2 }]);

    const apiCalls = fetch.calls.filter((c) => c.url.startsWith('https://api.igdb.com/'));
    expect(apiCalls[0].url).toBe('https://api.igdb.com/v4/games');
    expect(apiCalls[0].options.headers).toMatchObject({
      'Client-ID': 'id',
      Authorization: 'Bearer token-1',
    });
    expect(apiCalls[0].options.body).toBe('fields name;');
    expect(fetch.calls.filter((c) => c.url.startsWith('https://id.twitch.tv/'))).toHaveLength(1);
  });

  it('fetches a new token once the old one is about to expire', async () => {
    const clock = fakeClock();
    const fetch = fakeFetch([jsonResponse(200, []), jsonResponse(200, [])]);
    const client = createIgdbClient({ ...credentials, fetchImpl: fetch.impl, ...clock });

    await client.query('games', 'x');
    clock.time += 3600 * 1000; // an hour later, past expires_in
    await client.query('games', 'x');

    const apiCalls = fetch.calls.filter((c) => c.url.startsWith('https://api.igdb.com/'));
    expect(apiCalls[1].options.headers.Authorization).toBe('Bearer token-2');
  });

  it('gets a fresh token and retries once after a 401', async () => {
    const clock = fakeClock();
    const fetch = fakeFetch([jsonResponse(401, {}), jsonResponse(200, ['ok'])]);
    const client = createIgdbClient({ ...credentials, fetchImpl: fetch.impl, ...clock });

    expect(await client.query('games', 'x')).toEqual(['ok']);
    const apiCalls = fetch.calls.filter((c) => c.url.startsWith('https://api.igdb.com/'));
    expect(apiCalls.map((c) => c.options.headers.Authorization)).toEqual([
      'Bearer token-1',
      'Bearer token-2',
    ]);
  });

  it('backs off and retries after a 429', async () => {
    const clock = fakeClock();
    const fetch = fakeFetch([
      jsonResponse(429, {}),
      jsonResponse(429, {}),
      jsonResponse(200, ['ok']),
    ]);
    const client = createIgdbClient({ ...credentials, fetchImpl: fetch.impl, ...clock });

    expect(await client.query('games', 'x')).toEqual(['ok']);
    expect(clock.sleeps).toContain(1000);
    expect(clock.sleeps).toContain(2000);
  });

  it('gives up with a readable error after repeated 429s', async () => {
    const clock = fakeClock();
    const fetch = fakeFetch(
      Array.from({ length: 4 }, () => jsonResponse(429, { message: 'slow down' })),
    );
    const client = createIgdbClient({ ...credentials, fetchImpl: fetch.impl, ...clock });

    await expect(client.query('games', 'x')).rejects.toThrow(/HTTP 429.*slow down/);
  });

  it('explains when Twitch rejects the credentials', async () => {
    const clock = fakeClock();
    const fetch = fakeFetch([], { tokenStatus: 403 });
    const client = createIgdbClient({ ...credentials, fetchImpl: fetch.impl, ...clock });

    await expect(client.query('games', 'x')).rejects.toThrow(/rejected the IGDB credentials/);
  });
});
