import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AVATAR_ICON_KEYS } from '../../src/lib/avatars.js';

function keysIn(sql) {
  const match = sql.match(/avatar_icon IN \(([^)]+)\)/);
  return [...match[1].matchAll(/'([^']+)'/g)].map((found) => found[1]);
}

describe('avatar icon keys', () => {
  it('lists the same keys in the migration and the schema snapshot', () => {
    const migration = readFileSync(
      new URL('../../db/migrations/002_avatar_icons.sql', import.meta.url),
      'utf8',
    );
    const schema = readFileSync(
      new URL('../../docs/gaming_atlas_schema.sql', import.meta.url),
      'utf8',
    );
    expect(keysIn(migration)).toEqual(AVATAR_ICON_KEYS);
    expect(keysIn(schema)).toEqual(AVATAR_ICON_KEYS);
  });
});
