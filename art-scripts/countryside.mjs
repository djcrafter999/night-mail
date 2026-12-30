/**
 * Draws the countryside: the road and its verge, fields, water, hedges and
 * woods, with an edge for wherever one ground meets another.
 *
 *   node art-scripts/countryside.mjs    (then rebuild the maps: AUTHORING.md, "Our tiles")
 *
 * The colours lean dark, because it is night and the lamps bring them back.
 * The road is the palest thing in it: a runner follows it without a lamp.
 */
import { noise } from './lib/pixelkit.mjs';
import { fill, GRID, ground, SOUTH, tileSet } from './lib/tileset.mjs';

const CHALK = ['#d8d1bc', '#ebe5d3', '#bdb49c'];
const GRASS = ['#3f6b3b', '#4f7f46', '#335a33'];
const VERGE = ['#5b7a41', '#7c9551', '#466336'];
const EARTH = ['#6a4931', '#83603f', '#4b3323'];
const MARSH = ['#45604a', '#5f7d57', '#33493c'];
const WATER = ['#2f5f7d', '#4f86a0', '#264e69'];
const SHALLOW = ['#6697a2', '#a3cad0', '#4f7f8e'];
const LEAF = ['#24502f', '#3a7040', '#173822'];
const BARK = ['#4c3726', '#6b5038', '#33251b'];
const PLANK = ['#8d6d46', '#a98757', '#5a4229'];
const LANE = ['#94805d', '#ab9873', '#776548'];
const FLOWERS = ['#e9e2c4', '#d9b84a', '#b9a3d6'];

const grass = ground(GRASS, 21);
const verge = ground(VERGE, 22, 0.16);
const chalk = ground(CHALK, 1);
const ROAD = { moveCost: 0.75, tags: ['road'] };

const set = tileSet('countryside');

/** A tuft of three blades. */
const tuft = (t, x, y, [, light, dark]) => {
  t.set(x, y, light);
  t.set(x - 1, y - 1, light);
  t.set(x + 1, y - 1, light);
  t.rect(x - 1, y + 1, 3, 1, dark);
};

set.looks('grass', [
  (t) => fill(t, grass),
  (t) => {
    fill(t, ground(GRASS, 24));
    tuft(t, 4, 5, GRASS);
    tuft(t, 11, 11, GRASS);
  },
  (t) => {
    fill(t, ground(GRASS, 25, 0.1));
    tuft(t, 10, 4, GRASS);
  },
  (t) => {
    fill(t, grass);
    for (const [i, [x, y]] of [[3, 4], [11, 3], [7, 10], [13, 12]].entries()) {
      t.set(x, y, FLOWERS[i % 3]);
      t.set(x, y + 1, GRASS[2]);
    }
  },
]);

set.edged('verge', { over: verge, under: grass, depth: 1, ragged: 3, round: 4, seed: 31, detail: (t) => {
  tuft(t, 5, 6, VERGE);
  tuft(t, 11, 11, VERGE);
} });

set.edged('road', { over: chalk, under: verge, rim: [CHALK[2], CHALK[2]], depth: 1, ragged: 2, round: 4, seed: 32 }, ROAD);
/** The middle of the road, with the two ruts the coach's wheels have worn. */
const ruts = (along) => (t) => {
  fill(t, chalk);
  for (let i = 0; i < GRID; i++)
    for (const across of [3, 12]) {
      const [x, y] = along === 'x' ? [i, across] : [across, i];
      t.set(x, y, noise(i, across, 5) < 0.8 ? CHALK[2] : CHALK[0]);
      if (noise(i, across, 6) < 0.35) t.set(x + (along === 'x' ? 0 : 1), y + (along === 'x' ? 1 : 0), CHALK[2]);
    }
};
set.tile('roadEast', ruts('x'), ROAD);
set.tile('roadSouth', ruts('y'), ROAD);

set.edged('lane', { over: ground(LANE, 3, 0.1), under: grass, rim: [LANE[2], LANE[2]], depth: 2, ragged: 1, round: 4, seed: 33 });

