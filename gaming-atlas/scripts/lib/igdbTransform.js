// Pure functions that turn IGDB API objects into rows for our tables. No network or
// database access here, so all of it is unit-tested.

// IGDB groups consoles into families (PlayStation, Xbox, Nintendo, Sega, ...), but it has
// no family for computers or phones, so those are matched by platform id.
const PC_PLATFORM_IDS = new Set([
  3, // Linux
  6, // PC (Microsoft Windows)
  13, // DOS
  14, // Mac
]);
const MOBILE_PLATFORM_IDS = new Set([
  34, // Android
  39, // iOS
  74, // Windows Phone
]);
const FAMILY_BY_IGDB_FAMILY_ID = {
  1: 'PlayStation',
  2: 'Xbox',
  5: 'Nintendo',
};

export const PLATFORM_FAMILIES = ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile', 'Other'];

export function platformFamily(platform) {
  if (PC_PLATFORM_IDS.has(platform.id)) return 'PC';
  if (MOBILE_PLATFORM_IDS.has(platform.id)) return 'Mobile';
  return FAMILY_BY_IGDB_FAMILY_ID[platform.platform_family] ?? 'Other';
}

// "Assassin's Creed: Black Flag" -> "assassins-creed-black-flag", "Pokémon" -> "pokemon".
export function slugify(text) {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '') // accents split off by NFKD
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 200)
    .replace(/-+$/, '');
}

// Picks a slug no other game has: the plain title first, then title + release year, then
// title + IGDB id (always unique). `taken` is a Set of slugs already in use; the caller
// adds the result to it.
export function uniqueGameSlug({ title, releaseDate, igdbId }, taken) {
  const base = slugify(title) || 'game';
  const candidates = [base];
  if (releaseDate) candidates.push(`${base}-${releaseDate.slice(0, 4)}`);
  candidates.push(`${base}-${igdbId}`);
  return candidates.find((slug) => !taken.has(slug)) ?? `${base}-${igdbId}`;
}

// IGDB adds "--1", "--2" to slugs that clash inside IGDB ("ps4--1"). Strip that suffix
// so filter URLs read ?platform=ps4.
export function cleanIgdbSlug(slug) {
  return slug.replace(/--\d+$/, '');
}

// Joins company names ("Supergiant Games, Netflix") without going over the column width,
// dropping whole names from the end rather than cutting one in half.
export function joinCompanyNames(names, maxLength = 150) {
  const unique = [...new Set(names)];
  let result = '';
  for (const name of unique) {
    const next = result ? `${result}, ${name}` : name;
    if (next.length > maxLength) break;
    result = next;
  }
  if (!result && unique.length > 0) return unique[0].slice(0, maxLength);
  return result || null;
}

// IGDB dates are Unix timestamps in seconds (UTC); our column is a plain DATE.
export function unixToDate(seconds) {
  if (seconds == null) return null;
  return new Date(seconds * 1000).toISOString().slice(0, 10);
}

// One IGDB game (requested with the fields in GAME_FIELDS) -> the values we store.
export function toGameRecord(game) {
  const companies = game.involved_companies ?? [];
  const namesWhere = (role) =>
    companies.filter((c) => c[role] && c.company).map((c) => c.company.name);

  return {
    igdbId: game.id,
    title: game.name.slice(0, 200),
    description: game.summary?.trim() || null,
    releaseDate: unixToDate(game.first_release_date),
    developer: joinCompanyNames(namesWhere('developer')),
    publisher: joinCompanyNames(namesWhere('publisher')),
    coverImageId: game.cover?.image_id ?? null,
    genres: (game.genres ?? []).map((genre) => ({
      igdbId: genre.id,
      name: genre.name.slice(0, 50),
      slug: cleanIgdbSlug(genre.slug),
      rawSlug: genre.slug,
    })),
    platforms: (game.platforms ?? []).map((platform) => ({
      igdbId: platform.id,
      name: platform.name.slice(0, 50),
      slug: cleanIgdbSlug(platform.slug),
      rawSlug: platform.slug,
      family: platformFamily(platform),
    })),
  };
}

export const GAME_FIELDS = [
  'name',
  'summary',
  'first_release_date',
  'cover.image_id',
  'genres.name',
  'genres.slug',
  'platforms.name',
  'platforms.slug',
  'platforms.platform_family',
  'involved_companies.developer',
  'involved_companies.publisher',
  'involved_companies.company.name',
].join(',');

// "Well-known" means: a main game, remake, remaster, or expanded edition (not DLC, ports,
// or bundles), not an edition of another game, with a cover and at least one platform.
// Results come most-rated first, so the most popular game gets the plain slug when two
// share a title.
export function buildGamesQuery({ limit, offset }) {
  return [
    `fields ${GAME_FIELDS};`,
    'where total_rating_count > 0 & cover != null & platforms != null',
    '  & version_parent = null & game_type = (0,8,9,10);',
    'sort total_rating_count desc;',
    `limit ${limit};`,
    `offset ${offset};`,
  ].join(' ');
}
