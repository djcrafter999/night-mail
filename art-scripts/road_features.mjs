/**
 * Draws what the `roadworks` module puts on the road during a run: the toll
 * gate shut and open, the fallen branch, the swing bar and its post, and the
 * washout. Each lies on the road that countryside.mjs draws.
 *
 *   node art-scripts/road_features.mjs
 *
 * Everything that blocks reaches from one side of the road to the other. The
 * open gate is the one that doesn't: its leaves are folded back.
 */
import { noise } from './lib/pixelkit.mjs';
import { CHALK, road, ROAD_RULES, ruts, VERGE, verge } from './lib/road.mjs';
import { EAST, fill, GRID, NORTH, SOUTH, tileSet, WEST } from './lib/tileset.mjs';

const BARK = ['#6b4c31', '#8f6a45', '#432d1c'];
const LEAF = ['#2d6238', '#4c8a49', '#1a4024'];
const WOOD = ['#8d6d46', '#a98757', '#5a4229'];
const WHITE = ['#e9e4d4', '#fffdf4', '#b0a995'];
const RED = ['#c0392b', '#de5f4c', '#8a231a'];
const IRON = ['#3a3d45', '#62666f', '#202229'];
const EARTH = ['#6a4931', '#83603f', '#3f2a1c'];
const WATER = ['#2f5f7d', '#4f86a0', '#224760'];
const SHADE = '#9c9480';
const ACROSS = GRID * 3; // the road's width
const LAST = GRID * 3 - 1;

const SOLID = { blocksMove: true };
const set = tileSet('road_features');

/** The road under a drawing across it: one that runs north to south, and one that runs east to west. */
const roadSouth = (column) => (column === 1 ? ruts('y') : road(column === 0 ? WEST : EAST));
const roadEast = (_, row) => (row === 1 ? ruts('x') : road(row === 0 ? NORTH : SOUTH));
/** The same drawing turned to lie north to south, its west end to the north, or to the south. */
const turned = (t, westEndSouth = false) => {
  const y = (x, w = 1) => (westEndSouth ? LAST - x - w + 1 : x);
  return {
    set: (a, b, c) => t.set(b, y(a), c),
    rect: (a, b, w, h, c) => t.rect(b, y(a, w), h, w, c),
    ellipse: (a, b, ra, rb, c) => t.ellipse(b, y(a), rb, ra, c),
  };
};

// ------------------------------------------------------------ the toll gate

const gatePost = (t, x) => {
  t.rect(x, 13, 5, 2, SHADE);
  t.rect(x, 1, 4, 13, WHITE[2]);
  t.rect(x, 1, 3, 13, WHITE[0]);
  t.rect(x, 0, 4, 2, RED[0]);
  t.rect(x, 0, 3, 1, RED[1]);
};
/** Two white leaves that meet in the middle, with a red target on each. */
const gateClosed = (t) => {
  t.rect(4, 13, ACROSS - 8, 1, SHADE);
  for (const x of [4, 24]) {
    for (let i = 0; i < 20; i++) t.set(x + i, x === 4 ? 11 - Math.floor(i * 0.4) : 4 + Math.floor(i * 0.4), WHITE[2]);
    for (const y of [3, 7, 11]) {
      t.rect(x, y, 20, 2, WHITE[0]);
      t.rect(x, y, 20, 1, WHITE[1]);
      t.rect(x, y + 2, 20, 1, '#6d6759');
    }
    for (const i of [0, 18]) t.rect(x + i, 2, 2, 11, WHITE[0]);
    t.ellipse(x + 9.5, 7.5, 3, 3, RED[2]);
    t.ellipse(x + 9.5, 7.2, 2.4, 2.4, RED[0]);
    t.set(x + 8, 6, RED[1]);
  }
  t.rect(23, 2, 1, 11, '#6d6759');
  gatePost(t, 0);
  gatePost(t, 44);
};
/** The leaves folded back along the road's two sides. */
const gateOpen = (t) => {
  for (const [x, shade] of [[4, 6], [42, 41]]) {
    t.rect(shade, 1, 1, 15, SHADE);
    t.rect(x, 0, 2, GRID, WHITE[0]);
    t.rect(x, 0, 1, GRID, WHITE[1]);
    for (const y of [4, 9, 14]) t.rect(x, y, 2, 1, WHITE[2]);
    t.rect(x, 6, 2, 3, RED[0]);
  }
  gatePost(t, 0);
  gatePost(t, 44);
};
set.drawing('gateClosed', 3, 1, gateClosed, SOLID, roadSouth);
set.drawing('gateOpen', 3, 1, gateOpen, ROAD_RULES, roadSouth);

