import { apiHandler } from '@/lib/apiHandler';
import { notFound } from '@/lib/errors';
import { getPublicProfile } from '@/lib/queries/users';
import { usernameSchema } from '@/lib/validators/auth';

async function getProfile(req, res) {
  const username = usernameSchema.safeParse(req.query.username);
  const profile = username.success ? await getPublicProfile(username.data) : null;
  if (!profile) throw notFound('User not found.');
  res.status(200).json({ user: profile });
}

export default apiHandler({ GET: getProfile });
