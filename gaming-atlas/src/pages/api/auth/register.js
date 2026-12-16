import { apiHandler } from '@/lib/apiHandler';
import { hashPassword } from '@/lib/auth/password';
import { setSessionCookie } from '@/lib/auth/session';
import { createUser } from '@/lib/queries/users';
import { registerSchema } from '@/lib/validators/auth';

async function register(req, res) {
  const { username, email, password } = registerSchema.parse(req.body ?? {});
  const user = await createUser({ username, email, passwordHash: await hashPassword(password) });
  await setSessionCookie(res, user.id);
  res.status(201).json({ user });
}

// apiHandler reads the JSON body itself, so a bad body gets the standard error response.
export const config = { api: { bodyParser: false } };

export default apiHandler({ POST: register });
