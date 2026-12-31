// The sheep, 16 px saved at 2x for the game's 32 px tiles. Two sheets of 4 rows
// (south, west, east, north): walking, with 3 frames (stand, step, step), and
// bolting, with one. The bolt is a sprite of its own because the engine draws
// whatever moves with its `walk` animation. To rebuild:
//   node art-scripts/sheep.mjs
//   npx flagstone art sprite data/art-out/sheep.png --name sheep --frame 32x32 --force
//   npx flagstone art sprite data/art-out/sheep_bolt.png --name sheep_bolt --frame 32x32 --force
import { frameSheet, mirror, scaleFor } from './lib/pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
const GRID = 16; // what we draw on
const palette = {
  k: '#2a1d14', // outline
  w: '#f4efe0', // fleece
  l: '#ffffff', // light on the curls
  s: '#cdc3a9', // fleece shade
  f: '#4a3a30', // face and legs
  g: '#6b5648', // light on the face
  e: '#f4efe0', // eye
  n: '#1a110c', // pupil
};

const SOUTH = [
  '................',
  '.....kkkkkk.....',
  '....kwlwwlwk....',
  '...kwwwllwwwk...',
  '.kkkwkkkkkkwkkk.',
  'kfffkfggggfkfffk',
  '.kkkfeffffefkkk.',
  '..kwknffffnkwk..',
  '..kwkffffffkwk..',
  '..klwkfggfkwlk..',
  '..kwswkkkkwswk..',
  '..kswwlwwlwwsk..',
  '...ksswwwwssk...',
];
const NORTH = [
  '................',
  '....kkkkkkkk....',
  '.kkkwlwwwwlwkkk.',
  'kffkwwwllwwwkffk',
  '.kkkwwwwwwwwkkk.',
  '..kwwlwwwwlwwk..',
  '..klwwwwwwwwlk..',
  '..kwwwlsslwwwk..',
  '..kwwwslwswwwk..',
  '..kswwswwswwsk..',
  '..kwswfwwfwswk..',
  '..ksswwffwwssk..',
  '...kssssssssk...',
];
const WEST = [
  '................',
  '.......kkkkkk...',
  '...kkkkwlwwlwkk.',
  '..kwwkwwwwwwwwwk',
  '.kkkkwwwlwwwlwwk',
  'kfggfkkwwwwwwwwk',
  'kfeffffkwlwwwlwk',
  'kfnfffkwwwwwwwwk',
  '.kfffkwwwwwwwwsk',
  '..kkkwwlwwwwlwsk',
  '...kwwwwwwwwwssk',
  '...kswwswwwswssk',
  '....kssssssssk..',
];
const end = {
  stand: ['....kfk..kfk....', '....kfk..kfk....', '....kkk..kkk....'],
  step: ['....kfk..kfk....', '....kfk..kkk....', '....kkk.........'],
};
const side = {
  stand: ['.....kfk..kfk...', '.....kfk..kfk...', '.....kkk..kkk...'],
  apart: ['....kfk....kfk..', '...kfk......kfk.', '...kkk......kkk.'],
  under: ['......kfkkfk....', '......kfkkfk....', '......kkkkkk....'],
};
const facing = (body, legs) => legs.map((l) => [...body, ...l]);
const west = facing(WEST, [side.stand, side.apart, side.under]);
const ends = [end.stand, end.step, mirror(end.step)];

// Bolting: off the ground with the head up, the ears back and the legs flung out.
const BOLT_WEST = [
  '................',
  '.kkkk..kkkkkk...',
  'kfggfkkwlwwlwkk.',
  'keeffffwwwwwwwwk',
  'kneffkkwwlwwlwwk',
  'kfffkwwwwwwwwwwk',
  '.kkkkwwlwwwwlwsk',
  '...kwwwwwwwwwwsk',
  '...kswwswwwswssk',
  '..kkksssssssskk.',
  '.kffkkkkkkkkkffk',
  'kffk........kkfk',
  'kkk...........kk',
];
const BOLT_SOUTH = [
  '....kkkkkkkk....',
  '...kwlwwwwlwk...',
  '..kwkkkkkkkkwk..',
  'kkkkfggggggfkkkk',
  'kffkeeffffeekffk',
  '.kkkneffffenkkk.',
  '..kwkffffffkwk..',
  '..klwkfnnfkwlk..',
  '..kwwwkkkkwwwk..',
  '..kswwlwwlwwsk..',
  '.kkksswwwwsskkk.',
  '.kffkkkkkkkkffk.',
  '.kfk........kfk.',
  '.kk..........kk.',
];
const BOLT_NORTH = [
  ...NORTH.slice(1),
  '.kffkkkkkkkkffk.',
  '.kfk........kfk.',
  '.kk..........kk.',
];

const scale = scaleFor(TILE, GRID);
frameSheet([facing(SOUTH, ends), west, west.map(mirror), facing(NORTH, ends)], palette, { size: GRID }).save('data/art-out/sheep.png', scale);
frameSheet([[BOLT_SOUTH], [BOLT_WEST], [mirror(BOLT_WEST)], [BOLT_NORTH]], palette, { size: GRID }).save('data/art-out/sheep_bolt.png', scale);
