import { beforeEach, describe, expect, it } from 'vitest';
import { query } from '@/lib/db';
import { verifyPassword } from '@/lib/auth/password';
import { seedStaffAccounts } from '../../scripts/lib/seedStaff.js';
import { truncateAll } from '../helpers/db.js';
import { createUser } from '../helpers/fixtures.js';

const env = {
  ADMIN_USERNAME: 'atlas_admin',
  ADMIN_EMAIL: 'Admin@Example.com',
  ADMIN_PASSWORD: 'admin password 1',
  EDITOR_USERNAME: 'atlas_editor',
  EDITOR_EMAIL: 'editor@example.com',
  EDITOR_PASSWORD: 'editor password 1',
};
const quiet = { log: () => {} };

async function staff() {
  const { rows } = await query(
    'SELECT username, email, role, password_hash FROM users ORDER BY role',
  );
  return rows;
}

beforeEach(truncateAll);

describe('seedStaffAccounts', () => {
  it('creates the admin and editor with hashed passwords', async () => {
    const results = await seedStaffAccounts(env, quiet);
    expect(results.map((r) => [r.role, r.action])).toEqual([
      ['admin', 'created'],
      ['editor', 'created'],
    ]);

    const rows = await staff();
    const admin = rows.find((r) => r.role === 'admin');
    const editor = rows.find((r) => r.role === 'editor');
    expect(admin).toMatchObject({
      username: 'atlas_admin',
      email: 'admin@example.com',
      role: 'admin',
    });
    expect(editor).toMatchObject({ username: 'atlas_editor', role: 'editor' });
    expect(await verifyPassword('admin password 1', admin.password_hash)).toBe(true);
  });

  it('is safe to run again and applies changed settings', async () => {
    await seedStaffAccounts(env, quiet);
    const results = await seedStaffAccounts(
      { ...env, ADMIN_EMAIL: 'ADMIN@example.com', ADMIN_PASSWORD: 'a new password' },
      quiet,
    );

    expect(results.every((r) => r.action === 'updated')).toBe(true);
    const rows = await staff();
    expect(rows).toHaveLength(2);
    const admin = rows.find((r) => r.role === 'admin');
    expect(await verifyPassword('a new password', admin.password_hash)).toBe(true);
  });

  it('promotes an existing account with the same email', async () => {
    await createUser({ username: 'regular', email: 'editor@example.com' });
    await seedStaffAccounts(env, quiet);

    const { rows } = await query(
      `SELECT username, role FROM users WHERE email = 'editor@example.com'`,
    );
    expect(rows).toEqual([{ username: 'atlas_editor', role: 'editor' }]);
  });

  it('seeds only the roles that are configured', async () => {
    const adminOnly = {
      ADMIN_USERNAME: 'a_admin',
      ADMIN_EMAIL: 'a@example.com',
      ADMIN_PASSWORD: 'long enough',
    };
    const results = await seedStaffAccounts(adminOnly, quiet);
    expect(results.map((r) => r.role)).toEqual(['admin']);
  });

  it('refuses half-filled or invalid settings before touching the database', async () => {
    await expect(seedStaffAccounts({ ADMIN_USERNAME: 'a_admin' }, quiet)).rejects.toThrow(
      'Set ADMIN_EMAIL, ADMIN_PASSWORD in .env.',
    );
    await expect(seedStaffAccounts({ ...env, EDITOR_PASSWORD: 'short' }, quiet)).rejects.toThrow(
      /EDITOR_PASSWORD: Password must be at least 8 characters/,
    );
    await expect(seedStaffAccounts({}, quiet)).rejects.toThrow(/No accounts to seed/);
    expect(await staff()).toHaveLength(0);
  });
});
