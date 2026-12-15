import { getUserFromReq } from './session';

// Accepts only same-site paths such as "/games/hades?tab=reviews". Rejects full URLs and
// protocol-relative ones ("//evil.example" or "/\evil.example", which browsers treat as a
// different host), so the login page can't be used to send people to another site.
export function safeNextPath(next, fallback = '/library') {
  if (typeof next !== 'string') return fallback;
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  // Backslashes and control characters (tabs, newlines) can also trick URL parsing.
  if ([...next].some((char) => char === '\\' || char.charCodeAt(0) < 32)) return fallback;
  return next;
}

// For getServerSideProps on login-only pages:
//   const { user, redirect } = await requirePageUser(context);
//   if (redirect) return { redirect };
// A logged-out visitor is sent to /login?next=<the page they asked for>.
export async function requirePageUser(context) {
  const user = await getUserFromReq(context.req);
  if (user) return { user };
  const next = encodeURIComponent(safeNextPath(context.resolvedUrl, '/'));
  return { redirect: { destination: `/login?next=${next}`, permanent: false } };
}

// For the login and register pages: a visitor who is already logged in goes straight on
// to where they were headed.
export async function redirectIfLoggedIn(context) {
  const user = await getUserFromReq(context.req);
  if (!user) return {};
  return { redirect: { destination: safeNextPath(context.query?.next), permanent: false } };
}
