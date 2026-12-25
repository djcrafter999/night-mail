import { expect, test } from 'vitest';
import { progressAfter } from './night_progress.ts';
import { lampOf } from './score.ts';
import { Progress } from './shared.ts';

const NIGHT_1 = { id: 'night-mail:night_1', night: 1 };
const none = { opened: [], best: {} };
const result = (score: number, bagsDone = 12, { best, bags } = { best: 170, bags: 12 }) => {
  const lamp = lampOf({ score, best, atQuay: true });
  const [aboard, delivered] = [Math.min(6, bagsDone), Math.max(0, bagsDone - 6)];
  return { aboard, delivered, cleanSwaps: 0, lost: 0, atQuay: true, score, best, bags, ...(lamp !== undefined && { lamp }) };
};

test('R20: 60 percent of the bags aboard or delivered open the next night, whatever the score', () => {
  expect(progressAfter(none, NIGHT_1, result(100, 8)).opened).toEqual([2]);
  expect(progressAfter(none, NIGHT_1, result(170, 7)).opened).toEqual([]);
  // 11 of 18 is over 60 percent, 10 is not.
  expect(progressAfter(none, NIGHT_1, result(100, 11, { best: 230, bags: 18 })).opened).toEqual([2]);
  expect(progressAfter(none, NIGHT_1, result(100, 10, { best: 230, bags: 18 })).opened).toEqual([]);
});

test('a worse run takes nothing away, and nothing is listed twice', () => {
  const good = progressAfter(none, NIGHT_1, result(140));
  expect(good).toEqual({ opened: [2], best: { [NIGHT_1.id]: { score: 140, lamp: 'brass' } } });
  expect(progressAfter(good, NIGHT_1, result(20, 0))).toEqual(good);
  expect(progressAfter(good, NIGHT_1, result(170)).best[NIGHT_1.id]).toEqual({ score: 170, lamp: 'gold' });
});

test('the best score and the best lamp may come from crews of different sizes', () => {
  // 165 of 170 is gold; 180 of 230 is more points but only tin.
  const small = progressAfter(none, NIGHT_1, result(165));
  const large = progressAfter(small, NIGHT_1, result(180, 12, { best: 230, bags: 18 }));
  expect(large.best[NIGHT_1.id]).toEqual({ score: 180, lamp: 'gold' });
});

test('a finished run below every lamp is kept with its score and no lamp', () => {
  const saved = progressAfter(none, NIGHT_1, result(20, 0));
  expect(saved).toEqual({ opened: [], best: { [NIGHT_1.id]: { score: 20 } } });
  expect(Progress.schema.parse(saved)).toEqual(saved);
});
