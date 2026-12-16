import { ZodError } from 'zod';
import { ApiError, sendError } from './errors';
import { readJsonBody } from './jsonBody';

// Postgres error codes we translate into client errors.
// Full list: https://www.postgresql.org/docs/current/errcodes-appendix.html
const PG_UNIQUE_VIOLATION = '23505';
const PG_FOREIGN_KEY_VIOLATION = '23503';
const PG_CHECK_VIOLATION = '23514';

// Turns zod's list of issues into { fieldName: "first message for that field" }.
function zodFieldErrors(error) {
  const fields = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_';
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}

function handleError(res, err) {
  if (err instanceof ApiError) {
    return sendError(res, err.status, err.code, err.message, err.fields);
  }
  if (err instanceof ZodError) {
    return sendError(
      res,
      400,
      'VALIDATION_ERROR',
      'Some fields need attention.',
      zodFieldErrors(err),
    );
  }
  // Database constraints are the last line of defense. Routes validate first, but if two
  // requests race past those checks, the constraint still decides and we answer cleanly.
  if (err?.code === PG_UNIQUE_VIOLATION) {
    return sendError(res, 409, 'CONFLICT', 'That already exists.');
  }
  if (err?.code === PG_FOREIGN_KEY_VIOLATION || err?.code === PG_CHECK_VIOLATION) {
    return sendError(res, 400, 'VALIDATION_ERROR', 'The request refers to data that is not valid.');
  }

  console.error(err);
  return sendError(res, 500, 'INTERNAL_ERROR', 'Something went wrong on our end.');
}

// Wraps an API route. Pass one function per HTTP method:
//   export default apiHandler({ GET: listGames, POST: createGame });
// Unlisted methods get 405 with an Allow header, and any thrown error becomes the
// standard error response instead of crashing the request.
export function apiHandler(methods) {
  const allowed = Object.keys(methods);

  return async function handler(req, res) {
    const methodHandler = methods[req.method];
    if (!methodHandler) {
      res.setHeader('Allow', allowed.join(', '));
      return sendError(
        res,
        405,
        'METHOD_NOT_ALLOWED',
        `${req.method} is not supported on this route.`,
      );
    }

    try {
      await readJsonBody(req);
      await methodHandler(req, res);
    } catch (err) {
      handleError(res, err);
    }
  };
}
