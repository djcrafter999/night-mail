import { expect, test } from 'vitest';
import { bestScore, scoreOf } from './score.ts';

const nothing = { aboard: 0, delivered: 0, cleanSwaps: 0, lost: 0, atQuay: false };

test('R19: each part of the score counts what the rule says', () => {
  expect(scoreOf(nothing)).toBe(0);
  expect(scoreOf({ ...nothing, aboard: 1 })).toBe(10);
  expect(scoreOf({ ...nothing, delivered: 1 })).toBe(10);
  expect(scoreOf({ ...nothing, aboard: 1, cleanSwaps: 1 })).toBe(15);
  expect(scoreOf({ ...nothing, atQuay: true })).toBe(20);
  expect(scoreOf({ ...nothing, atQuay: true, lost: 3 })).toBe(5);
});

test('R19: the score never goes below zero', () => {
  expect(scoreOf({ ...nothing, lost: 1 })).toBe(0);
  expect(scoreOf({ ...nothing, aboard: 1, lost: 5 })).toBe(0);
});

test("the best score follows the night's bags: 170 for 12, 230 for 18", () => {
  expect(bestScore({ upBags: 6, downBags: 6 })).toBe(170);
  expect(bestScore({ upBags: 12, downBags: 6 })).toBe(230);
  // A crew of four has two up bags at two of the six offices (R21).
  expect(bestScore({ upBags: 8, downBags: 6 })).toBe(190);
  expect(bestScore({ upBags: 0, downBags: 0 })).toBe(20);
});
