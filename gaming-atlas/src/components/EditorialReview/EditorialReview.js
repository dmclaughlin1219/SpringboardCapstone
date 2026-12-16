import Link from 'next/link';
import { useState } from 'react';
import Avatar from '@/components/Avatar/Avatar';
import Button from '@/components/Button/Button';
import EditorialForm from '@/components/EditorialForm/EditorialForm';
import { AtlasMark } from '@/components/Icons/Icons';
import { RatingDisplay } from '@/components/StarRating/StarRating';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { ApiRequestError, apiRequest } from '@/lib/apiClient';
import { formatDate } from '@/lib/dates';
import { EDITORIAL_TITLE, canDeleteEditorial, canWriteEditorial } from '@/lib/roles';
import styles from './EditorialReview.module.css';

// The Wayfinder's Log: the site's own review and score for a game, signed by the
// Wayfinder (editor) who wrote it. Wayfinders can write or rewrite it here; admins can
// also remove it. Renders nothing when there's no log and the viewer can't write one.
//
//   game:      { slug, title }
//   editorial: the log from getGameBySlug, or null
//   onSaved:   called after a save or removal, so the page can reload
export default function EditorialReview({ game, editorial, onSaved }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(null);

  const canWrite = canWriteEditorial(user);
  if (!editorial && !canWrite) return null;

  async function saved() {
    await onSaved();
    setEditing(false);
  }

  async function handleDelete() {
    setDeleting(true);
    setError(null);
    try {
      await apiRequest(`/api/games/${game.slug}/editorial`, { method: 'DELETE' });
      showToast(`${EDITORIAL_TITLE} removed.`);
      await onSaved();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Something went wrong.');
    }
    setDeleting(false);
    setConfirmingDelete(false);
  }

  if (editing) {
    return (
      <EditorialForm
        game={game}
        editorial={editorial}
        onSaved={saved}
        onCancel={() => setEditing(false)}
      />
    );
  }

  if (!editorial) {
    return (
      <div className={styles.blank}>
        <p>No Wayfinder has charted {game.title} yet. As a Wayfinder, you can write the log.</p>
        <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
          Write the log
        </Button>
      </div>
    );
  }

  const updated = editorial.updatedAt !== editorial.publishedAt;

  return (
    <div className={styles.entry}>
      <div className={styles.score}>
        <AtlasMark size={28} className={styles.mark} />
        <span className={styles.scoreNumber} aria-hidden="true">
          {editorial.score.toFixed(1)}
        </span>
        <RatingDisplay value={editorial.score} size="md" label="Wayfinder score" />
      </div>

      <div className={styles.text}>
        {editorial.headline && <p className={styles.headline}>{editorial.headline}</p>}
        <p className={styles.body}>{editorial.body}</p>
        <p className={styles.byline}>
          {editorial.author && <Avatar user={editorial.author} size={28} />}
          <span>
            Logged by{' '}
            {editorial.author ? (
              <Link href={`/u/${editorial.author.username}`}>{editorial.author.username}</Link>
            ) : (
              'a former Wayfinder'
            )}{' '}
            / <time dateTime={editorial.publishedAt}>{formatDate(editorial.publishedAt)}</time>
            {updated && (
              <>
                {' '}
                / updated{' '}
                <time dateTime={editorial.updatedAt}>{formatDate(editorial.updatedAt)}</time>
              </>
            )}
          </span>
        </p>

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        {canWrite &&
          (confirmingDelete ? (
            <div className={styles.confirm} role="group" aria-label="Confirm removal">
              <p>Remove this log? The game goes back to having no Wayfinder score.</p>
              <div className={styles.actions}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleDelete}
                  busy={deleting}
                  busyLabel="Removing"
                >
                  Remove the log
                </Button>
                <Button variant="quiet" size="sm" onClick={() => setConfirmingDelete(false)}>
                  Keep it
                </Button>
              </div>
            </div>
          ) : (
            <div className={styles.actions}>
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                Edit the log
              </Button>
              {canDeleteEditorial(user) && (
                <Button variant="quiet" size="sm" onClick={() => setConfirmingDelete(true)}>
                  Remove the log
                </Button>
              )}
            </div>
          ))}
      </div>
    </div>
  );
}
