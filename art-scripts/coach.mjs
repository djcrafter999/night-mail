// Placeholder horses and coach, on 16 px frames saved at 2x for the game's
// 32 px tiles. Issue 55 (M5) draws the real ones. Three sheets of 4 rows
// (south, west, east, north) by 3 frames (idle, step, step). To rebuild:
//   node art-scripts/coach.mjs
//   for s in coach_leaders coach_wheelers coach_body; do
//     npx flagstone art sprite data/art-out/$s.png --name $s --frame 32x32 --force
//   done
import { Canvas, frameSheet, mirror, scaleFor } from './lib/pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
const GRID = 16; // what we draw on
const SCALE = scaleFor(TILE, GRID);

// Horses. k outline, b coat, d shaded coat, m mane and tail, w blaze.
const GREYS = { k: '#23262e', b: '#c9ced6', d: '#959ca8', m: '#5c6270', w: '#ffffff' };
const BAYS = { k: '#22140d', b: '#96552c', d: '#6b3a1d', m: '#2b1a12', w: '#f0e2cc' };

const HORSE_SIDE = [
  '..kk............',
  '.kbbkk..........',
  'kbbbbmk.........',
  'kbbkbbmkkkkkkk..',
  '.kk.kbbbbbbbbbk.',
  '....kbbbbbbbbbbk',
  '....kbbbbbbbbbkm',
  '....kbbbbbbbbbkm',
  '....kddddddddk.m',
];
const LEGS_SIDE = [
  ['....kbk....kbk..', '....kbk....kbk..', '....kbk....kbk..', '....kkk....kkk..'],
  ['...kbk......kbk.', '..kbk.......kbk.', '..kkk........kkk', '................'],
  ['.....kbk..kbk...', '......kbkkbk....', '......kkkkkk....', '................'],
];
const HORSE_FRONT = ['.kk.kk.', '.kbbbk.', '.kbwbk.', '.kbwbk.', '..kbk..', '.kbbbk.', 'kbbbbbk', 'kbbbbbk', '.kdddk.'];
const HORSE_BACK = ['..kmk..', '.kbmbk.', '.kbmbk.', 'kbbbbbk', 'kbbmbbk', 'kbbmbbk', 'kbbmbbk', 'kdbmbdk', '.kdmdk.'];
const LEGS_END = [
  ['.kb.bk.', '.kb.bk.', '.kb.bk.', '.kk.kk.'],
  ['.kb.bk.', '.kb.bk.', '.kk.bk.', '....kk.'],
  ['.kb.bk.', '.kb.bk.', '.kb.kk.', '.kk....'],
];

/** Two horses abreast: one row of frames for each direction. */
function pair(palette) {
  const far = { ...palette, b: palette.d };
  const sheet = new Canvas(GRID * 3, GRID * 4);
  for (let frame = 0; frame < 3; frame++) {
    const x = frame * GRID;
    const side = [...HORSE_SIDE, ...LEGS_SIDE[frame]];
    const otherSide = [...HORSE_SIDE, ...LEGS_SIDE[(3 - frame) % 3]];
    const ends = (rows, y) => {
      sheet.art(x + 1, y + 2, [...rows, ...LEGS_END[frame]], palette);
      sheet.art(x + 8, y + 2, [...rows, ...LEGS_END[(3 - frame) % 3]], palette);
    };
    ends(HORSE_FRONT, 0);
    sheet.art(x, GRID, otherSide, far);
    sheet.art(x, GRID + 3, side, palette);
    sheet.art(x, GRID * 2, mirror(otherSide), far);
    sheet.art(x, GRID * 2 + 3, mirror(side), palette);
    ends(HORSE_BACK, GRID * 3);
  }
  return sheet;
}

// The coach. r and s its red sides, g gilt, p window, y lamp, c the coachman's
// coat, u the guard's coat, f the guard's face, o wheel rim, t spokes.
const COACH = {
  k: '#1c1216',
  r: '#9c2430',
  s: '#6d1722',
  g: '#d9a53a',
  p: '#33415c',
  y: '#ffe89a',
  c: '#4a4238',
  u: '#c8322b',
  f: '#e8b48c',
  o: '#3a2a1c',
  t: '#d9a53a',
};
const COACH_SIDE = [
  '..kk.......kk...',
  '.kkkk.....kkkk..',
  '..cck......fk...',
  '.cccck....uuuu..',
  '.kkkkkkkkkkkkkk.',
  '.krrrrrrrrrrrrk.',
  'yykrpprgrpprrrk.',
  'yykrpprgrpprrrk.',
  '.krrrrrgrrrrrrk.',
  '.ksssssssssssk..',
];
// Two wheels of 6 px, the spokes a quarter turn on in each frame.
const WHEELS_SIDE = [
  ['okttko', 'okttko'],
  ['okttko', 'otkkto'],
  ['otkkto', 'okttko'],
].map((spokes) => ['.oooo.', ...spokes, '.oooo.'].map((wheel) => `..${wheel}.${wheel}.`));
const COACH_FRONT = [
  '......kkkk......',
  '.....kkkkkk.....',
  '.....cccccc.....',
  '....cccccccc....',
  '...kkkkkkkkkk...',
  '...krrrrrrrrk...',
  '..yykpprrppkyy..',
  '..yykpprrppkyy..',
  '...krrrggrrrk...',
  '...krrrggrrrk...',
  '...kssssssssk...',
];
const COACH_BACK = [
  '......kkkk......',
  '.....kkkkkk.....',
  '......ffff......',
  '....uuuuuuuu....',
  '...kkkkkkkkkk...',
  '...krrrrrrrrk...',
  '...krggggggrk...',
  '...krgssssgrk...',
  '...krggggggrk...',
  '...krrrrrrrrk...',
  '...kssssssssk...',
];
const WHEELS_END = [
  ['..okkkkkkkkkko..', '..ok........ko..', '..ok........ko..', '..oo........oo..'],
  ['..tkkkkkkkkkkt..', '..ok........ko..', '..tk........kt..', '..oo........oo..'],
  ['..okkkkkkkkkko..', '..tk........kt..', '..ok........ko..', '..to........ot..'],
];
const side = WHEELS_SIDE.map((wheels) => ['.'.repeat(GRID), ...COACH_SIDE, ...wheels]);
const ends = (rows) => WHEELS_END.map((wheels) => [...rows, ...wheels]);

pair(GREYS).save('data/art-out/coach_leaders.png', SCALE);
pair(BAYS).save('data/art-out/coach_wheelers.png', SCALE);
frameSheet([ends(COACH_FRONT), side, side.map(mirror), ends(COACH_BACK)], COACH, { size: GRID }).save(
  'data/art-out/coach_body.png',
  SCALE,
);
