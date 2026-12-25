/**
 * Draws the placeholder tiles of the inn yard: what the yard map needs that
 * the other tilesets lack. Issue 53 replaces them.
 *
 *   node art-scripts/yard.mjs
 *   npx flagstone art tileset data/art-out/yard.png --name yard --blocking 1-19
 */
import { scaleFor, tileSheet } from './lib/pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
const GRID = 16;
const COBBLE = ['#7d7a78', '#94918d', '#5f5c5b'];
const PLASTER = ['#d8cba8', '#e8ddc0', '#bfb08a'];
const TIMBER = ['#4a3324', '#63462f', '#33221a'];
const SLATE = ['#4a5464', '#5c6779', '#363e4c'];
const PLANK = ['#94734a', '#ad8a5c', '#5d452b'];
const STONE = ['#8b8578', '#a39c8d', '#635e54'];
const GLOW = ['#ffc65c', '#fff0b0'];
const PAPER = '#f1ead6';
const INK = '#3b352e';
const HAY = ['#d1aa4a', '#e8c869', '#a07f30'];
const IRON = '#26262b';

const sheet = tileSheet({ size: GRID, columns: 5, rows: 4 });

const cobbles = (t) => {
  t.rect(0, 0, GRID, GRID, COBBLE[2]);
  for (let row = 0; row < 4; row++)
    for (let i = -1; i < 4; i++) {
      const x = i * 4 + (row % 2) * 2;
      for (const [dx, w, dy, h, c] of [[0, 3, 0, 3, COBBLE[0]], [0, 2, 0, 1, COBBLE[1]]])
        for (let px = x + dx; px < x + dx + w; px++)
          for (let py = row * 4 + dy; py < row * 4 + dy + h; py++) t.set((px + GRID) % GRID, py, c);
    }
};
/** The inn's front: plaster with a beam along the top and the foot. */
const front = (t) => {
  t.speckle(...PLASTER, 1, 0.05);
  t.rect(0, 0, GRID, 2, TIMBER[0]);
  t.rect(0, 14, GRID, 2, TIMBER[0]);
};
/** A board hung on the inn's front, one tile of two. `left` says which. */
const board = (t, left, face, frame) => {
  front(t);
  const x = left ? 1 : 0;
  t.rect(x, 2, GRID - 1, 12, frame);
  t.rect(left ? x + 2 : 0, 4, GRID - 3, 8, face);
};

