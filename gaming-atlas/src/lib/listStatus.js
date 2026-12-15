// Display names for the three lists, in the order the site shows them. The values match
// the database enum and the API's `list` parameter.
export const LIST_STATUSES = [
  { value: 'played', label: 'Played' },
  { value: 'playing', label: 'Playing' },
  { value: 'want_to_play', label: 'Want to Play' },
];

export function listLabel(status) {
  return LIST_STATUSES.find((entry) => entry.value === status)?.label ?? null;
}
