// The mail coach: leaders (greys), wheelers (bays) and the body, on the game's
// 16 px grid saved at 2x. Each is drawn in a 32 px frame, twice its tile, so
// that horses, traces and boot can reach out over the next tile and the three
// read as one coach. A frame's tile is x 8 to 23, y 10 to 25: hence the anchor.
// Rows are south, west, east, north. Horses: idle, then a 4-frame trot. Body:
// 2 frames of wheel turn. To rebuild:
//   node art-scripts/coach.mjs
//   for s in coach_leaders coach_wheelers; do
//     npx flagstone art sprite data/art-out/$s.png --name $s --frame 64x64 --anchor 0.5,0.8125 --force --anims \
//       'idle=0;walk=1-4@100;idle_south=0;walk_south=1-4@100;idle_west=5;walk_west=6-9@100;idle_east=10;walk_east=11-14@100;idle_north=15;walk_north=16-19@100'
//   done
//   npx flagstone art sprite data/art-out/coach_body.png --name coach_body --frame 64x64 --anchor 0.5,0.8125 --force --anims \
//     'idle=0;walk=0,1@100;idle_south=0;walk_south=0,1@100;idle_west=2;walk_west=2,3@100;idle_east=4;walk_east=4,5@100;idle_north=6;walk_north=6,7@100'
import { Canvas, scaleFor } from './lib/pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
const GRID = 16; // what we draw on
const SCALE = scaleFor(TILE, GRID);
const FRAME = GRID * 2;
const LEFT = 8; // the tile's left edge in a frame
const GROUND = 26; // the row under the tile's last

// Horses. k outline and hooves, b coat, l lit coat, d shaded coat, m mane and
// tail, w blaze, a collar, h brass on it.
const GREYS = { k: '#23262e', b: '#c3c9d2', l: '#e6eaf0', d: '#8b93a3', m: '#5c6270', w: '#ffffff', a: '#8f2430', h: '#e0ad45' };
const BAYS = { k: '#22140d', b: '#96552c', l: '#b9743f', d: '#66381d', m: '#4a2a1a', w: '#f0e2cc', a: '#8f2430', h: '#e0ad45' };
const TRACE = '#4a3324';
const TRACE_EDGE = '#1c1216';

/** The far horse of a pair is in the near one's shade. */
const shaded = (p) => ({ ...p, l: p.b, b: p.d, w: p.b });

const HORSE_SIDE = [
  '...kk..............',
  '..klmk.............',
  '.klbbmk............',
  'klbkbbmkk..........',
  'kwbbbbbmhkkkkkkkk..',
  '.kkkkbbbahllllllbk.',
  '....kbbbabbbbbbbbkm',
  '....kbbbabbbbbbbbkm',
  '....kdbbabbbbbbbbkm',
  '.....kddddddddddkkm',
];
const HORSE_FRONT = [
  '.k...k.',
  '.kkkkk.',
  '.klwbk.',
  '.kkwkk.',
  '.klwbk.',
  '.klwbk.',
  '..kdk..',
  'kbkkkbk',
  'kahhhak',
  'klaaabk',
  'kdbbbdk',
];
const HORSE_BACK = [
  '.k...k.',
  '.kkkkk.',
  '.klmbk.',
  '.klmbk.',
  'kaamaak',
  'klbbbbk',
  'klbbbbk',
  'klbmbbk',
  'klbmbbk',
  'kbbmbdk',
  '.kdmdk.',
];

// A trot, by a leg's quarter of the stride: reach forward, under, behind, then lifted through.
const REACH = [2, 0, -2, 0];
const LIFT = [0, 0, 0, 1];

/** A leg seen from the side: a west-facing horse, so forward is to the left. */
function leg(sheet, x, y, quarter, coat, hoof) {
  const reach = quarter === undefined ? 0 : REACH[quarter % 4];
  const lift = quarter === undefined ? 0 : LIFT[quarter % 4];
  for (let row = 0; row < 4 - lift; row++) {
    const at = x - Math.round((reach * (row + 1)) / 4);
    sheet.rect(at, y + row, 2, 1, row === 3 - lift ? hoof : coat);
  }
}

/** One west-facing horse. `trot` is 0 to 3, or undefined standing still. */
function horseSide(sheet, x, y, trot, palette) {
  const at = (quarter) => (trot === undefined ? undefined : trot + quarter);
  const top = y + HORSE_SIDE.length;
  // Diagonal pairs move together.
  leg(sheet, x + 7, top, at(2), palette.d, palette.k);
  leg(sheet, x + 14, top, at(0), palette.d, palette.k);
  leg(sheet, x + 5, top, at(0), palette.b, palette.k);
  leg(sheet, x + 12, top, at(2), palette.b, palette.k);
  sheet.art(x, y, HORSE_SIDE, palette);
}

