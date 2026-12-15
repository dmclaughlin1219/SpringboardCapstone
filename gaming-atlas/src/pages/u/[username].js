import Head from 'next/head';
import { useState } from 'react';
import Avatar from '@/components/Avatar/Avatar';
import Button from '@/components/Button/Button';
import ContourField from '@/components/ContourField/ContourField';
import EmptyState from '@/components/EmptyState/EmptyState';
import { FlagIcon, NeedleIcon, PinIcon } from '@/components/Icons/Icons';
import ProfileShelf from '@/components/ProfileShelf/ProfileShelf';
import ReviewExcerpt from '@/components/ReviewExcerpt/ReviewExcerpt';
import { RatingDisplay } from '@/components/StarRating/StarRating';
import Tag from '@/components/Tag/Tag';
import { useAuth } from '@/hooks/useAuth';
import { apiRequest } from '@/lib/apiClient';
import { getUserFromReq } from '@/lib/auth/session';
import { formatMonthYear } from '@/lib/dates';
import { formatAverage, pluralize } from '@/lib/gameMeta';
import { LIST_STATUSES } from '@/lib/listStatus';
import { toProps } from '@/lib/pageProps';
import { listLibrary } from '@/lib/queries/library';
import { listReviewsByUser } from '@/lib/queries/reviews';
import { getPublicProfile } from '@/lib/queries/users';
import { usernameSchema } from '@/lib/validators/auth';
import styles from '@/styles/pages/Profile.module.css';

const SHELF_SIZE = 8;
const REVIEWS_PAGE_SIZE = 5;

export async function getServerSideProps({ req, params }) {
  const username = usernameSchema.safeParse(params.username);
  if (!username.success) return { notFound: true };

  const [viewer, profile] = await Promise.all([
    getUserFromReq(req),
    getPublicProfile(username.data),
  ]);
  if (!profile) return { notFound: true };

  const [played, playing, wantToPlay, reviews] = await Promise.all([
    ...LIST_STATUSES.map(({ value }) =>
      listLibrary(profile.id, { list: value, page: 1, limit: SHELF_SIZE }),
    ),
    listReviewsByUser(profile.id, { page: 1, limit: REVIEWS_PAGE_SIZE }),
  ]);

  return {
    props: toProps({
      sessionUser: viewer,
      profile,
      shelves: { played, playing, want_to_play: wantToPlay },
      reviews,
    }),
  };
}

const LIST_ICONS = { played: FlagIcon, playing: NeedleIcon, want_to_play: PinIcon };
const ROLE_LABELS = { editor: 'Editor', admin: 'Admin' };

function Stats({ profile }) {
  const average = formatAverage(profile.avgRatingGiven);
  const counts = {
    played: profile.listCounts.played,
    playing: profile.listCounts.playing,
    want_to_play: profile.listCounts.wantToPlay,
  };
  return (
    <dl className={styles.stats}>
      {LIST_STATUSES.map(({ value, label }) => {
        const Icon = LIST_ICONS[value];
        return (
          <div key={value} className={`${styles.stat} ${styles[value]}`}>
            <dt>
              <Icon size={14} className={styles.statIcon} />
              {label}
            </dt>
            <dd>{counts[value].toLocaleString('en-US')}</dd>
          </div>
        );
      })}
      <div className={styles.stat}>
        <dt>Reviews</dt>
        <dd>{profile.reviewCount.toLocaleString('en-US')}</dd>
      </div>
      <div className={styles.stat}>
        <dt>Average rating given</dt>
        <dd className={styles.averageGiven}>
          {average ? (
            <>
              <span aria-hidden="true">{average}</span>
              <RatingDisplay value={profile.avgRatingGiven} size="sm" label="Average" />
            </>
          ) : (
            <span className={styles.none}>None yet</span>
          )}
        </dd>
      </div>
    </dl>
  );
}

function ProfileReviews({ username, initial }) {
  const [items, setItems] = useState(initial.items);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('idle');

  async function showMore() {
    setStatus('loading');
    try {
      const params = new URLSearchParams({
        page: String(page + 1),
        limit: String(REVIEWS_PAGE_SIZE),
      });
      const data = await apiRequest(`/api/users/${encodeURIComponent(username)}/reviews?${params}`);
      setItems((current) => [...current, ...data.items]);
      setPage(page + 1);
      setStatus('idle');
    } catch {
      setStatus('error');
    }
  }

  return (
    <>
      <div className={styles.reviewList}>
        {items.map((review) => (
          <ReviewExcerpt key={review.id} review={review} showAuthor={false} />
        ))}
      </div>
      {status === 'error' && (
        <p className={styles.error} role="alert">
          The next reviews didn&rsquo;t load. Try again.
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
          Show more reviews
        </Button>
      )}
    </>
  );
}

