import { z } from 'zod';
import { limitSchema, pageSchema } from './common';

export const LIST_NAMES = ['played', 'playing', 'want_to_play'];

const listSchema = z.enum(LIST_NAMES, { error: `List must be one of: ${LIST_NAMES.join(', ')}.` });

export const libraryQuerySchema = z.object({
  list: listSchema.optional(),
});

export const userLibraryQuerySchema = z.object({
  list: listSchema.optional(),
  page: pageSchema,
  limit: limitSchema,
});

export const setListBodySchema = z.object({
  list: z.enum(LIST_NAMES, {
    error: (issue) =>
      issue.input === undefined
        ? 'List is required.'
        : `List must be one of: ${LIST_NAMES.join(', ')}.`,
  }),
});
