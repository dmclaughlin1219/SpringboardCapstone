import { apiHandler } from '@/lib/apiHandler';
import { requireUser } from '@/lib/auth/session';
import { listUsers } from '@/lib/queries/users';
import { paginated } from '@/lib/validators/common';
import { usersQuerySchema } from '@/lib/validators/users';

// The members directory is for logged-in users only.
async function getUsers(req, res) {
  await requireUser(req);
  const options = usersQuerySchema.parse(req.query);
  res.setHeader('Cache-Control', 'private, no-store');
  res.status(200).json(paginated(await listUsers(options), options));
}

export default apiHandler({ GET: getUsers });
