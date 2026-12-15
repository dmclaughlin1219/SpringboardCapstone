import { z } from 'zod';

export const EDITORIAL_SCORES = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
export const MAX_EDITORIAL_HEADLINE_LENGTH = 200;
export const MAX_EDITORIAL_BODY_LENGTH = 10000;

// The body of PUT /api/games/[slug]/editorial. The score is 1-5 in whole or half points
// (the database enforces the same rule). A blank headline is stored as no headline.
export const editorialBodySchema = z.object({
  score: z
    .number({ error: 'Score is required (1-5).' })
    .refine((score) => EDITORIAL_SCORES.includes(score), 'Score must be 1-5 in half points.'),
  headline: z
    .string({ error: 'Headline must be text or null.' })
    .trim()
    .max(
      MAX_EDITORIAL_HEADLINE_LENGTH,
      `Headlines can be at most ${MAX_EDITORIAL_HEADLINE_LENGTH} characters.`,
    )
    .transform((text) => text || null)
    .nullable()
    .default(null),
  body: z
    .string({ error: 'Write the log entry.' })
    .trim()
    .min(1, 'Write the log entry.')
    .refine(
      (text) => [...text].length <= MAX_EDITORIAL_BODY_LENGTH,
      `Log entries can be at most ${MAX_EDITORIAL_BODY_LENGTH.toLocaleString('en-US')} characters.`,
    ),
});
