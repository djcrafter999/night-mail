/**
 * Draws the placeholder countryside tiles: the ground the road map needs
 * that the template's placeholder tileset lacks. Issue 53 replaces them.
 *
 *   node art-scripts/countryside.mjs
 *   npx flagstone art tileset data/art-out/countryside.png --name countryside --blocking 4,6
 *
 * An import rewrites the .tileset.json: keep its moveCost and tags.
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

const sheet = tileSheet({ size: GRID, columns: 4, rows: 2 });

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

sheet.canvas.save('data/art-out/countryside.png', scaleFor(TILE, GRID));
