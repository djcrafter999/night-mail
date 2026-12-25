// Placeholder roadside mail post, 16 px saved at 2x for the game's 32 px tiles.
// Frames: a bare post (the village's office is open), then with its lantern lit
// and an up bag on the hook, then with the lantern and an empty hook. To rebuild:
//   node art-scripts/mail_post.mjs
//   npx flagstone art sprite data/art-out/mail_post.png --name mail_post --frame 32x32 --anims 'idle=0;up=1;empty=2'
import { Canvas, scaleFor } from './lib/pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
const GRID = 16; // what we draw on
const palette = {
  k: '#2a1d14', // outline
  p: '#7a5a36', // post
  d: '#543c22', // post shade
  c: '#c9ab78', // canvas
  l: '#e6d0a2', // lit canvas
  s: '#94764a', // shaded canvas
  r: '#c8322b', // rope and seal
  g: '#a9c8ff', // lantern glass
  w: '#eef5ff', // its flame
  b: '#9a9aa6', // iron hook
};

const POST = [
  '......kkkk......',
  '......kpdk......',
  '..kkkkkpdkkkkkk.',
  '..kpppppddddddk.',
  '..kkkkkpdkkkkkk.',
  '......kpdk......',
  '......kpdk......',
  '......kpdk......',
  '......kpdk......',
  '......kpdk......',
  '......kpdk......',
  '......kpdk......',
  '......kpdk......',
  '......kpdk......',
  '.....kkpdkk.....',
  '.....kkkkkk.....',
];
const LANTERN = ['.k.', 'kkk', 'gwg', 'gwg', 'kkk'];
const HOOK = ['b..', 'b.b', '.b.'];
const BAG = ['..rr..', '.kllk.', 'kllcsk', 'klccsk', 'klrrsk', 'klrrsk', 'klccsk', '.kkkk.'];

const sheet = new Canvas(GRID * 3, GRID);
for (const frame of [0, 1, 2]) sheet.art(frame * GRID, 0, POST, palette);
for (const frame of [1, 2]) sheet.art(frame * GRID + 2, 5, LANTERN, palette);
sheet.art(GRID + 10, 5, BAG, palette);
sheet.art(2 * GRID + 11, 5, HOOK, palette);
sheet.save('data/art-out/mail_post.png', scaleFor(TILE, GRID));
