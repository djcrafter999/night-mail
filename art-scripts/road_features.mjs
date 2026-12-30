/**
 * Draws the tiles that the `roadworks` module puts on the road during a run:
 * the closed toll gate, the fallen branch, the swing bar and the washout.
 *
 *   node art-scripts/road_features.mjs
 *
 * `modules/roadworks/shared.ts` names them by index: add new ones at the end.
 * Placeholders until issue 54 redraws them.
 */
import { noise } from './lib/pixelkit.mjs';
import { fill, GRID, ground, tileSet } from './lib/tileset.mjs';

const CHALK = ['#d8d1bc', '#ebe5d3', '#bdb49c']; // the road and the verge are countryside.mjs's
const VERGE = ['#5b7a41', '#7c9551', '#466336'];
const EARTH = ['#6a4931', '#83603f', '#4b3323'];
const HEDGE = ['#24502f', '#3a7040', '#173822'];
const PLANK = ['#8d6d46', '#a98757', '#5a4229'];
const WATER = '#2f5f7d';
const POLE = ['#f7f4ea', '#c0392b', '#5a5348'];
const SOLID = { blocksMove: true };

const chalk = ground(CHALK, 1);
const set = tileSet('road_features');

/** 0: a closed toll gate, on a road that runs north to south. */
set.tile('gate', (t) => {
  fill(t, chalk);
  t.rect(0, 12, GRID, 2, CHALK[2]);
  for (const y of [4, 9]) {
    t.rect(0, y, GRID, 2, '#f7f4ea');
    t.rect(0, y + 2, GRID, 1, '#5a5348');
  }
  t.rect(7, 2, 2, 11, '#c0392b');
}, SOLID);
/** 1: a fallen branch, which can lie either way across the road. */
set.tile('branch', (t) => {
  fill(t, chalk);
  for (let i = 0; i < GRID; i++) {
    t.rect(i, Math.min(GRID - 2, Math.floor(i * 0.6) + 3), 1, 3, i % 4 ? EARTH[1] : EARTH[2]);
    t.rect(Math.min(GRID - 2, Math.floor((GRID - 1 - i) * 0.6) + 3), i, 2, 1, i % 5 ? EARTH[0] : EARTH[2]);
  }
  for (const [x, y] of [[0, 9], [2, 0], [10, 1], [12, 9], [5, 12], [6, 5]]) {
    t.rect(x, y, 4, 3, HEDGE[0]);
    t.rect(x + 1, y, 2, 1, VERGE[1]);
    t.set(x + 3, y + 2, HEDGE[2]);
  }
}, SOLID);
/** 2: a swing bar lying west to east. */
set.tile('barEast', (t) => {
  fill(t, chalk);
  t.rect(0, 12, GRID, 1, CHALK[2]);
  for (const x of [3, 12]) t.rect(x, 8, 2, 5, PLANK[2]);
  for (let x = 0; x < GRID; x += 8) {
    t.rect(x, 5, 4, 3, POLE[0]);
    t.rect(x + 4, 5, 4, 3, POLE[1]);
  }
  t.rect(0, 8, GRID, 1, POLE[2]);
}, SOLID);
/** 3: the same, north to south. */
set.tile('barSouth', (t) => {
  fill(t, chalk);
  t.rect(11, 0, 1, GRID, CHALK[2]);
  for (const y of [3, 12]) t.rect(5, y, 6, 2, PLANK[2]);
  for (let y = 0; y < GRID; y += 8) {
    t.rect(6, y, 3, 4, POLE[0]);
    t.rect(6, y + 4, 3, 4, POLE[1]);
  }
  t.rect(9, 0, 1, GRID, POLE[2]);
}, SOLID);
/** 4: the post it hangs on, in the verge. */
set.tile('barPost', (t) => {
  fill(t, ground(VERGE, 22, 0.16));
  t.rect(4, 13, 9, 2, VERGE[2]);
  t.rect(5, 2, 6, 12, PLANK[0]);
  t.rect(5, 2, 1, 12, PLANK[1]);
  t.rect(10, 2, 1, 12, PLANK[2]);
  t.rect(4, 1, 8, 2, POLE[1]);
  t.rect(4, 7, 8, 2, POLE[2]);
}, SOLID);
/** 5: the road washed away. */
set.tile('washout', (t) => {
  fill(t, ground(EARTH, 7, 0.16));
  for (const [x, y, w] of [[0, 3, 9], [6, 6, 10], [0, 10, 7], [8, 12, 8]]) {
    t.rect(x, y, w, 2, WATER);
    t.rect(x + 1, y, Math.max(1, w - 4), 1, '#6697a2');
  }
  for (const [x, y] of [[11, 2], [3, 7], [12, 9], [2, 13]]) {
    t.rect(x, y, 3, 2, CHALK[0]);
    t.rect(x, y + 1, 3, 1, CHALK[2]);
  }
}, SOLID);
/** 6: a stone block, for anything else that must block a road tile. */
set.tile('block', (t) => {
  fill(t, chalk);
  t.rect(1, 3, 14, 12, '#5b564e');
  t.rect(1, 2, 13, 11, '#837d72');
  t.rect(1, 2, 13, 2, '#a29b8c');
  for (let x = 3; x < 12; x += 4) t.set(x, 5 + Math.floor(noise(x, 1, 3) * 6), '#5b564e');
}, SOLID);

set.save();
