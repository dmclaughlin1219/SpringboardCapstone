import { describe, expect, it } from 'vitest';
import { buildContours, createRandom, placePeaks } from '@/components/ContourField/ContourField';

describe('createRandom', () => {
  it('returns the same sequence for the same seed', () => {
    const a = createRandom(42);
    const b = createRandom(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('returns numbers between 0 and 1', () => {
    const random = createRandom(7);
    for (let i = 0; i < 1000; i += 1) {
      const n = random();
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    }
  });
});

describe('placePeaks', () => {
  it("never places two hills whose outer rings could touch (contours don't cross)", () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const peaks = placePeaks(createRandom(seed), 4);
      for (let a = 0; a < peaks.length; a += 1) {
        for (let b = a + 1; b < peaks.length; b += 1) {
          const distance = Math.hypot(peaks[a].x - peaks[b].x, peaks[a].y - peaks[b].y);
          expect(distance).toBeGreaterThanOrEqual(peaks[a].reach + peaks[b].reach);
        }
      }
    }
  });
});

describe('buildContours', () => {
  it('draws identical lines for the same seed (so server and browser renders match)', () => {
    expect(buildContours(404, 3)).toEqual(buildContours(404, 3));
  });

  it('draws different terrain for different seeds', () => {
    expect(buildContours(1, 3)[0].d).not.toEqual(buildContours(2, 3)[0].d);
  });

  it('produces closed paths and marks every fifth ring as an index contour', () => {
    const rings = buildContours(404, 2);
    expect(rings.length).toBeGreaterThan(0);
    for (const ring of rings) {
      expect(ring.d.startsWith('M')).toBe(true);
      expect(ring.d.endsWith('Z')).toBe(true);
    }
    const ringNumber = (key) => Number(key.split('-')[1]) + 1;
    for (const ring of rings) {
      expect(ring.isIndex).toBe(ringNumber(ring.key) % 5 === 0);
    }
  });
});
