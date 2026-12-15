import { apiHandler } from '@/lib/apiHandler';
import { SESSION_COOKIE, clearSessionCookie, getUserFromReq } from '@/lib/auth/session';

// 200 with { user } when logged in and { user: null } when not: being logged out is a
// normal answer here, not an error.
async function me(req, res) {
  const user = await getUserFromReq(req);
  // A cookie that no longer maps to a user (expired, tampered, or the account was
  // deleted) is removed so the browser stops sending it.
  if (!user && req.cookies?.[SESSION_COOKIE]) clearSessionCookie(res);
  res.setHeader('Cache-Control', 'private, no-store');
  res.status(200).json({ user });
}

export default apiHandler({ GET: me });
