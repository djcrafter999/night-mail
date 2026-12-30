/**
 * Draws what people have built: cottages, post offices, toll lodges, the quay
 * and the yard of The Stopped Clock.
 *
 *   node art-scripts/village.mjs    (then rebuild the maps: AUTHORING.md, "Our tiles")
 *
 * Amber is a lit window and a fire; pale blue is a post office and nothing else.
 */
import { noise } from './lib/pixelkit.mjs';
import { fill, GRID, ground, tileSet } from './lib/tileset.mjs';

const GRASS = ['#3f6b3b', '#4f7f46', '#335a33']; // as in countryside.mjs, under everything that stands on it
const PLASTER = ['#cfc3a2', '#e2d8bb', '#b3a582'];
const TIMBER = ['#4a3324', '#69492f', '#31211a'];
const SLATE = ['#4b566b', '#647089', '#353e50'];
const THATCH = ['#9a7a3f', '#b9975a', '#705527'];
const STONE = ['#837d72', '#a29b8c', '#5b564e'];
const PLANK = ['#8d6d46', '#a98757', '#5a4229'];
const COBBLE = ['#77737a', '#8d8990', '#5d5a62'];
const SETTS = ['#a3957a', '#b9ac90', '#82765f'];
const GLOW = ['#ffc65c', '#fff0b0', '#d9812c'];
const POST_BLUE = ['#3f63a0', '#a9c8ff', '#27406e'];
const DOOR_RED = ['#7a2f2a', '#9c443a', '#511d1b'];
const PAPER = '#f1ead6';
const INK = '#2b2723';
const HAY = ['#d1aa4a', '#e8c869', '#a07f30'];
const IRON = ['#26262b', '#4a4a52'];
const GOLD = '#f3d06a';
const LAST = GRID - 1;

const SOLID = { blocksMove: true };
const WALL = { blocksMove: true, blocksSight: true };
const WINDOW_LIGHT = { light: { radius: 2, color: '#ff9d45', intensity: 0.9 } };
const BRAZIER_LIGHT = { light: { radius: 5, color: '#ff6a2a', intensity: 1, flicker: 0.4 } };

const set = tileSet('village');

// ---------------------------------------------------------------- the ground

/** Rounded stones in rows, each row half a stone along from the last. */
const stones = ([base, light, dark], w, h, seed) => (x, y) => {
  const row = Math.floor(y / h);
  const along = (x + (row % 2) * (w / 2)) % GRID;
  const [i, j] = [along % w, y % h];
  if (i === w - 1 || j === h - 1) return dark;
  const tone = noise(Math.floor(along / w), row, seed);
  if (i === 0 && j === 0) return tone < 0.5 ? light : base;
  return tone < 0.18 ? light : tone > 0.85 ? dark : base;
};
const cobbles = stones(COBBLE, 4, 4, 2);

set.edged('street', { over: stones(SETTS, 4, 4, 3), under: ground(GRASS, 21), rim: [SETTS[2], SETTS[2]], depth: 0, ragged: 2, round: 3, seed: 41 });
set.looks('cobbles', [
  (t) => fill(t, cobbles),
  (t) => fill(t, stones(COBBLE, 4, 4, 9)),
  (t) => {
    fill(t, cobbles);
    for (const [x, y, w] of [[3, 5, 4], [8, 9, 3], [5, 12, 3], [11, 3, 2]]) t.rect(x, y, w, 1, HAY[2]);
  },
]);
/** Cobbles at the foot of a building, in its shade. */
set.tile('cobblesShade', (t) => {
  fill(t, cobbles);
  t.rect(0, 0, GRID, 2, '#3b3841');
  for (let x = 0; x < GRID; x += 2) t.set(x, 2, '#3b3841');
});
set.tile('floor', (t) => {
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) {
      const board = Math.floor(y / 4);
      const seam = x === (board % 2 ? 4 : 12);
      t.set(x, y, y % 4 === 3 || seam ? PLANK[2] : noise(Math.floor(x / 3), y, 6) < 0.16 ? PLANK[1] : PLANK[0]);
    }
});
/** The quay's edge, with the harbour to the east. */
const quay = (bollard) => (t) => {
  fill(t, stones(SETTS, 4, 4, 3));
  t.rect(11, 0, 5, GRID, STONE[0]);
  t.rect(11, 0, 1, GRID, STONE[1]);
  for (const y of [7, 15]) t.rect(11, y, 5, 1, STONE[2]);
  t.rect(15, 0, 1, GRID, STONE[2]);
  if (!bollard) return;
  t.rect(5, 11, 7, 2, SETTS[2]);
  t.rect(6, 5, 4, 7, IRON[0]);
  t.rect(5, 4, 6, 3, IRON[0]);
  t.rect(6, 4, 3, 1, IRON[1]);
  t.rect(5, 8, 6, 2, HAY[2]);
};
set.looks('quay', [quay(false), quay(true)]);

