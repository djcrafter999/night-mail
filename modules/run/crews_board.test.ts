import { expect, test } from 'vitest';
import { BOARD_RUNS, boardAfter, crewClass, type SavedRun } from './crews_board.ts';

const run = (score: number, name = 'wren'): SavedRun => ({ score, crew: [{ character: name, name }] });

test('R26: crews of 2 or 3 and crews of 4 or 5 are apart, and one player is in neither', () => {
  expect([1, 2, 3, 4, 5].map(crewClass)).toEqual([undefined, 'small', 'small', 'large', 'large']);
});

test('the board keeps the ten best in order, and of equal scores the older run is ahead', () => {
  const full = [100, 90, 80, 70, 60, 50, 40, 30, 20, 10].reduce<SavedRun[]>((runs, score) => boardAfter(runs, run(score)), []);
  expect(full).toHaveLength(BOARD_RUNS);
  expect(boardAfter(full, run(90, 'new')).slice(0, 4)).toEqual([run(100), run(90), run(90, 'new'), run(80)]);
  // A tie with the last run does not push it off.
  expect(boardAfter(full, run(10, 'new'))).toEqual(full);
  expect(boardAfter(full, run(15, 'new')).at(-1)).toEqual(run(15, 'new'));
});
