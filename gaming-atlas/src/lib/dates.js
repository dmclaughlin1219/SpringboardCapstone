// Dates are formatted in UTC with a fixed locale, so the server render and the browser
// render produce the same text (a mismatch would make React redo the page on load).
const SHORT_DATE = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

const MONTH_YEAR = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

// "2026-12-03T18:04:00.000Z" (or a plain "2026-12-03") -> "Dec 3, 2026"
export function formatDate(isoString) {
  return isoString ? SHORT_DATE.format(new Date(isoString)) : null;
}

// "2026-12-03T18:04:00.000Z" -> "Dec 2026"
export function formatMonthYear(isoString) {
  return isoString ? MONTH_YEAR.format(new Date(isoString)) : null;
}