// ------------------------------------------------------------- the cottages

const courses = ([base, light, dark], step, every) => (x, y) => {
  const row = Math.floor(y / step);
  if (y % step === step - 1) return dark;
  if ((x + (row % 2) * (every / 2)) % every === 0) return y % step === 0 ? base : dark;
  return noise(x, y, 8) < 0.1 ? light : base;
};
const straw = (x, y) => (noise(x, Math.floor(y / 3), 9) < 0.25 ? THATCH[2] : noise(x, Math.floor(y / 4), 10) < 0.3 ? THATCH[1] : THATCH[0]);
const KINDS = {
  slate: { over: courses(SLATE, 4, 8), ridge: [SLATE[1], SLATE[2]] },
  thatch: { over: straw, ridge: [THATCH[1], THATCH[2]] },
};
/** A roof tile. `row`: 0 the ridge, 1 between, 2 the eaves. `end`: -1 the west gable, 1 the east. */
const roof = ({ over, ridge }, row, end, chimney = false) => (t) => {
  fill(t, over);
  if (row === 0) {
    t.rect(0, 0, GRID, 3, ridge[0]);
    t.rect(0, 3, GRID, 1, ridge[1]);
  }
  if (row === 2) {
    t.rect(0, 13, GRID, 1, ridge[0]);
    t.rect(0, 14, GRID, 2, '#1f1b1d');
  }
  if (end !== 0) {
    t.rect(end < 0 ? 0 : LAST, 0, 1, GRID, ridge[1]);
    t.rect(end < 0 ? 1 : LAST - 1, 0, 1, GRID, ridge[0]);
  }
  if (!chimney) return;
  t.rect(4, 2, 8, 12, '#2a2526');
  t.rect(5, 3, 6, 9, '#8a4a38');
  for (const y of [5, 8, 11]) t.rect(5, y, 6, 1, '#6a3629');
  t.rect(4, 2, 8, 2, '#a5604a');
  t.rect(6, 2, 4, 1, INK);
};
for (const [id, kind] of Object.entries(KINDS))
  set.looks(
    `${id}Roof`,
    [0, 1, 2].flatMap((row) => [-1, 0, 1].map((end) => roof(kind, row, end))),
    SOLID,
  );
set.tile('slateChimney', roof(KINDS.slate, 0, 0, true), SOLID);
set.tile('thatchChimney', roof(KINDS.thatch, 0, 0, true), SOLID);

/** A plastered front: the eaves' shade above, a stone foot below. */
const front = (t) => {
  fill(t, ground(PLASTER, 4, 0.05));
  t.rect(0, 0, GRID, 2, PLASTER[2]);
  t.rect(0, 13, GRID, 3, STONE[0]);
  t.rect(0, 13, GRID, 1, STONE[1]);
  for (const x of [3, 9, 14]) t.rect(x, 14, 1, 2, STONE[2]);
};
const corner = (t, end) => {
  t.rect(end < 0 ? 0 : LAST - 1, 0, 2, GRID, TIMBER[0]);
  t.rect(end < 0 ? 0 : LAST, 0, 1, GRID, TIMBER[end < 0 ? 1 : 2]);
};
/** A lit window with its cross-bars. */
const pane = (t, x, y, w, h) => {
  t.rect(x - 1, y - 1, w + 2, h + 2, TIMBER[0]);
  t.rect(x - 2, y + h + 1, w + 4, 1, TIMBER[1]);
  t.rect(x, y, w, h, GLOW[0]);
  t.rect(x, y, Math.ceil(w / 2), Math.ceil(h / 2), GLOW[1]);
  t.rect(x + Math.floor(w / 2) - 1, y, 1, h, TIMBER[1]);
  t.rect(x, y + Math.floor(h / 2), w, 1, TIMBER[1]);
};
set.tile('cottageWest', (t) => { front(t); corner(t, -1); }, WALL);
set.tile('cottageEast', (t) => { front(t); corner(t, 1); }, WALL);
set.tile('cottageWindow', (t) => { front(t); pane(t, 4, 4, 8, 6); }, { ...WALL, properties: WINDOW_LIGHT });
const door = (t, [base, light, dark], x = 3, w = 10) => {
  t.rect(x - 1, 1, w + 2, 15, TIMBER[2]);
  t.rect(x, 2, w, 14, base);
  t.rect(x, 2, 1, 14, light);
  for (let i = x + 3; i < x + w - 1; i += 3) t.rect(i, 3, 1, 12, dark);
  t.rect(x + w - 2, 9, 1, 2, GOLD);
};
set.looks('cottageDoor', [(t) => { front(t); door(t, ['#3d5c46', '#527a5c', '#294031']); }, (t) => { front(t); door(t, DOOR_RED); }], WALL);

