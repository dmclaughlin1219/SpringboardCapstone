import Head from 'next/head';
import { useRouter } from 'next/router';
import CommunityReviews from '@/components/CommunityReviews/CommunityReviews';
import EditorialReview from '@/components/EditorialReview/EditorialReview';
import GameCover from '@/components/GameCover/GameCover';
import ListStatusControl from '@/components/ListStatusControl/ListStatusControl';
import RatingHistogram from '@/components/RatingHistogram/RatingHistogram';
import ReviewForm from '@/components/ReviewForm/ReviewForm';
import { RatingDisplay } from '@/components/StarRating/StarRating';
import Tag from '@/components/Tag/Tag';
import { useAuth } from '@/hooks/useAuth';
import { getUserFromReq } from '@/lib/auth/session';
import { browseHref } from '@/lib/browseQuery';
import { formatDate } from '@/lib/dates';
import { formatAverage, pluralize, releaseYear } from '@/lib/gameMeta';
import { toProps } from '@/lib/pageProps';
import { getGameBySlug } from '@/lib/queries/games';
import { EDITORIAL_TITLE, canWriteEditorial } from '@/lib/roles';
import { listGameReviews } from '@/lib/queries/reviews';
import { slugSchema } from '@/lib/validators/common';
import styles from '@/styles/pages/GameDetail.module.css';

const REVIEWS_PAGE_SIZE = 10;

export async function getServerSideProps({ req, params }) {
  const slug = slugSchema.safeParse(params.slug);
  if (!slug.success) return { notFound: true };

  const user = await getUserFromReq(req);
  const game = await getGameBySlug(slug.data, user?.id ?? null);
  if (!game) return { notFound: true };

  const reviews = await listGameReviews(game.id, {
    sort: 'newest',
    page: 1,
    limit: REVIEWS_PAGE_SIZE,
  });
  return {
    props: toProps({
      sessionUser: user,
      game,
      reviews: { ...reviews, page: 1, limit: REVIEWS_PAGE_SIZE },
    }),
  };
}

// The survey sheet: the game's facts as labeled rows, like the legend on an atlas plate.
function SurveySheet({ game }) {
  return (
    <dl className={styles.sheet}>
      <div className={styles.sheetRow}>
        <dt>Charted</dt>
        <dd>
          {game.releaseDate ? (
            <time dateTime={game.releaseDate}>{formatDate(game.releaseDate)}</time>
          ) : (
            'No release date yet'
          )}
        </dd>
      </div>
      {game.platforms.length > 0 && (
        <div className={styles.sheetRow}>
          <dt>Reachable on</dt>
          <dd>
            <ul className={styles.tags}>
              {game.platforms.map((p) => (
                <li key={p.id}>
                  <Tag href={browseHref({ platform: [p.slug] })}>{p.name}</Tag>
                </li>
              ))}
            </ul>
          </dd>
        </div>
      )}
      {game.genres.length > 0 && (
        <div className={styles.sheetRow}>
          <dt>Terrain</dt>
          <dd>
            <ul className={styles.tags}>
              {game.genres.map((g) => (
                <li key={g.id}>
                  <Tag href={browseHref({ genre: [g.slug] })}>{g.name}</Tag>
                </li>
              ))}
            </ul>
          </dd>
        </div>
      )}
      {game.developer && (
        <div className={styles.sheetRow}>
          <dt>Developer</dt>
          <dd>{game.developer}</dd>
        </div>
      )}
      {game.publisher && (
        <div className={styles.sheetRow}>
          <dt>Publisher</dt>
          <dd>{game.publisher}</dd>
        </div>
      )}
    </dl>
  );
}

