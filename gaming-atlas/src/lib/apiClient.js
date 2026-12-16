// Browser-side calls to our own API. Every failure becomes an ApiRequestError carrying the
// standard error shape ({ code, message, fields }), so forms can show field messages
// next to their inputs and everything else can show `message`.

export class ApiRequestError extends Error {
  constructor(status, code, message, fields = null) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

const NETWORK_MESSAGE = "Couldn't reach Gaming Atlas. Check your connection and try again.";
const UNEXPECTED_MESSAGE = 'Something went wrong on our side. Try again in a moment.';

export async function apiRequest(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiRequestError(0, 'NETWORK_ERROR', NETWORK_MESSAGE);
  }

  // A proxy error page or an empty body isn't JSON; treat it as an unexpected failure.
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const error = data?.error;
    throw new ApiRequestError(
      response.status,
      error?.code ?? 'INTERNAL_ERROR',
      error?.message ?? UNEXPECTED_MESSAGE,
      error?.fields ?? null,
    );
  }
  return data;
}
