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

// Text for a <meta name="description">: whole if it fits, otherwise cut at the last word
// that fits, so a snippet never ends partway through a word.
export function summarize(text, maxLength = 155) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  const cut = clean.slice(0, maxLength + 1);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 0 ? cut.slice(0, lastSpace) : clean.slice(0, maxLength)).replace(
    /[\s,;:.-]+$/,
    '',
  );
}

export function pluralize(count, singular, plural = `${singular}s`) {
  return `${count.toLocaleString('en-US')} ${count === 1 ? singular : plural}`;
}
