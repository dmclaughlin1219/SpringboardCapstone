import { AVATAR_ICON_KEYS } from '@/lib/avatars';
import AvatarIcon from './AvatarIcon';
import styles from './Avatar.module.css';

// A member's chosen icon, or the first letter of their username when they haven't picked
// one (or the stored key isn't one we draw). Always decorative: the username is shown
// beside it.
export default function Avatar({ user, size = 32, className = '' }) {
  const icon = AVATAR_ICON_KEYS.includes(user.avatarIcon) ? user.avatarIcon : null;

  return (
    <span
      className={`${styles.avatar} ${icon ? styles.hasIcon : ''} ${className}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.45) }}
      aria-hidden="true"
    >
      {icon ? (
        <AvatarIcon icon={icon} size={Math.round(size * 0.64)} />
      ) : (
        user.username.charAt(0).toUpperCase()
      )}
    </span>
  );
}
