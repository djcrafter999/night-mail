// Placeholder sheep, 16 px saved at 2x for the game's 32 px tiles. Issue 56 (M5)
// draws the real one, with a bolt frame. 4 rows (south, west, east, north) of 3
// frames (stand, step, step). To rebuild:
//   node art-scripts/sheep.mjs
//   npx flagstone art sprite data/art-out/sheep.png --name sheep --frame 32x32
import { frameSheet, mirror, scaleFor } from './lib/pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
const GRID = 16; // what we draw on
const palette = {
  k: '#2a1d14', // outline
  w: '#f4efe0', // fleece
  s: '#cfc6ae', // fleece shade
  f: '#4a3a30', // face and legs
  e: '#f4efe0', // eye
};

const SOUTH = [
  '................',
  '................',
  '....kkkkkkkk....',
  '...kwwwwwwwwk...',
  '..kwwwwwwwwwwk..',
  '..kwwkkkkkkwwk..',
  '.kffwkffffkwffk.',
  '..kkwkeffekwkk..',
  '..kwwkffffkwwk..',
  '..kwwskffkswwk..',
  '..kswwwkkwwwsk..',
  '...ksswwwwssk...',
  '....kkkkkkkk....',
];
const NORTH = [
  '................',
  '................',
  '....kkkkkkkk....',
  '..kkwwwwwwwwkk..',
  '.kffwwwwwwwwffk.',
  '..kkwwwwwwwwkk..',
  '..kwwwwwwwwwwk..',
  '..kwwwwwwwwwwk..',
  '..kwwwwsswwwwk..',
  '..kwwwsffswwwk..',
  '..kswwsffswwsk..',
  '...ksswwwwssk...',
  '....kkkkkkkk....',
];
const WEST = [
  '................',
  '................',
  '......kkkkkkkk..',
  '..kkkkwwwwwwwwk.',
  '.kffffkwwwwwwwwk',
  'kfeffffkwwwwwwwk',
  'kffffkkwwwwwwwwk',
  '.kkkkwwwwwwwwwwk',
  '...kwwwwwwwwwwsk',
  '...kwwwwwwwwwwsk',
  '...kswwwwwwwwssk',
  '....ksssssssssk.',
  '.....kkkkkkkkk..',
];
const front = { stand: ['....kfk..kfk....', '....kfk..kfk....', '....kkk..kkk....'], left: ['....kfk..kfk....', '....kfk..kkk....', '....kkk.........'] };
const side = {
  stand: ['.....kfk..kfk...', '.....kfk..kfk...', '.....kkk..kkk...'],
  apart: ['....kfk....kfk..', '...kfk......kfk.', '...kkk......kkk.'],
  under: ['......kfkkfk....', '......kfkkfk....', '......kkkkkk....'],
};
const facing = (body, legs) => legs.map((l) => [...body, ...l]);
const west = facing(WEST, [side.stand, side.apart, side.under]);
const fronts = [front.stand, front.left, mirror(front.left)];

frameSheet([facing(SOUTH, fronts), west, west.map(mirror), facing(NORTH, fronts)], palette, { size: GRID }).save(
  'data/art-out/sheep.png',
  scaleFor(TILE, GRID),
);