/** One horse from the front or the back: a lifted leg is a shorter one. */
function horseEnd(sheet, x, y, rows, trot, palette) {
  const top = y + rows.length;
  for (const [i, side] of [1, 4].entries()) {
    const lifted = trot !== undefined && (trot + i * 2) % 4 === 3;
    const passing = trot !== undefined && (trot + i * 2) % 4 === 0;
    const length = lifted ? 2 : passing ? 3 : 4;
    sheet.rect(x + side, top, 2, length, i === 0 ? palette.b : palette.d);
    sheet.rect(x + side, top + length - 1, 2, 1, palette.k);
  }
  sheet.art(x, y, rows, palette);
}

/** The pole and traces behind a pair: they point at the tile it came from, so they meet the next piece on a bend too. */
function trace(sheet, x, y, w, h) {
  sheet.rect(x, y, w, h, TRACE);
  if (w > h) sheet.rect(x, y + h, w, 1, TRACE_EDGE);
  else sheet.rect(x + w, y, 1, h, TRACE_EDGE);
}

function pairFrame(direction, trot, palette) {
  const sheet = new Canvas(FRAME, FRAME);
  const other = trot === undefined ? undefined : trot + 1;
  if (direction === 'west') {
    horseSide(sheet, 5, GROUND - 17, other, shaded(palette));
    trace(sheet, 22, GROUND - 8, 7, 1);
    horseSide(sheet, 7, GROUND - 14, trot, palette);
  } else if (direction === 'south') {
    trace(sheet, 15, 7, 1, 9);
    horseEnd(sheet, LEFT, GROUND - 15, HORSE_FRONT, trot, palette);
    horseEnd(sheet, LEFT + 8, GROUND - 15, HORSE_FRONT, other, palette);
  } else {
    trace(sheet, 15, GROUND - 9, 1, 11);
    horseEnd(sheet, LEFT, GROUND - 15, HORSE_BACK, trot, palette);
    horseEnd(sheet, LEFT + 8, GROUND - 15, HORSE_BACK, other, palette);
  }
  return sheet;
}

// The coach. k outline, r and s maroon panels, n and i the black upper half,
// o the sheen on a hat, g gilt, p and q window, y and z lamp, c, e and v the coachman's cape, u, x the
// guard's scarlet coat, f his face, t wheel, j its hub.
const COACH = {
  k: '#1c1216',
  r: '#9c2430',
  s: '#6d1722',
  n: '#3a3340',
  i: '#75677c',
  g: '#e0ad45',
  p: '#6f86ad',
  q: '#33415c',
  y: '#fff0b0',
  z: '#ffc04a',
  c: '#7a6a52',
  e: '#594c3a',
  v: '#9c8a6c',
  u: '#d8382f',
  x: '#9a2320',
  f: '#e8b48c',
  t: '#c8402f',
  j: '#e0ad45',
  o: '#54475a',
};

// Faces west. The coachman is at the front and the guard on the hind boot.
const COACH_SIDE = [
  '..okk................',
  '..okk............okk.',
  '..vvv............okk.',
  '.kkkkk...........ggg.',
  '..vck...........kkkkk',
  '.vccek...........ffk.',
  'kvccek.........gguuxk',
  'kccceekkkkkkkkkk.uuxk',
  'keceekiiiiiiiiiikuuxk',
  'kkkkkknnnnnnnnnnkkkkk',
  '.krrsyznqpnnqpnnkrrsk',
  '.krrsyznqqnnqqnnkrrsk',
  '.kggggggggggggggggggk',
  '.kssrrrrrgggrrrrrrssk',
  '..kksrrrrgrgrrrrrskk.',
  '....kssrrrrrrrrssk...',
  '.....kkkkkkkkkkkk....',
];
const COACH_FRONT = [
  '.....okkk.....',
  '.....okkk.....',
  '.....gggg.....',
  '....kkkkkk....',
  '....xffffx....',
  '..kkuuuuuxkk..',
  '.kiiiokkkiiik.',
  '.kiiiokkkiiik.',
  '.kiiivvvviiik.',
  '.knnkkkkkknnk.',
  '.knnevcccennk.',
  '.knevcccccenk.',
  'yyevccccccceyy',
  'zzkkkkkkkkkkzz',
  'kkrrrrrrrrrrkk',
  '.kggggggggggk.',
  '.krrrrggrrrrk.',
  '.ksrrrggrrrsk.',
  '..kssssssssk..',
];
const COACH_BACK = [
  '.....okkk.....',
  '.....okkk.....',
  '.....vvvv.....',
  '....kkkkkk....',
  '...evcccccek..',
  '..kkkkkkkkkk..',
  '.kiiiokkkiiik.',
  '.kiiiokkkiiik.',
  '.kiiiggggiiik.',
  '.kiikkkkkkiik.',
  '.knnkffffknnk.',
  '.knuuuuuuuxgk.',
  '.kruuuguuuxgg.',
  '.kruuuguuuxrk.',
  '.kggggggggggk.',
  '.krrgssssgrrk.',
  '.ksrggggggrsk.',
  '..kssssssssk..',
];

