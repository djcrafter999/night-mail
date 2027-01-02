// The roadside mail post, 16 px saved at 2x for the game's 32 px tiles.
// Frames: a bare post (the village's office is open), then with its lantern lit
// and an up bag on the hook, then with the lantern and an empty hook. To rebuild:
//   node art-scripts/mail_post.mjs
//   npx flagstone art sprite data/art-out/mail_post.png --name mail_post --frame 32x32 --anims 'idle=0;up=1;empty=2' --force
import { Canvas, scaleFor } from './lib/pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
const GRID = 16; // what we draw on
const palette = {
  k: '#2a1d14', // outline
  l: '#a98757', // lit post
  p: '#8d6d46', // post
  d: '#5a4229', // post shade
  b: '#3f63a0', // the Post's blue
  B: '#27406e', // its shade
  a: '#a9c8ff', // lantern glass
  w: '#f4f9ff', // its flame
  i: '#8b8f9a', // iron hook
  c: '#dcc08a', // canvas, as in bags.mjs
  h: '#f3e2b8', // lit canvas
  s: '#a98a58', // shaded canvas
  r: '#c8322b', // rope and seal
};

const POST = [
  '......kkkk......',
  '.....kbbbBk.....',
  '.kkkkkkkkkkkkkk.',
  '.klllllllppppdk.',
  '.kkkkkkkkkkkkkk.',
  '......klpdk.....',
  '......klpdk.....',
  '......kbbBk.....',
  '......kbbBk.....',
  '......klpdk.....',
  '......klpdk.....',
  '......klpdk.....',
  '......klpdk.....',
  '......klpdk.....',
  '.....kklpdkk....',
  '.....kkkkkkk....',
];
const LANTERN = ['..k..', '.kkk.', 'kawak', 'kawak', 'kawak', '.kkk.'];
const HOOK = ['.i.', '.i.', '..i', 'i.i', '.i.'];
const BAG = ['..ii..', '.krrk.', '.krrk.', 'khccsk', 'khrrsk', 'khrrsk', 'khccsk', 'khccsk', '.kkkk.'];

const sheet = new Canvas(GRID * 3, GRID);
for (const frame of [0, 1, 2]) sheet.art(frame * GRID, 0, POST, palette);
for (const frame of [1, 2]) sheet.art(frame * GRID + 1, 5, LANTERN, palette);
sheet.art(GRID + 10, 4, BAG, palette);
sheet.art(2 * GRID + 12, 5, HOOK, palette);
sheet.save('data/art-out/mail_post.png', scaleFor(TILE, GRID));
