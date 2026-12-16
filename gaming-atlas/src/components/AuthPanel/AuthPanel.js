import ContourField from '@/components/ContourField/ContourField';
import styles from './AuthPanel.module.css';

// The layout shared by the login and register pages: the page heading on open terrain,
// and the form on a raised sheet beside it (below it on small screens).
export default function AuthPanel({ title, caption, intro, children, seed }) {
  return (
    <div className={styles.panel}>
      <ContourField seed={seed} peaks={7} width={1600} className={styles.contours} />
      <div className={styles.inner}>
        <div className={styles.heading}>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.caption}>{caption}</p>
          {intro && <p className={styles.intro}>{intro}</p>}
        </div>
        <div className={styles.sheet}>{children}</div>
      </div>
    </div>
  );
}
