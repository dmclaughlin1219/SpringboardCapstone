import Head from 'next/head';
import Link from 'next/link';
import Button from '@/components/Button/Button';
import ContourField from '@/components/ContourField/ContourField';
import EmptyState from '@/components/EmptyState/EmptyState';
import GameCard from '@/components/GameCard/GameCard';
import GameCover from '@/components/GameCover/GameCover';
import { SearchIcon } from '@/components/Icons/Icons';
import ReviewExcerpt from '@/components/ReviewExcerpt/ReviewExcerpt';
import { useAuth } from '@/hooks/useAuth';
import { getUserFromReq } from '@/lib/auth/session';
import { formatDate } from '@/lib/dates';
import { pluralize } from '@/lib/gameMeta';
import { toProps } from '@/lib/pageProps';
import { listGames } from '@/lib/queries/games';
import { listLibrary } from '@/lib/queries/library';
import { listRecentReviews } from '@/lib/queries/reviews';
import styles from '@/styles/pages/Home.module.css';

const TOP_RATED_COUNT = 9;
const RECENT_REVIEW_COUNT = 6;
const CONTINUE_PLAYING_COUNT = 8;

export async function getServerSideProps({ req }) {
  const user = await getUserFromReq(req);
  const [topRated, recentReviews, playing] = await Promise.all([
    listGames({ sort: 'rating', page: 1, limit: TOP_RATED_COUNT }),
    listRecentReviews({ limit: RECENT_REVIEW_COUNT }),
    user ? listLibrary(user.id, { list: 'playing', page: 1, limit: CONTINUE_PLAYING_COUNT }) : null,
  ]);

  return {
    props: toProps({
      sessionUser: user,
      gameCount: topRated.total,
      topRated: topRated.items,
      recentReviews,
      continuePlaying: playing ? playing.items : null,
    }),
  };
}

function Hero({ gameCount, loggedIn }) {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <ContourField seed={1987} peaks={8} width={1600} className={styles.heroContours} />
      <div className={styles.heroCorner}>
        <ContourField seed={23} peaks={2} width={640} />
      </div>
      <div className={styles.heroInner}>
        <h1 id="hero-title" className={styles.heroTitle}>
          Chart the games you&rsquo;ve played.
        </h1>
        <p className={styles.heroCaption}>
          {pluralize(gameCount, 'game')} in the atlas / rated 1 to 5 by the people who played them
        </p>
        <form action="/games" method="get" role="search" className={styles.heroSearch}>
          <label htmlFor="hero-search" className={styles.heroSearchLabel}>
            Find a game
          </label>
          <div className={styles.heroSearchRow}>
            <SearchIcon size={20} className={styles.heroSearchIcon} />
            <input
              id="hero-search"
              type="search"
              name="q"
              placeholder="Hades, Portal..."
              autoComplete="off"
              className={styles.heroSearchInput}
            />
            <Button type="submit">Search</Button>
          </div>
        </form>
        {!loggedIn && (
          <p className={styles.heroInvite}>
            Keep a Played, Playing, and Want to Play list of your own.{' '}
            <Link href="/register">Create an account</Link> or <Link href="/login">log in</Link>.
          </p>
        )}
      </div>
    </section>
  );
}

function ContinuePlaying({ entries }) {
  return (
    <section className={styles.section} aria-labelledby="continue-title">
      <div className={styles.sectionHead}>
        <h2 id="continue-title" className={styles.sectionTitle}>
          Continue playing
        </h2>
        <p className={styles.sectionCaption}>From your Playing list / most recently moved first</p>
      </div>
      {entries.length === 0 ? (
        <p className={styles.inlineEmpty}>
          Nothing on your Playing list. Mark a game as Playing and it&rsquo;ll wait for you here.{' '}
          <Link href="/games">Browse games</Link>
        </p>
      ) : (
        <ul className={styles.strip}>
          {entries.map((entry) => (
            <li key={entry.gameId} className={styles.stripItem}>
              <Link href={`/games/${entry.game.slug}`} className={styles.stripLink}>
                <GameCover
                  game={entry.game}
                  sizes="(min-width: 1760px) 270px, (min-width: 960px) 15vw, (min-width: 640px) 21vw, 40vw"
                  alt=""
                />
                <span className={styles.stripTitle}>{entry.game.title}</span>
              </Link>{' '}
              <span className={styles.stripMeta}>
                Since <time dateTime={entry.updatedAt}>{formatDate(entry.updatedAt)}</time>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// The highest-rated games as a ranked plate: the leader large, the rest in a grid.
// The rank is real information (it's a sequence), so it's shown as a number.
function TopRated({ games, gameCount }) {
  const [leader, ...rest] = games;
  return (
    <section className={styles.section} aria-labelledby="top-title">
      <div className={styles.sectionHead}>
        <h2 id="top-title" className={styles.sectionTitle}>
          Highest rated
        </h2>
        <p className={styles.sectionCaption}>
          By average member rating / ties go to the game with more ratings
        </p>
      </div>
      {games.length === 0 ? (
        <EmptyState title="The atlas has no games yet." headingLevel={3}>
          <p>Games appear here once the catalog has been imported.</p>
        </EmptyState>
      ) : (
        <ol className={styles.ranking}>
          <li className={`${styles.rankItem} ${styles.leader}`} style={{ '--i': 0 }}>
            <span className={styles.rank}>No. 1</span>
            <GameCard
              game={leader}
              sizes="(min-width: 1760px) 460px, (min-width: 960px) 26vw, 55vw"
              eager
              feature
            />
          </li>
          {rest.map((game, index) => (
            <li key={game.id} className={styles.rankItem} style={{ '--i': index + 1 }}>
              <span className={styles.rank}>No. {index + 2}</span>
              <GameCard
                game={game}
                sizes="(min-width: 1760px) 270px, (min-width: 960px) 16vw, (min-width: 640px) 22vw, 44vw"
              />
            </li>
          ))}
        </ol>
      )}
      {games.length > 0 && (
        <p className={styles.more}>
          <Link href="/games">Browse all {pluralize(gameCount, 'game')}</Link>
        </p>
      )}
    </section>
  );
}

function RecentReviews({ reviews }) {
  return (
    <section className={styles.section} aria-labelledby="recent-title">
      <div className={styles.sectionHead}>
        <h2 id="recent-title" className={styles.sectionTitle}>
          Recently reviewed
        </h2>
        <p className={styles.sectionCaption}>The newest written reviews from members</p>
      </div>
      {reviews.length === 0 ? (
        <EmptyState title="No reviews written yet." headingLevel={3} seed={23}>
          <p>Find a game you&rsquo;ve played and be the first to say what you thought of it.</p>
        </EmptyState>
      ) : (
        <div className={styles.reviews}>
          {reviews.map((review) => (
            <ReviewExcerpt key={review.id} review={review} />
          ))}
        </div>
      )}
    </section>
  );
}

export default function HomePage({ gameCount, topRated, recentReviews, continuePlaying }) {
  const { user } = useAuth();
  return (
    <>
      <Head>
        <title>Gaming Atlas: rate, review, and track the games you play</title>
        <meta
          name="description"
          content="Rate games from 1 to 5, write reviews, and keep Played, Playing, and Want to Play lists. Reviews can be sorted so players on your platforms come first."
        />
      </Head>
      <Hero gameCount={gameCount} loggedIn={Boolean(user)} />
      <div className={styles.sections}>
        {continuePlaying && <ContinuePlaying entries={continuePlaying} />}
        <TopRated games={topRated} gameCount={gameCount} />
        <RecentReviews reviews={recentReviews} />
      </div>
    </>
  );
}
