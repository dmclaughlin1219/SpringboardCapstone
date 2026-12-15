import { CloseIcon } from '@/components/Icons/Icons';
import styles from './Toast.module.css';

// The stack of short confirmation messages in the corner of the screen. The list is a
// live region that's always on the page, so screen readers announce each new message
// without moving focus. Rendered once, by ToastProvider.
export default function ToastRegion({ toasts, onDismiss }) {
  return (
    <div className={styles.region} aria-live="polite" aria-relevant="additions">
      {toasts.map((toast) => (
        <div key={toast.id} className={`${styles.toast} ${styles[toast.tone]}`}>
          <p className={styles.message}>{toast.message}</p>
          <button
            type="button"
            className={styles.dismiss}
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss message"
          >
            <CloseIcon size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
