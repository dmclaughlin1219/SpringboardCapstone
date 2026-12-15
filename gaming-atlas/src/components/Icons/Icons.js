// The site's own SVG icons. They're decorative by default (aria-hidden): the text next to
// them carries the meaning, so color and shape are never the only signal.

// A compass rose with four long points (N, E, S, W) and four short diagonal ones.
// Vertices go round the center every 22.5 degrees, alternating a point tip and a notch.
function compassRosePath() {
  const points = [];
  for (let k = 0; k < 16; k += 1) {
    const angle = (k * Math.PI) / 8;
    let radius = 2.4;
    if (k % 4 === 0) radius = 11.5;
    else if (k % 2 === 0) radius = 6.5;
    points.push(
      `${(12 + radius * Math.sin(angle)).toFixed(2)} ${(12 - radius * Math.cos(angle)).toFixed(2)}`,
    );
  }
  return `M${points.join(' L')} Z`;
}

export const COMPASS_ROSE_PATH = compassRosePath();

function Svg({ children, size = 16, className, viewBox = '0 0 24 24' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={viewBox}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

// The Gaming Atlas mark: the four-point star from the favicon.
export function AtlasMark({ size = 20, className }) {
  return (
    <Svg size={size} className={className}>
      <path
        d="M12 1.5 L14.1 9.9 L22.5 12 L14.1 14.1 L12 22.5 L9.9 14.1 L1.5 12 L9.9 9.9 Z"
        fill="currentColor"
      />
      <circle cx="12" cy="12" r="1.7" fill="var(--color-bg)" />
    </Svg>
  );
}

// Played: a survey flag planted on a summit.
export function FlagIcon({ size, className }) {
  return (
    <Svg size={size} className={className}>
      <path d="M6 21.5V3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M6.5 3.5h11l-2.8 4 2.8 4h-11z" fill="currentColor" />
    </Svg>
  );
}

// Playing: a compass needle, under way.
export function NeedleIcon({ size, className }) {
  return (
    <Svg size={size} className={className}>
      <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M15.8 8.2 13.2 13.2 8.2 15.8 10.8 10.8z" fill="currentColor" />
    </Svg>
  );
}

// Want to Play: a map pin on somewhere not visited yet.
export function PinIcon({ size, className }) {
  return (
    <Svg size={size} className={className}>
      <path
        d="M12 22s7-7.1 7-12.3A7 7 0 0 0 5 9.7C5 14.9 12 22 12 22z"
        fill="currentColor"
        fillRule="evenodd"
      />
      <circle cx="12" cy="9.6" r="2.6" fill="var(--color-bg)" />
    </Svg>
  );
}

export function SearchIcon({ size, className }) {
  return (
    <Svg size={size} className={className}>
      <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="m15.5 15.5 5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}

export function MenuIcon({ size, className }) {
  return (
    <Svg size={size} className={className}>
      <path
        d="M3.5 7h17M3.5 12h17M3.5 17h11"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function CloseIcon({ size, className }) {
  return (
    <Svg size={size} className={className}>
      <path
        d="m5.5 5.5 13 13m0-13-13 13"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </Svg>
  );
}