// ------------------------------------------------- post offices and lodges

/** The top of a stone wall, seen from above. `sides` is where it ends: north, east, south, west. */
const wallTop = (t, [north, east, south, west]) => {
  fill(t, ground([STONE[0], STONE[1], STONE[2]], 12, 0.08));
  if (north) t.rect(0, 0, GRID, 1, STONE[1]);
  if (west) t.rect(0, 0, 1, GRID, STONE[1]);
  if (east) t.rect(LAST, 0, 1, GRID, STONE[2]);
  if (south) t.rect(0, LAST, GRID, 1, STONE[2]);
};
set.tile('wallTop', (t) => wallTop(t, [true, true, true, true]), WALL);
/** The same wall running on north and south, and east and west. */
set.tile('wallTopSouth', (t) => wallTop(t, [false, true, false, true]), WALL);
set.tile('wallTopEast', (t) => wallTop(t, [true, false, true, false]), WALL);
/** A stone wall seen from the front, with its top along the upper edge. */
const stoneFace = (t) => {
  fill(t, courses([STONE[0], STONE[1], STONE[2]], 4, 8));
  t.rect(0, 0, GRID, 3, STONE[1]);
  t.rect(0, 3, GRID, 1, STONE[2]);
};
set.tile('stoneFace', stoneFace, WALL);
const officeFront = (t) => {
  front(t);
  t.rect(0, 0, GRID, 3, POST_BLUE[0]);
  t.rect(0, 0, GRID, 1, POST_BLUE[1]);
  t.rect(0, 3, GRID, 1, POST_BLUE[2]);
};
set.tile('officeFront', officeFront, WALL);
set.tile('officeWest', (t) => { officeFront(t); corner(t, -1); }, WALL);
set.tile('officeEast', (t) => { officeFront(t); corner(t, 1); }, WALL);
/** The letter slot beside the door. */
set.tile('officeSlot', (t) => {
  officeFront(t);
  t.rect(3, 5, 10, 7, POST_BLUE[2]);
  t.rect(4, 6, 8, 5, POST_BLUE[0]);
  t.rect(5, 7, 6, 2, INK);
  t.rect(5, 9, 6, 1, GOLD);
}, WALL);
/** The sign on the other side: a letter with a red seal. */
set.tile('officeSign', (t) => {
  officeFront(t);
  t.rect(2, 5, 12, 7, POST_BLUE[2]);
  t.rect(3, 6, 10, 5, PAPER);
  for (const [x, y] of [[4, 6], [5, 7], [6, 8], [9, 8], [10, 7], [11, 6]]) t.set(x, y, '#9a917c');
  t.rect(7, 8, 2, 2, '#c0392b');
}, WALL);
/** The open door, with its worn step to the south or the north. */
const officeDoor = (step) => (t) => {
  t.rect(0, 0, GRID, GRID, POST_BLUE[2]);
  t.rect(2, 0, 12, GRID, PLANK[0]);
  for (let y = 3; y < GRID; y += 4) t.rect(2, y, 12, 1, PLANK[2]);
  t.rect(0, 0, 1, GRID, POST_BLUE[0]);
  t.rect(LAST, 0, 1, GRID, POST_BLUE[0]);
  t.rect(4, 5, 8, 6, POST_BLUE[0]);
  t.rect(5, 6, 6, 4, POST_BLUE[1]);
  t.rect(1, step > 0 ? 13 : 0, 14, 3, STONE[1]);
  t.rect(1, step > 0 ? 15 : 2, 14, 1, STONE[2]);
};
set.tile('officeDoorSouth', officeDoor(1));
set.tile('officeDoorNorth', officeDoor(-1));
/** The counter, in three tiles. The bag or the bell stands on the middle one. */
const counter = (end) => (t) => {
  fill(t, () => PLANK[2]);
  t.rect(0, 1, GRID, 8, PLANK[1]);
  t.rect(0, 1, GRID, 1, '#c6a473');
  t.rect(0, 9, GRID, 1, TIMBER[2]);
  for (let x = 1; x < GRID; x += 5) t.rect(x, 11, 4, 4, PLANK[0]);
  if (end < 0) { t.rect(0, 1, 1, 15, TIMBER[2]); t.rect(4, 3, 6, 4, PAPER); t.rect(5, 4, 4, 1, INK); }
  if (end > 0) { t.rect(LAST, 1, 1, 15, TIMBER[2]); t.rect(5, 2, 5, 5, IRON[0]); t.rect(6, 3, 3, 1, GOLD); }
};
set.looks('counter', [counter(-1), counter(0), counter(1)], SOLID);

