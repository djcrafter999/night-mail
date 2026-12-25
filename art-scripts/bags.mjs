// Placeholder mailbags, one 16 px frame each, saved at 2x for the game's 32 px
// tiles. Issue 57 (M5) draws the real icons. Frames: up bag (red seal), then the
// down bags with their village's initial. To rebuild:
//   node art-scripts/bags.mjs
//   npx flagstone art sprite data/art-out/bags.png --name bags --frame 32x32 \
//     --anims 'idle=0;up=0;mossford=1;nettlecombe=2;hobbs_end=3'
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
const H = ['i...i', 'i...i', 'iiiii', 'i...i', 'i...i'];

const marks = [SEAL, M, N, H];
const sheet = new Canvas(GRID * marks.length, GRID);
marks.forEach((mark, frame) => {
  sheet.art(frame * GRID, 0, SACK, palette);
  sheet.art(frame * GRID + 5, 8, mark, palette);
});
sheet.save('data/art-out/bags.png', scaleFor(TILE, GRID));
