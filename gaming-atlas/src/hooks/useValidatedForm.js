import { useState } from 'react';
import { ApiRequestError } from '@/lib/apiClient';
import { checkField, zodFieldErrors } from '@/lib/formErrors';

// Form state with inline validation, using the same zod schemas the API uses.
//   - A field is checked when the visitor leaves it (not on every keystroke while they're
//     still typing), and re-checked as they type once it's showing an error, so the
//     message disappears the moment it's fixed.
//   - Submitting checks everything and moves focus to the first field with a problem.
//   - Errors from the API land in the same places: field messages next to their inputs,
//     anything else (wrong password, rate limit, network) in formError.
//   - stayOnPage: the form remains after a successful submit (Settings), so the button
//     comes back instead of staying busy while the page navigates away.
export function useValidatedForm({
  initialValues,
  schema,
  fieldSchemas,
  onSubmit,
  stayOnPage = false,
}) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  function validateField(name, value) {
    const schemaForField = fieldSchemas[name];
    const message = schemaForField ? checkField(schemaForField, value) : null;
    setErrors((current) => ({ ...current, [name]: message }));
  }

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    if (errors[name]) validateField(name, value);
  }

  // Leaving an empty field you never typed in isn't an error yet; submitting catches it.
  function handleBlur(event) {
    const { name, value } = event.target;
    if (value !== '' || errors[name]) validateField(name, value);
  }

  function focusFirst(form, fields) {
    const first = Object.keys(initialValues).find((name) => fields[name]);
    if (!first) return;
    const item = form.elements.namedItem(first);
    // A radio group comes back as a list. Focus the chosen one, or the first option.
    const target =
      typeof RadioNodeList !== 'undefined' && item instanceof RadioNodeList
        ? ([...item].find((el) => el.checked) ?? item[0])
        : item;
    target?.focus();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setFormError(null);

    const result = schema.safeParse(values);
    if (!result.success) {
      const fields = zodFieldErrors(result.error);
      setErrors(fields);
      focusFirst(form, fields);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(result.data);
      if (stayOnPage) setSubmitting(false);
    } catch (err) {
      if (err instanceof ApiRequestError && err.fields) {
        setErrors(err.fields);
        focusFirst(form, err.fields);
      } else {
        setFormError(
          err instanceof ApiRequestError ? err.message : 'Something went wrong. Try again.',
        );
      }
      setSubmitting(false);
    }
    // Otherwise the page navigates away on success, so the button stays busy.
  }

  const fieldProps = (name) => ({
    name,
    value: values[name],
    onChange: handleChange,
    onBlur: handleBlur,
    error: errors[name] ?? null,
  });

  return { values, errors, formError, submitting, fieldProps, handleSubmit };
}
