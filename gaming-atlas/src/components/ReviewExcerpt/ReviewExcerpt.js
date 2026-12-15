import Link from 'next/link';
import GameCover from '@/components/GameCover/GameCover';
import { RatingDisplay } from '@/components/StarRating/StarRating';
import { formatDate } from '@/lib/dates';
import styles from './ReviewExcerpt.module.css';

// A review quoted out of context (home page): which game, the rating, the opening of the
// text, and who wrote it. The full review lives on the game's page, so the text is cut
// to a few lines here.
export default function ReviewExcerpt({ review }) {
  const { game, user } = review;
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
        <h3 className={styles.game}>
          <Link href={`/games/${game.slug}`}>{game.title}</Link>
        </h3>
        <RatingDisplay value={review.rating} size="sm" className={styles.rating} />
        <blockquote className={styles.quote}>
          <p>{review.body}</p>
        </blockquote>
        <p className={styles.byline}>
          <Link href={`/u/${user.username}`}>{user.username}</Link>
          <span className={styles.meta}>
            {review.platform ? `${review.platform.name} / ` : ''}
            <time dateTime={review.createdAt}>{formatDate(review.createdAt)}</time>
          </span>
        </p>
      </div>
    </article>
  );
}