// 0 cobbles
sheet.tile(cobbles);
// 1 inn front
sheet.tile(front);
// 2 lit window
sheet.tile((t) => {
  front(t);
  t.rect(2, 3, 12, 10, TIMBER[0]);
  t.rect(3, 4, 10, 8, GLOW[0]);
  t.rect(4, 5, 4, 3, GLOW[1]);
  t.rect(7, 4, 2, 8, TIMBER[1]);
  t.rect(3, 8, 10, 1, TIMBER[1]);
});
// 3 inn door
sheet.tile((t) => {
  front(t);
  t.rect(2, 1, 12, 15, TIMBER[2]);
  t.rect(3, 2, 10, 14, '#7a2f2a');
  t.rect(5, 3, 6, 4, GLOW[0]);
  t.rect(11, 9, 1, 2, GLOW[0]);
});
// 4 the stopped clock
sheet.tile((t) => {
  front(t);
  t.ellipse(7.5, 7.5, 6, 6, TIMBER[2]);
  t.ellipse(7.5, 7.5, 5, 5, PAPER);
  t.rect(7, 4, 1, 4, INK);
  t.rect(7, 7, 4, 1, INK);
});
// 5 slate roof
sheet.tile((t) => {
  t.rect(0, 0, GRID, GRID, SLATE[0]);
  for (let y = 3; y < GRID; y += 4) t.rect(0, y, GRID, 1, SLATE[2]);
  for (let y = 0; y < GRID; y += 4) for (let x = (y / 4) % 2 ? 3 : 7; x < GRID; x += 8) t.rect(x, y, 1, 3, SLATE[1]);
});
// 6 stone: the yard wall and the stable
sheet.tile((t) => {
  t.rect(0, 0, GRID, GRID, STONE[2]);
  for (let row = 0; row < 4; row++)
    for (let x = row % 2 ? -4 : 0; x < GRID; x += 8) {
      t.rect(Math.max(0, x), row * 4, x < 0 ? 3 : 7, 3, STONE[0]);
      t.rect(Math.max(0, x), row * 4, x < 0 ? 3 : 7, 1, STONE[1]);
    }
});
// 7 stable arch, left of the opening; 8 the dark inside; 9 right of it
const arch = (t, left) => {
  t.rect(0, 0, GRID, GRID, IRON);
  for (let y = 0; y < GRID; y++) {
    const w = Math.max(4, 12 - y);
    t.rect(left ? 0 : GRID - w, y, w, 1, y % 4 === 3 ? STONE[2] : STONE[1]);
  }
};
sheet.tile((t) => arch(t, true));
sheet.tile((t) => {
  t.rect(0, 0, GRID, GRID, IRON);
  t.rect(0, 0, GRID, 3, STONE[1]);
  t.rect(0, 3, GRID, 1, STONE[2]);
  t.rect(0, 14, GRID, 2, HAY[2]);
});
sheet.tile((t) => arch(t, false));
// 10 brazier
sheet.tile((t) => {
  cobbles(t);
  t.rect(3, 8, 10, 4, IRON);
  t.rect(4, 12, 1, 3, IRON);
  t.rect(11, 12, 1, 3, IRON);
  t.rect(4, 6, 8, 2, '#d8431f');
  t.rect(5, 3, 2, 4, '#f3812c');
  t.rect(8, 1, 2, 6, '#f3812c');
  t.rect(8, 4, 1, 3, GLOW[1]);
  t.rect(5, 9, 1, 2, '#f3812c');
  t.rect(9, 9, 1, 2, '#f3812c');
});
// 11 and 12 the night board: a black board with the nights chalked on it and a moon
sheet.tile((t) => {
  board(t, true, '#22303a', PLANK[0]);
  t.ellipse(6, 7, 2, 2, GLOW[1]);
  t.rect(10, 6, 5, 1, PAPER);
  t.rect(10, 9, 5, 1, PAPER);
});
sheet.tile((t) => {
  board(t, false, '#22303a', PLANK[0]);
  t.rect(1, 6, 8, 1, PAPER);
  t.rect(1, 9, 10, 1, PAPER);
});
// 13 and 14 the best-crews board: green, with a gold lamp
sheet.tile((t) => {
  board(t, true, '#2f5a3c', PLANK[2]);
  t.rect(5, 6, 3, 4, '#f3d06a');
  t.rect(6, 5, 1, 1, '#f3d06a');
  t.rect(10, 6, 5, 1, PAPER);
  t.rect(10, 9, 5, 1, PAPER);
});
sheet.tile((t) => {
  board(t, false, '#2f5a3c', PLANK[2]);
  t.rect(1, 6, 9, 1, PAPER);
  t.rect(1, 9, 7, 1, PAPER);
});
// 15 notice wall: papers pinned to planks
sheet.tile((t) => {
  front(t);
  t.rect(0, 2, GRID, 12, PLANK[0]);
  t.rect(0, 7, GRID, 1, PLANK[2]);
  for (const [x, y, w, h] of [[2, 3, 5, 6], [9, 5, 5, 7]]) {
    t.rect(x, y, w, h, PAPER);
    t.rect(x + 1, y + 2, w - 2, 1, INK);
    t.rect(x + 1, y + 4, w - 2, 1, INK);
    t.rect(x + 2, y, 1, 1, '#c0392b');
  }
});
// 16 gate post with a lamp on it
sheet.tile((t) => {
  cobbles(t);
  t.rect(3, 4, 10, 12, STONE[2]);
  t.rect(4, 5, 8, 10, STONE[1]);
  t.rect(5, 0, 6, 5, IRON);
  t.rect(6, 1, 4, 3, GLOW[0]);
});
// 17 barrel
sheet.tile((t) => {
  cobbles(t);
  t.ellipse(7.5, 8, 5, 6.5, PLANK[2]);
  t.ellipse(7.5, 8, 4, 6, PLANK[0]);
  t.rect(3, 5, 10, 1, IRON);
  t.rect(3, 11, 10, 1, IRON);
});
// 18 hay
sheet.tile((t) => {
  cobbles(t);
  t.speckle(...HAY, 7, 0.2);
  for (const y of [0, 15]) t.rect(0, y, GRID, 1, HAY[2]);
  for (const x of [4, 11]) t.rect(x, 0, 1, GRID, PLANK[2]);
});
// 19 horse trough
sheet.tile((t) => {
  cobbles(t);
  t.rect(0, 3, GRID, 11, STONE[2]);
  t.rect(0, 4, GRID, 9, STONE[1]);
  t.rect(0, 6, GRID, 5, '#4f7f95');
  t.rect(3, 7, 5, 1, '#a9cdd2');
});

sheet.canvas.save('data/art-out/yard.png', scaleFor(TILE, GRID));
