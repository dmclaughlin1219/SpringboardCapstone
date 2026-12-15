// Small formatting helpers shared by game cards and pages.

const FAMILY_ORDER = ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile', 'Other'];

// "2020-09-17" -> "2020". Dates arrive as plain YYYY-MM-DD strings, so no time zone math.
export function releaseYear(releaseDate) {
  return releaseDate ? releaseDate.slice(0, 4) : null;
}

// The platform families a game is on, each once, in a fixed order: PC first, Other last.
export function platformFamilies(platforms = []) {
  const present = new Set(platforms.map((platform) => platform.family));
  return FAMILY_ORDER.filter((family) => present.has(family));
}

// One-line metadata for a card: "2020 / PC, PlayStation, Nintendo".
export function gameMetaLine(game) {
  const parts = [releaseYear(game.releaseDate) ?? 'Unreleased'];
  const families = platformFamilies(game.platforms);
  if (families.length > 0) parts.push(families.join(', '));
  return parts.join(' / ');
}

export function formatAverage(value) {
  return value === null || value === undefined ? null : Number(value).toFixed(1);
}

export function pluralize(count, singular, plural = `${singular}s`) {
  return `${count.toLocaleString('en-US')} ${count === 1 ? singular : plural}`;
}
