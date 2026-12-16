import ContourField from '@/components/ContourField/ContourField';
import Footer from './Footer';
import Header from './Header';
import styles from './Layout.module.css';

const SHEET_COUNT = 8;

// Large contour sheets down each margin. The inner edge fades, so a line can run
// behind the page content instead of stopping on a hard cut.
function MarginChart({ side, seed }) {
  return (
    <div className={side === 'left' ? styles.marginLeft : styles.marginRight}>
      {Array.from({ length: SHEET_COUNT }, (_, index) => (
        <div key={index} className={styles.marginSheet}>
          <ContourField seed={seed + index * 13} peaks={4} width={1600} />
        </div>
      ))}
    </div>
  );
}

// The frame around every page: skip link, header, main content, footer, and the ruled
// margins with survey tick marks that show at desktop widths. The margins also carry
// the same contour lines as the home hero, so the empty edges read as map.
export default function Layout({ children }) {
  return (
    <div className={styles.shell}>
      <MarginChart side="left" seed={17} />
      <MarginChart side="right" seed={53} />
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
