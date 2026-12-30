// The mailbags, one 16 px frame each, saved at 2x for the game's 32 px tiles.
// Frames: the up bag (red wax seal), then the down bags, each with its village's
// initial stencilled large and a rope of its own colour, then the bell that stands
// on a post office counter with no bags left, and the card on the counter of an
// office that is shut. The initials are 8 px wide with strokes of 2, so that they
// also read at half size, on the route strip and on the ground. To rebuild:
//   node art-scripts/bags.mjs
//   npx flagstone art sprite data/art-out/bags.png --name bags --frame 32x32 \
//     --anims 'idle=0;up=0;mossford=1;nettlecombe=2;hobbs_end=3;crowle=4;thrush_hill=5;dunmere=6;bell=7;shut=8' --force
//
// A bag on the ground is a sprite of its own, half the size and beside the feet of
// whoever stands on its tile, so that neither hides the other. The frame starts at
// the middle of the tile and hangs 8 px below it (the anchor), so that the name over the
// bag clears the face of whoever stands there. The bag is 5 px further right:
//   npx flagstone art sprite data/art-out/bag_lying.png --name bag_lying --frame 24x16 --anchor 0,0.5 \
//     --anims 'idle=0;up=0;mossford=1;nettlecombe=2;hobbs_end=3;crowle=4;thrush_hill=5;dunmere=6' --force
import { Canvas, scaleFor } from './lib/pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
const GRID = 16; // what we draw on
const palette = {
  k: '#24180f', // outline and stencil ink
  l: '#f3e2b8', // lit canvas
  c: '#dcc08a', // canvas
  d: '#a98a58', // shaded canvas
  o: '#6f5533', // the mouth of the bag
  r: '#c8322b', // wax
  R: '#8f1d1c', // wax shade
  w: '#f7b9a4', // wax highlight
  b: '#d9a53a', // brass
  h: '#f6d98a', // lit brass
  s: '#94692a', // brass shade
  p: '#f1ead6', // card
  q: '#cfc4a4', // card shade
};

// t and T are the rope and its shade.
const SACK = [
  '................',
  '....kkk..kkk....',
  '...kllckkccdk...',
  '....klcoocdk....',
  '....kttttTTk....',
  '...kktttTTTkk...',
  '..kllccccccddk..',
  '.kllcccccccccdk.',
  '.klccccccccccdk.',
  '.klccccccccccdk.',
  '.klccccccccccdk.',
  '.klccccccccccdk.',
  '.klccccccccccdk.',
  '.klcccccccccddk.',
  '..kddddddddddk..',
  '...kkkkkkkkkk...',
];
const SEAL = ['..rrrr..', '.rwwrrr.', 'rwwrrrrR', 'rwrrrrRR', 'rrrrrrRR', '.rrrRRR.', '..RRRR..'];
const M = ['kk....kk', 'kkk..kkk', 'kkkkkkkk', 'kk.kk.kk', 'kk....kk', 'kk....kk', 'kk....kk'];
const N = ['kk....kk', 'kkk...kk', 'kkkk..kk', 'kk.kk.kk', 'kk..kkkk', 'kk...kkk', 'kk....kk'];
const H = ['kk....kk', 'kk....kk', 'kkkkkkkk', 'kkkkkkkk', 'kk....kk', 'kk....kk', 'kk....kk'];
const C = ['.kkkkkk.', 'kkkkkkkk', 'kk....kk', 'kk......', 'kk....kk', 'kkkkkkkk', '.kkkkkk.'];
const T = ['kkkkkkkk', 'kkkkkkkk', '...kk...', '...kk...', '...kk...', '...kk...', '...kk...'];
const D = ['kkkkkk..', 'kkkkkkk.', 'kk...kkk', 'kk....kk', 'kk...kkk', 'kkkkkkk.', 'kkkkkk..'];

/** Each bag's mark, rope and rope shade, in the order of the frames. */
const BAGS = [
  [SEAL, '#c8322b', '#8f1d1c'],
  [M, '#5fa84a', '#3b7330'], // Mossford: moss
  [N, '#a06bc4', '#6d4390'], // Nettlecombe: nettle flowers
  [H, '#4a86cf', '#2c5a97'], // Hobb's End: blue
  [C, '#4a4a55', '#2f2f38'], // Crowle: crow black
  [T, '#e08a2c', '#a35d15'], // Thrush Hill: orange
  [D, '#4fbdb4', '#2d827c'], // Dunmere: the mere
];

const BELL = [
  '......kk......',
  '.....khsk.....',
  '....kkkkkk....',
  '...khhbbbsk...',
  '..khhbbbbbsk..',
  '.khhbbbbbbssk.',
  '.khbbbbbbbbsk.',
  'kkkkkkkkkkkkkk',
  'kssssssssssssk',
  'kkkkkkkkkkkkkk',
];

const SHUT_CARD = [
  '......kk......',
  '.....k..k.....',
  '....k....k....',
  'kkkkkkkkkkkkkk',
  'kpprrpppprrppk',
  'kppprrpprrppqk',
  'kpppprrrrpppqk',
  'kppprrpprrppqk',
  'kpprrpppprrpqk',
  'kpqqqqqqqqqqqk',
  'kkkkkkkkkkkkkk',
];

function bag(canvas, x, [mark, t, T]) {
  canvas.art(x, 0, SACK, { ...palette, t, T });
  canvas.art(x + 4, 7, mark, palette);
}

const sheet = new Canvas(GRID * (BAGS.length + 2), GRID);
BAGS.forEach((each, frame) => bag(sheet, frame * GRID, each));
sheet.art(BAGS.length * GRID + 1, 5, BELL, palette);
sheet.art((BAGS.length + 1) * GRID + 1, 4, SHUT_CARD, palette);
sheet.save('data/art-out/bags.png', scaleFor(TILE, GRID));

const LYING = { width: 24, x: 5 };
const lying = new Canvas(LYING.width * BAGS.length, GRID);
BAGS.forEach((each, frame) => bag(lying, frame * LYING.width + LYING.x, each));
lying.save('data/art-out/bag_lying.png', 1);