function RatingPanel({ game }) {
  const average = formatAverage(game.avgUserRating);
  return (
    <section className={styles.ratingPanel} aria-labelledby="rating-title">
      <h2 id="rating-title" className={styles.panelTitle}>
        Member rating
      </h2>
      {game.reviewCount > 0 ? (
        <>
          <p className={styles.average}>
            <span className={styles.averageNumber} aria-hidden="true">
              {average}
            </span>
            <RatingDisplay value={Number(game.avgUserRating)} size="md" label="Average rating" />
          </p>
          <p className={styles.ratingCount}>From {pluralize(game.reviewCount, 'rating')}</p>
          <RatingHistogram histogram={game.ratingHistogram} total={game.reviewCount} />
        </>
      ) : (
        <p className={styles.unrated}>No ratings yet. Yours would be the first.</p>
      )}
      {game.editorial && (
        <p className={styles.editorialLink}>
          <a href="#wayfinders-log">
            Wayfinder score {game.editorial.score.toFixed(1)}{' '}
            <span className="visually-hidden">out of 5</span>
          </a>
        </p>
      )}
    </section>
  );
}

export default function GamePage({ game, reviews }) {
  const router = useRouter();
  const { user } = useAuth();

  // After the viewer's review changes, reload this page's data (stats, histogram, the
  // first page of reviews) without moving the scroll position.
  const refresh = () => router.replace(router.asPath, undefined, { scroll: false });

  const year = releaseYear(game.releaseDate);
  const description = game.description
    ? game.description.slice(0, 155).replace(/\s+\S*$/, '')
    : `${game.title} on Gaming Atlas: ratings, reviews, and where to play it.`;

  return (
    <>
      <Head>
        <title>{`${game.title}${year ? ` (${year})` : ''} | Gaming Atlas`}</title>
        <meta name="description" content={description} />
      </Head>

      <article className={styles.page}>
        <div className={styles.plate}>
          <div className={styles.cover}>
            <GameCover
              game={game}
              preload
              sizes="(min-width: 1100px) 300px, (min-width: 700px) 34vw, 70vw"
            />
          </div>

          <div className={styles.details}>
            <h1 className={styles.title}>{game.title}</h1>
            <p className={styles.caption}>
              {[year ?? 'Unreleased', game.developer].filter(Boolean).join(' / ')}
            </p>
            <SurveySheet game={game} />
            <section className={styles.listSection} aria-labelledby="list-title">
              <h2 id="list-title" className={styles.panelTitle}>
                Your list
              </h2>
              <ListStatusControl game={game} fallbackStatus={game.myListStatus} />
            </section>
          </div>

          <RatingPanel game={game} />
        </div>

        <div className={styles.body}>
          <div className={styles.main}>
            {(game.editorial || canWriteEditorial(user)) && (
              <section
                id="wayfinders-log"
                className={`${styles.section} ${styles.anchored}`}
                aria-labelledby="editorial-title"
              >
                <h2 id="editorial-title" className={styles.sectionTitle}>
                  {EDITORIAL_TITLE}
                </h2>
                <EditorialReview
                  key={game.editorial?.updatedAt ?? 'none'}
                  game={game}
                  editorial={game.editorial}
                  onSaved={refresh}
                />
              </section>
            )}

            {game.description && (
              <section className={styles.section} aria-labelledby="about-title">
                <h2 id="about-title" className={styles.sectionTitle}>
                  About the game
                </h2>
                <p className={styles.description}>{game.description}</p>
              </section>
            )}

            <section className={styles.section} aria-labelledby="reviews-title">
              <h2 id="reviews-title" className={styles.sectionTitle}>
                Member reviews
              </h2>
              <CommunityReviews
                slug={game.slug}
                platforms={game.platforms}
                initial={reviews}
                loggedIn={Boolean(user)}
              />
            </section>
          </div>

          <aside className={styles.aside}>
            <section
              id="your-review"
              className={styles.yourReview}
              aria-labelledby="your-review-title"
            >
              <h2 id="your-review-title" className={styles.panelTitle}>
                {game.myReview ? 'Your review' : 'Rate and review'}
              </h2>
              <ReviewForm
                key={game.myReview ? `${game.myReview.id}-${game.myReview.updatedAt}` : 'new'}
                game={game}
                myReview={game.myReview}
                onSaved={refresh}
              />
            </section>
          </aside>
        </div>
      </article>
    </>
  );
}
