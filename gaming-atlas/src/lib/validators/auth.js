import { z } from 'zod';

// bcrypt only looks at the first 72 bytes of a password. Rejecting longer ones is better
// than silently ignoring the end of what someone typed. Bytes, not characters: an emoji
// is 4 bytes. TextEncoder (not Node's Buffer) so the same rules run in the browser forms.
const MAX_PASSWORD_BYTES = 72;
const utf8 = new TextEncoder();

const required = (label) => ({ error: `${label} is required.` });

export const usernameSchema = z
  .string(required('Username'))
  .trim()
  .regex(/^[A-Za-z0-9_]{3,30}$/, '3-30 letters, numbers, or underscores.');

export const emailSchema = z
  .string(required('Email'))
  .trim()
  .max(255, 'Email must be at most 255 characters.')
  .pipe(z.email('Enter a valid email address.'))
  .transform((email) => email.toLowerCase());

export const newPasswordSchema = z
  .string(required('Password'))
  .min(8, 'Password must be at least 8 characters.')
  .refine(
    (password) => utf8.encode(password).length <= MAX_PASSWORD_BYTES,
    'Password is too long (72 bytes at most).',
  );

export const registerSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

// Login only checks that something was typed. Applying the full rules here would tell an
// attacker which passwords can't possibly be right.
export const loginSchema = z.object({
  email: z.string(required('Email')).trim().min(1, 'Email is required.'),
  password: z.string(required('Password')).min(1, 'Password is required.'),
});
