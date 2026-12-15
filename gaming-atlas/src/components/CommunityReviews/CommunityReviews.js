import Link from 'next/link';
import { useRef, useState } from 'react';
import Button from '@/components/Button/Button';
import EmptyState from '@/components/EmptyState/EmptyState';
import ReviewCard from '@/components/ReviewCard/ReviewCard';
import Skeleton from '@/components/Skeleton/Skeleton';
import { apiRequest } from '@/lib/apiClient';
import { pluralize } from '@/lib/gameMeta';
import styles from './CommunityReviews.module.css';

const SORT_LABELS = {
  newest: 'Newest',
  highest: 'Highest rated',
  lowest: 'Lowest rated',
  my_platforms: 'Most relevant to you',
};

// Everyone's reviews of one game. The first page arrives with the page; changing the sort
// or platform loads a fresh first page from the API, and "Show more" adds the next page.
//
//   initial: { items, total, page, limit } from getServerSideProps (sorted by newest)
//   loggedIn: "Most relevant to you" sorts by the viewer's platforms, so it needs a login
export default function CommunityReviews({ slug, platforms, initial, loggedIn }) {
  const [options, setOptions] = useState({ sort: 'newest', platform: '' });
  const [list, setList] = useState({ items: initial.items, total: initial.total, page: 1 });
  const [status, setStatus] = useState('idle');
  const [viewerHasPlatforms, setViewerHasPlatforms] = useState(true);
  const [lastInitial, setLastInitial] = useState(initial);
  const requestId = useRef(0);

  // The page reloads its data after the viewer posts or edits a review; start over from it.
  if (initial !== lastInitial) {
    setLastInitial(initial);
    setOptions({ sort: 'newest', platform: '' });
    setList({ items: initial.items, total: initial.total, page: 1 });
    setStatus('idle');
  }

  async function load(nextOptions, page) {
    const id = ++requestId.current;
    setStatus(page === 1 ? 'loading' : 'loadingMore');
    const params = new URLSearchParams({
      sort: nextOptions.sort,
      page: String(page),
      limit: String(initial.limit),
    });
    if (nextOptions.platform) params.set('platform', nextOptions.platform);
    try {
      const data = await apiRequest(`/api/games/${slug}/reviews?${params}`);
      // A slower, older request must not overwrite a newer one.
      if (id !== requestId.current) return;
      setList((current) => ({
        items: page === 1 ? data.items : [...current.items, ...data.items],
        total: data.total,
        page,
      }));
      if (data.viewerHasPlatforms !== undefined) setViewerHasPlatforms(data.viewerHasPlatforms);
      setStatus('idle');
    } catch {
      if (id === requestId.current) setStatus(page === 1 ? 'error' : 'errorMore');
    }
  }

  function change(next) {
    const nextOptions = { ...options, ...next };
    setOptions(nextOptions);
    load(nextOptions, 1);
  }

  const hasMore = list.items.length < list.total;
  const filtered = options.platform !== '';
  const sortEntries = Object.entries(SORT_LABELS).filter(
    ([value]) => value !== 'my_platforms' || loggedIn,
  );

  return (
    <div className={styles.reviews}>
      <div className={styles.controls}>
        <label className={styles.control}>
          <span>Sort</span>
          <select
            value={options.sort}
            onChange={(event) => change({ sort: event.target.value })}
            className={styles.select}
          >
            {sortEntries.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.control}>
          <span>Platform</span>
          <select
            value={options.platform}
            onChange={(event) => change({ platform: event.target.value })}
            className={styles.select}
          >
            <option value="">All platforms</option>
            {platforms.map((p) => (
              <option key={p.id} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <p className={styles.count} role="status">
          {status === 'loading' ? 'Loading reviews...' : pluralize(list.total, 'review')}
        </p>
      </div>

      {options.sort === 'my_platforms' && !viewerHasPlatforms && status !== 'loading' && (
        <p className={styles.note}>
          You haven&rsquo;t said which platforms you play on, so these are simply newest first.{' '}
          <Link href="/settings">Choose your platforms</Link> and reviews from players on them will
          come first.
        </p>
      )}

      {status === 'loading' && (
        <div className={styles.loading} aria-hidden="true">
          {[0, 1, 2].map((n) => (
            <div key={n} className={styles.placeholder}>
              <Skeleton width="40%" height="1rem" />
              <Skeleton variant="text" width="90%" />
              <Skeleton variant="text" width="75%" />
            </div>
          ))}
        </div>
      )}

      {status === 'error' && (
        <EmptyState
          tone="error"
          headingLevel={3}
          title="The reviews didn&rsquo;t load."
          action={
            <Button variant="secondary" onClick={() => load(options, 1)}>
              Try again
            </Button>
          }
        >
          <p>Check your connection and try again.</p>
        </EmptyState>
      )}

      {status !== 'loading' && status !== 'error' && list.items.length === 0 && (
        <EmptyState
          headingLevel={3}
          seed={31}
          title={filtered ? 'No reviews from that platform yet.' : 'No reviews yet.'}
        >
          <p>
            {filtered
              ? 'Try All platforms, or be the first to review it on this one.'
              : 'Played it? Your rating will be the first on the map.'}
          </p>
        </EmptyState>
      )}

      {status !== 'loading' && status !== 'error' && list.items.length > 0 && (
        <ul className={styles.list}>
          {list.items.map((review) => (
            <li key={review.id}>
              <ReviewCard review={review} showPlatformMatch={options.sort === 'my_platforms'} />
            </li>
          ))}
        </ul>
      )}

      {status === 'errorMore' && (
        <p className={styles.note} role="alert">
          The next reviews didn&rsquo;t load. Try again.
        </p>
      )}

      {hasMore && status !== 'loading' && status !== 'error' && (
        <Button
          variant="secondary"
          onClick={() => load(options, list.page + 1)}
          busy={status === 'loadingMore'}
          busyLabel="Loading"
          className={styles.more}
        >
          Show more reviews
        </Button>
      )}
    </div>
  );
}
