import { apiHandler } from '@/lib/apiHandler';
import { requireUser } from '@/lib/auth/session';
import { removeFromLibrary, setListStatus } from '@/lib/queries/library';
import { gameIdFromQuery } from '@/lib/routeParams';
import { setListBodySchema } from '@/lib/validators/library';

// PUT puts the game on a list: 201 when it's new to the library, 200 when it was moved
// from another list (or was already on this one).
async function putEntry(req, res) {
  const user = await requireUser(req);
  const gameId = gameIdFromQuery(req.query);
  const { list } = setListBodySchema.parse(req.body ?? {});
  const { entry, created } = await setListStatus(user.id, gameId, list);
  res.status(created ? 201 : 200).json({ entry });
}

async function deleteEntry(req, res) {
  const user = await requireUser(req);
  await removeFromLibrary(user.id, gameIdFromQuery(req.query));
  res.status(200).json({ removed: true });
}

// apiHandler reads the JSON body itself, so a bad body gets the standard error response.
export const config = { api: { bodyParser: false } };

export default apiHandler({ PUT: putEntry, DELETE: deleteEntry });
