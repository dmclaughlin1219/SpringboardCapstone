import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ToastRegion from '@/components/Toast/Toast';

export const TOAST_DURATION_MS = 5000;

export const ToastContext = createContext(null);

// Short-lived messages ("Logged out.") that any component can raise with
// useToast().showToast(message). Each disappears after a few seconds or when dismissed.
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);
  const timers = useRef(new Map());

  const dismissToast = useCallback((id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(
    (message, { tone = 'success' } = {}) => {
      const id = nextId.current;
      nextId.current += 1;
      setToasts((current) => [...current, { id, message, tone }]);
      timers.current.set(
        id,
        setTimeout(() => dismissToast(id), TOAST_DURATION_MS),
      );
      return id;
    },
    [dismissToast],
  );

  // Clear pending timers if the provider ever unmounts.
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => clearTimeout(timer));
  }, []);

  const value = useMemo(() => ({ showToast, dismissToast }), [showToast, dismissToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </ToastContext.Provider>
  );
}
