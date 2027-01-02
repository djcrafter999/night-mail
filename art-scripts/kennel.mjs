// The dogs' kennel, 16 px saved at 2x for the game's 32 px tiles. To rebuild:
//   node art-scripts/kennel.mjs
//   npx flagstone art sprite data/art-out/kennel.png --name kennel --frame 32x32 --anims 'idle=0' --force
import { Canvas, scaleFor } from './lib/pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
const GRID = 16; // what we draw on
const palette = {
  k: '#22160e', // outline
  r: '#b5503f', // lit tiles
  s: '#8c3b32', // roof tiles
  t: '#642722', // roof shade
  p: '#a98757', // boards
  q: '#8d6d46', // boards in shade
  h: '#0f0a09', // the dark inside
  y: '#d1aa4a', // straw
  w: '#efe6d0', // a bone over the door
};

const KENNEL = [
  '.......kk.......',
  '......krsk......',
  '.....krrsskk....',
  '....krrsrsstk...',
  '...krrsrsrsstk..',
  '..krrsrsrsrsstk.',
  '.krrsrsrsrsrsstk',
  'kkkkkkkkkkkkkkkk',
  '.kpppwwwwwwpqqk.',
  '.kpqkkkkkkkkpqk.',
  '.kppkhhhhhhkqqk.',
  '.kpqkhhhhhhkpqk.',
  '.kppkhhhhhhkqqk.',
  '.kpqkhhhhhhkpqk.',
  '.kppkyhyyhykqqk.',
  '.kkkkkyykyykkkk.',
];
const sheet = new Canvas(GRID, GRID);
sheet.art(0, 0, KENNEL, palette);
sheet.save('data/art-out/kennel.png', scaleFor(TILE, GRID));