set.edged(
  'plough',
  {
    over: (x, y) => (y % 4 === 1 ? EARTH[1] : y % 4 === 3 ? EARTH[2] : noise(x, y, 4) < 0.08 ? EARTH[2] : EARTH[0]),
    under: grass,
    rim: [EARTH[2], EARTH[2]],
    depth: 1,
    ragged: 2,
    round: 3,
    seed: 34,
  },
  { moveCost: 1.5 },
);

/** Pools and rushes. */
set.edged(
  'marsh',
  {
    over: ground(MARSH, 6, 0.16),
    under: grass,
    depth: 1,
    ragged: 3,
    round: 5,
    seed: 35,
    detail: (t, _sides, isOut) => {
      for (const [x, y, w] of [[2, 4, 6], [8, 10, 6]])
        if (!isOut(x, y) && !isOut(x + w, y)) {
          t.rect(x, y, w, 2, WATER[0]);
          t.rect(x + 1, y - 1, w - 2, 1, WATER[2]);
          t.rect(x + 1, y, 2, 1, WATER[1]);
        }
      for (const [x, y] of [[11, 4], [5, 12]]) {
        t.rect(x, y - 2, 1, 4, MARSH[1]);
        t.rect(x + 2, y - 1, 1, 3, MARSH[1]);
        t.set(x, y - 3, EARTH[1]);
      }
    },
  },
  { moveCost: 1.5 },
);

const ripples = (shift) => (t) => {
  fill(t, ground(WATER, 7, 0.04));
  for (const [x, y, w] of [[2, 3, 5], [10, 8, 4], [4, 13, 4]])
    for (let i = 0; i < w; i++) t.set((x + i + shift) % GRID, y, WATER[1]);
};
set.edged('water', { over: ground(WATER, 7, 0.04), under: grass, rim: [EARTH[2], WATER[1]], depth: 1, ragged: 2, round: 5, seed: 36 }, { blocksMove: true });
set.animated('waterOpen', [ripples(0), ripples(2), ripples(3), ripples(1)], 600, { blocksMove: true });

set.edged(
  'ford',
  {
    over: ground(SHALLOW, 8, 0.1),
    under: ground([LANE[0], CHALK[2], LANE[2]], 9, 0.2),
    rim: [SHALLOW[1], SHALLOW[1]],
    depth: 2,
    ragged: 2,
    round: 4,
    seed: 37,
    detail: (t) => {
      for (const [x, y] of [[5, 4], [10, 7], [5, 11]]) {
        t.rect(x, y, 3, 2, CHALK[2]);
        t.rect(x, y, 2, 1, CHALK[0]);
        t.rect(x - 1, y + 2, 5, 1, SHALLOW[1]);
      }
    },
  },
  { moveCost: 2 },
);

