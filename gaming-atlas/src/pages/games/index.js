import Head from 'next/head';
import { useRouter } from 'next/router';
import { useEffect, useId, useRef, useState } from 'react';
import BrowseFilters from '@/components/BrowseFilters/BrowseFilters';
import Button from '@/components/Button/Button';
import EmptyState from '@/components/EmptyState/EmptyState';
import GameCard from '@/components/GameCard/GameCard';
import { CloseIcon, SearchIcon } from '@/components/Icons/Icons';
import Pagination from '@/components/Pagination/Pagination';
import { useDebounce } from '@/hooks/useDebounce';
import { useLibrary } from '@/hooks/useLibrary';
import { usePageUpdating } from '@/hooks/usePageUpdating';
import { getUserFromReq } from '@/lib/auth/session';
import { BROWSE_SORT_LABELS, browseHref, sortAfterSearchChange } from '@/lib/browseQuery';
import { pluralize } from '@/lib/gameMeta';
import { toProps } from '@/lib/pageProps';
import { listGames, listGenres, listPlatforms } from '@/lib/queries/games';
import { gamesQuerySchema } from '@/lib/validators/games';
import styles from '@/styles/pages/Browse.module.css';

const PAGE_SIZE = 24;
const SEARCH_DELAY_MS = 350;

export async function getServerSideProps({ req, query }) {
  const [user, genres, platforms] = await Promise.all([
    getUserFromReq(req),
    listGenres(),
    listPlatforms(),
  ]);
  const parsed = gamesQuerySchema.safeParse(query);
  if (!parsed.success) {
    return {
      props: toProps({
        sessionUser: user,
        genres,
        platforms,
        invalidQuery: true,
        filters: { q: null, platform: [], genre: [], sort: 'rating', page: 1 },
        results: { items: [], total: 0 },
      }),
    };
  }

  const { q, platform, genre, sort, page } = parsed.data;
  const results = await listGames({ q, platform, genre, sort, page, limit: PAGE_SIZE });
  return {
    props: toProps({
      sessionUser: user,
      genres,
      platforms,
      invalidQuery: false,
      filters: { q: q ?? null, platform, genre, sort, page },
      results,
    }),
  };
}

// The search box updates the results as you type, once typing pauses. Its text is local
// state and the URL catches up. When the URL changes for another reason (Back, the
// header's search), the box takes the URL's text, but only while the visitor isn't in the
// middle of typing, so an older search arriving late never wipes out newer keystrokes.
function SearchBox({ q, onSearch }) {
  const urlText = q ?? '';
  const [text, setText] = useState(urlText);
  const [lastUrlText, setLastUrlText] = useState(urlText);
  const debounced = useDebounce(text, SEARCH_DELAY_MS);
  const settled = debounced === text;
  // The search sent most recently and not yet reflected in the URL.
  const sent = useRef(null);
  // The latest onSearch, so the effect below runs when the search changes, not whenever
  // the page re-renders with a new function.
  const onSearchRef = useRef(onSearch);
  useEffect(() => {
    onSearchRef.current = onSearch;
  });

  if (urlText !== lastUrlText) {
    setLastUrlText(urlText);
    if (settled) setText(urlText);
  }

  useEffect(() => {
    const current = urlText.trim();
    if (sent.current === current) sent.current = null;
    if (!settled) return;
    const next = debounced.trim();
    if (next === current || next === sent.current) return;
    sent.current = next;
    onSearchRef.current(next, { replace: true });
  }, [debounced, settled, urlText]);

  function handleSubmit(event) {
    event.preventDefault();
    const next = text.trim();
    if (next === urlText.trim()) return;
    sent.current = next;
    onSearch(next, { replace: false });
  }

  return (
    <form role="search" className={styles.search} onSubmit={handleSubmit}>
      <label htmlFor="browse-search" className="visually-hidden">
        Search games by title
      </label>
      <SearchIcon size={20} className={styles.searchIcon} />
      <input
        id="browse-search"
        type="search"
        name="q"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Search by title"
        autoComplete="off"
        maxLength={100}
        className={styles.searchInput}
      />
    </form>
  );
}

