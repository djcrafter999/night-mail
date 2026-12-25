/**
 * Draws the placeholder countryside tiles: the ground the road map needs
 * that the template's placeholder tileset lacks. Issue 53 replaces them.
 *
 *   node art-scripts/countryside.mjs
 *   npx flagstone art tileset data/art-out/countryside.png --name countryside --blocking 4,6-9,12-16
 *
 * An import rewrites the .tileset.json: keep its moveCost, tags and light.
 */
import { scaleFor, tileSheet } from './lib/pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
const GRID = 16;
const CHALK = ['#cfc8b2', '#e2dcc8', '#b3ab94'];
const VERGE = ['#56843f', '#79a052', '#446b34'];
const EARTH = ['#6b4a30', '#80593a', '#4e3522'];
const SHALLOW = ['#6fa3b0', '#a9cdd2', '#c2b58c'];
const HEDGE = ['#23482a', '#3a6a38', '#15301c'];
const PLANK = ['#94734a', '#ad8a5c', '#5d452b'];

const sheet = tileSheet({ size: GRID, columns: 4, rows: 5 });

// 0 road
sheet.tile((t) => t.speckle(...CHALK, 1));
// 1 verge: grass with chalk dust and tufts
sheet.tile((t) => {
  t.speckle(...VERGE, 2, 0.14);
  for (const [x, y] of [[3, 4], [11, 2], [7, 10], [13, 13]]) t.set(x, y, CHALK[2]);
});
// 2 plough: furrows running west to east
sheet.tile((t) => {
  t.speckle(...EARTH, 3);
  for (let y = 1; y < GRID; y += 4) {
    t.rect(0, y, GRID, 1, EARTH[1]);
    t.rect(0, y + 1, GRID, 1, EARTH[2]);
  }
});
// 3 ford: shallow water over gravel
sheet.tile((t) => {
  t.speckle(...SHALLOW, 4, 0.1);
  for (const [x, y] of [[2, 3], [9, 7], [4, 12]]) t.rect(x, y, 4, 1, SHALLOW[1]);
});
// 4 hedge
sheet.tile((t) => t.speckle(...HEDGE, 5, 0.22));
// 5 bridge deck: planks across the road
sheet.tile((t) => {
  t.rect(0, 0, GRID, GRID, PLANK[0]);
  for (let x = 0; x < GRID; x += 4) {
    t.rect(x, 0, 1, GRID, PLANK[2]);
    t.rect(x + 1, 0, 1, GRID, PLANK[1]);
  }
});
// 6 post office counter
sheet.tile((t) => {
  t.rect(0, 0, GRID, GRID, PLANK[2]);
  t.rect(0, 1, GRID, 9, PLANK[0]);
  t.rect(0, 1, GRID, 1, PLANK[1]);
  t.rect(5, 3, 6, 4, CHALK[1]);
});
// 7 closed toll gate: white bars across a road that runs north to south
sheet.tile((t) => {
  t.speckle(...CHALK, 1);
  t.rect(0, 12, GRID, 2, CHALK[2]);
  for (const y of [4, 9]) {
    t.rect(0, y, GRID, 2, '#f7f4ea');
    t.rect(0, y + 2, GRID, 1, '#5a5348');
  }
  t.rect(7, 2, 2, 11, '#c0392b');
});
// 8 lodge wall with its bell
sheet.tile((t) => {
  t.rect(0, 0, GRID, GRID, '#6d6a66');
  for (let y = 3; y < GRID; y += 4) t.rect(0, y, GRID, 1, '#4b4946');
  t.rect(4, 2, 8, 1, PLANK[2]);
  t.rect(7, 3, 2, 2, PLANK[2]);
  t.rect(6, 5, 4, 4, '#e0b23c');
  t.rect(5, 9, 6, 2, '#f3d06a');
  t.rect(7, 11, 2, 2, '#8a6414');
});
// 9 fallen branch: a crossed tangle of boughs and leaves, so that it can lie either way across the road
sheet.tile((t) => {
  t.speckle(...CHALK, 1);
  for (let i = 0; i < GRID; i++) {
    t.rect(i, Math.min(GRID - 2, Math.floor(i * 0.6) + 3), 1, 3, i % 4 ? EARTH[1] : EARTH[2]);
    t.rect(Math.min(GRID - 2, Math.floor((GRID - 1 - i) * 0.6) + 3), i, 2, 1, i % 5 ? EARTH[0] : EARTH[2]);
  }
  for (const [x, y] of [[0, 9], [2, 0], [10, 1], [12, 9], [5, 12], [6, 5]]) {
    t.rect(x, y, 4, 3, HEDGE[0]);
    t.rect(x + 1, y, 2, 1, VERGE[1]);
    t.set(x + 3, y + 2, HEDGE[2]);
  }
});
// 10 marsh: wet grass with pools
sheet.tile((t) => {
  t.speckle('#4d6b4a', '#6c8a5a', '#35503c', 6, 0.2);
  for (const [x, y] of [[1, 3], [9, 6], [4, 11]]) t.rect(x, y, 5, 2, SHALLOW[0]);
});
// 11 plank causeway: planks across a path that runs north to south
sheet.tile((t) => {
  t.rect(0, 0, GRID, GRID, PLANK[0]);
  for (let y = 0; y < GRID; y += 4) {
    t.rect(0, y, GRID, 1, PLANK[2]);
    t.rect(0, y + 1, GRID, 1, PLANK[1]);
  }
});
// 12 cottage wall with a lit window, on the grey of the placeholder's wall
sheet.tile((t) => {
  t.rect(0, 0, GRID, GRID, '#6d6a66');
  for (let y = 3; y < GRID; y += 4) t.rect(0, y, GRID, 1, '#4b4946');
  t.rect(3, 3, 10, 10, PLANK[2]);
  t.rect(4, 4, 8, 8, '#f0a53a');
  t.rect(5, 5, 6, 5, '#ffd27a');
  t.rect(7, 4, 2, 8, PLANK[2]);
  t.rect(4, 7, 8, 1, PLANK[2]);
});
/** A swing bar: a long striped pole on trestles, unlike the toll gate's two white rails. */
const POLE = ['#f7f4ea', '#c0392b', '#5a5348'];
// 13 swing bar lying west to east
sheet.tile((t) => {
  t.speckle(...CHALK, 1);
  t.rect(0, 12, GRID, 1, CHALK[2]);
  for (const x of [3, 12]) t.rect(x, 8, 2, 5, PLANK[2]);
  for (let x = 0; x < GRID; x += 8) {
    t.rect(x, 5, 4, 3, POLE[0]);
    t.rect(x + 4, 5, 4, 3, POLE[1]);
  }
  t.rect(0, 8, GRID, 1, POLE[2]);
});
// 14 the same, north to south
sheet.tile((t) => {
  t.speckle(...CHALK, 1);
  t.rect(11, 0, 1, GRID, CHALK[2]);
  for (const y of [3, 12]) t.rect(5, y, 6, 2, PLANK[2]);
  for (let y = 0; y < GRID; y += 8) {
    t.rect(6, y, 3, 4, POLE[0]);
    t.rect(6, y + 4, 3, 4, POLE[1]);
  }
  t.rect(9, 0, 1, GRID, POLE[2]);
});
// 15 the post it hangs on, in the verge
sheet.tile((t) => {
  t.speckle(...VERGE, 2, 0.14);
  t.rect(4, 13, 9, 2, VERGE[2]);
  t.rect(5, 2, 6, 12, PLANK[0]);
  t.rect(5, 2, 1, 12, PLANK[1]);
  t.rect(10, 2, 1, 12, PLANK[2]);
  t.rect(4, 1, 8, 2, POLE[1]);
  t.rect(4, 7, 8, 2, POLE[2]);
});
// 16 washout: the road gone, brown water and stones in the hole
sheet.tile((t) => {
  t.speckle(...EARTH, 7, 0.16);
  for (const [x, y, w] of [[0, 3, 9], [6, 6, 10], [0, 10, 7], [8, 12, 8]]) {
    t.rect(x, y, w, 2, '#3f6470');
    t.rect(x + 1, y, Math.max(1, w - 4), 1, SHALLOW[0]);
  }
  for (const [x, y] of [[11, 2], [3, 7], [12, 9], [2, 13]]) {
    t.rect(x, y, 3, 2, CHALK[0]);
    t.rect(x, y + 1, 3, 1, CHALK[2]);
  }
});

sheet.canvas.save('data/art-out/countryside.png', scaleFor(TILE, GRID));
