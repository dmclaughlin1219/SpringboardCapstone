import { SignJWT, jwtVerify } from 'jose';
import { forbidden, unauthorized } from '@/lib/errors';
import { findSessionUser } from '@/lib/queries/users';

// How sessions work:
// 1. On login or register we sign a JWT whose only claim is the user id ("sub"), using
//    HS256 and JWT_SECRET, and send it in an httpOnly cookie. Browser JavaScript can't read
//    httpOnly cookies, so an injected script can't steal the session.
// 2. On each request we verify the signature and expiry, then load the user from the
//    database. Reloading means a deleted account or a changed role takes effect right
//    away, instead of whenever the token expires.
// SameSite=Lax stops other sites from sending this cookie with their form posts or fetch
// calls to our API, which is what protects the POST/PUT/DELETE routes from CSRF.
export const SESSION_COOKIE = 'atlas_session';
const SESSION_DAYS = 7;
const SESSION_SECONDS = SESSION_DAYS * 24 * 60 * 60;

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be set to at least 32 characters (see .env.example).');
  }
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(userId) {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(getSecret());
}

// Returns the user id from a valid token, or null for a missing, tampered, or expired one.
export async function readSessionToken(token) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret(), { algorithms: ['HS256'] });
    const userId = Number(payload.sub);
    return Number.isSafeInteger(userId) && userId > 0 ? userId : null;
  } catch {
    return null;
  }
}

export function serializeSessionCookie(value, maxAgeSeconds) {
  const parts = [
    `${SESSION_COOKIE}=${value}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  // Browsers only send Secure cookies over HTTPS, which local development doesn't use.
  if (process.env.NODE_ENV === 'production') parts.push('Secure');
  return parts.join('; ');
}

export async function setSessionCookie(res, userId) {
  const token = await createSessionToken(userId);
  res.setHeader('Set-Cookie', serializeSessionCookie(token, SESSION_SECONDS));
}

export function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', serializeSessionCookie('', 0));
}

// Works for API routes and for getServerSideProps, since Next parses cookies onto req in
// both. Returns the session user or null.
export async function getUserFromReq(req) {
  const userId = await readSessionToken(req.cookies?.[SESSION_COOKIE]);
  return userId ? findSessionUser(userId) : null;
}

// For API routes that need a logged-in user: returns them or throws a 401.
export async function requireUser(req) {
  const user = await getUserFromReq(req);
  if (!user) throw unauthorized();
  return user;
}

// Like requireUser, and also throws a 403 unless the user has one of `roles`.
export async function requireRole(req, roles, message) {
  const user = await requireUser(req);
  if (!roles.includes(user.role)) throw forbidden(message);
  return user;
}
