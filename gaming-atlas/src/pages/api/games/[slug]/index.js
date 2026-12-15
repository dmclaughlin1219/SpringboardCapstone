import { apiHandler } from '@/lib/apiHandler';
import { getUserFromReq } from '@/lib/auth/session';
import { notFound } from '@/lib/errors';
import { getGameBySlug } from '@/lib/queries/games';
import { slugSchema } from '@/lib/validators/common';

async function getGame(req, res) {
  const slug = slugSchema.safeParse(req.query.slug);
  // A malformed slug can't belong to any game, so it gets the same 404 as an unknown one.
  if (!slug.success) throw notFound('Game not found.');

  const viewer = await getUserFromReq(req);
  const game = await getGameBySlug(slug.data, viewer?.id ?? null);
  if (!game) throw notFound('Game not found.');

  // The response includes the viewer's own list status and review, so shared caches must
  // not store a logged-in copy and hand it to someone else.
  if (viewer) res.setHeader('Cache-Control', 'private, no-store');
  res.status(200).json({ game });
}

export default apiHandler({ GET: getGame });
