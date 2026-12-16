import { apiHandler } from '@/lib/apiHandler';
import { listPlatforms } from '@/lib/queries/games';

async function getPlatforms(req, res) {
  res.status(200).json({ platforms: await listPlatforms() });
}

export default apiHandler({ GET: getPlatforms });
