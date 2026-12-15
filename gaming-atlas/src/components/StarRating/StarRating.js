import { useId, useState } from 'react';
import { COMPASS_ROSE_PATH } from '@/components/Icons/Icons';
import styles from './StarRating.module.css';

const SCALE = [1, 2, 3, 4, 5];

// Short words shown while choosing, so the number means the same thing to everyone.
export const RATING_WORDS = {
  1: 'Not for me',
  2: 'Had its moments',
  3: 'Solid',
  4: 'Great',
  5: 'An all-time favorite',
};

// One compass rose. `fill` runs from 0 (outline only) to 1 (solid); a fraction fills that
// share from the left, which is how an average like 4.3 is drawn.
function Rose({ fill, size }) {
  return (
    <span className={styles.rose} style={{ width: size, height: size }}>
      <svg viewBox="0 0 24 24" className={styles.empty} aria-hidden="true" focusable="false">
        <path d={COMPASS_ROSE_PATH} />
      </svg>
      {fill > 0 && (
        <span className={styles.fillClip} style={{ width: `${fill * 100}%` }}>
          <svg
            viewBox="0 0 24 24"
            className={styles.filled}
            style={{ width: size, height: size }}
            aria-hidden="true"
            focusable="false"
          >
            <path d={COMPASS_ROSE_PATH} />
          </svg>
        </span>
      )}
    </span>
  );
}

const SIZES = { sm: 14, md: 18, lg: 32 };

function formatRating(value) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

// Read-only rating. One accessible name for the whole row ("Rated 4.3 out of 5") instead
// of five separate images.
export function RatingDisplay({ value, size = 'md', label = 'Rated', className = '' }) {
  if (value === null || value === undefined) return null;
  const px = SIZES[size];
  return (
    <span
      role="img"
      aria-label={`${label} ${formatRating(value)} out of 5`}
      className={`${styles.display} ${className}`}
    >
      {SCALE.map((step) => (
        <Rose key={step} size={px} fill={Math.min(Math.max(value - step + 1, 0), 1)} />
      ))}
    </span>
  );
}

// Rating input: a real radio group, so arrow keys, Tab, and screen readers all work the
// usual way. The radios are visually hidden and the roses are their labels. Hovering
// previews a value; choosing one plays a short settle animation on the filled roses.
export default function StarRating({
  value,
  onChange,
  label = 'Your rating',
  name,
  error,
  disabled = false,
}) {
  const groupId = useId();
  const groupName = name ?? `rating-${groupId}`;
  const errorId = error ? `${groupId}-error` : undefined;
  const [hovered, setHovered] = useState(null);
  // Bumped on every choice; it's part of the roses' keys, so the animation replays.
  const [settleCount, setSettleCount] = useState(0);

  const shown = hovered ?? value ?? 0;

  function choose(step) {
    onChange(step);
    setSettleCount((count) => count + 1);
  }

  return (
    <fieldset
      className={styles.input}
      disabled={disabled}
      aria-describedby={errorId}
      aria-invalid={error ? true : undefined}
    >
      <legend className={styles.legend}>{label}</legend>
      <div className={styles.roses} onMouseLeave={() => setHovered(null)}>
        {SCALE.map((step) => {
          const id = `${groupId}-${step}`;
          const settling = settleCount > 0 && hovered === null && step <= value;
          return (
            <span key={step} className={styles.option}>
              <input
                type="radio"
                id={id}
                name={groupName}
                value={step}
                checked={value === step}
                onChange={() => choose(step)}
                className={`visually-hidden ${styles.radio}`}
              />
              <label
                htmlFor={id}
                className={styles.optionLabel}
                onMouseEnter={() => setHovered(step)}
              >
                <span
                  key={settling ? `settle-${settleCount}` : 'still'}
                  className={settling ? styles.settle : undefined}
                  style={{ '--settle-delay': `${(step - 1) * 45}ms` }}
                >
                  <Rose size={SIZES.lg} fill={step <= shown ? 1 : 0} />
                </span>
                <span className="visually-hidden">
                  {step} out of 5, {RATING_WORDS[step]}
                </span>
              </label>
            </span>
          );
        })}
      </div>
      <p className={styles.caption} aria-hidden="true">
        {shown ? `${shown} of 5 / ${RATING_WORDS[shown]}` : 'Choose 1 to 5'}
      </p>
      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </fieldset>
  );
}