/** The toll keeper's window, open to the road on the west. */
set.tile('lodgeWindow', (t) => {
  fill(t, courses(STONE, 4, 8));
  t.rect(2, 1, 12, 12, TIMBER[0]);
  t.rect(3, 2, 10, 8, '#2c2119');
  t.rect(3, 2, 10, 1, TIMBER[2]);
  t.rect(1, 10, 14, 3, PLANK[1]);
  t.rect(1, 13, 14, 1, TIMBER[2]);
}, SOLID);
/** The bell a runner rings. */
set.tile('lodgeBell', (t) => {
  fill(t, courses(STONE, 4, 8));
  t.rect(3, 1, 10, 2, TIMBER[0]);
  t.rect(7, 3, 2, 1, IRON[0]);
  t.rect(6, 4, 4, 2, GOLD);
  t.rect(5, 6, 6, 4, '#e0b23c');
  t.rect(5, 6, 2, 4, '#ffe79a');
  t.rect(4, 10, 8, 2, GOLD);
  t.rect(4, 11, 8, 1, '#8a6414');
  t.rect(7, 12, 2, 3, HAY[2]);
}, SOLID);
set.tile('lodgeWall', (t) => fill(t, courses(STONE, 4, 8)), WALL);
set.tile('lodgeDoor', (t) => {
  fill(t, courses(STONE, 4, 8));
  t.rect(2, 1, 12, 15, TIMBER[2]);
  t.rect(3, 2, 10, 14, PLANK[2]);
  t.rect(3, 13, 10, 3, STONE[1]);
});

// ------------------------------------------------------------------ the inn

/** The inn's half-timbered front. `brace`: a slanted beam, one way or the other. */
const inn = (t, brace = 0) => {
  fill(t, ground(PLASTER, 4, 0.05));
  if (brace !== 0)
    for (let y = 2; y < 14; y++) t.rect(brace > 0 ? y : LAST - 1 - y, y, 2, 1, TIMBER[0]);
  t.rect(0, 0, GRID, 2, TIMBER[0]);
  t.rect(0, 0, GRID, 1, TIMBER[1]);
  t.rect(0, 14, GRID, 2, TIMBER[0]);
  t.rect(0, 15, GRID, 1, TIMBER[2]);
};
const innGround = (t) => {
  fill(t, ground(PLASTER, 4, 0.05));
  t.rect(0, 0, GRID, 2, TIMBER[0]);
  t.rect(0, 12, GRID, 4, STONE[0]);
  t.rect(0, 12, GRID, 1, STONE[1]);
  for (const x of [4, 11]) t.rect(x, 13, 1, 3, STONE[2]);
};
set.looks('inn', [(t) => inn(t), (t) => inn(t, 1), (t) => inn(t, -1), (t) => {
  inn(t);
  t.rect(7, 0, 2, GRID, TIMBER[0]);
}], SOLID);
set.tile('innGround', innGround, SOLID);
set.tile('innWindow', (t) => { inn(t); pane(t, 3, 4, 10, 7); }, { ...SOLID, properties: WINDOW_LIGHT });
set.tile('innGroundWindow', (t) => { innGround(t); pane(t, 3, 3, 10, 7); }, { ...SOLID, properties: WINDOW_LIGHT });
set.tile('innDoor', (t) => {
  innGround(t);
  door(t, DOOR_RED);
  t.rect(5, 4, 6, 4, TIMBER[2]);
  t.rect(5, 4, 5, 3, GLOW[0]);
  t.rect(2, 14, 12, 2, STONE[1]);
}, SOLID);
/** The sign over the door: a clock, stopped at five to twelve. */
set.tile('innClock', (t) => {
  inn(t);
  t.ellipse(7.5, 7.5, 7, 7, TIMBER[2]);
  t.ellipse(7.5, 7.5, 6, 6, GOLD);
  t.ellipse(7.5, 7.5, 5, 5, PAPER);
  for (const [x, y] of [[7, 3], [12, 7], [7, 12], [3, 7]]) t.set(x, y, INK);
  t.rect(7, 4, 1, 4, INK);
  t.set(6, 5, INK);
  t.set(6, 6, INK);
}, SOLID);

