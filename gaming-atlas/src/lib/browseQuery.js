// The Browse page keeps its search, filters, sort, and page in the URL, so any search
// can be bookmarked or shared. These helpers turn filters into a /games link, leaving out
// values that are already the default so links stay short.

export const BROWSE_SORT_LABELS = {
  relevance: 'Best match',
  rating: 'Highest rated',
  title: 'Title A to Z',
  release_date: 'Newest releases',
};

export function defaultSort(q) {
  return q ? 'relevance' : 'rating';
}

export function browseHref({ q, platform = [], genre = [], sort, page = 1 }) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  platform.forEach((slug) => params.append('platform', slug));
  genre.forEach((slug) => params.append('genre', slug));
  if (sort && sort !== defaultSort(q)) params.set('sort', sort);
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `/games?${query}` : '/games';
}

// A new search keeps a sort the visitor picked on purpose (title, release date); one that
// only followed the old search (best match, highest rated) goes back to the default.
export function sortAfterSearchChange(sort) {
  return sort === 'title' || sort === 'release_date' ? sort : undefined;
}
