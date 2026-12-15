import { describe, expect, it } from 'vitest';
import { describeDatabaseUrl, isLocalDatabaseUrl } from '../../scripts/lib/databaseUrl.js';

describe('isLocalDatabaseUrl', () => {
  it.each([
    'postgres://atlas:atlas@localhost:5433/gaming_atlas',
    'postgres://atlas:atlas@127.0.0.1:5433/gaming_atlas_test',
    'postgres://atlas:atlas@[::1]:5432/db',
  ])('accepts %s', (url) => {
    expect(isLocalDatabaseUrl(url)).toBe(true);
  });

  it.each([
    'postgres://user:pw@dpg-abc123.oregon-postgres.render.com/gaming_atlas',
    'postgres://user:pw@localhost.example.com/db',
    'not a url',
    undefined,
  ])('rejects %s', (url) => {
    expect(isLocalDatabaseUrl(url)).toBe(false);
  });
});

describe('describeDatabaseUrl', () => {
  it('shows host, port, and database name without the password', () => {
    const text = describeDatabaseUrl('postgres://atlas:s3cret@localhost:5433/gaming_atlas');
    expect(text).toBe('localhost:5433/gaming_atlas');
    expect(text).not.toContain('s3cret');
  });

  it('assumes the default port when none is given', () => {
    expect(describeDatabaseUrl('postgres://u:p@db.example.com/app')).toBe(
      'db.example.com:5432/app',
    );
  });
});
