import { describe, expect, it } from 'vitest';
import { pageWindow } from '@/components/Pagination/Pagination';
import { browseHref, defaultSort, sortAfterSearchChange } from '@/lib/browseQuery';
import { formatMonthYear } from '@/lib/dates';
import { profileFormSchema } from '@/lib/validators/users';

describe('browseHref', () => {
  it('is plain /games when nothing is set', () => {
    expect(browseHref({})).toBe('/games');
  });

  it('repeats platform and genre once per value', () => {
    expect(browseHref({ platform: ['win', 'switch'], genre: ['indie'] })).toBe(
      '/games?platform=win&platform=switch&genre=indie',
    );
  });

  it('leaves out the default sort and page 1', () => {
    expect(browseHref({ sort: 'rating', page: 1 })).toBe('/games');
    expect(browseHref({ q: 'zelda', sort: 'relevance' })).toBe('/games?q=zelda');
  });

  it('keeps a sort that differs from the default for that search', () => {
    expect(browseHref({ sort: 'relevance' })).toBe('/games?sort=relevance');
    expect(browseHref({ q: 'zelda', sort: 'rating', page: 3 })).toBe(
      '/games?q=zelda&sort=rating&page=3',
    );
  });

  it('encodes search text', () => {
    expect(browseHref({ q: 'pokémon & co' })).toBe('/games?q=pok%C3%A9mon+%26+co');
  });
});

describe('sort defaults', () => {
  it('sorts a search by best match and everything else by rating', () => {
    expect(defaultSort('zelda')).toBe('relevance');
    expect(defaultSort('')).toBe('rating');
    expect(defaultSort(undefined)).toBe('rating');
  });

  it('keeps title and release date sorts across a new search, dropping the rest', () => {
    expect(sortAfterSearchChange('title')).toBe('title');
    expect(sortAfterSearchChange('release_date')).toBe('release_date');
    expect(sortAfterSearchChange('relevance')).toBeUndefined();
    expect(sortAfterSearchChange('rating')).toBeUndefined();
  });
});

describe('pageWindow', () => {
  it('lists every page when there are only a few', () => {
    expect(pageWindow(2, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it('keeps the ends and two pages either side, with gaps between', () => {
    expect(pageWindow(10, 20)).toEqual([1, null, 8, 9, 10, 11, 12, null, 20]);
  });

  it('has no gap right next to an end', () => {
    expect(pageWindow(1, 10)).toEqual([1, 2, 3, null, 10]);
    expect(pageWindow(4, 10)).toEqual([1, 2, 3, 4, 5, 6, null, 10]);
    expect(pageWindow(10, 10)).toEqual([1, null, 8, 9, 10]);
  });
});

describe('formatMonthYear', () => {
  it('shows the short month and year', () => {
    expect(formatMonthYear('2026-12-15T05:00:00.000Z')).toBe('Dec 2026');
  });
});

describe('profileFormSchema', () => {
  it('turns an empty avatar box into no avatar', () => {
    expect(profileFormSchema.parse({ bio: '  Mostly roguelikes.  ', avatarUrl: '   ' })).toEqual({
      bio: 'Mostly roguelikes.',
      avatarUrl: null,
    });
  });

  it('accepts an https image link and refuses plain http', () => {
    expect(
      profileFormSchema.parse({ bio: '', avatarUrl: 'https://example.com/me.png' }).avatarUrl,
    ).toBe('https://example.com/me.png');
    const result = profileFormSchema.safeParse({ bio: '', avatarUrl: 'http://example.com/me.png' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].path).toEqual(['avatarUrl']);
  });
});
