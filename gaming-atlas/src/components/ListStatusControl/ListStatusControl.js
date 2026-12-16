import Link from 'next/link';
import { useRouter } from 'next/router';
import { FlagIcon, NeedleIcon, PinIcon } from '@/components/Icons/Icons';
import { useAuth } from '@/hooks/useAuth';
import { useLibrary } from '@/hooks/useLibrary';
import { useToast } from '@/hooks/useToast';
import { LIST_STATUSES, listLabel } from '@/lib/listStatus';
import styles from './ListStatusControl.module.css';

const ICONS = { played: FlagIcon, playing: NeedleIcon, want_to_play: PinIcon };

// Puts a game on one of the viewer's three lists, moves it, or takes it out of the
// library. Each list is a toggle button (aria-pressed), so screen readers hear which one
// is on. The change shows at once and is undone if the API refuses it (LibraryContext).
//
//   game:           { id, title }
//   fallbackStatus: the status the page loaded with, shown until the library has loaded
//   compact:        smaller buttons, for rows in a list
//   onChange:       called with the new status (or null) as soon as it's chosen
export default function ListStatusControl({
  game,
  fallbackStatus = null,
  compact = false,
  onChange,
  className = '',
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { statusOf, setStatus, removeGame, isPending } = useLibrary();
  const { showToast } = useToast();

  if (!user) {
    return (
      <p className={`${styles.loggedOut} ${className}`}>
        <Link href={`/login?next=${encodeURIComponent(router.asPath)}`}>Log in</Link> to add this
        game to your Played, Playing, or Want to Play list.
      </p>
    );
  }

  const status = statusOf(game.id, fallbackStatus);
  const busy = isPending(game.id);

  async function choose(list) {
    if (list === status) return;
    onChange?.(list);
    const saved = await setStatus(game.id, list);
    if (saved) {
      showToast(
        status
          ? `Moved ${game.title} to ${listLabel(list)}.`
          : `Added ${game.title} to ${listLabel(list)}.`,
      );
    }
  }

  async function remove() {
    onChange?.(null);
    const saved = await removeGame(game.id);
    if (saved) showToast(`Removed ${game.title} from your library.`);
  }

  return (
    <div className={`${styles.control} ${compact ? styles.compact : ''} ${className}`}>
      <div role="group" aria-label={`List for ${game.title}`} className={styles.options}>
        {LIST_STATUSES.map(({ value, label }) => {
          const Icon = ICONS[value];
          const pressed = status === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={pressed}
              disabled={busy}
              onClick={() => choose(value)}
              className={`${styles.option} ${styles[value]}`}
            >
              <Icon size={compact ? 14 : 16} className={styles.icon} />
              {label}
            </button>
          );
        })}
      </div>
      {status && (
        <button type="button" disabled={busy} onClick={remove} className={styles.remove}>
          Remove <span className="visually-hidden">{game.title}</span> from library
        </button>
      )}
    </div>
  );
}
