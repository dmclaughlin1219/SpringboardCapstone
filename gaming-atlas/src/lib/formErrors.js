// Turns a failed zod safeParse into { fieldName: "first message" }, the same shape as the
// API's `fields`, so client-side and server-side errors display the same way.
export function zodFieldErrors(error) {
  const fields = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (key !== undefined && !(key in fields)) fields[key] = issue.message;
  }
  return fields;
}

// The error for one field, checked against that field's schema alone.
export function checkField(schema, value) {
  const result = schema.safeParse(value);
  return result.success ? null : result.error.issues[0].message;
}