// ---------------------------------------------------------- the fallen branch

const clump = (t, x, y, r) => {
  t.ellipse(x, y, r + 0.6, r + 0.2, LEAF[2]);
  t.ellipse(x - 0.4, y - 0.5, r - 0.2, r - 0.5, LEAF[0]);
  for (let j = -r; j <= r; j++)
    for (let i = -r; i <= r; i++) {
      if ((i / r) ** 2 + (j / r) ** 2 > 0.8) continue;
      const n = noise(x + i + 40, y + j + 40, 51);
      if (i + j < 0 && n < 0.45) t.set(x + i, y + j, LEAF[1]);
      else if (n > 0.86) t.set(x + i, y + j, LEAF[2]);
    }
};
/** A bough torn off at the west end, all twigs and leaves at the east. */
const branch = (t) => {
  t.rect(3, 13, 42, 2, SHADE);
  for (const [x, y, r] of [[25, 4, 3], [35, 3, 3], [30, 12, 3]]) clump(t, x, y, r);
  const limb = (x0, y0, x1, y1, thick) => {
    for (let x = x0; x <= x1; x++) {
      const y = Math.round(y0 + ((y1 - y0) * (x - x0)) / (x1 - x0));
      t.rect(x, y, 1, thick, BARK[0]);
      t.set(x, y, BARK[1]);
      t.set(x, y + thick - 1, BARK[2]);
    }
  };
  limb(1, 7, 20, 8, 6);
  limb(20, 8, 34, 7, 4);
  limb(34, 7, 45, 6, 2);
  limb(12, 7, 24, 3, 2);
  limb(22, 10, 32, 13, 2);
  limb(28, 7, 36, 3, 2);
  // Where it tore: pale splintered wood.
  t.rect(0, 7, 3, 6, WOOD[1]);
  t.rect(1, 8, 1, 4, '#e2c795');
  t.set(3, 8, WOOD[1]);
  t.set(3, 11, WOOD[1]);
  for (const x of [8, 15]) t.rect(x, 9, 3, 1, BARK[2]);
  for (const [x, y, r] of [[18, 3, 2], [41, 7, 4], [37, 12, 3], [44, 3, 2], [23, 13, 2]]) clump(t, x, y, r);
  for (const [x, y] of [[6, 4], [10, 14], [27, 1], [33, 15]]) t.rect(x, y, 2, 1, LEAF[1]);
};
set.drawing('branchEast', 3, 1, branch, SOLID, roadSouth);
set.drawing('branchSouth', 1, 3, (t) => branch(turned(t)), SOLID, roadEast);

// -------------------------------------------------------------- the swing bar

