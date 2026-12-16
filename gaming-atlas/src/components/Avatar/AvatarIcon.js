// The drawings for the avatar icons listed in src/lib/avatars.js. Each is drawn on a
// 24-unit grid with round-capped strokes, in the same hand as the site's other icons.
// Always decorative: the member's username is shown next to their avatar.

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

// Eight spokes every 45 degrees, from the hub out past the rim to a handle.
function wheelSpokes() {
  const parts = [];
  for (let k = 0; k < 8; k += 1) {
    const angle = (k * Math.PI) / 4;
    const at = (radius) =>
      `${(12 + radius * Math.sin(angle)).toFixed(2)} ${(12 - radius * Math.cos(angle)).toFixed(2)}`;
    parts.push(`M${at(2.2)} L${at(9)}`);
  }
  return parts.join(' ');
}

const WHEEL_SPOKES = wheelSpokes();
const WHEEL_HANDLES = Array.from({ length: 8 }, (_, k) => {
  const angle = (k * Math.PI) / 4;
  return { cx: 12 + 9.7 * Math.sin(angle), cy: 12 - 9.7 * Math.cos(angle) };
});

const DRAWINGS = {
  compass: (
    <>
      <circle cx="12" cy="12" r="9" {...stroke} />
      <path d="M5.2 12h1.4M17.4 12h1.4M12 5.2v.4M12 18.4v.4" {...stroke} />
      <path d="M12 5.6 14.3 12H9.7z" fill="currentColor" />
      <path d="M9.7 12 12 18.4 14.3 12" {...stroke} strokeWidth="1.4" />
    </>
  ),
  map: (
    <>
      <rect x="4" y="3.5" width="16" height="3.6" rx="1.8" {...stroke} />
      <rect x="4" y="16.9" width="16" height="3.6" rx="1.8" {...stroke} />
      <path d="M6 7.1v9.8M18 7.1v9.8" {...stroke} />
      <path
        d="M8.4 14.6c1.6-.4 2.6-1.4 3.1-2.6.4-1 1.2-1.6 2.2-1.8"
        {...stroke}
        strokeWidth="1.3"
        strokeDasharray="1.4 1.6"
      />
      <path d="m14.6 8.6 2 2m0-2-2 2" {...stroke} strokeWidth="1.5" />
    </>
  ),
  spyglass: (
    <g transform="rotate(-32 12 12)">
      <rect x="2.5" y="10.4" width="4" height="3.2" rx="0.6" {...stroke} />
      <rect x="6.5" y="9.6" width="6" height="4.8" rx="0.6" {...stroke} />
      <rect x="12.5" y="8.6" width="9" height="6.8" rx="0.8" {...stroke} />
      <path d="M19.5 8.6v6.8" {...stroke} />
    </g>
  ),
  'ships-wheel': (
    <>
      <circle cx="12" cy="12" r="6.4" {...stroke} />
      <circle cx="12" cy="12" r="2.2" {...stroke} />
      <path d={WHEEL_SPOKES} {...stroke} />
      {WHEEL_HANDLES.map(({ cx, cy }) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.2" fill="currentColor" />
      ))}
    </>
  ),
  crossbow: (
    <>
      <path d="M3.5 10C7 5.6 17 5.6 20.5 10" {...stroke} />
      <path d="M3.5 10 12 13l8.5-3" {...stroke} strokeWidth="1.2" />
      <path d="M12 4.6V20" {...stroke} />
      <path d="M12 2.2 13.6 5h-3.2z" fill="currentColor" />
      <rect x="10.6" y="14.4" width="2.8" height="6.4" rx="1" fill="currentColor" />
      <path d="m13.6 15.6 1.6 1.9" {...stroke} strokeWidth="1.4" />
    </>
  ),
  bow: (
    <>
      <path d="M10 3c7.2 3.6 7.2 14.4 0 18" {...stroke} />
      <path d="M10 3 6 12l4 9" {...stroke} strokeWidth="1.2" />
      <path d="M6 12h14" {...stroke} />
      <path d="m22 12-3.6-2.3v4.6z" fill="currentColor" />
      <path d="m8.6 12-1.8-2M8.6 12l-1.8 2" {...stroke} strokeWidth="1.4" />
    </>
  ),
  sword: (
    <g transform="rotate(45 12 12)">
      <path d="M12 1.8 13.7 4v10.6h-3.4V4z" {...stroke} />
      <path d="M12 5v8" {...stroke} strokeWidth="1.1" />
      <path d="M7.4 15.4h9.2" {...stroke} strokeWidth="2.2" />
      <path d="M12 16.4v3.6" {...stroke} strokeWidth="2.2" />
      <circle cx="12" cy="21.3" r="1.3" fill="currentColor" />
    </g>
  ),
  shield: (
    <>
      <path
        d="M12 2.8 19.5 5.5V11c0 4.8-3.2 8.3-7.5 10.2C7.7 19.3 4.5 15.8 4.5 11V5.5z"
        {...stroke}
      />
      <path d="M12 7.2 13 11l3.8 1-3.8 1-1 3.8-1-3.8-3.8-1 3.8-1z" fill="currentColor" />
    </>
  ),
  anchor: (
    <>
      <circle cx="12" cy="4.6" r="1.9" {...stroke} />
      <path d="M12 6.5v14M8.4 9.4h7.2" {...stroke} />
      <path d="M4.4 13.2c.6 4.4 4 7.3 7.6 7.3s7-2.9 7.6-7.3" {...stroke} />
      <path d="M2.8 15 4.4 12.7l2.2 1.5M21.2 15l-1.6-2.3-2.2 1.5" {...stroke} />
    </>
  ),
  lantern: (
    <>
      <path d="M9.6 5c0-3 4.8-3 4.8 0" {...stroke} strokeWidth="1.4" />
      <path d="M8 5h8l-1 2H9z" {...stroke} />
      <rect x="8" y="7" width="8" height="11" rx="1" {...stroke} />
      <path d="M7 18h10l-1 2.6H8z" {...stroke} />
      <path
        d="M12 9.4c1.4 1.6 2.1 2.7 2.1 4a2.1 2.1 0 0 1-4.2 0c0-1.3.7-2.4 2.1-4z"
        fill="currentColor"
      />
    </>
  ),
  key: (
    <g transform="rotate(-40 12 12)">
      <circle cx="5.8" cy="12" r="3.4" {...stroke} />
      <circle cx="5.8" cy="12" r="1.1" fill="currentColor" />
      <path d="M9.2 12H21.5" {...stroke} />
      <path d="M17 12v3.4M20.2 12v4.2M17 15.4h1.6" {...stroke} />
    </g>
  ),
  potion: (
    <>
      <rect x="9.8" y="2.2" width="4.4" height="2.6" rx="0.6" fill="currentColor" />
      <path d="M10.5 4.8v4.4a6.5 6.5 0 1 0 3 0V4.8" {...stroke} />
      <path d="M6.8 15.4h10.4a5.2 5.2 0 0 1-10.4 0z" fill="currentColor" />
      <circle cx="13.6" cy="12.4" r="0.9" {...stroke} strokeWidth="1.2" />
    </>
  ),
};

export default function AvatarIcon({ icon, size = 24, className }) {
  const drawing = DRAWINGS[icon];
  if (!drawing) return null;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {drawing}
    </svg>
  );
}
