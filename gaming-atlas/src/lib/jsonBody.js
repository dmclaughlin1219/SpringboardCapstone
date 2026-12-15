import { ApiError, validationError } from './errors';

// Our longest request is an editorial review (10,000 characters, up to 4 bytes each),
// so this leaves plenty of room while refusing anything absurd.
export const MAX_BODY_BYTES = 100 * 1024;

const METHODS_WITH_BODY = new Set(['POST', 'PUT', 'PATCH']);

const invalid = (message) => validationError({ _: message }, message);

// Routes that accept a body turn off Next's built-in parser (export const config =
// { api: { bodyParser: false } }), because its failures (malformed JSON, too large) are
// plain-text responses instead of our standard error shape. This reads the body instead,
// leaving req.body as a plain object, or null when nothing was sent.
export async function readJsonBody(req) {
  // Already parsed: a route that keeps Next's parser, or a test calling the handler directly.
  if (req.body !== undefined || !METHODS_WITH_BODY.has(req.method)) return;

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'The request body is too large.');
    }
    chunks.push(chunk);
  }

  const text = Buffer.concat(chunks).toString('utf8');
  if (text.trim() === '') {
    req.body = null;
    return;
  }

  const type = req.headers?.['content-type'] ?? '';
  if (!/^application\/json\b/i.test(type)) {
    throw invalid('Send the request body as JSON (Content-Type: application/json).');
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw invalid('The request body is not valid JSON.');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw invalid('The request body must be a JSON object.');
  }
  req.body = parsed;
}
