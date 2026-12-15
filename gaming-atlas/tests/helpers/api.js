import { createMocks } from 'node-mocks-http';
import { SESSION_COOKIE } from '@/lib/auth/session';

// Calls an API route handler directly, as Next would, and returns what came back.
// `session` is the cookie value from an earlier response (see sessionFrom below).
export async function callApi(
  handler,
  { method = 'GET', body, query, session, headers = {} } = {},
) {
  const { req, res } = createMocks({
    method,
    body,
    query,
    headers: { 'x-forwarded-for': '203.0.113.7', ...headers },
    cookies: session ? { [SESSION_COOKIE]: session } : {},
  });
  await handler(req, res);
  const responseHeaders = res._getHeaders();
  return {
    status: res._getStatusCode(),
    body: res._isJSON() ? res._getJSONData() : res._getData(),
    headers: responseHeaders,
    setCookie: responseHeaders['set-cookie'],
  };
}

// Pulls the session token out of a Set-Cookie header ("atlas_session=<token>; Path=/; ...").
export function sessionFrom(response) {
  const match = new RegExp(`^${SESSION_COOKIE}=([^;]*)`).exec(response.setCookie ?? '');
  return match?.[1] || null;
}
