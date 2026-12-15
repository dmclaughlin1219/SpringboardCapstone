import Link from 'next/link';
import styles from './Button.module.css';

// One button style for the whole site.
//   variant: "primary" (vermilion, the main action on a screen), "secondary" (outlined),
//            or "quiet" (text only, for minor actions next to a primary one)
//   href:    renders a link that looks like a button (navigation, not an action)
//   busy:    disables the button while a request runs and shows busyLabel instead
export default function Button({
  variant = 'primary',
  size = 'md',
  href,
  busy = false,
  busyLabel,
  className = '',
  children,
  type = 'button',
  disabled,
  ...rest
}) {
  const classes = `${styles.button} ${styles[variant]} ${styles[size]} ${className}`;

  if (href) {
    return (
      <Link href={href} className={classes} {...rest}>
        {children}
      </Link>
    );
  }

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy && busyLabel ? busyLabel : children}
    </button>
  );
}
