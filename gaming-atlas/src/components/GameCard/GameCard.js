import Link from 'next/link';
import GameCover from '@/components/GameCover/GameCover';
import { RatingDisplay } from '@/components/StarRating/StarRating';
import StatusChip from '@/components/StatusChip/StatusChip';
import { formatAverage, gameMetaLine, pluralize } from '@/lib/gameMeta';
import styles from './GameCard.module.css';

// A game in a grid: cover, title, one line of metadata, and the community rating.
// The title link is stretched over the whole card, so the card is one click target but
// a screen reader hears just the title (the cover's alt is empty for that reason).
//
//   status: the viewer's list for this game, shown as a chip on the cover
//   sizes:  passed to the cover; describes how wide the card renders
//   eager:  load the cover right away (cards visible when the page opens)
//   feature: the larger version for a card given extra room (a larger title, and the
//            metadata line wraps instead of being cut off)
//   headingLevel: the card title's heading level, to fit the page's outline
export default function GameCard({
  game,
  status = null,
  sizes = '(min-width: 1200px) 180px, (min-width: 700px) 22vw, 44vw',
  eager = false,
  feature = false,
  headingLevel = 3,
  className = '',
}) {
  const Heading = `h${headingLevel}`;
  const average = formatAverage(game.avgUserRating);

  return (
    <article className={`${styles.card} ${feature ? styles.feature : ''} ${className}`}>
      <div className={styles.coverWrap}>
        <GameCover game={game} sizes={sizes} eager={eager} alt="" />
        {status && <StatusChip status={status} className={styles.status} />}
      </div>
      <Heading className={styles.title}>
        <Link href={`/games/${game.slug}`} className={styles.link}>
          {game.title}
        </Link>
      </Heading>
      <p className={styles.meta}>{gameMetaLine(game)}</p>
      {game.reviewCount > 0 ? (
        <p className={styles.rating}>
          <RatingDisplay value={Number(game.avgUserRating)} size="sm" label="Average rating" />
          <span className={styles.average} aria-hidden="true">
            {average}
          </span>
          <span className={styles.count}>{pluralize(game.reviewCount, 'rating')}</span>
        </p>
      ) : (
        <p className={`${styles.rating} ${styles.unrated}`}>No ratings yet</p>
      )}
    </article>
  );
}
