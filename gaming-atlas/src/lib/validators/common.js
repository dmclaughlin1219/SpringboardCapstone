import { z } from 'zod';

// Shared pieces for validating query strings. Next gives each query param as a string,
// or as an array of strings when the param is repeated (?genre=rpg&genre=indie).

export const DEFAULT_PAGE_SIZE = 24;
export const MAX_PAGE_SIZE = 48;

export const pageSchema = z.coerce
  .number({ error: 'Page must be a number.' })
  .int('Page must be a whole number.')
  .min(1, 'Page must be 1 or more.')
  .max(10_000, 'Page is too large.')
  .default(1);

export const limitSchema = z.coerce
  .number({ error: 'Limit must be a number.' })
  .int('Limit must be a whole number.')
  .min(1, 'Limit must be 1 or more.')
  .max(MAX_PAGE_SIZE, `Limit must be ${MAX_PAGE_SIZE} or less.`)
  .default(DEFAULT_PAGE_SIZE);

export const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-+[a-z0-9]+)*$/, 'Not a valid slug.')
  .max(220, 'Not a valid slug.');

// Numeric ids in URLs (/api/library/42). Callers treat a malformed id like an unknown one.
export const idParamSchema = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);

// A param that may appear several times: always produces an array (empty when absent).
export function repeatedParam(itemSchema, { max = 20, label = 'value' } = {}) {
  return z
    .union([itemSchema, z.array(itemSchema)])
    .optional()
    .transform((value) => (value === undefined ? [] : [value].flat()))
    .pipe(z.array(itemSchema).max(max, `At most ${max} ${label} values.`))
    .transform((values) => [...new Set(values)]);
}

// Turns { items, total } plus the page settings into the standard paginated response.
export function paginated({ items, total }, { page, limit }) {
  return { items, page, limit, total };
}
