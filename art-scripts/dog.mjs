// The dogs, and a placeholder kennel (issue 54 draws the real one), on a 16 px grid
// saved at 2x for the game's 32 px tiles. A dog's sheet has 4 rows (south, west,
// east, north) of stand and a run of three, and a fifth row with him sitting, his
// tail to one side and to the other. To rebuild:
//   node art-scripts/dog.mjs
//   npx flagstone art sprite data/art-out/kennel.png --name kennel --frame 32x32 --anims 'idle=0'
//   for s in dog dog_crumb; do
//     npx flagstone art sprite data/art-out/$s.png --name $s --frame 32x32 --force --anims 'idle=0;walk=1-3@60;sit=16,17@250;idle_south=0;walk_south=1-3@60;idle_west=4;walk_west=5-7@60;idle_east=8;walk_east=9-11@60;idle_north=12;walk_north=13-15@60'
//   done
import { Canvas, mirror, scaleFor } from './lib/pixelkit.mjs';

const GRID = 16; // what we draw on
const SCALE = scaleFor(32, GRID); // flagstone.config.ts tileSize

// k outline, b coat, d shaded coat, l light on the back, w muzzle, chest and socks, e ear, n eye and nose, r tongue, c collar, t its tag.
const BISCUIT = { k: '#2a1a10', b: '#dba45f', d: '#b07c42', l: '#efc583', w: '#fbf1da', e: '#8a5228', n: '#1d1210', r: '#e0667a', c: '#c8322b', t: '#ffd35c' };
/** Crumb is slate grey, with dark ears, a blue collar and the same white chest. */
const CRUMB = { k: '#15171c', b: '#8a93a5', d: '#646c7e', l: '#aab3c4', w: '#f4f3ee', e: '#414858', n: '#0f1014', r: '#e0667a', c: '#3f7fc0', t: '#ffd35c' };

/** Standing, seen from the side, looking west. */
const STAND = [
  '................',
  '................',
  '................',
  '...kkkk.........',
  '..kbbeek......kk',
  '.kbnbeeek....kbk',
  'kwwbbeeek...kbk.',
  'nwwwbeekkkkkkbk.',
  '.kkrccblllllbk..',
  '...kwtbbbbbbbk..',
  '...kwwbbbbbbbk..',
  '...kwbbbbbdddk..',
  '...kbdkkkkkbdk..',
  '...kbdk...kbdk..',
  '...kwwk...kwwk..',
  '...kkkk...kkkk..',
];
/** Running: stretched out, gathered, and landing. The ears and the tail fly. */
const RUN = [
  [
    '................',
    '................',
    '................',
    '..kkkkkk........',
    '.kbbbeeek......k',
    'kbnbbbeeek...kkb',
    'wwwbbbkkkkkkkbbk',
    'nwwwccblllllbkk.',
    '.krrwtbbbbbbbk..',
    '..kkwwbbbbbddkk.',
    '..kwwbbbbbbdddbk',
    '.kbbkkkkkkkkkdbk',
    'kwbk........kkwk',
    'kkk...........kk',
    '................',
    '................',
  ],
  [
    '................',
    '................',
    '................',
    '...kkkk.........',
    '..kbbeek.....kk.',
    '.kbnbeeek...kbk.',
    'kwwbbeeekkkkbk..',
    'nwwwbekblllbk...',
    '.krrccbbbbbbbk..',
    '...kwtbbbbbbbk..',
    '...kwwbbbbbddk..',
    '....kkbbkbddk...',
    '.....kbdkbdk....',
    '....kwbkkbwk....',
    '....kkk.kkkk....',
    '................',
  ],
  [
    '................',
    '................',
    '................',
    '...kkkkk........',
    '..kbbbeek.....k.',
    '.kbnbbeeek...kbk',
    'kwwbbbeek...kbk.',
    'nwwwbbkkkkkkbk..',
    '.kkrccblllllbk..',
    '...kwtbbbbbbbk..',
    '...kwwbbbbbddk..',
    '...kbbbbbbbdddk.',
    '..kbdkkkkkkkkbdk',
    '..kwk........kbk',
    '..kk.........kwk',
    '.............kkk',
  ],
];
const FACE = ['...kk......kk...', '..keekkkkkkeek..', '..keebbbbbbeek..', '..keebbwwbbeek..', '..keknbwwbnkek..', '...kkbwwwwbkk...', '....kwwnnwwk....'];
const front = (chest, legs) => ['................', '................', ...FACE, ...chest, ...legs];
const CHEST = ['....kkrrrrkk....', '....kccttcck....', '....kbwwwwbk....', '....kbbwwbbk....'];
const SOUTH = [
  front(CHEST, ['....kbkkkkbk....', '....kwk..kwk....', '....kkk..kkk....']),
  front(CHEST, ['....kbkkkkwk....', '....kwk..kkk....', '....kkk.........']),
  front(CHEST, ['....kwkkkkwk....', '....kkk..kkk....', '................']),
  front(CHEST, ['....kwkkkkbk....', '....kkk..kwk....', '.........kkk....']),
];
const back = (tail, legs) => [
  '................',
  '................',
  '...kk......kk...',
  '..keekkkkkkeek..',
  '..keebbbbbbeek..',
  '..keebbbbbbeek..',
  '...kkbbbbbbkk...',
  '....kcccccck....',
  ...tail,
  '....kddddddk....',
  ...legs,
];
const TAIL = [
  ['....kblwwlbk....', '....kbdwwdbk....', '....kbdlbdbk....', '....kbbddbbk....'],
  ['....kbllkkkk....', '....kbldbwwk....', '....kbdlbdkk....', '....kbbddbbk....'],
  ['....kkkkllbk....', '....kwwbdlbk....', '....kkdbldbk....', '....kbbddbbk....'],
];
const NORTH = [
  back(TAIL[0], ['....kbkkkkbk....', '....kwk..kwk....', '....kkk..kkk....']),
  back(TAIL[1], ['....kbkkkkwk....', '....kwk..kkk....', '....kkk.........']),
  back(TAIL[0], ['....kwkkkkwk....', '....kkk..kkk....', '................']),
  back(TAIL[2], ['....kwkkkkbk....', '....kkk..kwk....', '.........kkk....']),
];
const SITTING = [
  [...FACE, '....kkrrrrkk....', '....kccttcck....', '...kbbwwwwbbk...', '..kbbbwwwwbbbk..', '..kbdbwwwwbdbkkk', '..kbdkwwwwkdbkbk', '..kwwkwkkwkwwkbk', '..kkkkkkkkkkkkk.'],
  [...FACE, '....kkrrrrkk....', '....kccttcck....', '...kbbwwwwbbk...', '..kbbbwwwwbbbkkk', '..kbdbwwwwbdbkbk', '..kbdkwwwwkdbkbk', '..kwwkwkkwkwwkk.', '..kkkkkkkkkkkk..'],
];

for (const [name, coat] of [['dog', BISCUIT], ['dog_crumb', CRUMB]]) {
  const west = [STAND, ...RUN];
  const dog = new Canvas(GRID * 4, GRID * 5);
  [SOUTH, west, west.map(mirror), NORTH].forEach((row, j) => row.forEach((rows, i) => dog.art(i * GRID, j * GRID, rows, coat)));
  SITTING.forEach((rows, i) => dog.art(i * GRID, GRID * 4 + 1, rows, coat));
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
