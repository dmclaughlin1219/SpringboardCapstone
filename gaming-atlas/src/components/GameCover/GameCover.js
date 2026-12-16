import Image from 'next/image';
import ContourField from '@/components/ContourField/ContourField';
import { igdbImageUrl } from '@/lib/igdbImages';
import styles from './GameCover.module.css';

// A game's cover in a fixed 3:4 frame with a thin paper edge, like a print mounted on a
// map sheet. IGDB's 2x cover (528x748) is the source; next/image resizes it to what the
// `sizes` hint says the layout needs. Games without a cover get a drawn placeholder with
// the title, so a grid never shows a broken image.
//
//   sizes:   the rendered width, e.g. "(min-width: 900px) 200px, 40vw"
//   eager:   skip lazy loading, for a cover that's on screen as the page opens
//   preload: also start the download before the page finishes parsing (the page's main image)
//   alt:     defaults to "Cover of <title>"; pass "" when the title is right beside it
export default function GameCover({
  game,
  sizes = '200px',
  eager = false,
  preload = false,
  alt,
  className = '',
}) {
  const src = igdbImageUrl(game.coverImageId, 'cover_big_2x');
  const decorative = alt === '';

  return (
    <div className={`${styles.frame} ${className}`}>
      <div className={styles.inner}>
        {src ? (
          <Image
            src={src}
            alt={alt ?? `Cover of ${game.title}`}
            fill
            sizes={sizes}
            loading={eager || preload ? 'eager' : 'lazy'}
            preload={preload}
            className={styles.image}
          />
        ) : (
          <div
            className={styles.placeholder}
            role={decorative ? undefined : 'img'}
            aria-label={decorative ? undefined : `No cover available for ${game.title}`}
          >
            <ContourField seed={game.id ?? 7} peaks={2} />
            <span className={styles.placeholderTitle} aria-hidden="true">
              {game.title}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
