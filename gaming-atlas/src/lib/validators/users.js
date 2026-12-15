import { z } from 'zod';
import { limitSchema, pageSchema } from './common';

export const USER_SORTS = ['username', 'reviews', 'newest'];

export const usersQuerySchema = z.object({
  sort: z
    .enum(USER_SORTS, { error: `Sort must be one of: ${USER_SORTS.join(', ')}.` })
    .default('username'),
  page: pageSchema,
  limit: limitSchema,
});

export const pageQuerySchema = z.object({ page: pageSchema, limit: limitSchema });

const MAX_BIO_LENGTH = 500;

// PATCH semantics: only the fields that are sent change. A blank bio is stored as no bio.
export const updateProfileSchema = z
  .object({
    bio: z
      .string({ error: 'Bio must be text or null.' })
      .trim()
      .max(MAX_BIO_LENGTH, `Bio must be at most ${MAX_BIO_LENGTH} characters.`)
      .transform((bio) => bio || null)
      .nullable()
      .optional(),
    avatarUrl: z
      .url({
        protocol: /^https$/,
        hostname: z.regexes.domain,
        error: 'Avatar must be an https:// image URL.',
      })
      .max(500, 'Avatar URL must be at most 500 characters.')
      .nullable()
      .optional(),
  })
  .refine((body) => body.bio !== undefined || body.avatarUrl !== undefined, {
    message: 'Send bio and/or avatarUrl.',
    path: ['_'],
  });

export const setPlatformsSchema = z.object({
  platformIds: z
    .array(
      z
        .number({ error: 'Platform ids must be numbers.' })
        .int('Platform ids must be whole numbers.')
        .positive(),
      { error: 'platformIds must be a list of platform ids.' },
    )
    .max(50, 'Choose at most 50 platforms.')
    .transform((ids) => [...new Set(ids)]),
});
