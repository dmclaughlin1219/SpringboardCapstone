import Head from 'next/head';
import Link from 'next/link';
import { useRef } from 'react';
import Button from '@/components/Button/Button';
import EmptyState from '@/components/EmptyState/EmptyState';
import GameCover from '@/components/GameCover/GameCover';
import { FlagIcon, NeedleIcon, PinIcon } from '@/components/Icons/Icons';
import ListStatusControl from '@/components/ListStatusControl/ListStatusControl';
import { RatingDisplay } from '@/components/StarRating/StarRating';
import { useLibrary } from '@/hooks/useLibrary';
import { requirePageUser } from '@/lib/auth/pageAuth';
import { formatDate } from '@/lib/dates';
import { pluralize } from '@/lib/gameMeta';
import { LIST_STATUSES } from '@/lib/listStatus';
import { toProps } from '@/lib/pageProps';
import { listLibrary } from '@/lib/queries/library';
import styles from '@/styles/pages/Library.module.css';

export async function getServerSideProps(context) {
  const { user, redirect } = await requirePageUser(context);
  if (redirect) return { redirect };
  const { items } = await listLibrary(user.id);
  // Named libraryEntries so _app also hands them to the library context.
  return { props: toProps({ sessionUser: user, libraryEntries: items }) };
}

const LISTS = {
  played: {
    Icon: FlagIcon,
    empty: 'Nothing finished yet. Mark a game as Played once you’ve seen it through.',
  },
  playing: {
    Icon: NeedleIcon,
    empty: 'Nothing in progress. Start something and mark it as Playing.',
  },
  want_to_play: {
    Icon: PinIcon,
    empty: 'No games waiting. Mark one as Want to Play to keep it for later.',
  },
};

function EntryRow({ entry, onMove }) {
  return (
    <li className={styles.entry}>
      <Link
        href={`/games/${entry.game.slug}`}
        className={styles.entryCover}
        tabIndex={-1}
        aria-hidden="true"
      >
        <GameCover game={entry.game} sizes="64px" alt="" />
      </Link>
      <div className={styles.entryBody}>
        <h3 className={styles.entryTitle}>
          <Link href={`/games/${entry.game.slug}`}>{entry.game.title}</Link>
        </h3>
        <p className={styles.entryMeta}>
          Added <time dateTime={entry.addedAt}>{formatDate(entry.addedAt)}</time>
        </p>
        {entry.rating ? (
          <RatingDisplay value={entry.rating} size="sm" label="You rated it" />
        ) : (
          <Link href={`/games/${entry.game.slug}#your-review`} className={styles.rateLink}>
            Rate it <span className="visually-hidden">({entry.game.title})</span>
          </Link>
        )}
        <ListStatusControl
          game={entry.game}
          fallbackStatus={entry.status}
          compact
          onChange={onMove}
          className={styles.entryControl}
        />
      </div>
    </li>
  );
}

export default function LibraryPage({ libraryEntries }) {
  const { statusOf } = useLibrary();
  const headings = useRef({});

  // Each entry is shown under the list the library context says it's on now, so a move
  // or removal shows immediately (and is undone if the API refuses it).
  const groups = Object.fromEntries(LIST_STATUSES.map(({ value }) => [value, []]));
  for (const entry of libraryEntries) {
    const status = statusOf(entry.gameId, entry.status);
    if (status) groups[status].push(entry);
  }
  const total = LIST_STATUSES.reduce((sum, { value }) => sum + groups[value].length, 0);

  // The row being changed moves to another list (or disappears), so focus goes to the
  // heading of where it went; the toast says what happened.
  function focusList(status, fallback) {
    const heading = headings.current[status ?? fallback];
    requestAnimationFrame(() => heading?.focus());
  }

  return (
    <>
      <Head>
        <title>Your library | Gaming Atlas</title>
      </Head>
      <div className={styles.page}>
        <header className={styles.header}>
          <h1 className={styles.title}>Your library</h1>
          <p className={styles.caption}>
            {pluralize(total, 'game')}
            {LIST_STATUSES.map(
              ({ value, label }) => ` / ${groups[value].length} ${label.toLowerCase()}`,
            )}
          </p>
        </header>

        {total === 0 ? (
          <EmptyState
            title="Nothing charted here yet."
            action={<Button href="/games">Browse games</Button>}
            seed={41}
          >
            <p>
              Add a game to Played, Playing, or Want to Play and it&rsquo;ll show up on your map.
            </p>
          </EmptyState>
        ) : (
          <div className={styles.lists}>
            {LIST_STATUSES.map(({ value, label }) => {
              const { Icon, empty } = LISTS[value];
              const entries = groups[value];
              return (
                <section
                  key={value}
                  className={`${styles.list} ${styles[value]}`}
                  aria-labelledby={`list-${value}`}
                >
                  <h2
                    id={`list-${value}`}
                    className={styles.listTitle}
                    tabIndex={-1}
                    ref={(node) => {
                      headings.current[value] = node;
                    }}
                  >
                    <Icon size={20} className={styles.listIcon} />
                    {label}{' '}
                    <span className={styles.listCount}>
                      {entries.length}{' '}
                      <span className="visually-hidden">
                        {entries.length === 1 ? 'game' : 'games'}
                      </span>
                    </span>
                  </h2>
                  {entries.length === 0 ? (
                    <p className={styles.listEmpty}>{empty}</p>
                  ) : (
                    <ul className={styles.entries}>
                      {entries.map((entry) => (
                        <EntryRow
                          key={entry.gameId}
                          entry={entry}
                          onMove={(next) => focusList(next, value)}
                        />
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
