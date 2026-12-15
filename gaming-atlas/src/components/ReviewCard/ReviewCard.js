import Link from 'next/link';
import { useId, useState } from 'react';
import Avatar from '@/components/Avatar/Avatar';
import { RATING_WORDS, RatingDisplay } from '@/components/StarRating/StarRating';
import { formatDate } from '@/lib/dates';
import styles from './ReviewCard.module.css';

// Reviews longer than this start folded to a few lines, with a button to read the rest.
const FOLD_AFTER_CHARACTERS = 700;

// One community review on a game's page: who wrote it, their rating, the platform they
// played on, and the full text. A review can be a rating with no text.
//
//   showPlatformMatch: mark reviews from the viewer's own platforms (the "Most relevant
//                      to you" sort sends review.onMyPlatform)
export default function ReviewCard({ review, showPlatformMatch = false }) {
  const bodyId = useId();
  const long = review.body !== null && review.body.length > FOLD_AFTER_CHARACTERS;
  const [expanded, setExpanded] = useState(false);
  const edited = review.updatedAt && review.updatedAt !== review.createdAt;

  return (
    <article className={styles.card}>
      <header className={styles.header}>
        <Avatar user={review.user} size={36} />
        <div className={styles.who}>
          <Link href={`/u/${review.user.username}`} className={styles.username}>
            {review.user.username}
          </Link>
          <p className={styles.meta}>
            {review.platform ? `${review.platform.name} / ` : ''}
            <time dateTime={review.createdAt}>{formatDate(review.createdAt)}</time>
            {edited ? ' / edited' : ''}
          </p>
        </div>
        {showPlatformMatch && review.onMyPlatform && (
          <span className={styles.match}>Your platform</span>
        )}
      </header>

      <p className={styles.rating}>
        <RatingDisplay value={review.rating} size="md" />
        <span className={styles.ratingWord} aria-hidden="true">
          {RATING_WORDS[review.rating]}
        </span>
      </p>

      {review.body ? (
        <>
          <div id={bodyId} className={`${styles.body} ${long && !expanded ? styles.folded : ''}`}>
            {review.body}
          </div>
          {long && (
            <button
              type="button"
              className={styles.toggle}
              aria-expanded={expanded}
              aria-controls={bodyId}
              onClick={() => setExpanded((open) => !open)}
            >
              {expanded ? 'Show less' : 'Read the full review'}
            </button>
          )}
        </>
      ) : (
        <p className={styles.noText}>Rated without a written review.</p>
      )}
    </article>
  );
}
