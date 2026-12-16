import { z } from 'zod';
import { limitSchema, pageSchema, repeatedParam, slugSchema } from './common';

export const GAME_SORTS = ['relevance', 'rating', 'title', 'release_date'];

export const gamesQuerySchema = z
  .object({
    q: z
      .string({ error: 'Search text must be a single value.' })
      .trim()
      .max(100, 'Search text must be at most 100 characters.')
      .optional()
      .transform((q) => q || undefined),
    platform: repeatedParam(slugSchema, { label: 'platform' }),
    genre: repeatedParam(slugSchema, { label: 'genre' }),
    sort: z
      .enum(GAME_SORTS, { error: `Sort must be one of: ${GAME_SORTS.join(', ')}.` })
      .optional(),
    page: pageSchema,
    limit: limitSchema,
  })
  // Relevance only means something when there is search text. It is the default with a
  // search, and rating is the default (and the fallback) without one.
  .transform(({ q, sort, ...rest }) => ({
    ...rest,
    q,
    sort: q ? (sort ?? 'relevance') : sort && sort !== 'relevance' ? sort : 'rating',
  }));
