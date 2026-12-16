import Head from 'next/head';
import Button from '@/components/Button/Button';
import ContourField from '@/components/ContourField/ContourField';
import styles from '@/styles/pages/ErrorPage.module.css';

// Shown when a page fails on the server (for example, the database is unreachable).
// Next renders it ahead of time, so it can't depend on anything that might be down.
export default function ServerErrorPage() {
  return (
    <>
      <Head>
        <title>Something went wrong | Gaming Atlas</title>
      </Head>
      <div className={styles.page}>
        <ContourField seed={500} peaks={4} className={styles.contours} />
        <div className={styles.content}>
          <h1 className={styles.title}>The map didn&rsquo;t load.</h1>
          <p className={styles.caption}>Error 500 / the server couldn&rsquo;t finish this page</p>
          <p className={styles.body}>
            Something failed on our side while building this page. Nothing you did caused it. Reload
            in a moment; if it keeps happening, the site may be briefly down.
          </p>
          <Button href="/" className={styles.action}>
            Go to the home page
          </Button>
        </div>
      </div>
    </>
  );
}
