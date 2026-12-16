import ContourField from '@/components/ContourField/ContourField';
import styles from './EmptyState.module.css';

// What a section shows when it has nothing in it: an uncharted patch of map, a plain
// statement of what's missing, and (usually) the action that fills it.
//
//   title:  what's empty, e.g. "Nothing charted here yet."
//   action: an element such as <Button href="/games">Browse games</Button>
//   tone:   "empty" (nothing yet) or "error" (couldn't load); errors get role="alert"
export default function EmptyState({
  title,
  children,
  action,
  tone = 'empty',
  headingLevel = 2,
  seed = 11,
  className = '',
}) {
  const Heading = `h${headingLevel}`;
  return (
    <div
      className={`${styles.empty} ${styles[tone]} ${className}`}
      role={tone === 'error' ? 'alert' : undefined}
    >
      <ContourField seed={seed} peaks={2} className={styles.contours} />
      <Heading className={styles.title}>{title}</Heading>
      {children && <div className={styles.body}>{children}</div>}
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}
