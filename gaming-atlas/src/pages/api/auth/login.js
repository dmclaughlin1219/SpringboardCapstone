import { apiHandler } from '@/lib/apiHandler';
import { rateLimited, unauthorized } from '@/lib/errors';
import { verifyAgainstDummy, verifyPassword } from '@/lib/auth/password';
import { clientIp, loginLimiter } from '@/lib/auth/rateLimit';
import { setSessionCookie } from '@/lib/auth/session';
import { findLoginByEmail, findSessionUser } from '@/lib/queries/users';
import { loginSchema } from '@/lib/validators/auth';

async function login(req, res) {
  const ip = clientIp(req);
  const limit = loginLimiter.check(ip);
  if (limit.blocked) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    throw rateLimited('Too many failed login attempts. Try again in a few minutes.');
  }

  const { email, password } = loginSchema.parse(req.body ?? {});
  const account = await findLoginByEmail(email);
  const valid = account
    ? await verifyPassword(password, account.password_hash)
    : await verifyAgainstDummy(password);

  // One message for "no such email" and "wrong password", so the form can't be used to
  // find out who has an account.
  if (!valid) {
    loginLimiter.recordFailure(ip);
    throw unauthorized('Incorrect email or password.');
  }

  await setSessionCookie(res, account.id);
  res.status(200).json({ user: await findSessionUser(account.id) });
}

// apiHandler reads the JSON body itself, so a bad body gets the standard error response.
export const config = { api: { bodyParser: false } };

export default apiHandler({ POST: login });
