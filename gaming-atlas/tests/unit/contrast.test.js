import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Reads every `--name: light-dark(#light, #dark)` or `--name: #hex` token from tokens.css,
// so this test always checks the colors the site actually uses.
function readColorTokens() {
  const css = readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8');
  const tokens = {};
  const themed = /(--[\w-]+):\s*light-dark\((#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\)/gi;
  const plain = /(--[\w-]+):\s*(#[0-9a-f]{6})\s*;/gi;
  for (const [, name, light, dark] of css.matchAll(themed)) tokens[name] = { light, dark };
  for (const [, name, value] of css.matchAll(plain)) tokens[name] = { light: value, dark: value };
  return tokens;
}

// WCAG 2.x relative luminance and contrast ratio.
// https://www.w3.org/TR/WCAG21/#dfn-relative-luminance
function luminance(hex) {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const tokens = readColorTokens();

// [foreground, background, minimum ratio]. 4.5 is AA for normal text; 3 is AA for
// focus indicators and other non-text UI.
const pairs = [
  ['--color-text', '--color-bg', 4.5],
  ['--color-text', '--color-surface', 4.5],
  ['--color-text-muted', '--color-bg', 4.5],
  ['--color-text-muted', '--color-surface', 4.5],
  ['--color-accent-text', '--color-bg', 4.5],
  ['--color-accent-text', '--color-surface', 4.5],
  ['--color-link', '--color-bg', 4.5],
  ['--color-link', '--color-surface', 4.5],
  ['--color-on-accent', '--color-accent', 4.5],
  ['--color-played-text', '--color-bg', 4.5],
  ['--color-played-text', '--color-surface', 4.5],
  ['--color-playing-text', '--color-bg', 4.5],
  ['--color-playing-text', '--color-surface', 4.5],
  ['--color-want-text', '--color-bg', 4.5],
  ['--color-want-text', '--color-surface', 4.5],
  ['--color-focus', '--color-bg', 3],
  ['--color-focus', '--color-surface', 3],
  ['--color-rating-edge', '--color-bg', 3],
  ['--color-rating-edge', '--color-surface', 3],
  ['--color-rating-empty', '--color-bg', 3],
  ['--color-rating-empty', '--color-surface', 3],
  ['--color-emblem', '--color-bg', 3],
  ['--color-emblem', '--color-surface', 3],
];

describe('color tokens meet WCAG AA', () => {
  for (const theme of ['light', 'dark']) {
    for (const [fg, bg, minimum] of pairs) {
      it(`${theme}: ${fg} on ${bg} is at least ${minimum}:1`, () => {
        expect(tokens[fg], `${fg} missing from tokens.css`).toBeDefined();
        expect(tokens[bg], `${bg} missing from tokens.css`).toBeDefined();
        const ratio = contrast(tokens[fg][theme], tokens[bg][theme]);
        expect(ratio).toBeGreaterThanOrEqual(minimum);
      });
    }
  }
});
