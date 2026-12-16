import styles from './RatingHistogram.module.css';

const STEPS = [5, 4, 3, 2, 1];

// How a game's ratings are spread from 5 down to 1. Each row reads as one sentence for
// screen readers ("5 out of 5: 12 ratings"); the bars are drawn for sighted visitors.
export default function RatingHistogram({ histogram, total, className = '' }) {
  const largest = Math.max(...STEPS.map((step) => histogram[step]), 1);
  return (
    <ol className={`${styles.histogram} ${className}`} aria-label="How members rated it">
      {STEPS.map((step) => {
        const count = histogram[step];
        const ratings = count === 1 ? '1 rating' : `${count.toLocaleString('en-US')} ratings`;
        const share = total > 0 ? `, ${Math.round((count / total) * 100)}%` : '';
        return (
          <li key={step} className={styles.row}>
            <span className={styles.step} aria-hidden="true">
              {step}
            </span>
            <span className={styles.track} aria-hidden="true">
              <span className={styles.bar} style={{ width: `${(count / largest) * 100}%` }} />
            </span>
            <span className={styles.count} aria-hidden="true">
              {count.toLocaleString('en-US')}
            </span>
            <span className="visually-hidden">{`${step} out of 5: ${ratings}${share}`}</span>
          </li>
        );
      })}
    </ol>
  );
}
