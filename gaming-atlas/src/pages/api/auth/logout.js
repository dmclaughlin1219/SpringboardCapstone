import { apiHandler } from '@/lib/apiHandler';
import { clearSessionCookie } from '@/lib/auth/session';

// Always succeeds, even with no session or an expired one: the goal is "no cookie
// afterwards", and that is true either way.
async function logout(req, res) {
  clearSessionCookie(res);
  res.status(200).json({ user: null });
}

// apiHandler reads the JSON body itself, so a bad body gets the standard error response.
export const config = { api: { bodyParser: false } };

export default apiHandler({ POST: logout });
