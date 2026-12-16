// A small IGDB API client for the import script.
//
// IGDB authenticates through Twitch: we trade the client id and secret for an app access
// token (OAuth "client credentials"), then send both the client id and the token with
// every request. IGDB allows 4 requests per second, so requests go through a queue that
// starts at most one request every 250 ms.
const TOKEN_URL = 'https://id.twitch.tv/oauth2/token';
const API_URL = 'https://api.igdb.com/v4';

// Refresh the token a minute before Twitch says it expires, so a request never goes out
// with a token that dies on the way.
const TOKEN_EXPIRY_MARGIN_MS = 60_000;
const MAX_RATE_LIMIT_RETRIES = 3;

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Returns schedule(task): runs async tasks one after another, starting each at least
// minIntervalMs after the previous one started.
export function createRateLimiter({ minIntervalMs, now = Date.now, sleep = defaultSleep }) {
  let lastStart = -Infinity;
  let queue = Promise.resolve();

  return function schedule(task) {
    const run = queue.then(async () => {
      const wait = lastStart + minIntervalMs - now();
      if (wait > 0) await sleep(wait);
      lastStart = now();
      return task();
    });
    // The next task waits for this one whether it succeeded or failed.
    queue = run.catch(() => {});
    return run;
  };
}

export function createIgdbClient({
  clientId,
  clientSecret,
  fetchImpl = fetch,
  minIntervalMs = 250,
  now = Date.now,
  sleep = defaultSleep,
}) {
  if (!clientId || !clientSecret) {
    throw new Error('TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET must both be set in .env.');
  }

  const schedule = createRateLimiter({ minIntervalMs, now, sleep });
  let token = null;

  async function getToken() {
    if (token && now() < token.expiresAt) return token.value;

    const params = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'client_credentials',
    });
    const res = await fetchImpl(`${TOKEN_URL}?${params}`, { method: 'POST' });
    if (!res.ok) {
      throw new Error(
        `Twitch rejected the IGDB credentials (HTTP ${res.status}). ` +
          'Check TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET in .env.',
      );
    }
    const body = await res.json();
    token = {
      value: body.access_token,
      expiresAt: now() + body.expires_in * 1000 - TOKEN_EXPIRY_MARGIN_MS,
    };
    return token.value;
  }

  function send(endpoint, body, accessToken) {
    return schedule(() =>
      fetchImpl(`${API_URL}/${endpoint}`, {
        method: 'POST',
        headers: {
          'Client-ID': clientId,
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
        body,
      }),
    );
  }

  // Runs one query in IGDB's query language (Apicalypse), for example
  // query('games', 'fields name; where id = 1942;'), and returns the parsed JSON.
  async function query(endpoint, body) {
    let res = await send(endpoint, body, await getToken());

    // A 401 usually means the token was revoked early: get a fresh one and try once more.
    if (res.status === 401) {
      token = null;
      res = await send(endpoint, body, await getToken());
    }

    // 429 means we went over the rate limit anyway (for example, another script using the
    // same credentials). Back off for longer each time.
    for (let attempt = 1; res.status === 429 && attempt <= MAX_RATE_LIMIT_RETRIES; attempt += 1) {
      await sleep(1000 * attempt);
      res = await send(endpoint, body, await getToken());
    }

    if (!res.ok) {
      const detail = (await res.text()).slice(0, 500);
      throw new Error(`IGDB request to /${endpoint} failed (HTTP ${res.status}): ${detail}`);
    }
    return res.json();
  }

  return { query };
}
