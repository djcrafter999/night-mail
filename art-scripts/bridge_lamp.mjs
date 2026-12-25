// Placeholder bridge lamp, 16 px saved at 2x for the game's 32 px tiles.
// Frames: out, then lit. To rebuild:
//   node art-scripts/bridge_lamp.mjs
//   npx flagstone art sprite data/art-out/bridge_lamp.png --name bridge_lamp --frame 32x32 --anims 'idle=0;lit=1'
import { Canvas, scaleFor } from './lib/pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
const GRID = 16; // what we draw on
const palette = {
  k: '#17181c', // iron outline
  i: '#4a4e58', // iron
  d: '#30333b', // iron shade
  g: '#5b6470', // dead glass
  s: '#434a55', // its shade
};
const lit = { ...palette, g: '#fff6d8', s: '#ffffff' };

const LAMP = [
  '......kkkk......',
  '.....kiiiik.....',
  '....kiiiiddk....',
  '....kkkkkkkk....',
  '....kggssggk....',
  '....kggssggk....',
  '....kggssggk....',
  '....kggssggk....',
  '....kkkkkkkk....',
  '.....kiiddk.....',
  '......kidk......',
  '......kidk......',
  '......kidk......',
  '......kidk......',
  '.....kiiddk.....',
  '.....kkkkkk.....',
];

const sheet = new Canvas(GRID * 2, GRID);
sheet.art(0, 0, LAMP, palette);
sheet.art(GRID, 0, LAMP, lit);
sheet.save('data/art-out/bridge_lamp.png', scaleFor(TILE, GRID));