/** A long striped pole on a trestle with a wheel, hung from the post off its west end. */
const bar = (t) => {
  t.rect(0, 11, ACROSS, 1, SHADE);
  for (let x = 0; x < ACROSS; x += 8) {
    const tone = (x / 8) % 2 ? WHITE : RED;
    t.rect(x, 5, 8, 4, tone[0]);
    t.rect(x, 5, 8, 1, tone[1]);
    t.rect(x, 8, 8, 1, tone[2]);
  }
  t.rect(0, 4, 4, 6, IRON[0]);
  t.rect(0, 4, 4, 1, IRON[1]);
  t.rect(LAST - 2, 4, 3, 6, IRON[0]);
  t.rect(LAST - 2, 4, 3, 1, IRON[1]);
  t.rect(36, 9, 2, 3, WOOD[2]);
  t.ellipse(36.5, 12, 2.6, 2.6, IRON[2]);
  t.ellipse(36.5, 12, 1.4, 1.4, IRON[1]);
};
set.drawing('barEast', 3, 1, bar, SOLID, roadSouth);
set.drawing('barSouth', 1, 3, (t) => bar(turned(t, true)), SOLID, roadEast);
/** The post, with a red cap and an iron strap. */
set.tile('barPost', (t) => {
  fill(t, verge);
  t.ellipse(8.5, 14, 5.5, 1.5, VERGE[2]);
  t.rect(4, 2, 8, 12, WOOD[2]);
  t.rect(4, 2, 7, 12, WOOD[0]);
  t.rect(4, 2, 2, 12, WOOD[1]);
  t.rect(3, 0, 10, 3, RED[0]);
  t.rect(3, 0, 10, 1, RED[1]);
  t.rect(3, 6, 10, 3, IRON[0]);
  t.rect(3, 6, 10, 1, IRON[1]);
  t.rect(7, 7, 2, 1, IRON[1]);
}, SOLID);

// --------------------------------------------------------------- the washout

/** Three tiles by three: the road gone, and brown water running through the hole. */
const washout = (t) => {
  const middle = LAST / 2;
  for (let y = 0; y < ACROSS; y++)
    for (let x = 0; x < ACROSS; x++) {
      const [dx, dy] = [Math.abs(x - middle) / middle, Math.abs(y - middle) / middle];
      const away = (dx ** 5 + dy ** 5) ** 0.2 + (noise(Math.floor(x / 2), Math.floor(y / 2), 61) - 0.5) * 0.12;
      if (away > 1.04) continue;
      const n = noise(x, y, 62);
      if (away > 0.92) t.set(x, y, EARTH[1]);
      else if (away > 0.74) t.set(x, y, n < 0.2 ? EARTH[1] : n > 0.7 ? EARTH[2] : EARTH[0]);
      else if (away > 0.68) t.set(x, y, EARTH[2]);
      else t.set(x, y, n < 0.08 ? WATER[2] : WATER[0]);
    }
  for (const [x, y, w] of [[12, 13, 7], [26, 17, 8], [15, 24, 6], [29, 29, 6], [13, 34, 8]]) {
    t.rect(x, y, w, 1, WATER[1]);
    t.rect(x + 2, y + 1, w - 3, 1, '#8fb4bf');
  }
  for (const [x, y, r] of [[8, 10, 3], [37, 11, 2.6], [22, 20, 2.6], [39, 35, 3], [10, 38, 2.6], [31, 38, 2]]) {
    t.ellipse(x + 0.6, y + 0.8, r, r * 0.8, EARTH[2]);
    t.ellipse(x, y, r, r * 0.8, CHALK[2]);
    t.ellipse(x - 0.6, y - 0.6, r - 1, r * 0.8 - 0.8, CHALK[1]);
  }
  // What is left of a fence.
  for (let i = 0; i < 17; i++) t.rect(19 + i, 32 - Math.floor(i * 0.7), 1, 2, i % 5 ? WOOD[0] : WOOD[2]);
};
set.drawing('washout', 3, 3, washout, SOLID, () => road(0));

/** A stone block, for anything else that must block a road tile. */
set.tile('block', (t) => {
  road(0)(t);
  t.rect(1, 3, 14, 12, '#5b564e');
  t.rect(1, 2, 13, 11, '#837d72');
  t.rect(1, 2, 13, 2, '#a29b8c');
  for (let x = 3; x < 12; x += 4) t.set(x, 5 + Math.floor(noise(x, 1, 3) * 6), '#5b564e');
}, SOLID);

set.save();
