import Link from 'next/link';
import styles from './Tag.module.css';

// A small label for a genre or platform. With href it links somewhere (for example a
// Browse page filtered to that genre).
export default function Tag({ href, children, className = '' }) {
  const classes = `${styles.tag} ${className}`;
  if (href) {
    return (
      <Link href={href} className={`${classes} ${styles.link}`}>
        {children}
      </Link>
    );
  }
  return <span className={classes}>{children}</span>;
}
