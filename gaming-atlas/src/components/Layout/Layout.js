import Footer from './Footer';
import Header from './Header';
import styles from './Layout.module.css';

// The frame around every page: skip link, header, main content, footer, and the ruled
// margins with survey tick marks that show at desktop widths.
export default function Layout({ children }) {
  return (
    <div className={styles.shell}>
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>
      <div className={styles.rails} aria-hidden="true">
        <span className={styles.railLeft} />
        <span className={styles.railRight} />
      </div>
      <Header />
      <main id="main" tabIndex={-1} className={styles.main}>
        {children}
      </main>
      <Footer />
    </div>
  );
}
