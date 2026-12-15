import { apiHandler } from '@/lib/apiHandler';
import { clearSessionCookie } from '@/lib/auth/session';

// Always succeeds, even with no session or an expired one: the goal is "no cookie
// afterwards", and that is true either way.
async function logout(req, res) {
  clearSessionCookie(res);
  res.status(200).json({ user: null });
}

export default apiHandler({ POST: logout });
