import { expect, test } from 'vitest';
import { resultLines } from '../modules/run/result_panel.ts';
import { BOARDS, CHALK, STAMPS } from '../modules/run/theme.ts';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const v = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** The WCAG contrast of words on a ground. */
const contrast = (words: string, ground: string): number => {
  const [dark, light] = [luminance(words), luminance(ground)].sort((a, b) => a - b) as [number, number];
  return (light + 0.05) / (dark + 0.05);
};

test('every board has a contrast of at least 4.5 to 1 between its ground and the words on it', () => {
  for (const [id, { ground, lettering }] of Object.entries(BOARDS)) {
    expect(contrast(lettering, ground), id).toBeGreaterThan(4.5);
    expect(contrast(CHALK, ground), id).toBeGreaterThan(4.5);
  }
  // The line that says why a night could not be picked.
  expect(contrast('#ff9a8a', BOARDS['run:nightBoard'].ground)).toBeGreaterThan(4.5);
});

test('the way-bill has a row for each kind of stamp', () => {
  const rows = resultLines({ aboard: 1, delivered: 1, cleanSwaps: 0, lost: 1, score: 35, best: 170 }).map(([label]) => label);
  expect(rows).toEqual(expect.arrayContaining(Object.keys(STAMPS)));
});
