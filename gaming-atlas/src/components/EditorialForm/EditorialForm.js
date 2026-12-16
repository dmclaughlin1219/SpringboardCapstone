import { useId, useRef, useState } from 'react';
import Button from '@/components/Button/Button';
import Field from '@/components/Field/Field';
import { useToast } from '@/hooks/useToast';
import { ApiRequestError, apiRequest } from '@/lib/apiClient';
import { zodFieldErrors } from '@/lib/formErrors';
import { EDITORIAL_TITLE } from '@/lib/roles';
import {
  EDITORIAL_SCORES,
  MAX_EDITORIAL_BODY_LENGTH,
  editorialBodySchema,
} from '@/lib/validators/editorial';
import styles from './EditorialForm.module.css';

const FIELD_ORDER = ['score', 'headline', 'body'];

// Writes or rewrites a game's Wayfinder's Log (the site's editorial review). Shown only to
// editors and admins; the API checks the role again.
//
//   game:      { slug, title }
//   editorial: the current log, or null for a first entry
//   onSaved:   called after a save, so the page can reload the log
//   onCancel:  closes the form without saving
export default function EditorialForm({ game, editorial, onSaved, onCancel }) {
  const { showToast } = useToast();
  const formRef = useRef(null);
  const scoreId = useId();
  const [values, setValues] = useState({
    score: editorial ? String(editorial.score) : '',
    headline: editorial?.headline ?? '',
    body: editorial?.body ?? '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  function update(name, value) {
    setValues((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: null }));
  }

  function showErrors(fields) {
    setErrors(fields);
    const first = FIELD_ORDER.find((name) => fields[name]);
    if (first) formRef.current?.elements.namedItem(first)?.focus();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError(null);
    const result = editorialBodySchema.safeParse({
      score: values.score ? Number(values.score) : undefined,
      headline: values.headline,
      body: values.body,
    });
    if (!result.success) {
      showErrors(zodFieldErrors(result.error));
      return;
    }

    setSaving(true);
    try {
      await apiRequest(`/api/games/${game.slug}/editorial`, { method: 'PUT', body: result.data });
      showToast(editorial ? `${EDITORIAL_TITLE} updated.` : `${EDITORIAL_TITLE} published.`);
      await onSaved();
    } catch (err) {
      if (err instanceof ApiRequestError && err.fields) showErrors(err.fields);
      else setFormError(err instanceof ApiRequestError ? err.message : 'Something went wrong.');
      setSaving(false);
    }
  }

  const length = [...values.body.trim()].length;

  return (
    <form ref={formRef} className={styles.form} onSubmit={handleSubmit} noValidate>
      {formError && (
        <p className={styles.formError} role="alert">
          {formError}
        </p>
      )}
      <div className={styles.field}>
        <label htmlFor={scoreId} className={styles.label}>
          Score
        </label>
        <select
          id={scoreId}
          name="score"
          value={values.score}
          onChange={(event) => update('score', event.target.value)}
          aria-invalid={errors.score ? true : undefined}
          aria-describedby={errors.score ? `${scoreId}-error` : undefined}
          className={styles.select}
          disabled={saving}
        >
          <option value="">Choose a score</option>
          {EDITORIAL_SCORES.map((score) => (
            <option key={score} value={score}>
              {score.toFixed(1)} out of 5
            </option>
          ))}
        </select>
        {errors.score && (
          <p id={`${scoreId}-error`} className={styles.fieldError}>
            {errors.score}
          </p>
        )}
      </div>
      <Field
        name="headline"
        label="Headline (optional)"
        hint={`One line that sums up ${game.title}.`}
        value={values.headline}
        onChange={(event) => update('headline', event.target.value)}
        error={errors.headline}
        disabled={saving}
      />
      <Field
        as="textarea"
        name="body"
        label="Log entry"
        hint="How it plays, what stands out, and who it&rsquo;s for."
        rows={10}
        value={values.body}
        onChange={(event) => update('body', event.target.value)}
        error={errors.body}
        disabled={saving}
      />
      <p className={`${styles.counter} ${length > MAX_EDITORIAL_BODY_LENGTH ? styles.over : ''}`}>
        {length.toLocaleString('en-US')} / {MAX_EDITORIAL_BODY_LENGTH.toLocaleString('en-US')}{' '}
        <span className="visually-hidden">characters used</span>
      </p>
      <div className={styles.actions}>
        <Button type="submit" busy={saving} busyLabel={editorial ? 'Saving' : 'Publishing'}>
          {editorial ? 'Save the log' : 'Publish the log'}
        </Button>
        <Button variant="quiet" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
