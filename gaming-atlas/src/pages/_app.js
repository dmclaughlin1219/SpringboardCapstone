import { Fraunces, Hanken_Grotesk, IBM_Plex_Mono } from 'next/font/google';
import Layout from '@/components/Layout/Layout';
import { AuthProvider } from '@/context/AuthContext';
import { LibraryProvider } from '@/context/LibraryContext';
import { ToastProvider } from '@/context/ToastContext';
import '@/styles/globals.css';

// next/font downloads these at build time and serves them from our own domain, so there's
// no request to Google from the visitor's browser and no flash of a fallback font.
// Each font exposes a CSS variable that tokens.css turns into --font-display/body/mono.
const fraunces = Fraunces({
  subsets: ['latin'],
  axes: ['opsz', 'SOFT'],
  variable: '--font-fraunces-face',
});

const hankenGrotesk = Hanken_Grotesk({
  subsets: ['latin'],
  variable: '--font-hanken-face',
});

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-plex-mono-face',
});

// Pages that use getServerSideProps return the signed-in user as `sessionUser` (null when
// logged out), which seeds the auth context so the header is right on first paint. The
// Library page also returns `libraryEntries`, so the library context doesn't load the
// same data again.
export default function App({ Component, pageProps }) {
  return (
    <div className={`app-root ${fraunces.variable} ${hankenGrotesk.variable} ${plexMono.variable}`}>
      <AuthProvider initialUser={pageProps.sessionUser}>
        <ToastProvider>
          <LibraryProvider initialEntries={pageProps.libraryEntries}>
            <Layout>
              <Component {...pageProps} />
            </Layout>
          </LibraryProvider>
        </ToastProvider>
      </AuthProvider>
    </div>
  );
}
