import { z } from 'zod';
import { limitSchema, pageSchema, slugSchema } from './common';

export const REVIEW_SORTS = ['newest', 'highest', 'lowest', 'my_platforms'];
export const MAX_REVIEW_LENGTH = 5000;

// Same body for POST (create) and PUT (replace): rating is required, body and platformId
// may be null. A blank body is stored as no text. The length is counted in characters as
// Postgres counts them (code points), so an emoji counts once, matching the database check.
export const reviewBodySchema = z.object({
  rating: z
    .number({ error: 'Rating is required (1-5).' })
    .int('Rating must be a whole number of stars.')
    .min(1, 'Rating must be 1-5.')
    .max(5, 'Rating must be 1-5.'),
  body: z
    .string({ error: 'Review text must be text or null.' })
    .trim()
    .refine(
      (text) => [...text].length <= MAX_REVIEW_LENGTH,
      `Reviews can be at most ${MAX_REVIEW_LENGTH} characters.`,
    )
    .transform((text) => text || null)
    .nullable()
    .default(null),
  platformId: z
    .number({ error: 'Platform must be a platform id or null.' })
    .int('Platform must be a platform id or null.')
    .positive('Platform must be a platform id or null.')
    .nullable()
    .default(null),
});

export const gameReviewsQuerySchema = z.object({
  sort: z
    .enum(REVIEW_SORTS, { error: `Sort must be one of: ${REVIEW_SORTS.join(', ')}.` })
    .default('newest'),
  platform: slugSchema.optional(),
  page: pageSchema,
  limit: limitSchema,
});
