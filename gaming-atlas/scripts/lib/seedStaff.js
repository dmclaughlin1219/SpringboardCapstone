import { query } from '../../src/lib/db.js';
import { hashPassword } from '../../src/lib/auth/password.js';
import { registerSchema } from '../../src/lib/validators/auth.js';

const STAFF_ROLES = [
  { role: 'admin', prefix: 'ADMIN' },
  { role: 'editor', prefix: 'EDITOR' },
];

// Reads ADMIN_* and EDITOR_* from env. A role is skipped when all three of its variables
// are empty, but half-filled settings are an error rather than a silent skip.
export function readStaffAccounts(env) {
  const accounts = [];
  for (const { role, prefix } of STAFF_ROLES) {
    const names = ['USERNAME', 'EMAIL', 'PASSWORD'].map((field) => `${prefix}_${field}`);
    const values = names.map((name) => env[name]?.trim() ?? '');
    if (values.every((value) => value === '')) continue;

    const missing = names.filter((_, i) => values[i] === '');
    if (missing.length > 0) throw new Error(`Set ${missing.join(', ')} in .env.`);

    const parsed = registerSchema.safeParse({
      username: values[0],
      email: values[1],
      password: env[names[2]],
    });
    if (!parsed.success) {
      const problems = parsed.error.issues.map(
        (issue) => `${prefix}_${String(issue.path[0]).toUpperCase()}: ${issue.message}`,
      );
      throw new Error(problems.join('\n'));
    }
    accounts.push({ role, ...parsed.data });
  }

  if (accounts.length === 0) {
    throw new Error('No accounts to seed: set ADMIN_* and/or EDITOR_* in .env.');
  }
  return accounts;
}

// Creates each account, or brings an existing one (matched by email, ignoring case) back
// in line with .env: same username, password, and role. Running it twice changes nothing
// beyond re-hashing the password.
export async function seedStaffAccounts(env, { log = console.log } = {}) {
  const results = [];
  for (const account of readStaffAccounts(env)) {
    const passwordHash = await hashPassword(account.password);
    // ON CONFLICT ((lower(email))) targets the case-insensitive unique index on email.
    // (xmax = 0) is true only when the row was just inserted.
    const { rows } = await query(
      `INSERT INTO users (username, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT ((lower(email))) DO UPDATE SET
         username = EXCLUDED.username,
         password_hash = EXCLUDED.password_hash,
         role = EXCLUDED.role
       RETURNING id, (xmax = 0) AS inserted`,
      [account.username, account.email, passwordHash, account.role],
    );
    const action = rows[0].inserted ? 'created' : 'updated';
    log(`  ${action} ${account.role} ${account.username}`);
    results.push({ id: rows[0].id, role: account.role, username: account.username, action });
  }
  return results;
}
