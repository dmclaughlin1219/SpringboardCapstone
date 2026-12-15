import Link from 'next/link';
import { AtlasMark } from '@/components/Icons/Icons';
import { useAuth } from '@/hooks/useAuth';
import styles from './Footer.module.css';

export default function Footer() {
  const { user, loading } = useAuth();

  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <p className={styles.brand}>
          <AtlasMark size={16} className={styles.mark} />
          Gaming Atlas
        </p>
        <p className={styles.credit}>
          Game details and cover art come from{' '}
          <a href="https://www.igdb.com" rel="noopener noreferrer" target="_blank">
            IGDB.com
            <span className="visually-hidden"> (opens in a new tab)</span>
          </a>
          . Ratings and reviews are written by Gaming Atlas members.
        </p>
        <nav aria-label="Footer" className={styles.links}>
          <Link href="/games">Browse games</Link>
          {!loading &&
            (user ? (
              <Link href="/library">Your library</Link>
            ) : (
              <Link href="/register">Create account</Link>
            ))}
        </nav>
      </div>
    </footer>
  );
}
