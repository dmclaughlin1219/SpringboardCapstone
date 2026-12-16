import { describe, expect, it } from 'vitest';
import { gamesQuerySchema } from '@/lib/validators/games';

const parse = (query) => gamesQuerySchema.parse(query);
const errors = (query) => {
  const result = gamesQuerySchema.safeParse(query);
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((i) => [i.path[0], i.message]));
};

describe('gamesQuerySchema', () => {
  it('fills in defaults', () => {
    expect(parse({})).toEqual({
      q: undefined,
      platform: [],
      genre: [],
      sort: 'rating',
      page: 1,
      limit: 24,
    });
  });

  it('defaults to relevance when searching', () => {
    expect(parse({ q: 'zelda' }).sort).toBe('relevance');
    expect(parse({ q: 'zelda', sort: 'title' }).sort).toBe('title');
  });

  it('falls back to rating when relevance is asked for without a search', () => {
    expect(parse({ sort: 'relevance' }).sort).toBe('rating');
    expect(parse({ q: '   ', sort: 'relevance' })).toMatchObject({ q: undefined, sort: 'rating' });
  });

  it('turns single and repeated filters into de-duplicated arrays', () => {
    expect(parse({ platform: 'ps5' }).platform).toEqual(['ps5']);
    expect(parse({ platform: ['ps5', 'switch', 'ps5'] }).platform).toEqual(['ps5', 'switch']);
  });

  it('reads page and limit from strings', () => {
    expect(parse({ page: '3', limit: '48' })).toMatchObject({ page: 3, limit: 48 });
  });

  it.each([
    [{ page: '0' }, 'page'],
    [{ page: '1.5' }, 'page'],
    [{ page: 'two' }, 'page'],
    [{ limit: '49' }, 'limit'],
    [{ sort: 'popular' }, 'sort'],
    [{ platform: 'PS5' }, 'platform'],
    [{ genre: 'rpg; DROP TABLE games' }, 'genre'],
    [{ q: 'x'.repeat(101) }, 'q'],
    [{ q: ['a', 'b'] }, 'q'],
  ])('rejects %j', (query, field) => {
    expect(errors(query)).toHaveProperty(field);
  });

  it('limits how many filter values one request can send', () => {
    const many = Array.from({ length: 21 }, (_, i) => `p${i}`);
    expect(errors({ platform: many }).platform).toBe('At most 20 platform values.');
  });
});
