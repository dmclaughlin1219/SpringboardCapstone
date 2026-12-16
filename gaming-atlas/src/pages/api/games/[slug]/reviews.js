import { apiHandler } from '@/lib/apiHandler';
import { getUserFromReq, requireUser } from '@/lib/auth/session';
import { notFound, unauthorized } from '@/lib/errors';
import { findGameIdBySlug } from '@/lib/queries/games';
import { getEntry } from '@/lib/queries/library';
import { createReview, listGameReviews, userHasPlatforms } from '@/lib/queries/reviews';
import { paginated, slugSchema } from '@/lib/validators/common';
import { gameReviewsQuerySchema, reviewBodySchema } from '@/lib/validators/reviews';

async function gameIdFromSlug(query) {
  const slug = slugSchema.safeParse(query.slug);
  const gameId = slug.success ? await findGameIdBySlug(slug.data) : null;
  if (!gameId) throw notFound('Game not found.');
  return gameId;
}

async function getReviews(req, res) {
  const gameId = await gameIdFromSlug(req.query);
  const options = gameReviewsQuerySchema.parse(req.query);

  const body = {};
  let viewerId = null;
  if (options.sort === 'my_platforms') {
    const viewer = await getUserFromReq(req);
    if (!viewer) throw unauthorized('Log in to sort reviews by your platforms.');
    viewerId = viewer.id;
    // With no platforms chosen every review ranks the same, so this sort is just "newest".
    // The flag lets the page suggest picking platforms in Settings.
    body.viewerHasPlatforms = await userHasPlatforms(viewer.id);
    res.setHeader('Cache-Control', 'private, no-store');
  }

  const result = await listGameReviews(gameId, { ...options, viewerId });
  res.status(200).json({ ...paginated(result, options), ...body });
}

// Responds with the new review and the user's list entry for the game, because posting a
// review may have added the game to Played.
async function postReview(req, res) {
  const user = await requireUser(req);
  const gameId = await gameIdFromSlug(req.query);
  const input = reviewBodySchema.parse(req.body ?? {});
  const review = await createReview(user.id, gameId, input);
  res.status(201).json({ review, libraryEntry: await getEntry(user.id, gameId) });
}

// apiHandler reads the JSON body itself, so a bad body gets the standard error response.
export const config = { api: { bodyParser: false } };

export default apiHandler({ GET: getReviews, POST: postReview });
