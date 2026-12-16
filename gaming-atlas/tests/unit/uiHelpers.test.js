import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError, apiRequest } from '@/lib/apiClient';
import { formatDate } from '@/lib/dates';
import { checkField, zodFieldErrors } from '@/lib/formErrors';
import {
  formatAverage,
  gameMetaLine,
  platformFamilies,
  pluralize,
  releaseYear,
  summarize,
} from '@/lib/gameMeta';
import { listLabel } from '@/lib/listStatus';
import { toProps } from '@/lib/pageProps';
import { registerSchema, usernameSchema } from '@/lib/validators/auth';

describe('game metadata helpers', () => {
  it('takes the year straight from the date string', () => {
    expect(releaseYear('2020-09-17')).toBe('2020');
    expect(releaseYear(null)).toBeNull();
  });

  it('lists each platform family once in a fixed order', () => {
    const platforms = [
      { family: 'Nintendo' },
      { family: 'Other' },
      { family: 'PC' },
      { family: 'Nintendo' },
      { family: 'Xbox' },
    ];
    expect(platformFamilies(platforms)).toEqual(['PC', 'Xbox', 'Nintendo', 'Other']);
  });

  it('builds the card metadata line', () => {
    expect(gameMetaLine({ releaseDate: '1998-11-21', platforms: [{ family: 'Nintendo' }] })).toBe(
      '1998 / Nintendo',
    );
    expect(gameMetaLine({ releaseDate: null, platforms: [] })).toBe('Unreleased');
  });

  it('formats averages and counts', () => {
    expect(formatAverage(4.25)).toBe('4.3');
    expect(formatAverage(5)).toBe('5.0');
    expect(formatAverage(null)).toBeNull();
    expect(pluralize(1, 'rating')).toBe('1 rating');
    expect(pluralize(1500, 'game')).toBe('1,500 games');
  });

  it('keeps a short description whole, tidying its spacing', () => {
    expect(summarize('A rogue-like   dungeon\ncrawler.')).toBe('A rogue-like dungeon crawler.');
  });

  it('cuts a long description at the last whole word that fits', () => {
    const text = 'Zagreus fights his way out of the underworld, one escape at a time.';
    expect(summarize(text, 40)).toBe('Zagreus fights his way out of the');
    expect(summarize(text, 45)).toBe('Zagreus fights his way out of the underworld');
    expect(summarize('Supercalifragilistic', 5)).toBe('Super');
  });

  it('names the lists the way the site shows them', () => {
    expect(listLabel('want_to_play')).toBe('Want to Play');
    expect(listLabel('nope')).toBeNull();
  });
});

describe('formatDate', () => {
  it('formats in UTC so server and browser agree', () => {
    expect(formatDate('2026-12-03T23:30:00.000Z')).toBe('Dec 3, 2026');
    expect(formatDate(null)).toBeNull();
  });
});

describe('form error helpers', () => {
  it('keeps the first message for each field, like the API does', () => {
    const result = registerSchema.safeParse({ username: 'a', email: 'nope', password: '' });
    expect(zodFieldErrors(result.error)).toEqual({
      username: '3-30 letters, numbers, or underscores.',
      email: 'Enter a valid email address.',
      password: 'Password must be at least 8 characters.',
    });
  });

  it('checks one field on its own', () => {
    expect(checkField(usernameSchema, 'map_maker')).toBeNull();
    expect(checkField(usernameSchema, 'no spaces')).toBe('3-30 letters, numbers, or underscores.');
  });

  it('counts password length in bytes the same way in every environment', () => {
    const fourByteEmoji = '\u{1F5FA}';
    expect(registerSchema.shape.password.safeParse(fourByteEmoji.repeat(18)).success).toBe(true);
    expect(registerSchema.shape.password.safeParse(fourByteEmoji.repeat(19)).success).toBe(false);
  });
});

describe('toProps', () => {
  it('turns dates into ISO strings so Next can serialize page props', () => {
    const props = toProps({ at: new Date('2026-12-14T10:00:00Z'), nested: [{ n: 1 }] });
    expect(props).toEqual({ at: '2026-12-14T10:00:00.000Z', nested: [{ n: 1 }] });
  });
});

describe('apiRequest', () => {
  afterEach(() => vi.unstubAllGlobals());

  const respond = (status, body) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: status >= 200 && status < 300,
        status,
        json: async () => {
          if (body === undefined) throw new SyntaxError('not JSON');
          return body;
        },
      })),
    );

  it('sends JSON and returns the parsed body', async () => {
    respond(200, { ok: true });
    await expect(apiRequest('/api/x', { method: 'POST', body: { a: 1 } })).resolves.toEqual({
      ok: true,
    });
    const [, options] = fetch.mock.calls[0];
    expect(options.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(options.body).toBe('{"a":1}');
  });

  it('throws the standard error shape, fields included', async () => {
    respond(400, {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Some fields need attention.',
        fields: { email: 'Bad.' },
      },
    });
    await expect(apiRequest('/api/x')).rejects.toMatchObject({
      name: 'ApiRequestError',
      status: 400,
      code: 'VALIDATION_ERROR',
      fields: { email: 'Bad.' },
    });
  });

  it('gives a plain message when the response is not JSON', async () => {
    respond(502, undefined);
    const error = await apiRequest('/api/x').catch((err) => err);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error.status).toBe(502);
    expect(error.message).toBe('Something went wrong on our side. Try again in a moment.');
  });

  it('reports a network failure as status 0', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    );
    await expect(apiRequest('/api/x')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});
