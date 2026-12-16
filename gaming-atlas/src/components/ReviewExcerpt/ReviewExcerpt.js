import Link from 'next/link';
import GameCover from '@/components/GameCover/GameCover';
import { RatingDisplay } from '@/components/StarRating/StarRating';
import { formatDate } from '@/lib/dates';
import styles from './ReviewExcerpt.module.css';

// A review quoted out of context (home page, profiles): which game, the rating, the
// opening of the text, and who wrote it. The full review lives on the game's page, so the
// text is cut to a few lines here. On a profile the author is the page itself, so
// showAuthor={false} leaves the name out.
export default function ReviewExcerpt({ review, showAuthor = true, headingLevel = 3 }) {
  const { game, user } = review;
  const Heading = `h${headingLevel}`;
  return (
    <article className={styles.excerpt}>
      <Link
        href={`/games/${game.slug}`}
        className={styles.coverLink}
        tabIndex={-1}
        aria-hidden="true"
      >
        <GameCover game={game} sizes="72px" alt="" />
      </Link>
      <div className={styles.body}>
        <Heading className={styles.game}>
          <Link href={`/games/${game.slug}`}>{game.title}</Link>
        </Heading>
        <RatingDisplay value={review.rating} size="sm" className={styles.rating} />
        {review.body ? (
          <blockquote className={styles.quote}>
            <p>{review.body}</p>
          </blockquote>
        ) : (
          <p className={styles.noText}>Rated without a written review.</p>
        )}
        <p className={styles.byline}>
          {showAuthor && (
            <>
              <Link href={`/u/${user.username}`}>{user.username}</Link>{' '}
            </>
          )}
          <span className={styles.meta}>
            {review.platform ? `${review.platform.name} / ` : ''}
            <time dateTime={review.createdAt}>{formatDate(review.createdAt)}</time>
          </span>
        </p>
      </div>
    </article>
  );
}
