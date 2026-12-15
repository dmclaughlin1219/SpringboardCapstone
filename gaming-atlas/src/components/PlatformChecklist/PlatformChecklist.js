import { useId, useState } from 'react';
import styles from './PlatformChecklist.module.css';

const FAMILY_ORDER = ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile', 'Other'];

// Platforms with fewer games than this (most retro systems) start hidden behind
// "Show all", so the list opens on the two dozen platforms people actually pick.
export const COMMON_PLATFORM_MIN_GAMES = 40;

// Checkboxes for platforms, grouped by family. A checked platform is always shown, even a
// rare one, so a choice never disappears from view.
//
//   platforms: [{ id, name, slug, family, gameCount }] from listPlatforms()
//   isChecked(platform) / onToggle(platform): the caller owns the selection
//   showCounts: show each platform's number of games
export default function PlatformChecklist({
  platforms,
  isChecked,
  onToggle,
  legend = 'Platforms',
  showCounts = false,
  className = '',
}) {
  const [showAll, setShowAll] = useState(false);
  const groupsId = useId();

  const visible = showAll
    ? platforms
    : platforms.filter((p) => p.gameCount >= COMMON_PLATFORM_MIN_GAMES || isChecked(p));
  const groups = FAMILY_ORDER.map((family) => ({
    family,
    items: visible.filter((p) => p.family === family),
  })).filter((group) => group.items.length > 0);
  const canExpand = visible.length < platforms.length;

  return (
    <fieldset className={`${styles.checklist} ${className}`}>
      <legend className={styles.legend}>{legend}</legend>
      <div id={groupsId} className={styles.groups}>
        {groups.map((group) => (
          <fieldset key={group.family} className={styles.family}>
            <legend className={styles.familyName}>{group.family}</legend>
            <ul className={styles.options}>
              {group.items.map((platform) => (
                <li key={platform.id}>
                  <label className={styles.option}>
                    <input
                      type="checkbox"
                      checked={isChecked(platform)}
                      onChange={() => onToggle(platform)}
                      className={styles.checkbox}
                    />
                    <span className={styles.name}>{platform.name}</span>{' '}
                    {showCounts && (
                      <span className={styles.count}>
                        {platform.gameCount.toLocaleString('en-US')}{' '}
                        <span className="visually-hidden">
                          {platform.gameCount === 1 ? 'game' : 'games'}
                        </span>
                      </span>
                    )}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        ))}
      </div>
      {(canExpand || showAll) && (
        <button
          type="button"
          className={styles.more}
          aria-expanded={showAll}
          aria-controls={groupsId}
          onClick={() => setShowAll((open) => !open)}
        >
          {showAll ? 'Show common platforms only' : `Show all ${platforms.length} platforms`}
        </button>
      )}
    </fieldset>
  );
}