/** A board on the inn's front, two tiles wide. */
const board = (t, left, face, frame) => {
  innGround(t);
  const x = left ? 1 : 0;
  t.rect(x, 1, GRID - 1, 13, frame[2]);
  t.rect(x, 1, GRID - 1, 1, frame[1]);
  if (left) t.rect(1, 1, 1, 13, frame[1]);
  t.rect(left ? 3 : 0, 3, GRID - 3, 9, face);
};
const lines = (t, left, rows, colour) => rows.forEach((w, i) => t.rect(left ? LAST + 1 - w : 0, 4 + i * 2, w, 1, colour));
/** The night board: a moon, and the nights in chalk. */
set.looks('nightBoard', [(t) => {
  board(t, true, '#1f2c3b', PLANK);
  t.ellipse(6.5, 7, 2.5, 2.5, GLOW[1]);
  t.ellipse(7.7, 6.2, 2, 2, '#1f2c3b');
  lines(t, true, [4, 5, 4, 5], PAPER);
}, (t) => {
  board(t, false, '#1f2c3b', PLANK);
  lines(t, false, [9, 6, 10, 7], PAPER);
}], SOLID);
/** The best-crews board: green, with a gold lamp. */
set.looks('crewsBoard', [(t) => {
  board(t, true, '#2c5a3a', TIMBER);
  t.rect(6, 4, 2, 1, GOLD);
  t.rect(5, 5, 4, 5, GOLD);
  t.rect(6, 6, 2, 3, GLOW[1]);
  t.rect(4, 10, 6, 1, GOLD);
  lines(t, true, [4, 5, 5, 4], PAPER);
}, (t) => {
  board(t, false, '#2c5a3a', TIMBER);
  lines(t, false, [10, 8, 9, 6], PAPER);
}], SOLID);
/** The notice wall: papers pinned to planks. */
const notices = (papers) => (t) => {
  innGround(t);
  t.rect(0, 1, GRID, 13, PLANK[0]);
  for (const y of [1, 5, 9]) t.rect(0, y, GRID, 1, PLANK[1]);
  for (const y of [4, 8, 13]) t.rect(0, y, GRID, 1, PLANK[2]);
  for (const [x, y, w, h] of papers) {
    t.rect(x + 1, y + 1, w, h, PLANK[2]);
    t.rect(x, y, w, h, PAPER);
    t.rect(x + 1, y + 2, w - 2, 1, INK);
    for (let j = 4; j < h - 1; j += 2) t.rect(x + 1, y + j, w - 3, 1, '#8b8272');
    t.set(x + Math.floor(w / 2), y, '#c0392b');
  }
};
set.looks('notices', [notices([[2, 3, 5, 7], [9, 2, 5, 9]]), notices([[1, 2, 6, 9], [9, 4, 5, 7]]), notices([[3, 4, 5, 6], [10, 2, 5, 7]])], SOLID);

// ----------------------------------------------------------------- the yard

