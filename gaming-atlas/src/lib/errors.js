// An error that maps directly to an HTTP response in the standard shape:
//   { "error": { "code": "...", "message": "...", "fields": { ... } } }
// Route code throws these; apiHandler turns them into the response.
export class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const validationError = (fields, message = 'Some fields need attention.') =>
  new ApiError(400, 'VALIDATION_ERROR', message, fields);

export const unauthorized = (message = 'You need to log in to do that.') =>
  new ApiError(401, 'UNAUTHORIZED', message);

export const forbidden = (message = "You don't have permission to do that.") =>
  new ApiError(403, 'FORBIDDEN', message);

export const notFound = (message = 'Not found.') => new ApiError(404, 'NOT_FOUND', message);

export const conflict = (message) => new ApiError(409, 'CONFLICT', message);

export const rateLimited = (message = 'Too many attempts. Try again later.') =>
  new ApiError(429, 'RATE_LIMITED', message);

export const serviceUnavailable = (message) => new ApiError(503, 'SERVICE_UNAVAILABLE', message);

export function sendError(res, status, code, message, fields) {
  const error = { code, message };
  if (fields) error.fields = fields;
  return res.status(status).json({ error });
}
