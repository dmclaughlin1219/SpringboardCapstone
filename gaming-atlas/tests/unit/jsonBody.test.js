import { Readable } from 'node:stream';
import { createMocks } from 'node-mocks-http';
import { describe, expect, it, vi } from 'vitest';
import { apiHandler } from '@/lib/apiHandler';
import { MAX_BODY_BYTES, readJsonBody } from '@/lib/jsonBody';

// A request the way Next hands it over with its body parser turned off: a stream with no
// req.body.
function rawRequest(text, { method = 'POST', type = 'application/json' } = {}) {
  const req = Readable.from(text === '' ? [] : [Buffer.from(text)]);
  req.method = method;
  req.headers = type ? { 'content-type': type } : {};
  return req;
}

async function rejection(promise) {
  try {
    await promise;
  } catch (err) {
    return err;
  }
  throw new Error('Expected the promise to reject.');
}

describe('readJsonBody', () => {
  it('parses a JSON object', async () => {
    const req = rawRequest('{"rating":4,"body":"Great."}', {
      type: 'application/json; charset=utf-8',
    });
    await readJsonBody(req);
    expect(req.body).toEqual({ rating: 4, body: 'Great.' });
  });

  it('treats an empty body as null, whatever its content type', async () => {
    const req = rawRequest('  ', { type: null });
    await readJsonBody(req);
    expect(req.body).toBeNull();
  });

  it.each([
    ['{"rating":', 'application/json', 'The request body is not valid JSON.'],
    ['[1,2]', 'application/json', 'The request body must be a JSON object.'],
    ['null', 'application/json', 'The request body must be a JSON object.'],
    ['"text"', 'application/json', 'The request body must be a JSON object.'],
    ['rating=4', 'application/x-www-form-urlencoded', 'Send the request body as JSON'],
  ])('refuses %s sent as %s', async (text, type, message) => {
    const err = await rejection(readJsonBody(rawRequest(text, { type })));
    expect(err.status).toBe(400);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.message).toContain(message);
    expect(err.fields._).toContain(message);
  });

  it('refuses a body over the size limit with 413', async () => {
    const err = await rejection(readJsonBody(rawRequest('x'.repeat(MAX_BODY_BYTES + 1))));
    expect(err.status).toBe(413);
    expect(err.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('leaves alone a body that is already parsed, and methods without a body', async () => {
    const parsed = { method: 'POST', body: { a: 1 } };
    await readJsonBody(parsed);
    expect(parsed.body).toEqual({ a: 1 });

    const get = rawRequest('{"ignored":true}', { method: 'GET' });
    await readJsonBody(get);
    expect(get.body).toBeUndefined();
  });
});

describe('apiHandler with a raw body', () => {
  it('answers a malformed body in the standard error shape without calling the route', async () => {
    const route = vi.fn();
    const handler = apiHandler({ POST: route });
    const req = rawRequest('{oops');
    const { res } = createMocks();
    await handler(req, res);

    expect(route).not.toHaveBeenCalled();
    expect(res._getStatusCode()).toBe(400);
    expect(res._getJSONData()).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'The request body is not valid JSON.',
        fields: { _: 'The request body is not valid JSON.' },
      },
    });
  });

  it('hands the route the parsed body', async () => {
    const handler = apiHandler({
      PUT: (req, res) => res.status(200).json({ got: req.body }),
    });
    const { res } = createMocks();
    await handler(rawRequest('{"list":"played"}', { method: 'PUT' }), res);
    expect(res._getJSONData()).toEqual({ got: { list: 'played' } });
  });
});
