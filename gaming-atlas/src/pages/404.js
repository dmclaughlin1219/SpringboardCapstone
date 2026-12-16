import Head from 'next/head';
import Button from '@/components/Button/Button';
import ContourField from '@/components/ContourField/ContourField';
import styles from '@/styles/pages/ErrorPage.module.css';

export default function NotFoundPage() {
  return (
    <>
      <Head>
        <title>Page not found | Gaming Atlas</title>
      </Head>
      <div className={styles.page}>
        <ContourField seed={404} peaks={5} className={styles.contours} />
        <div className={styles.content}>
          <h1 className={styles.title}>Off the edge of the map.</h1>
          <p className={styles.caption}>Error 404 / no charted route to this address</p>
          <p className={styles.body}>
            This address doesn&rsquo;t lead anywhere in Gaming Atlas. The page may have moved, or
            the link has a typo. The search box at the top of the page can find any game in the
            catalog.
          </p>
          <Button href="/" className={styles.action}>
            Go to the home page
          </Button>
        </div>
      </div>
    </>
  );
}
