import styles from './Skeleton.module.css';

// A placeholder block shown while content loads. Give it the size of what it stands in
// for so the page doesn't jump when the real content arrives. Hidden from screen readers;
// the region that's loading should say so itself (for example with aria-busy).
//
//   variant: "block" (any box; set width/height), "text" (one line), or "cover" (3:4)
export default function Skeleton({ variant = 'block', width, height, className = '' }) {
  return (
    <span
      className={`${styles.skeleton} ${styles[variant]} ${className}`}
      style={{ width, height }}
      aria-hidden="true"
    />
  );
}
