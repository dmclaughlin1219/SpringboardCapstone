// The avatars a member can pick from. Members choose one of these icons or their initial
// (stored as null); there's no image upload or link. The keys are stored in users.avatar_icon,
// and the CHECK constraint in db/migrations/002_avatar_icons.sql lists the same keys, so a
// key added here needs a migration too.
export const AVATAR_ICONS = [
  { key: 'compass', label: 'Compass' },
  { key: 'map', label: 'Rolled map' },
  { key: 'spyglass', label: 'Spyglass' },
  { key: 'ships-wheel', label: 'Ship\u2019s wheel' },
  { key: 'crossbow', label: 'Crossbow' },
  { key: 'bow', label: 'Bow and arrow' },
  { key: 'sword', label: 'Sword' },
  { key: 'shield', label: 'Shield' },
  { key: 'anchor', label: 'Anchor' },
  { key: 'lantern', label: 'Lantern' },
  { key: 'key', label: 'Skeleton key' },
  { key: 'potion', label: 'Potion' },
];

export const AVATAR_ICON_KEYS = AVATAR_ICONS.map((icon) => icon.key);
