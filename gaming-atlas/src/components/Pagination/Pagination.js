import Link from 'next/link';
import styles from './Pagination.module.css';

// Page numbers to show: the first, the last, and two either side of the current page,
// with null where a run of pages is skipped.
export function pageWindow(page, totalPages) {
  const pages = [];
  for (let n = 1; n <= totalPages; n += 1) {
    if (n === 1 || n === totalPages || Math.abs(n - page) <= 2) pages.push(n);
    else if (pages.at(-1) !== null) pages.push(null);
  }
  return pages;
}

// Links between pages of results. Real links (not buttons), so each page has its own URL
// that can be bookmarked and opened in a new tab.
//
//   hrefFor(page): builds the link for a page number
export default function Pagination({ page, totalPages, hrefFor, label = 'Pages' }) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label={label} className={styles.pagination}>
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} className={styles.step} rel="prev">
          Previous <span className="visually-hidden">page</span>
        </Link>
      ) : (
        <span className={`${styles.step} ${styles.disabled}`} aria-hidden="true">
          Previous
        </span>
      )}
      <ol className={styles.pages}>
        {pageWindow(page, totalPages).map((n, index) =>
          n === null ? (
            <li key={`gap-${index}`} className={styles.gap} aria-hidden="true">
              ...
            </li>
          ) : (
            <li key={n}>
              <Link
                href={hrefFor(n)}
                className={styles.page}
                aria-current={n === page ? 'page' : undefined}
              >
                <span className="visually-hidden">Page</span> {n}
              </Link>
            </li>
          ),
        )}
      </ol>
      {page < totalPages ? (
        <Link href={hrefFor(page + 1)} className={styles.step} rel="next">
          Next <span className="visually-hidden">page</span>
        </Link>
      ) : (
        <span className={`${styles.step} ${styles.disabled}`} aria-hidden="true">
          Next
        </span>
      )}
    </nav>
  );
}
