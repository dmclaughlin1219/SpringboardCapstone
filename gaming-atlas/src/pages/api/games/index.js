import { apiHandler } from '@/lib/apiHandler';
import { listGames } from '@/lib/queries/games';
import { paginated } from '@/lib/validators/common';
import { gamesQuerySchema } from '@/lib/validators/games';

async function getGames(req, res) {
  const filters = gamesQuerySchema.parse(req.query);
  res.status(200).json(paginated(await listGames(filters), filters));
}

export default apiHandler({ GET: getGames });
