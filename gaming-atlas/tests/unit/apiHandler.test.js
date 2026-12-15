import { describe, expect, it, vi } from 'vitest';
import { createMocks } from 'node-mocks-http';
import { z } from 'zod';
import { apiHandler } from '@/lib/apiHandler';
import { ApiError, notFound } from '@/lib/errors';

// Runs a handler against a fake request and returns the parsed response.
async function run(handler, method = 'GET') {
  const { req, res } = createMocks({ method });
  await handler(req, res);
  return { status: res._getStatusCode(), body: res._getJSONData(), headers: res._getHeaders() };
}

describe('apiHandler', () => {
  it('calls the handler registered for the request method', async () => {
    const handler = apiHandler({ GET: (req, res) => res.status(200).json({ ok: true }) });
    const { status, body } = await run(handler, 'GET');
    expect(status).toBe(200);
    expect(body).toEqual({ ok: true });
  });

  it('answers unsupported methods with 405 and an Allow header', async () => {
    const handler = apiHandler({ GET: () => {}, PUT: () => {} });
    const { status, body, headers } = await run(handler, 'DELETE');
    expect(status).toBe(405);
    expect(headers.allow).toBe('GET, PUT');
    expect(body.error.code).toBe('METHOD_NOT_ALLOWED');
  });

  it('turns a thrown ApiError into the standard error shape', async () => {
    const handler = apiHandler({
      GET: () => {
        throw notFound('Game not found.');
      },
    });
    const { status, body } = await run(handler);
    expect(status).toBe(404);
    expect(body).toEqual({ error: { code: 'NOT_FOUND', message: 'Game not found.' } });
  });

  it('includes field messages when an ApiError carries them', async () => {
    const handler = apiHandler({
      GET: () => {
        throw new ApiError(400, 'VALIDATION_ERROR', 'Check the form.', { rating: 'Must be 1-5' });
      },
    });
    const { body } = await run(handler);
    expect(body.error.fields).toEqual({ rating: 'Must be 1-5' });
  });

  it('turns a zod validation failure into 400 with one message per field', async () => {
    const schema = z.object({ rating: z.number().int().min(1).max(5), body: z.string().max(3) });
    const handler = apiHandler({
      GET: () => {
        schema.parse({ rating: 9, body: 'too long' });
      },
    });
    const { status, body } = await run(handler);
    expect(status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(body.error.fields).sort()).toEqual(['body', 'rating']);
  });

  it('maps a Postgres unique violation to 409', async () => {
    const handler = apiHandler({
      GET: () => {
        throw Object.assign(new Error('duplicate key'), { code: '23505' });
      },
    });
    const { status, body } = await run(handler);
    expect(status).toBe(409);
    expect(body.error.code).toBe('CONFLICT');
  });

  it('maps a Postgres foreign key violation to 400', async () => {
    const handler = apiHandler({
      GET: () => {
        throw Object.assign(new Error('fk'), { code: '23503' });
      },
    });
    const { status } = await run(handler);
    expect(status).toBe(400);
  });

  it('hides unexpected errors behind a generic 500', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const handler = apiHandler({
      GET: () => {
        throw new Error('connection string with a password in it');
      },
    });
    const { status, body } = await run(handler);
    expect(status).toBe(500);
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(body.error.message).not.toContain('password');
    consoleSpy.mockRestore();
  });
});