export default function ProfilePage({ profile, shelves, reviews }) {
  const { user } = useAuth();
  const isOwn = user?.id === profile.id;
  const name = isOwn ? 'You' : profile.username;

  const emptyText = {
    played: isOwn
      ? 'Nothing on your Played list yet.'
      : `${profile.username} hasn’t marked anything as Played.`,
    playing: isOwn
      ? 'Nothing on your Playing list right now.'
      : `${profile.username} isn’t playing anything right now.`,
    want_to_play: isOwn
      ? 'Nothing on your Want to Play list yet.'
      : `${profile.username} hasn’t saved anything for later.`,
  };

  return (
    <>
      <Head>
        <title>{`${profile.username} | Gaming Atlas`}</title>
        <meta
          name="description"
          content={`${profile.username}'s games on Gaming Atlas: ${pluralize(profile.listCounts.total, 'game')} charted, ${pluralize(profile.reviewCount, 'review')}.`}
        />
      </Head>

      <section className={styles.hero} aria-labelledby="profile-name">
        <ContourField seed={profile.id * 97} peaks={5} width={1600} className={styles.contours} />
        <div className={styles.heroInner}>
          <div className={styles.identity}>
            <Avatar user={profile} size={88} className={styles.avatar} />
            <div className={styles.nameBlock}>
              <h1 id="profile-name" className={styles.name}>
                {profile.username}
              </h1>
              <p className={styles.since}>
                Member since{' '}
                <time dateTime={profile.memberSince}>{formatMonthYear(profile.memberSince)}</time>
                {' / '}
                {pluralize(profile.listCounts.total, 'game')} charted
              </p>
              {ROLE_LABELS[profile.role] && <Tag>{ROLE_LABELS[profile.role]}</Tag>}
            </div>
          </div>
          {profile.bio ? (
            <p className={styles.bio}>{profile.bio}</p>
          ) : (
            isOwn && <p className={styles.noBio}>You haven&rsquo;t written a bio yet.</p>
          )}
          {isOwn && (
            <Button href="/settings" variant="secondary" size="sm" className={styles.edit}>
              Edit profile
            </Button>
          )}
          <Stats profile={profile} />
        </div>
      </section>

      {/* Keyed by member: going from one profile to another starts the lists over. */}
      <div className={styles.sections} key={profile.id}>
        {LIST_STATUSES.map(({ value, label }) => {
          const Icon = LIST_ICONS[value];
          return (
            <section
              key={value}
              className={`${styles.section} ${styles[value]}`}
              aria-labelledby={`shelf-${value}`}
            >
              <h2 id={`shelf-${value}`} className={styles.sectionTitle}>
                <Icon size={20} className={styles.sectionIcon} />
                {label}{' '}
                <span className={styles.sectionCount}>
                  {shelves[value].total}{' '}
                  <span className="visually-hidden">
                    {shelves[value].total === 1 ? 'game' : 'games'}
                  </span>
                </span>
              </h2>
              <ProfileShelf
                username={profile.username}
                list={value}
                initial={shelves[value]}
                pageSize={SHELF_SIZE}
                emptyText={emptyText[value]}
              />
            </section>
          );
        })}

        <section className={styles.section} aria-labelledby="profile-reviews">
          <h2 id="profile-reviews" className={styles.sectionTitle}>
            Reviews{' '}
            <span className={styles.sectionCount}>
              {reviews.total} <span className="visually-hidden">written</span>
            </span>
          </h2>
          {reviews.total === 0 ? (
            <EmptyState
              headingLevel={3}
              seed={profile.id}
              title={`${name} ${isOwn ? 'haven’t' : 'hasn’t'} reviewed anything yet.`}
            >
              {isOwn && <p>Rate a game from its page and your review shows up here.</p>}
            </EmptyState>
          ) : (
            <ProfileReviews username={profile.username} initial={reviews} />
          )}
        </section>
      </div>
    </>
  );
}
