import { useMemo } from 'react';
import styles from './ContourField.module.css';

// The drawing's default canvas. The SVG covers its box and crops the overflow, so a box
// much wider than 4:3 should pass a matching width, or most hills get cropped away.
const DEFAULT_WIDTH = 800;
const HEIGHT = 600;
const POINTS_PER_RING = 96;

// A tiny seeded random number generator (a linear congruential generator).
// The same seed always produces the same numbers, so the server render and the browser
// render draw identical lines and React's hydration check passes.
// All intermediate values stay below 2^53, so plain JavaScript numbers are exact here.
export function createRandom(seed) {
  let state = seed % 2 ** 32;
  return function random() {
    state = (state * 1664525 + 1013904223) % 2 ** 32;
    return state / 2 ** 32;
  };
}

const MAX_PLACEMENT_TRIES = 40;

// One "hill": a center point, a lumpy outline shape, and a count of rings.
// Centers may sit slightly outside the frame so hills look cropped, like a map sheet.
function createPeak(random, width) {
  const peak = {
    x: width * (-0.05 + random() * 1.1),
    y: HEIGHT * (-0.05 + random() * 1.1),
    rings: 7 + Math.floor(random() * 7),
    spacing: 13 + random() * 7,
    // Pushing each ring's center a little further in one direction bunches the lines on
    // one side, which reads as a steep slope on a real topographic map.
    driftX: (random() - 0.5) * 5,
    driftY: (random() - 0.5) * 5,
    // Three sine waves of different frequency make the outline irregular.
    waves: [2, 3, 5].map((frequency) => ({
      frequency,
      amount: 0.04 + random() * 0.1,
      phase: random() * Math.PI * 2,
    })),
  };

  // The farthest any point of the outermost ring can reach from the center.
  const maxWobble = peak.waves.reduce((sum, wave) => sum + wave.amount, 0);
  const maxDrift = Math.hypot(peak.driftX, peak.driftY) * peak.rings;
  peak.reach = peak.spacing * peak.rings * (1 + maxWobble) + maxDrift;
  return peak;
}

// Real contour lines never cross, so a new hill is only kept if its outermost ring stays
// clear of every hill already placed. After enough failed tries the hill is skipped.
export function placePeaks(random, count, width = DEFAULT_WIDTH) {
  const placed = [];
  for (let p = 0; p < count; p += 1) {
    for (let attempt = 0; attempt < MAX_PLACEMENT_TRIES; attempt += 1) {
      const candidate = createPeak(random, width);
      const overlaps = placed.some(
        (other) =>
          Math.hypot(candidate.x - other.x, candidate.y - other.y) < candidate.reach + other.reach,
      );
      if (!overlaps) {
        placed.push(candidate);
        break;
      }
    }
  }
  return placed;
}

// Builds the SVG path for ring number `index` of a peak. Every ring uses the same outline
// shape scaled up, so neighboring rings never cross each other.
function ringPath(peak, index) {
  const radius = peak.spacing * (index + 1);
  const cx = peak.x + peak.driftX * index;
  const cy = peak.y + peak.driftY * index;
  const commands = [];

  for (let i = 0; i < POINTS_PER_RING; i += 1) {
    const angle = (i / POINTS_PER_RING) * Math.PI * 2;
    const wobble = peak.waves.reduce(
      (sum, wave) => sum + wave.amount * Math.sin(wave.frequency * angle + wave.phase),
      0,
    );
    const r = radius * (1 + wobble);
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    commands.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
  }

  return `${commands.join(' ')} Z`;
}

export function buildContours(seed, peakCount, width = DEFAULT_WIDTH) {
  const random = createRandom(seed);
  const rings = [];

  placePeaks(random, peakCount, width).forEach((peak, p) => {
    for (let i = 0; i < peak.rings; i += 1) {
      // Every fifth line is an "index contour", drawn heavier as on survey maps.
      rings.push({ key: `${p}-${i}`, d: ringPath(peak, i), isIndex: (i + 1) % 5 === 0 });
    }
  });

  return rings;
}

// Decorative topographic texture. Place it inside a positioned parent; it fills the
// parent and sits behind the content. Hidden from screen readers because it carries
// no information.
export default function ContourField({
  seed = 1,
  peaks = 3,
  width = DEFAULT_WIDTH,
  className = '',
}) {
  const rings = useMemo(() => buildContours(seed, peaks, width), [seed, peaks, width]);

  return (
    <div className={`${styles.field} ${className}`} aria-hidden="true">
      <svg
        viewBox={`0 0 ${width} ${HEIGHT}`}
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
      >
        {rings.map((ring) => (
          <path
            key={ring.key}
            d={ring.d}
            className={ring.isIndex ? styles.indexLine : styles.line}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
    </div>
  );
}