/** The stable's arch: its west side, the dark inside, its east side. */
const arch = (side) => (t) => {
  t.rect(0, 0, GRID, GRID, '#17151a');
  if (side === 0) {
    t.rect(0, 0, GRID, 3, STONE[1]);
    t.rect(6, 0, 4, 4, STONE[1]);
    t.rect(0, 3, GRID, 1, STONE[2]);
    for (let x = 1; x < GRID; x += 3) t.rect(x, 13, 2, 1, HAY[2]);
    t.rect(0, 14, GRID, 2, HAY[2]);
    return;
  }
  for (let y = 0; y < GRID; y++) {
    const w = Math.max(5, Math.round(13 - Math.sqrt(y * 14)));
    const x = side < 0 ? 0 : GRID - w;
    t.rect(x, y, w, 1, y % 4 === 3 ? STONE[2] : STONE[0]);
    t.rect(side < 0 ? w - 2 : x, y, 2, 1, y % 4 === 3 ? STONE[2] : STONE[1]);
  }
};
set.looks('arch', [arch(-1), arch(0), arch(1)], SOLID);
set.animated('brazier', [[[5, 3, 4], [8, 1, 6], [10, 4, 3]], [[5, 2, 5], [7, 3, 4], [10, 2, 5]], [[4, 4, 3], [8, 2, 5], [10, 3, 4]]].map((flames) => (t) => {
  fill(t, cobbles);
  t.ellipse(7.5, 14, 6, 1.5, '#3b3841');
  t.rect(4, 12, 1, 3, IRON[0]);
  t.rect(11, 12, 1, 3, IRON[0]);
  t.rect(3, 7, 10, 5, IRON[0]);
  t.rect(3, 7, 10, 1, IRON[1]);
  t.rect(4, 6, 8, 1, '#d8431f');
  for (const [x, y, h] of flames) {
    t.rect(x, y, 2, h, '#f3812c');
    t.rect(x, y + 2, 1, h - 2, GLOW[1]);
  }
  for (const x of [5, 8, 10]) t.rect(x, 9, 1, 2, '#f3812c');
}), 220, { ...SOLID, properties: BRAZIER_LIGHT });
set.tile('gatePost', (t) => {
  fill(t, cobbles);
  t.rect(3, 13, 11, 3, '#3b3841');
  t.rect(3, 5, 10, 10, STONE[2]);
  t.rect(3, 5, 9, 9, STONE[0]);
  t.rect(3, 5, 9, 1, STONE[1]);
  t.rect(2, 4, 12, 1, STONE[1]);
  t.rect(5, 0, 6, 4, IRON[0]);
  t.rect(6, 1, 4, 3, GLOW[0]);
  t.rect(7, 1, 2, 2, GLOW[1]);
}, SOLID);
set.tile('barrel', (t) => {
  fill(t, cobbles);
  t.ellipse(8, 14, 6, 1.5, '#3b3841');
  t.ellipse(7.5, 8, 5.5, 7, PLANK[2]);
  t.ellipse(7.2, 8, 4.5, 6.3, PLANK[0]);
  t.rect(5, 3, 1, 10, PLANK[1]);
  t.ellipse(7.5, 2.8, 4, 1.6, PLANK[1]);
  t.rect(2, 5, 11, 1, IRON[0]);
  t.rect(2, 11, 11, 1, IRON[0]);
}, SOLID);
set.tile('hay', (t) => {
  fill(t, cobbles);
  t.rect(1, 13, 14, 3, '#3b3841');
  for (let y = 1; y < 14; y++) for (let x = 0; x < GRID; x++) t.set(x, y, y < 5 ? (noise(x, y, 18) < 0.3 ? HAY[0] : HAY[1]) : noise(x, y, 19) < 0.3 ? HAY[2] : HAY[0]);
  t.rect(0, 13, GRID, 1, HAY[2]);
  for (const x of [4, 11]) t.rect(x, 1, 1, 13, '#6d4a2a');
}, SOLID);
/** The horse trough, in two tiles. */
const trough = (end) => (t) => {
  fill(t, cobbles);
  t.rect(0, 14, GRID, 1, '#3b3841');
  t.rect(0, 3, GRID, 11, STONE[2]);
  t.rect(0, 3, GRID, 8, STONE[1]);
  t.rect(0, 5, GRID, 4, '#2f5f7d');
  t.rect(4, 6, 6, 1, '#a3cad0');
  t.rect(end < 0 ? 0 : GRID - 2, 3, 2, 8, STONE[1]);
  t.rect(end < 0 ? 0 : LAST, 3, 1, 11, end < 0 ? STONE[1] : STONE[2]);
};
set.looks('trough', [trough(-1), trough(1)], SOLID);

set.save();
