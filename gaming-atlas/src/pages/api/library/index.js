import { apiHandler } from '@/lib/apiHandler';
import { requireUser } from '@/lib/auth/session';
import { listLibrary } from '@/lib/queries/library';
import { libraryQuerySchema } from '@/lib/validators/library';

// The logged-in user's whole library, unpaginated: the front-end keeps it in memory to
// show each game's list status everywhere on the site.
async function getLibrary(req, res) {
  const user = await requireUser(req);
  const { list } = libraryQuerySchema.parse(req.query);
  res.setHeader('Cache-Control', 'private, no-store');
  res.status(200).json(await listLibrary(user.id, { list }));
}

export default apiHandler({ GET: getLibrary });
