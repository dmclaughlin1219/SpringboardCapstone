import { describe, expect, it } from 'vitest';
import { ROLE_LABELS, canDeleteEditorial, canWriteEditorial } from '@/lib/roles';
import { editorialBodySchema } from '@/lib/validators/editorial';

describe('editorialBodySchema', () => {
  it('accepts whole and half scores and trims the text', () => {
    expect(editorialBodySchema.parse({ score: 3.5, headline: '  Big  ', body: ' Text ' })).toEqual({
      score: 3.5,
      headline: 'Big',
      body: 'Text',
    });
  });

  it('stores a blank or missing headline as none', () => {
    expect(editorialBodySchema.parse({ score: 5, headline: '  ', body: 'Text' }).headline).toBe(
      null,
    );
    expect(editorialBodySchema.parse({ score: 5, body: 'Text' }).headline).toBe(null);
  });

  it.each([0.5, 4.3, 5.5, '4'])('rejects a score of %j', (score) => {
    expect(editorialBodySchema.safeParse({ score, body: 'Text' }).success).toBe(false);
  });

  it('needs some text, and not too much', () => {
    expect(editorialBodySchema.safeParse({ score: 4, body: '  ' }).success).toBe(false);
    expect(editorialBodySchema.safeParse({ score: 4, body: 'x'.repeat(10001) }).success).toBe(
      false,
    );
    expect(editorialBodySchema.safeParse({ score: 4, body: 'x'.repeat(10000) }).success).toBe(true);
  });
});

describe('roles', () => {
  it('shows editors as Wayfinders', () => {
    expect(ROLE_LABELS.editor).toBe('Wayfinder');
    expect(ROLE_LABELS.user).toBeUndefined();
  });

  it('lets editors and admins write the log, and only admins remove it', () => {
    expect(canWriteEditorial({ role: 'editor' })).toBe(true);
    expect(canWriteEditorial({ role: 'admin' })).toBe(true);
    expect(canWriteEditorial({ role: 'user' })).toBe(false);
    expect(canWriteEditorial(null)).toBe(false);
    expect(canDeleteEditorial({ role: 'admin' })).toBe(true);
    expect(canDeleteEditorial({ role: 'editor' })).toBe(false);
  });
});
