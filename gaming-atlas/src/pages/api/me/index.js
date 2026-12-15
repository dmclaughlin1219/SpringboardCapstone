import { apiHandler } from '@/lib/apiHandler';
import { requireUser } from '@/lib/auth/session';
import { getPublicProfile, updateProfile } from '@/lib/queries/users';
import { updateProfileSchema } from '@/lib/validators/users';

// Updates the logged-in user's bio and/or avatar and returns their refreshed profile.
async function patchMe(req, res) {
  const user = await requireUser(req);
  const changes = updateProfileSchema.parse(req.body ?? {});
  await updateProfile(user.id, changes);
  res.status(200).json({ user: await getPublicProfile(user.username) });
}

// apiHandler reads the JSON body itself, so a bad body gets the standard error response.
export const config = { api: { bodyParser: false } };

export default apiHandler({ PATCH: patchMe });
