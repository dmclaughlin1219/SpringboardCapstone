import Link from 'next/link';
import { useRouter } from 'next/router';
import { useRef, useState } from 'react';
import Button from '@/components/Button/Button';
import Field from '@/components/Field/Field';
import { RATING_WORDS, RatingDisplay } from '@/components/StarRating/StarRating';
import StarRating from '@/components/StarRating/StarRating';
import { useAuth } from '@/hooks/useAuth';
import { useLibrary } from '@/hooks/useLibrary';
import { useToast } from '@/hooks/useToast';
import { ApiRequestError, apiRequest } from '@/lib/apiClient';
import { formatDate } from '@/lib/dates';
import { zodFieldErrors } from '@/lib/formErrors';
import { MAX_REVIEW_LENGTH, reviewBodySchema } from '@/lib/validators/reviews';
import styles from './ReviewForm.module.css';

function initialValues(review) {
  return {
    rating: review?.rating ?? null,
    body: review?.body ?? '',
    platformId: review?.platform ? String(review.platform.id) : '',
  };
}

// The viewer's own review of a game. With no review yet it's a form; with one it shows
// the review and offers Edit and Delete. Posting a first review may add the game to the
// viewer's Played list (the database does that), so the library is told about it.
//
//   game:     { id, slug, title, platforms }
//   myReview: the viewer's existing review, or null
//   onSaved:  called after a create, edit, or delete, so the page can refresh its stats
export default function ReviewForm({ game, myReview, onSaved }) {
  const router = useRouter();
  const { user } = useAuth();
  const { recordStatus } = useLibrary();
  const { showToast } = useToast();
  const formRef = useRef(null);

  const [editing, setEditing] = useState(!myReview);
  const [values, setValues] = useState(() => initialValues(myReview));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!user) {
    return (
      <p className={styles.loggedOut}>
        <Link href={`/login?next=${encodeURIComponent(router.asPath)}`}>Log in</Link> or{' '}
        <Link href={`/register?next=${encodeURIComponent(router.asPath)}`}>create an account</Link>{' '}
        to rate and review {game.title}.
      </p>
    );
  }

  // The viewer's own platforms come first in the list, since that's usually the answer.
  const myPlatformIds = new Set(user.platforms.map((p) => p.id));
  const mine = game.platforms.filter((p) => myPlatformIds.has(p.id));
  const others = game.platforms.filter((p) => !myPlatformIds.has(p.id));

  function update(name, value) {
    setValues((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: null }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError(null);
    const input = {
      rating: values.rating ?? undefined,
      body: values.body,
      platformId: values.platformId ? Number(values.platformId) : null,
    };
    const result = reviewBodySchema.safeParse(input);
    if (!result.success) {
      const fields = zodFieldErrors(result.error);
      setErrors(fields);
      if (fields.rating) formRef.current?.querySelector('input[type="radio"]')?.focus();
      else if (fields.body) formRef.current?.elements.namedItem('body')?.focus();
      return;
    }

    setSaving(true);
    try {
      if (myReview) {
        await apiRequest(`/api/reviews/${myReview.id}`, { method: 'PUT', body: result.data });
        showToast('Review updated.');
      } else {
        const data = await apiRequest(`/api/games/${game.slug}/reviews`, {
          method: 'POST',
          body: result.data,
        });
        if (data.libraryEntry) recordStatus(game.id, data.libraryEntry.status);
        showToast('Review posted.');
      }
      setEditing(false);
      await onSaved();
    } catch (err) {
      if (err instanceof ApiRequestError && err.fields) setErrors(err.fields);
      else setFormError(err instanceof ApiRequestError ? err.message : 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await apiRequest(`/api/reviews/${myReview.id}`, { method: 'DELETE' });
      showToast('Review deleted.');
      await onSaved();
    } catch (err) {
      setFormError(err instanceof ApiRequestError ? err.message : 'Something went wrong.');
      setDeleting(false);
      setConfirmingDelete(false);
    }
  }

  function cancelEdit() {
    setValues(initialValues(myReview));
    setErrors({});
    setFormError(null);
    setEditing(false);
  }

  if (myReview && !editing) {
    return (
      <div className={styles.saved}>
        <p className={styles.savedRating}>
          <RatingDisplay value={myReview.rating} size="md" label="You rated it" />
          <span aria-hidden="true">{RATING_WORDS[myReview.rating]}</span>
        </p>
        {myReview.body ? (
          <p className={styles.savedBody}>{myReview.body}</p>
        ) : (
          <p className={styles.muted}>No written review, just the rating.</p>
        )}
        <p className={styles.savedMeta}>
          {myReview.platform ? `${myReview.platform.name} / ` : ''}
          <time dateTime={myReview.createdAt}>{formatDate(myReview.createdAt)}</time>
        </p>
        {formError && (
          <p className={styles.formError} role="alert">
            {formError}
          </p>
        )}
        {confirmingDelete ? (
          <div className={styles.confirm} role="group" aria-label="Confirm delete">
            <p>Delete your review? Your rating goes too; the game stays on your list.</p>
            <div className={styles.actions}>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleDelete}
                busy={deleting}
                busyLabel="Deleting"
              >
                Delete review
              </Button>
              <Button variant="quiet" size="sm" onClick={() => setConfirmingDelete(false)}>
                Keep it
              </Button>
            </div>
          </div>
        ) : (
          <div className={styles.actions}>
            <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
              Edit review
            </Button>
            <Button variant="quiet" size="sm" onClick={() => setConfirmingDelete(true)}>
              Delete review
            </Button>
          </div>
        )}
      </div>
    );
  }

  const length = [...values.body.trim()].length;

  return (
    <form ref={formRef} className={styles.form} onSubmit={handleSubmit} noValidate>
      {formError && (
        <p className={styles.formError} role="alert">
          {formError}
        </p>
      )}
      <StarRating
        value={values.rating}
        onChange={(rating) => update('rating', rating)}
        label="Your rating"
        error={errors.rating}
        disabled={saving}
      />
      <div className={styles.field}>
        <label htmlFor={`platform-${game.id}`} className={styles.label}>
          Played on <span className={styles.optional}>(optional)</span>
        </label>
        <select
          id={`platform-${game.id}`}
          name="platformId"
          value={values.platformId}
          onChange={(event) => update('platformId', event.target.value)}
          aria-invalid={errors.platformId ? true : undefined}
          aria-describedby={errors.platformId ? `platform-${game.id}-error` : undefined}
          className={styles.select}
          disabled={saving}
        >
          <option value="">Not saying</option>
          {mine.length > 0 && (
            <optgroup label="Your platforms">
              {mine.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label={mine.length > 0 ? 'Other platforms' : 'Platforms'}>
            {others.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </optgroup>
        </select>
        {errors.platformId && (
          <p id={`platform-${game.id}-error`} className={styles.fieldError}>
            {errors.platformId}
          </p>
        )}
      </div>
      <Field
        as="textarea"
        name="body"
        label="Your review (optional)"
        hint="What worked, what didn&rsquo;t, who it&rsquo;s for. Leave it blank to just rate."
        rows={6}
        value={values.body}
        onChange={(event) => update('body', event.target.value)}
        error={errors.body}
        disabled={saving}
      />
      <p className={`${styles.counter} ${length > MAX_REVIEW_LENGTH ? styles.over : ''}`}>
        {length.toLocaleString('en-US')} / {MAX_REVIEW_LENGTH.toLocaleString('en-US')}{' '}
        <span className="visually-hidden">characters used</span>
      </p>
      <div className={styles.actions}>
        <Button type="submit" busy={saving} busyLabel={myReview ? 'Saving' : 'Posting'}>
          {myReview ? 'Save changes' : 'Post review'}
        </Button>
        {myReview && (
          <Button variant="quiet" onClick={cancelEdit} disabled={saving}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