function ActiveFilters({ filters, platforms, genres, onRemove }) {
  const names = (list, slugs) =>
    slugs.map((slug) => ({ slug, name: list.find((item) => item.slug === slug)?.name ?? slug }));
  const chips = [
    ...names(platforms, filters.platform).map((item) => ({ ...item, kind: 'platform' })),
    ...names(genres, filters.genre).map((item) => ({ ...item, kind: 'genre' })),
  ];
  if (chips.length === 0) return null;
  return (
    <ul className={styles.active} aria-label="Active filters">
      {chips.map((chip) => (
        <li key={`${chip.kind}-${chip.slug}`}>
          <button
            type="button"
            className={styles.activeChip}
            onClick={() => onRemove(chip.kind, chip.slug)}
          >
            {chip.name} <CloseIcon size={12} />
            <span className="visually-hidden">(remove filter)</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export default function BrowsePage({ genres, platforms, invalidQuery, filters, results }) {
  const router = useRouter();
  const { statusOf } = useLibrary();
  const updating = usePageUpdating('/games');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const panelId = useId();

  const totalPages = Math.max(1, Math.ceil(results.total / PAGE_SIZE));
  const pastTheEnd = results.items.length === 0 && results.total > 0;
  const activeCount = filters.platform.length + filters.genre.length;

  function go(next, { replace = false } = {}) {
    const href = browseHref({ ...filters, ...next });
    const navigate = replace ? router.replace : router.push;
    navigate(href, undefined, { scroll: false });
  }

  // Typing replaces the history entry (one Back undoes the whole search, not each pause);
  // pressing Enter adds one.
  function search(q, { replace }) {
    go({ q, sort: sortAfterSearchChange(filters.sort), page: 1 }, { replace });
  }

  const heading = filters.q ? `Results for \u201c${filters.q}\u201d` : 'Browse games';
  const sortOptions = Object.entries(BROWSE_SORT_LABELS).filter(
    ([value]) => value !== 'relevance' || filters.q,
  );

  return (
    <>
      <Head>
        <title>
          {filters.q ? `${filters.q} | Browse | Gaming Atlas` : 'Browse games | Gaming Atlas'}
        </title>
      </Head>
      <div className={styles.page}>
        <header className={styles.header}>
          <h1 className={styles.title}>{heading}</h1>
          <SearchBox q={filters.q} onSearch={search} />
        </header>

        <div className={styles.layout}>
          <aside className={styles.sidebar} aria-label="Filters">
            <button
              type="button"
              className={styles.filtersToggle}
              aria-expanded={filtersOpen}
              aria-controls={panelId}
              onClick={() => setFiltersOpen((open) => !open)}
            >
              {filtersOpen ? 'Hide filters' : 'Show filters'}
              {activeCount > 0 && <span className={styles.badge}>{activeCount} on</span>}
            </button>
            <div id={panelId} className={`${styles.panel} ${filtersOpen ? styles.panelOpen : ''}`}>
              <BrowseFilters
                platforms={platforms}
                genres={genres}
                selected={{ platform: filters.platform, genre: filters.genre }}
                onChange={(next) => go({ ...next, page: 1 })}
                onClear={() => go({ platform: [], genre: [], page: 1 })}
              />
            </div>
          </aside>

          <section
            className={styles.results}
            aria-labelledby="results-summary"
            aria-busy={updating}
          >
            <div className={styles.toolbar}>
              <p id="results-summary" className={styles.summary} role="status">
                {updating
                  ? 'Updating results...'
                  : `${pluralize(results.total, 'game')}${
                      totalPages > 1 ? ` / page ${filters.page} of ${totalPages}` : ''
                    }`}
              </p>
              <label className={styles.sort}>
                <span>Sort by</span>
                <select
                  value={filters.sort}
                  onChange={(event) => go({ sort: event.target.value, page: 1 })}
                  className={styles.sortSelect}
                >
                  {sortOptions.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <ActiveFilters
              filters={filters}
              platforms={platforms}
              genres={genres}
              onRemove={(kind, slug) =>
                go({ [kind]: filters[kind].filter((s) => s !== slug), page: 1 })
              }
            />

            {invalidQuery && (
              <EmptyState
                tone="error"
                title="That search link has a problem."
                action={<Button href="/games">Start a new search</Button>}
              >
                <p>Part of the address isn&rsquo;t a search this page understands.</p>
              </EmptyState>
            )}

            {!invalidQuery && results.total === 0 && (
              <EmptyState
                title={
                  filters.q
                    ? `Nothing found for \u201c${filters.q}\u201d.`
                    : 'No games match those filters.'
                }
                action={
                  activeCount > 0 || filters.q ? (
                    <Button href="/games" variant="secondary">
                      Clear search and filters
                    </Button>
                  ) : null
                }
              >
                <p>
                  {activeCount > 0
                    ? 'Try fewer filters: a game has to match one checked platform and one checked genre.'
                    : 'Check the spelling, or try the first word of the title.'}
                </p>
              </EmptyState>
            )}

            {pastTheEnd && (
              <EmptyState
                title="This page is past the last result."
                action={
                  <Button href={browseHref({ ...filters, page: totalPages })} variant="secondary">
                    Go to page {totalPages}
                  </Button>
                }
              />
            )}

            {results.items.length > 0 && (
              <ul className={`${styles.grid} ${updating ? styles.stale : ''}`}>
                {results.items.map((game, index) => (
                  <li key={game.id} style={{ '--i': index }} className={styles.gridItem}>
                    <GameCard
                      game={game}
                      status={statusOf(game.id)}
                      eager={index < 6}
                      sizes="(min-width: 1760px) 220px, (min-width: 960px) 16vw, (min-width: 600px) 30vw, 46vw"
                    />
                  </li>
                ))}
              </ul>
            )}

            <Pagination
              page={filters.page}
              totalPages={totalPages}
              hrefFor={(page) => browseHref({ ...filters, page })}
              label="Result pages"
            />
          </section>
        </div>
      </div>
    </>
  );
}
