// Placeholder village sign, 16 px saved at 2x for the game's 32 px tiles. The
// village's name is drawn over it by the client. To rebuild:
//   node art-scripts/village_sign.mjs
//   npx flagstone art sprite data/art-out/village_sign.png --name village_sign --frame 32x32 --anims 'idle=0'
import { Canvas, scaleFor } from './lib/pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
const GRID = 16; // what we draw on
const palette = {
  k: '#2a1d14', // outline
  w: '#efe6d0', // painted board
  s: '#c2b795', // board shade
  i: '#2a1d14', // lettering
  p: '#7a5a36', // post
  d: '#543c22', // post shade
};

const SIGN = [
  '................',
  '.kkkkkkkkkkkkkk.',
  '.kwwwwwwwwwwwwk.',
  '.kwiiwiwiiwiiwk.',
  '.kwwwwwwwwwwwwk.',
  '.kwwiiwiiwiwwwk.',
  '.kssssssssssssk.',
  '.kkkkkkkkkkkkkk.',
  '......kpdk......',
  '......kpdk......',
  '......kpdk......',
  '......kpdk......',
  '......kpdk......',
  '......kpdk......',
  '......kpdk......',
  '......kkkk......',
];

const sheet = new Canvas(GRID, GRID);
sheet.art(0, 0, SIGN, palette);
sheet.save('data/art-out/village_sign.png', scaleFor(TILE, GRID));