/** Leaves in rounded clumps, lit from the top left. */
const leaves = (x, y) => {
  const cx = ((x + (Math.floor(y / 8) % 2) * 4) % 8) - 3.5;
  const cy = (y % 8) - 3.5;
  const d = Math.hypot(cx, cy);
  if (d > 4.3) return LEAF[2];
  if (cx + cy < -2.5 && noise(x, y, 11) < 0.75) return LEAF[1];
  return noise(x, y, 12) < 0.12 ? LEAF[2] : LEAF[0];
};
const WALL = { blocksMove: true, blocksSight: true };
set.edged(
  'wood',
  {
    over: leaves,
    under: grass,
    rim: [LEAF[1], LEAF[2]],
    depth: 0,
    ragged: 2,
    round: 5,
    seed: 38,
    detail: (t, sides) => {
      if (!(sides & SOUTH)) return;
      t.rect(0, 13, GRID, 3, GRASS[2]);
      for (const x of [3, 11]) {
        t.rect(x, 12, 2, 4, BARK[0]);
        t.rect(x, 12, 1, 4, BARK[1]);
      }
    },
  },
  WALL,
);
/** A tree on its own. */
const tree = (crown, light, dark, wide) => (t) => {
  fill(t, grass);
  t.ellipse(7.5, 14, 5.5, 1.5, GRASS[2]);
  t.rect(7, 9, 2, 6, BARK[0]);
  t.rect(7, 9, 1, 6, BARK[1]);
  t.ellipse(7.5, 6, wide, 5.6, dark);
  t.ellipse(7, 5.5, wide - 1, 4.6, crown);
  for (let y = 0; y < 11; y++)
    for (let x = 0; x < GRID; x++) {
      const inside = ((x - 7) / (wide - 1)) ** 2 + ((y - 5.5) / 4.6) ** 2 <= 1;
      if (inside && x + y < 11 && noise(x, y, 13) < 0.45) t.set(x, y, light);
      if (inside && x + y > 14 && noise(x, y, 14) < 0.3) t.set(x, y, dark);
    }
};
set.looks('tree', [tree(LEAF[0], LEAF[1], LEAF[2], 6.5), tree('#35592c', '#527a3c', '#213d20', 6), (t) => {
  // A fir.
  fill(t, grass);
  t.ellipse(7.5, 14, 5, 1.5, GRASS[2]);
  t.rect(7, 12, 2, 3, BARK[0]);
  for (let y = 0; y < 13; y++) {
    const w = 1 + Math.floor((y % 5) * 0.9 + y * 0.28);
    t.rect(8 - w, y, w * 2, 1, y % 5 === 4 ? LEAF[2] : LEAF[0]);
    t.set(8 - w, y, LEAF[1]);
    t.set(9 - w, y, LEAF[1]);
  }
}], WALL);

set.edged(
  'hedge',
  {
    over: (x, y) => (noise(x, y, 15) < 0.22 ? LEAF[2] : noise(x, y, 16) < 0.2 ? LEAF[1] : '#2c5a30'),
    under: grass,
    rim: ['#4b8045', LEAF[2]],
    depth: 1,
    ragged: 1,
    round: 4,
    seed: 39,
    detail: (t, sides) => {
      if (sides & SOUTH) t.rect(3, 15, 10, 1, GRASS[2]);
      t.set(5, 6, '#b9493f');
      t.set(11, 9, '#b9493f');
    },
  },
  WALL,
);

/** Planks laid across the way, from one side to the other. */
const planks = (t, along) => {
  for (let i = 0; i < GRID; i++)
    for (let j = 0; j < GRID; j++) {
      const at = i % 4;
      const tone = at === 0 ? PLANK[2] : at === 1 ? PLANK[1] : noise(i, j, 17) < 0.1 ? PLANK[2] : PLANK[0];
      if (along === 'x') t.set(i, j, tone);
      else t.set(j, i, tone);
    }
};
/** A stone bridge's parapet along the deck's outer edge, seen from above. */
const parapet = (t, y) => {
  t.rect(0, y, GRID, 5, '#6f6a60');
  t.rect(0, y, GRID, 1, '#a59d8c');
  for (let x = 0; x < GRID; x += 8) t.rect(x, y + 1, 7, 3, '#8c8576');
  t.rect(0, y + 5, GRID, 1, PLANK[2]);
};
set.tile('bridgeNorth', (t) => { planks(t, 'x'); parapet(t, 0); }, ROAD);
set.tile('bridge', (t) => planks(t, 'x'), ROAD);
set.tile('bridgeSouth', (t) => { planks(t, 'x'); parapet(t, 10); }, ROAD);

/** The causeway to Dunmere's office, on posts in the water. */
const causeway = (side) => (t) => {
  planks(t, 'y');
  if (side === 0) return;
  const x = side < 0 ? 0 : GRID - 2;
  t.rect(x, 0, 2, GRID, WATER[2]);
  for (const y of [2, 10]) {
    t.rect(side < 0 ? 0 : GRID - 3, y, 3, 4, BARK[0]);
    t.rect(side < 0 ? 0 : GRID - 3, y, 3, 1, PLANK[1]);
  }
};
set.tile('planksWest', causeway(-1));
set.tile('planks', causeway(0));
set.tile('planksEast', causeway(1));

set.save();
