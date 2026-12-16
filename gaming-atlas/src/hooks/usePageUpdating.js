import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';

// True while the router is loading a new version of the page at `pathname` (for example
// Browse with a new search), so the page can show that its results are being updated.
// Navigating to a different page doesn't count.
export function usePageUpdating(pathname) {
  const router = useRouter();
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    const start = (url) => {
      if (url.split('?')[0] === pathname) setUpdating(true);
    };
    const stop = () => setUpdating(false);
    router.events.on('routeChangeStart', start);
    router.events.on('routeChangeComplete', stop);
    router.events.on('routeChangeError', stop);
    return () => {
      router.events.off('routeChangeStart', start);
      router.events.off('routeChangeComplete', stop);
      router.events.off('routeChangeError', stop);
    };
  }, [router.events, pathname]);

  return updating;
}
