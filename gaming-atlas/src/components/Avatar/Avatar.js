import { useState } from 'react';
import styles from './Avatar.module.css';

// A member's picture, or the first letter of their username when they haven't set one
// (or the picture fails to load). Always decorative: the username is shown beside it.
//
// Avatars can come from any https host, so this is a plain <img> rather than next/image
// (which only loads hosts listed in next.config.mjs).
export default function Avatar({ user, size = 32, className = '' }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const url = user.avatarUrl && user.avatarUrl !== failedUrl ? user.avatarUrl : null;

  return (
    <span
      className={`${styles.avatar} ${className}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.45) }}
      aria-hidden="true"
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          referrerPolicy="no-referrer"
          className={styles.image}
          onError={() => setFailedUrl(url)}
        />
      ) : (
        user.username.charAt(0).toUpperCase()
      )}
    </span>
  );
}
