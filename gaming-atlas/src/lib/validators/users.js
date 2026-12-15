import { z } from 'zod';
import { AVATAR_ICON_KEYS } from '../avatars';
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

export const MAX_BIO_LENGTH = 500;

const bioSchema = z
  .string({ error: 'Bio must be text or null.' })
  .trim()
  .max(MAX_BIO_LENGTH, `Bio must be at most ${MAX_BIO_LENGTH} characters.`)
  .transform((bio) => bio || null);

// One of the avatar icons, or null for the member's initial.
const avatarIconSchema = z
  .enum(AVATAR_ICON_KEYS, { error: 'Choose one of the avatar icons.' })
  .nullable();

// PATCH semantics: only the fields that are sent change. A blank bio is stored as no bio.
export const updateProfileSchema = z
  .object({
    bio: bioSchema.nullable().optional(),
    avatarIcon: avatarIconSchema.optional(),
  })
  .refine((body) => body.bio !== undefined || body.avatarIcon !== undefined, {
    message: 'Send bio and/or avatarIcon.',
    path: ['_'],
  });

// The Settings form keeps every value as text, so the "Your initial" choice is ''.
export const profileFormSchema = z.object({
  bio: bioSchema,
  avatarIcon: z
    .string()
    .trim()
    .transform((icon) => icon || null)
    .pipe(avatarIconSchema),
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
