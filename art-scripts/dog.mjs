// Placeholder dog and kennel, on a 16 px grid saved at 2x for the game's 32 px
// tiles. Issue 56 (M5) draws the real ones. The dog's sheet has 4 rows (south,
// west, east, north) of idle, step, step, and a fifth row with him sitting.
// To rebuild:
//   node art-scripts/dog.mjs
//   npx flagstone art sprite data/art-out/kennel.png --name kennel --frame 32x32 --anims 'idle=0'
//   (the last line again with dog_crumb.png and --name dog_crumb, for Crumb)
//   npx flagstone art sprite data/art-out/dog.png --name dog --frame 32x32 --anims 'idle=0;sit=12;idle_south=0;walk_south=1,2@90;idle_west=3;walk_west=4,5@90;idle_east=6;walk_east=7,8@90;idle_north=9;walk_north=10,11@90'
import { Canvas, mirror, scaleFor } from './lib/pixelkit.mjs';

const GRID = 16; // what we draw on
const SCALE = scaleFor(32, GRID); // flagstone.config.ts tileSize

// k outline, b biscuit coat, d shaded coat, w muzzle and chest, e ear, r tongue.
const BISCUIT = { k: '#2a1a10', b: '#d9a566', d: '#b07c42', w: '#f6e8cc', e: '#7a4a26', r: '#d8606a' };
/** Crumb is slate grey, with dark ears and the same white chest. */
const CRUMB = { k: '#15171c', b: '#7f8797', d: '#5d6474', w: '#f2f1ec', e: '#353a46', r: '#d8606a' };

const SIDE = [
  '..kkk...........',
  '.kbeek........k.',
  'kbkeebk......kbk',
  'kwbbebkkkkkkkbk.',
  '.kkbbbbbbbbbbk..',
  '...kwbbbbbbbbk..',
  '...kwbbbbbbddk..',
];
const SIDE_LEGS = [
  ['...kbkkkkkkbdk..', '...kbk....kbk...', '...kkk....kkk...'],
  ['..kbkkkkkkkkbdk.', '.kbk........kbk.', '.kk..........kk.'],
  ['....kbkkkkkbk...', '.....kbk.kbk....', '.....kkk.kkk....'],
];
const FRONT = [
  '..kk....kk..',
  '.keekkkkeek.',
  '.keebbbbeek.',
  '.kkbkbbkbkk.',
  '...kbwwbk...',
  '...kwkkwk...',
  '...kkrrkk...',
  '...kbwwbk...',
  '..kbbwwbbk..',
  '..kbbbbbbk..',
];
const BACK = [
  '..kk....kk..',
  '.keekkkkeek.',
  '.keebbbbeek.',
  '.kkbbbbbbkk.',
  '...kbbbbk...',
  '...kbkkbk...',
  '..kbbkwkbk..',
  '..kbbkbkbk..',
  '..kbbbbbbk..',
  '..kbddddbk..',
];
const END_LEGS = [
  ['..kbk..kbk..', '..kkk..kkk..'],
  ['..kbk..kkk..', '..kkk.......'],
  ['..kkk..kbk..', '.......kkk..'],
];
const SITTING = [...FRONT.slice(0, 8), '..kbbwwbbk..', '.kbbbwwbbbk.', '.kbbkwwkbbk.', '.kbbkwwkbbkk', '.kkkkkkkkkkk'];

for (const [name, DOG] of [['dog', BISCUIT], ['dog_crumb', CRUMB]]) {
  const dog = new Canvas(GRID * 3, GRID * 5);
  for (let frame = 0; frame < 3; frame++) {
    const x = frame * GRID;
    const side = [...SIDE, ...SIDE_LEGS[frame]];
    dog.art(x + 2, 3, [...FRONT, ...END_LEGS[frame]], DOG);
    dog.art(x, GRID + 5, side, DOG);
    dog.art(x, GRID * 2 + 5, mirror(side), DOG);
    dog.art(x + 2, GRID * 3 + 3, [...BACK, ...END_LEGS[frame]], DOG);
  }
  dog.art(2, GRID * 4 + 2, SITTING, DOG);
  dog.save(`data/art-out/${name}.png`, SCALE);
}

// k outline, r and s roof, p and q boards, h the dark inside.
const KENNEL = [
  '.......kk.......',
  '......krrk......',
  '.....krrrrk.....',
  '....krrssrrk....',
  '...krrssssrrk...',
  '..krrssssssrrk..',
  '.krrkkkkkkkkrrk.',
  'krrkppppppppkrrk',
  'kkkpppkkkkpppkkk',
  '..kqqkhhhhkqqk..',
  '..kppkhhhhkppk..',
  '..kqqkhhhhkqqk..',
  '..kppkhhhhkppk..',
  '..kqqkhhhhkqqk..',
  '..kppkhhhhkppk..',
  '..kkkkkkkkkkkk..',
];
const kennel = new Canvas(GRID, GRID);
kennel.art(0, 0, KENNEL, { k: '#22160e', r: '#8c3b32', s: '#a94d40', p: '#a37a4c', q: '#8a643c', h: '#120c0a' });
kennel.save('data/art-out/kennel.png', SCALE);
