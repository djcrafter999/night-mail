// The sign at each end of a village, 16 px saved at 2x for the game's 32 px
// tiles. The village's name is drawn over it by the client. To rebuild:
//   node art-scripts/village_sign.mjs
//   npx flagstone art sprite data/art-out/village_sign.png --name village_sign --frame 32x32 --anims 'idle=0' --force
import { Canvas, scaleFor } from './lib/pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
const GRID = 16; // what we draw on
const palette = {
  k: '#2a1d14', // outline and lettering
  w: '#fffdf4', // lit edge of the board
  p: '#efe6d0', // painted board
  s: '#c2b795', // board shade
  l: '#a98757', // lit post
  o: '#8d6d46', // post
  d: '#5a4229', // post shade
  r: '#c0392b', // the Royal Mail's red
  g: '#4c8a49', // grass at the foot
};

// A horn over the name, on a board between two posts.
const SIGN = [
  '......kkkk......',
  '....kkwwwwkk....',
  '.kkkwwprrppwkkk.',
  'kwwwppprrpppppsk',
  'kwppppppppppppsk',
  'kwpkkpkpkkkpkpsk',
  'kwppppppppppppsk',
  'kwppkkkpkpkkppsk',
  'kssssssssssssssk',
  'kkkkkkkkkkkkkkkk',
  '.klodk....klodk.',
  '.klodk....klodk.',
  '.klodk....klodk.',
  '.klodk....klodk.',
  'gklodkg..gklodkg',
  '.kkkkk....kkkkk.',
];

const sheet = new Canvas(GRID, GRID);
sheet.art(0, 0, SIGN, palette);
sheet.save('data/art-out/village_sign.png', scaleFor(TILE, GRID));
