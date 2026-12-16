import { apiHandler } from '@/lib/apiHandler';
import { listGenres } from '@/lib/queries/games';

async function getGenres(req, res) {
  res.status(200).json({ genres: await listGenres() });
}

export default apiHandler({ GET: getGenres });
