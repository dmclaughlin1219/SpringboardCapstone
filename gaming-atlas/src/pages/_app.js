import { Fraunces, Hanken_Grotesk, IBM_Plex_Mono } from 'next/font/google';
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

export default function App({ Component, pageProps }) {
  return (
    <div className={`app-root ${fraunces.variable} ${hankenGrotesk.variable} ${plexMono.variable}`}>
      <Component {...pageProps} />
    </div>
  );
}
