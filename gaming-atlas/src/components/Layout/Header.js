import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import Button from '@/components/Button/Button';
import { AtlasMark, CloseIcon, MenuIcon, SearchIcon } from '@/components/Icons/Icons';
import Skeleton from '@/components/Skeleton/Skeleton';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import styles from './Header.module.css';

// Nav links; `auth: true` ones are only for signed-in visitors (those pages need a login).
const NAV_LINKS = [
  { href: '/games', label: 'Browse' },
  { href: '/library', label: 'Library', auth: true },
  { href: '/users', label: 'Users', auth: true },
];

export default function Header() {
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const { showToast } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Close the small-screen menu whenever the page changes.
  useEffect(() => {
    const close = () => setMenuOpen(false);
    router.events.on('routeChangeStart', close);
    return () => router.events.off('routeChangeStart', close);
  }, [router.events]);

  const links = NAV_LINKS.filter((link) => !link.auth || user);
  const isCurrent = (href) => router.pathname === href || router.pathname.startsWith(`${href}/`);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
    showToast('Logged out.');
    router.push('/');
  }

  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        <Link href="/" className={styles.brand}>
          <AtlasMark size={22} className={styles.mark} />
          <span>Gaming Atlas</span>
        </Link>

        <form action="/games" method="get" role="search" className={styles.search}>
          <label htmlFor="site-search" className="visually-hidden">
            Search games
          </label>
          <SearchIcon size={16} className={styles.searchIcon} />
          <input
            id="site-search"
            type="search"
            name="q"
            placeholder="Search games"
            autoComplete="off"
            className={styles.searchInput}
            defaultValue={typeof router.query.q === 'string' ? router.query.q : ''}
            key={router.asPath}
          />
        </form>

        <button
          type="button"
          className={styles.menuButton}
          aria-expanded={menuOpen}
          aria-controls="site-menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <CloseIcon size={20} /> : <MenuIcon size={20} />}
          <span className="visually-hidden">Menu</span>
        </button>

        <div id="site-menu" className={`${styles.menu} ${menuOpen ? styles.menuOpen : ''}`}>
          <nav aria-label="Main">
            <ul className={styles.nav}>
              {links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className={styles.navLink}
                    aria-current={isCurrent(link.href) ? 'page' : undefined}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className={styles.account}>
            {loading && (
              <span className={styles.accountLoading}>
                <Skeleton width="9rem" height="1.25rem" />
                <span className="visually-hidden">Checking your session</span>
              </span>
            )}
            {!loading && user && (
              <>
                <Link
                  href={`/u/${user.username}`}
                  className={styles.profileLink}
                  aria-current={router.asPath === `/u/${user.username}` ? 'page' : undefined}
                >
                  <span className={styles.initial} aria-hidden="true">
                    {user.username.charAt(0).toUpperCase()}
                  </span>
                  <span>{user.username}</span>
                </Link>
                <Link
                  href="/settings"
                  className={styles.navLink}
                  aria-current={isCurrent('/settings') ? 'page' : undefined}
                >
                  Settings
                </Link>
                <Button
                  variant="quiet"
                  size="sm"
                  onClick={handleLogout}
                  busy={loggingOut}
                  busyLabel="Logging out"
                >
                  Log out
                </Button>
              </>
            )}
            {!loading && !user && (
              <>
                <Link
                  href="/login"
                  className={styles.navLink}
                  aria-current={isCurrent('/login') ? 'page' : undefined}
                >
                  Log in
                </Link>
                <Button href="/register" size="sm">
                  Create account
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
