// Account roles as the site names them. In the database and API the reviewer role is
// `editor`; on the page those members are Wayfinders, and their review of a game is the
// Wayfinder's Log.
export const ROLE_LABELS = { editor: 'Wayfinder', admin: 'Admin' };

export const EDITORIAL_TITLE = 'Wayfinder’s Log';

export const EDITORIAL_ROLES = ['editor', 'admin'];

export function canWriteEditorial(user) {
  return Boolean(user && EDITORIAL_ROLES.includes(user.role));
}

// Removing a log is moderation, so it's for admins only.
export function canDeleteEditorial(user) {
  return user?.role === 'admin';
}
