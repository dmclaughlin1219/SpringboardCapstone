import { describe, expect, it } from 'vitest';
import {
  buildGamesQuery,
  cleanIgdbSlug,
  joinCompanyNames,
  platformFamily,
  slugify,
  toGameRecord,
  uniqueGameSlug,
  unixToDate,
} from '../../scripts/lib/igdbTransform.js';

describe('platformFamily', () => {
  it.each([
    [{ id: 6, name: 'PC (Microsoft Windows)' }, 'PC'],
    [{ id: 14, name: 'Mac' }, 'PC'],
    [{ id: 3, name: 'Linux', platform_family: 4 }, 'PC'],
    [{ id: 39, name: 'iOS' }, 'Mobile'],
    [{ id: 34, name: 'Android' }, 'Mobile'],
    [{ id: 167, name: 'PlayStation 5', platform_family: 1 }, 'PlayStation'],
    [{ id: 169, name: 'Xbox Series X|S', platform_family: 2 }, 'Xbox'],
    [{ id: 130, name: 'Nintendo Switch', platform_family: 5 }, 'Nintendo'],
    [{ id: 29, name: 'Sega Mega Drive/Genesis', platform_family: 3 }, 'Other'],
    [{ id: 82, name: 'Web browser' }, 'Other'],
  ])('maps %o to %s', (platform, family) => {
    expect(platformFamily(platform)).toBe(family);
  });
});

describe('slugify', () => {
  it.each([
    ['Elden Ring', 'elden-ring'],
    ["Assassin's Creed IV: Black Flag", 'assassins-creed-iv-black-flag'],
    ['Pokémon Red', 'pokemon-red'],
    ['Ratchet & Clank', 'ratchet-and-clank'],
    ['  --NieR:Automata--  ', 'nier-automata'],
    ['Xbox Series X|S', 'xbox-series-x-s'],
    ['ファイナルファンタジー', ''],
  ])('%s -> %s', (title, slug) => {
    expect(slugify(title)).toBe(slug);
  });

  it('keeps slugs within 200 characters without a trailing dash', () => {
    const slug = slugify(`${'a'.repeat(199)} b`);
    expect(slug.length).toBeLessThanOrEqual(200);
    expect(slug.endsWith('-')).toBe(false);
  });
});

describe('uniqueGameSlug', () => {
  const game = { title: 'Hades', releaseDate: '2020-09-17', igdbId: 113112 };

  it('uses the plain title when it is free', () => {
    expect(uniqueGameSlug(game, new Set())).toBe('hades');
  });

  it('adds the release year when the title is taken', () => {
    expect(uniqueGameSlug(game, new Set(['hades']))).toBe('hades-2020');
  });

  it('falls back to the IGDB id, which is always unique', () => {
    expect(uniqueGameSlug(game, new Set(['hades', 'hades-2020']))).toBe('hades-113112');
    expect(uniqueGameSlug({ ...game, releaseDate: null }, new Set(['hades']))).toBe('hades-113112');
  });

  it('handles titles with no Latin characters', () => {
    expect(uniqueGameSlug({ title: 'ゼルダ', releaseDate: null, igdbId: 7 }, new Set())).toBe(
      'game',
    );
  });
});

describe('cleanIgdbSlug', () => {
  it('strips the numeric suffix IGDB adds to clashing slugs', () => {
    expect(cleanIgdbSlug('ps4--1')).toBe('ps4');
    expect(cleanIgdbSlug('hades--12')).toBe('hades');
  });

  it('leaves normal slugs alone', () => {
    expect(cleanIgdbSlug('series-x-s')).toBe('series-x-s');
    expect(cleanIgdbSlug('win')).toBe('win');
  });
});

describe('joinCompanyNames', () => {
  it('joins and de-duplicates names', () => {
    expect(joinCompanyNames(['Supergiant Games', 'Netflix', 'Netflix'])).toBe(
      'Supergiant Games, Netflix',
    );
  });

  it('returns null when there are none', () => {
    expect(joinCompanyNames([])).toBeNull();
  });

  it('drops whole names instead of cutting one off', () => {
    expect(joinCompanyNames(['Alpha', 'Beta', 'Gamma'], 12)).toBe('Alpha, Beta');
  });

  it('truncates a single name that is longer than the column', () => {
    expect(joinCompanyNames(['x'.repeat(20)], 10)).toBe('x'.repeat(10));
  });
});

describe('unixToDate', () => {
  it('converts seconds to a UTC calendar date', () => {
    expect(unixToDate(1600300800)).toBe('2020-09-17');
  });

  it('keeps missing dates missing', () => {
    expect(unixToDate(undefined)).toBeNull();
  });
});

describe('toGameRecord', () => {
  const hades = {
    id: 113112,
    name: 'Hades',
    summary: '  Defy the god of the dead.  ',
    first_release_date: 1600300800,
    cover: { id: 1, image_id: 'cob9kr' },
    genres: [{ id: 12, name: 'Role-playing (RPG)', slug: 'role-playing-rpg' }],
    platforms: [
      { id: 48, name: 'PlayStation 4', slug: 'ps4--1', platform_family: 1 },
      { id: 6, name: 'PC (Microsoft Windows)', slug: 'win' },
    ],
    involved_companies: [
      { developer: true, publisher: true, company: { name: 'Supergiant Games' } },
      { developer: false, publisher: true, company: { name: 'Netflix' } },
      { developer: false, publisher: false, company: { name: 'Secret 6' } },
    ],
  };

  it('maps every column we store', () => {
    expect(toGameRecord(hades)).toEqual({
      igdbId: 113112,
      title: 'Hades',
      description: 'Defy the god of the dead.',
      releaseDate: '2020-09-17',
      developer: 'Supergiant Games',
      publisher: 'Supergiant Games, Netflix',
      coverImageId: 'cob9kr',
      genres: [
        {
          igdbId: 12,
          name: 'Role-playing (RPG)',
          slug: 'role-playing-rpg',
          rawSlug: 'role-playing-rpg',
        },
      ],
      platforms: [
        {
          igdbId: 48,
          name: 'PlayStation 4',
          slug: 'ps4',
          rawSlug: 'ps4--1',
          family: 'PlayStation',
        },
        { igdbId: 6, name: 'PC (Microsoft Windows)', slug: 'win', rawSlug: 'win', family: 'PC' },
      ],
    });
  });

  it('copes with games missing optional data', () => {
    const record = toGameRecord({ id: 1, name: 'Bare' });
    expect(record).toMatchObject({
      description: null,
      releaseDate: null,
      developer: null,
      publisher: null,
      coverImageId: null,
      genres: [],
      platforms: [],
    });
  });
});

describe('buildGamesQuery', () => {
  it('asks for well-known games, most-rated first, one page at a time', () => {
    const query = buildGamesQuery({ limit: 500, offset: 1000 });
    expect(query).toContain('sort total_rating_count desc;');
    expect(query).toContain('limit 500;');
    expect(query).toContain('offset 1000;');
    expect(query).toContain('version_parent = null');
    expect(query).toContain('cover != null');
  });
});
