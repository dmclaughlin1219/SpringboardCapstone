import { apiHandler } from '@/lib/apiHandler';
import { listReviewsByUser } from '@/lib/queries/reviews';
import { userIdFromQuery } from '@/lib/routeParams';
import { paginated } from '@/lib/validators/common';
import { pageQuerySchema } from '@/lib/validators/users';

async function getUserReviews(req, res) {
  const userId = await userIdFromQuery(req.query);
  const options = pageQuerySchema.parse(req.query);
  res.status(200).json(paginated(await listReviewsByUser(userId, options), options));
}

export default apiHandler({ GET: getUserReviews });
