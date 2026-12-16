import { apiHandler } from '@/lib/apiHandler';
import { requireUser } from '@/lib/auth/session';
import { forbidden, notFound } from '@/lib/errors';
import { deleteReview, getReviewOwner, updateReview } from '@/lib/queries/reviews';
import { idParamSchema } from '@/lib/validators/common';
import { reviewBodySchema } from '@/lib/validators/reviews';

async function loadOwner(query) {
  const id = idParamSchema.safeParse(query.id);
  const owner = id.success ? await getReviewOwner(id.data) : null;
  if (!owner) throw notFound('Review not found.');
  return { reviewId: id.data, ...owner };
}

// Only the author can edit a review, admins included: an edit changes words published
// under someone else's name.
async function putReview(req, res) {
  const user = await requireUser(req);
  const { reviewId, userId, gameId } = await loadOwner(req.query);
  if (userId !== user.id) throw forbidden('You can only edit your own reviews.');

  const input = reviewBodySchema.parse(req.body ?? {});
  res.status(200).json({ review: await updateReview(reviewId, gameId, input) });
}

// The author can delete their review, and admins can delete any review (moderation).
async function removeReview(req, res) {
  const user = await requireUser(req);
  const { reviewId, userId } = await loadOwner(req.query);
  if (userId !== user.id && user.role !== 'admin') {
    throw forbidden('You can only delete your own reviews.');
  }

  await deleteReview(reviewId);
  res.status(200).json({ deleted: true });
}

// apiHandler reads the JSON body itself, so a bad body gets the standard error response.
export const config = { api: { bodyParser: false } };

export default apiHandler({ PUT: putReview, DELETE: removeReview });