/** A wheel seen side on, `d` pixels across; its spokes are upright, or an eighth of a turn on. */
function wheel(sheet, x, y, d, turned) {
  const r = (d - 1) / 2;
  for (let j = 0; j < d; j++)
    for (let i = 0; i < d; i++) {
      const [dx, dy] = [i - r, j - r];
      const far = Math.hypot(dx, dy);
      if (far > r + 0.35) continue;
      const spoke = turned ? Math.abs(dx) === Math.abs(dy) : dx === 0 || dy === 0;
      const colour = far > r - 0.65 ? COACH.k : far < 1 ? COACH.j : spoke ? COACH.t : undefined;
      if (colour) sheet.set(x + i, y + j, colour);
    }
}

/** The two wheels of an axle seen end on: the lit spokes show at another height as they turn. */
function axle(sheet, x, y, w, h, turned) {
  sheet.rect(x + 2, y + h - 4, w - 4, 1, COACH.k);
  for (const at of [x, x + w - 2]) {
    sheet.rect(at, y, 2, h, COACH.k);
    for (let row = turned ? 1 : 2; row < h - 1; row += 3) sheet.rect(at, y + row, 2, 1, COACH.t);
  }
}

function coachFrame(direction, turned) {
  const sheet = new Canvas(FRAME, FRAME);
  if (direction === 'west') {
    // The whip, over the wheelers.
    for (const [x, y] of [[7, 9], [6, 8], [5, 7], [4, 6], [3, 5], [2, 5], [1, 6], [1, 7]]) sheet.set(x, y, COACH.v);
    sheet.art(7, 4, COACH_SIDE, COACH);
    wheel(sheet, 8, GROUND - 7, 7, turned);
    wheel(sheet, 18, GROUND - 9, 9, turned);
  } else if (direction === 'south') {
    axle(sheet, 8, GROUND - 9, 16, 9, turned);
    sheet.art(9, 3, COACH_FRONT, COACH);
    for (const [x, y] of [[20, 13], [21, 12], [22, 11], [23, 10], [24, 10], [25, 11]]) sheet.set(x, y, COACH.v);
  } else {
    axle(sheet, 8, GROUND - 9, 16, 9, turned);
    for (const [x, y] of [[20, 7], [21, 6], [22, 5], [23, 4], [24, 4], [25, 5]]) sheet.set(x, y, COACH.v);
    sheet.art(9, 4, COACH_BACK, COACH);
  }
  return sheet;
}

/** Rows of south, west, east (west in a mirror) and north. */
function directions(frames, draw) {
  const sheet = new Canvas(FRAME * frames.length, FRAME * 4);
  for (const [column, frame] of frames.entries())
    for (const [row, direction] of ['south', 'west', 'east', 'north'].entries()) {
      const drawn = draw(direction === 'east' ? 'west' : direction, frame);
      for (let x = 0; x < FRAME; x++) {
        sheet.blit(drawn, x, 0, 1, FRAME, column * FRAME + (direction === 'east' ? FRAME - 1 - x : x), row * FRAME);
      }
    }
  return sheet;
}

const TROT = [undefined, 0, 1, 2, 3];
directions(TROT, (direction, trot) => pairFrame(direction, trot, GREYS)).save('data/art-out/coach_leaders.png', SCALE);
directions(TROT, (direction, trot) => pairFrame(direction, trot, BAYS)).save('data/art-out/coach_wheelers.png', SCALE);
directions([false, true], coachFrame).save('data/art-out/coach_body.png', SCALE);
