// Placeholder mailbags, one 16 px frame each, saved at 2x for the game's 32 px
// tiles. Issue 57 (M5) draws the real icons. Frames: up bag (red seal), then the
// down bags with their village's initial, then the bell that stands on a post
// office counter with no bags left, and the card on the counter of an office that
// is shut. To rebuild:
//   node art-scripts/bags.mjs
//   npx flagstone art sprite data/art-out/bags.png --name bags --frame 32x32 \
//     --anims 'idle=0;up=0;mossford=1;nettlecombe=2;hobbs_end=3;crowle=4;thrush_hill=5;dunmere=6;bell=7;shut=8'
//
// A bag on the ground is a sprite of its own, half the size and beside the feet of
// whoever stands on its tile, so that neither hides the other. The frame starts at
// the middle of the tile and hangs 8 px below it (the anchor), so that the name over the
// bag clears the face of whoever stands there. The bag is 5 px further right:
//   npx flagstone art sprite data/art-out/bag_lying.png --name bag_lying --frame 24x16 --anchor 0,0.5 \
//     --anims 'idle=0;up=0;mossford=1;nettlecombe=2;hobbs_end=3;crowle=4;thrush_hill=5;dunmere=6'
import { Canvas, scaleFor } from './lib/pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
const GRID = 16; // what we draw on
const palette = {
  k: '#2a1d14', // outline
  c: '#c9ab78', // canvas
  l: '#e6d0a2', // lit canvas
  d: '#94764a', // shaded canvas
  r: '#c8322b', // rope and seal
  w: '#f7d9c8', // seal highlight
  i: '#2a1d14', // stencil ink
  b: '#d9a53a', // brass
  h: '#f6d98a', // lit brass
};

const SACK = [
  '................',
  '.....kk..kk.....',
  '....klckkcdk....',
  '.....klccdk.....',
  '......krrk......',
  '.....klccdk.....',
  '...kkllcccdkk...',
  '..kllcccccccdk..',
  '.kllccccccccddk.',
  '.klcccccccccddk.',
  '.klcccccccccddk.',
  '.klcccccccccddk.',
  '.klcccccccccddk.',
  '.kdcccccccccddk.',
  '..kddddddddddk..',
  '...kkkkkkkkkk...',
];
const SEAL = ['.rrr.', 'rwrrr', 'rrrrr', 'rrrrr', '.rrr.'];
const M = ['i...i', 'ii.ii', 'i.i.i', 'i...i', 'i...i'];
const N = ['i...i', 'ii..i', 'i.i.i', 'i..ii', 'i...i'];
const C = ['.iiii', 'i....', 'i....', 'i....', '.iiii'];
const T = ['iiiii', '..i..', '..i..', '..i..', '..i..'];
const D = ['iiii.', 'i...i', 'i...i', 'i...i', 'iiii.'];
const H = ['i...i', 'i...i', 'iiiii', 'i...i', 'i...i'];

const BELL = [
  '.....kk.....',
  '...kkbbkk...',
  '..khhbbbbk..',
  '.khhbbbbbbk.',
  '.kbbbbbbbbk.',
  'kkkkkkkkkkkk',
];

const SHUT_CARD = [
  '.....kk.....',
  '....k..k....',
  'kkkkkkkkkkkk',
  'kllllllllllk',
  'kliillilliik',
  'klllllllllck',
  'kliiilliillk',
  'kcccccccccck',
  'kkkkkkkkkkkk',
];

const marks = [SEAL, M, N, H, C, T, D];
const sheet = new Canvas(GRID * (marks.length + 2), GRID);
marks.forEach((mark, frame) => {
  sheet.art(frame * GRID, 0, SACK, palette);
  sheet.art(frame * GRID + 5, 8, mark, palette);
});
sheet.art(marks.length * GRID + 2, 5, BELL, palette);
sheet.art((marks.length + 1) * GRID + 2, 4, SHUT_CARD, palette);
sheet.save('data/art-out/bags.png', scaleFor(TILE, GRID));

const LYING = { width: 24, x: 5 };
const lying = new Canvas(LYING.width * marks.length, GRID);
marks.forEach((mark, frame) => {
  lying.art(frame * LYING.width + LYING.x, 0, SACK, palette);
  lying.art(frame * LYING.width + LYING.x + 5, 8, mark, palette);
});
lying.save('data/art-out/bag_lying.png', 1);
