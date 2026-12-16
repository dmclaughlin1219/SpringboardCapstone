import { notFound } from '@/lib/errors';
import { findUserIdByUsername } from '@/lib/queries/users';
import { idParamSchema } from '@/lib/validators/common';
import { usernameSchema } from '@/lib/validators/auth';

// URL segments that can't possibly match anything (/api/library/abc, /api/users/a!b) get
// the same 404 as ones that don't exist, rather than a 400 about the URL's format.

export function gameIdFromQuery(query) {
  const parsed = idParamSchema.safeParse(query.gameId);
  if (!parsed.success) throw notFound('Game not found.');
  return parsed.data;
}

export async function userIdFromQuery(query) {
  const parsed = usernameSchema.safeParse(query.username);
  const userId = parsed.success ? await findUserIdByUsername(parsed.data) : null;
  if (!userId) throw notFound('User not found.');
  return userId;
}
