import { apiHandler } from '@/lib/apiHandler';
import { listLibrary } from '@/lib/queries/library';
import { userIdFromQuery } from '@/lib/routeParams';
import { paginated } from '@/lib/validators/common';
import { userLibraryQuerySchema } from '@/lib/validators/library';

async function getUserLibrary(req, res) {
  const userId = await userIdFromQuery(req.query);
  const options = userLibraryQuerySchema.parse(req.query);
  res.status(200).json(paginated(await listLibrary(userId, options), options));
}

export default apiHandler({ GET: getUserLibrary });
