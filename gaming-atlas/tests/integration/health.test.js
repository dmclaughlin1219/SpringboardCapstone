import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMocks } from 'node-mocks-http';
import handler from '@/pages/api/health';
import { closePool } from '@/lib/db';

async function getHealth() {
  const { req, res } = createMocks({ method: 'GET' });
  await handler(req, res);
  return { status: res._getStatusCode(), body: res._getJSONData() };
}

describe('GET /api/health', () => {
  const testDatabaseUrl = process.env.DATABASE_URL;

  afterEach(async () => {
    process.env.DATABASE_URL = testDatabaseUrl;
    await closePool();
  });

  it('returns 200 when the database answers', async () => {
    const { status, body } = await getHealth();
    expect(status).toBe(200);
    expect(body).toEqual({ status: 'ok' });
  });

  it('returns 503 in the standard error shape when the database is unreachable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await closePool();
    // Port 1 has nothing listening, so the connection is refused immediately.
    process.env.DATABASE_URL = 'postgres://atlas:atlas@127.0.0.1:1/nowhere';

    const { status, body } = await getHealth();
    expect(status).toBe(503);
    expect(body.error.code).toBe('SERVICE_UNAVAILABLE');
    vi.restoreAllMocks();
  });

  it('rejects other methods with 405', async () => {
    const { req, res } = createMocks({ method: 'POST' });
    await handler(req, res);
    expect(res._getStatusCode()).toBe(405);
    expect(res._getHeaders().allow).toBe('GET');
  });
});
