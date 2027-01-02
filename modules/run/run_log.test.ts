import { expect, test } from 'vitest';
import { type LoggedRun, logText, totalsAfter } from './run_log.ts';

const finished: LoggedRun = {
  atQuay: true,
  bags: 12,
  aboard: 5,
  delivered: 4,
  lost: 1,
  cleanSwaps: 3,
  gates: { 'Hartle Bar': { roadTile: 150, tightestMs: 9000 }, 'Quay Bar': { roadTile: 2320, tightestMs: 2500 } },
};
const stopped: LoggedRun = {
  atQuay: false,
  bags: 12,
  aboard: 1,
  delivered: 0,
  lost: 0,
  cleanSwaps: 0,
  stop: 'Nettle Bar, road tile 650',
  gates: { 'Hartle Bar': { roadTile: 150, tightestMs: 4050 } },
};

test('totals add up runs, count each place a coach stopped at and keep the tightest time at each gate', () => {
  const totals = [stopped, finished, stopped].reduce<ReturnType<typeof totalsAfter> | undefined>(totalsAfter, undefined);
  expect(totals).toEqual({
    version: 1,
    runs: 3,
    atQuay: 1,
    bags: 36,
    aboard: 7,
    delivered: 4,
    lost: 1,
    cleanSwaps: 3,
    stops: { 'Nettle Bar, road tile 650': 2 },
    gates: { 'Hartle Bar': { roadTile: 150, tightestMs: 4050 }, 'Quay Bar': { roadTile: 2320, tightestMs: 2500 } },
  });
});

test('the log is a table with a row for each night and crew size, and a dash for a gate no coach came to', () => {
  expect(logText([])).toBe('No run has ended yet.');
  const text = logText([
    { night: 'A Fine Night', crew: 2, totals: totalsAfter(undefined, stopped) },
    { night: 'No Moon', crew: 5, totals: totalsAfter(undefined, finished) },
  ]);
  expect(text.split('\n')).toEqual([
    'Night         Crew  Runs  At quay  Stopped  Bags  Aboard  Delivered  Lost  Left  Clean swaps',
    'A Fine Night     2     1        0        1    12       1          0     0    11            0',
    'No Moon          5     1        1        0    12       5          4     1     2            3',
    '',
    'What stopped the coach',
    'Night         Crew  Runs  Stopped at',
    'A Fine Night     2     1  Nettle Bar, road tile 650',
    '',
    'Tightest gates: seconds a gate had stood open when the horses came to it',
    'Night         Crew  Hartle Bar  Quay Bar',
    'A Fine Night     2         4.0         -',
    'No Moon          5         9.0       2.5',
  ]);
});
