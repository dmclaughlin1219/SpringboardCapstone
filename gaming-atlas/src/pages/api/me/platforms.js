import { apiHandler } from '@/lib/apiHandler';
import { requireUser } from '@/lib/auth/session';
import { setUserPlatforms } from '@/lib/queries/users';
import { setPlatformsSchema } from '@/lib/validators/users';

// Replaces the whole set of platforms the user plays on (used by the "my platforms first"
// review sort). An empty list clears it.
async function putPlatforms(req, res) {
  const user = await requireUser(req);
  const { platformIds } = setPlatformsSchema.parse(req.body ?? {});
  res.status(200).json({ platforms: await setUserPlatforms(user.id, platformIds) });
}

// apiHandler reads the JSON body itself, so a bad body gets the standard error response.
export const config = { api: { bodyParser: false } };

export default apiHandler({ PUT: putPlatforms });
