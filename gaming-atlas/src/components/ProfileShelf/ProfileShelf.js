import Link from 'next/link';
import { useState } from 'react';
import Button from '@/components/Button/Button';
import GameCover from '@/components/GameCover/GameCover';
import { RatingDisplay } from '@/components/StarRating/StarRating';
import { apiRequest } from '@/lib/apiClient';
import styles from './ProfileShelf.module.css';

// One of a member's lists on their profile: a row of covers with their rating under each.
// The first few arrive with the page; "Show more" fetches the next page from the API.
//
//   initial: { items, total } for this list
//   pageSize: how many the page loaded (and how many each "Show more" adds)
export default function ProfileShelf({ username, list, initial, pageSize, emptyText }) {
  const [items, setItems] = useState(initial.items);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('idle');
  const [lastInitial, setLastInitial] = useState(initial);

  if (initial !== lastInitial) {
    setLastInitial(initial);
    setItems(initial.items);
    setPage(1);
    setStatus('idle');
  }

  async function showMore() {
    setStatus('loading');
    const params = new URLSearchParams({
      list,
      page: String(page + 1),
      limit: String(pageSize),
    });
    try {
      const data = await apiRequest(`/api/users/${encodeURIComponent(username)}/library?${params}`);
      setItems((current) => [...current, ...data.items]);
      setPage(page + 1);
      setStatus('idle');
    } catch {
      setStatus('error');
    }
  }

  if (initial.total === 0) return <p className={styles.empty}>{emptyText}</p>;

  return (
    <div className={styles.shelf}>
      <ul className={styles.items}>
        {items.map((entry) => (
          <li key={entry.gameId} className={styles.item}>
            <Link href={`/games/${entry.game.slug}`} className={styles.link}>
              <GameCover
                game={entry.game}
                alt=""
                sizes="(min-width: 1200px) 150px, (min-width: 640px) 18vw, 30vw"
              />
              <span className={styles.title}>{entry.game.title}</span>
            </Link>
            {entry.rating && (
              <RatingDisplay
                value={entry.rating}
                size="sm"
                label={`${username} rated it`}
                className={styles.rating}
              />
            )}
          </li>
        ))}
      </ul>
      {status === 'error' && (
        <p className={styles.error} role="alert">
          The next games didn&rsquo;t load. Try again.
        </p>
      )}
      {items.length < initial.total && (
        <Button
          variant="secondary"
          size="sm"
          onClick={showMore}
          busy={status === 'loading'}
          busyLabel="Loading"
          className={styles.more}
        >
          Show more ({initial.total - items.length} left)
        </Button>
      )}
    </div>
  );
}
