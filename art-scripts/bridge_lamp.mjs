// The bridge lamp, 16 px saved at 2x for the game's 32 px tiles.
// Frames: out, then lit (two pictures of the flame). To rebuild:
//   node art-scripts/bridge_lamp.mjs
//   npx flagstone art sprite data/art-out/bridge_lamp.png --name bridge_lamp --frame 32x32 --anims 'idle=0;lit=1,2@350' --force
import { Canvas, scaleFor } from './lib/pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
const GRID = 16; // what we draw on
const palette = {
  k: '#17181c', // iron outline
  i: '#5d626d', // lit iron
  d: '#363a43', // iron shade
  g: '#414a55', // dead glass
  h: '#5f6b78', // its shine
  f: '#414a55', // where the flame would be
  w: '#2a2320', // the cold wick
  s: '#a29b8c', // stone foot
  t: '#6d675c', // stone shade
};
const lit = { ...palette, g: '#ffe9a8', h: '#fffbe6', f: '#ffffff', w: '#ff9d3a' };

const HEAD = [
  '.......kk.......',
  '......kiik......',
  '.....kiiddk.....',
  '....kiiiiddk....',
  '...kkkkkkkkkk...',
];
const GLASS = ['...kghggggdk....', '...kghgffggk....', '...kghgffggk....', '...kgggwwggk....'];
const FLICKER = ['...kghgffgdk....', '...kghgfgggk....', '...kghgffggk....', '...kgggwwggk....'];
const POST = [
  '...kkkkkkkkkk...',
  '.....kiiddk.....',
  '......kidk......',
  '......kidk......',
  '......kidk......',
  '....kkkkkkkk....',
  '....ksssttk.....',
];
const square = (rows) => rows.map((row) => row.replace('gdk....', 'ggk....').replace(/^\.\.\.k(\w{7})k\.{4}$/, '...k$1gk...'));

const sheet = new Canvas(GRID * 3, GRID);
[[GLASS, palette], [GLASS, lit], [FLICKER, lit]].forEach(([glass, colours], i) =>
  sheet.art(i * GRID, 0, [...HEAD, ...square(glass), ...POST.slice(0, 6), '....kssssttk....'], colours),
);
sheet.save('data/art-out/bridge_lamp.png', scaleFor(TILE, GRID));
