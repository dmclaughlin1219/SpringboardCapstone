import PlatformChecklist from '@/components/PlatformChecklist/PlatformChecklist';
import styles from './BrowseFilters.module.css';

function toggle(values, value) {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
}

// Platform and genre filters for the Browse page. Several platforms match any of them,
// and platform plus genre must both match, which is what the hint under the heading says.
//
//   selected: { platform: [slugs], genre: [slugs] }
//   onChange: called with the new { platform, genre } on every tick
export default function BrowseFilters({ platforms, genres, selected, onChange, onClear }) {
  const activeCount = selected.platform.length + selected.genre.length;

  return (
    <div className={styles.filters}>
      <div className={styles.head}>
        <h2 className={styles.title}>Filters</h2>
        {activeCount > 0 && (
          <button type="button" className={styles.clear} onClick={onClear}>
            Clear all <span className="visually-hidden">filters</span>
          </button>
        )}
      </div>
      <p className={styles.hint}>Games on any checked platform, in any checked genre.</p>

      <PlatformChecklist
        platforms={platforms}
        isChecked={(p) => selected.platform.includes(p.slug)}
        onToggle={(p) => onChange({ ...selected, platform: toggle(selected.platform, p.slug) })}
        legend="Platform"
        showCounts
        className={styles.section}
      />

      <fieldset className={`${styles.section} ${styles.genres}`}>
        <legend className={styles.legend}>Genre</legend>
        <ul className={styles.options}>
          {genres.map((genre) => (
            <li key={genre.id}>
              <label className={styles.option}>
                <input
                  type="checkbox"
                  checked={selected.genre.includes(genre.slug)}
                  onChange={() =>
                    onChange({ ...selected, genre: toggle(selected.genre, genre.slug) })
                  }
                  className={styles.checkbox}
                />
                <span>{genre.name}</span>{' '}
                <span className={styles.count}>
                  {genre.gameCount.toLocaleString('en-US')}{' '}
                  <span className="visually-hidden">
                    {genre.gameCount === 1 ? 'game' : 'games'}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
    </div>
  );
}
