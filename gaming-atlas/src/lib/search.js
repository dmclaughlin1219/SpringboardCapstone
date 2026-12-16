// Helpers that turn what someone typed into a search box into safe query parameters.

// LIKE treats %, _ and \ as special. Escaping them means "100%" searches for a literal
// percent sign instead of "100 followed by anything". Used with ESCAPE '\' in the SQL.
export function escapeLike(text) {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}

const MAX_SEARCH_WORDS = 8;

// Builds a Postgres tsquery string such as "witcher & wild:*" from free text: every word
// must match, and the last one may be the start of a word ("zel" finds "Zelda"), so
// results appear while someone is still typing. Only letters and digits are kept, which
// leaves nothing that to_tsquery could read as an operator. Returns null when no words
// remain (for example "!!!").
export function prefixTsQuery(text) {
  const words = text
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu)
    ?.slice(0, MAX_SEARCH_WORDS);
  if (!words) return null;
  words[words.length - 1] += ':*';
  return words.join(' & ');
}
