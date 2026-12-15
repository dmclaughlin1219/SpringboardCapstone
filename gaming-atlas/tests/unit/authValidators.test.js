import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from '@/lib/validators/auth';

const valid = { username: 'map_maker1', email: 'Someone@Example.com', password: 'eight ch' };

function fieldErrors(input) {
  const result = registerSchema.safeParse(input);
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((i) => [i.path[0], i.message]));
}

describe('registerSchema', () => {
  it('accepts valid input, trims, and lowercases the email', () => {
    expect(
      registerSchema.parse({ ...valid, username: '  map_maker1 ', email: ' Someone@Example.com ' }),
    ).toEqual({
      username: 'map_maker1',
      email: 'someone@example.com',
      password: 'eight ch',
    });
  });

  it.each(['ab', 'a'.repeat(31), 'has space', 'dash-name', 'émile'])(
    'rejects username %j',
    (username) => {
      expect(fieldErrors({ ...valid, username }).username).toBe(
        '3-30 letters, numbers, or underscores.',
      );
    },
  );

  it.each(['abc', 'a'.repeat(30), 'Under_Score_9'])('accepts username %j', (username) => {
    expect(fieldErrors({ ...valid, username })).toEqual({});
  });

  it.each(['plainaddress', 'no@tld', '@example.com'])('rejects email %j', (email) => {
    expect(fieldErrors({ ...valid, email }).email).toBe('Enter a valid email address.');
  });

  it('rejects emails over 255 characters', () => {
    const email = `${'a'.repeat(250)}@example.com`;
    expect(fieldErrors({ ...valid, email }).email).toBe('Email must be at most 255 characters.');
  });

  it('requires at least 8 characters of password', () => {
    expect(fieldErrors({ ...valid, password: 'seven c' }).password).toMatch(/at least 8/);
  });

  it('measures the 72 limit in bytes, not characters', () => {
    expect(fieldErrors({ ...valid, password: 'a'.repeat(72) })).toEqual({});
    expect(fieldErrors({ ...valid, password: 'a'.repeat(73) }).password).toMatch(/too long/);
    // 19 emoji are only 19 characters but 76 bytes.
    expect(fieldErrors({ ...valid, password: '🎮'.repeat(19) }).password).toMatch(/too long/);
  });

  it('names each missing field', () => {
    expect(fieldErrors({})).toEqual({
      username: 'Username is required.',
      email: 'Email is required.',
      password: 'Password is required.',
    });
  });

  it('drops fields it does not know, such as a role', () => {
    expect(registerSchema.parse({ ...valid, role: 'admin' })).not.toHaveProperty('role');
  });
});

describe('loginSchema', () => {
  it('only requires that both fields are present', () => {
    expect(loginSchema.parse({ email: ' x ', password: 'y' })).toEqual({
      email: 'x',
      password: 'y',
    });
  });

  it('rejects empty values', () => {
    const result = loginSchema.safeParse({ email: '', password: '' });
    expect(result.success).toBe(false);
    expect(result.error.issues.map((i) => i.path[0]).sort()).toEqual(['email', 'password']);
  });
});
