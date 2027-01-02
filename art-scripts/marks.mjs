// The marks that lie over the game and in its panels, one 16 px frame each, saved
// at 2x like the rest. On the route strip and beside text they are shown at 16 CSS
// pixels, so that one drawn pixel is one pixel of the page. To rebuild:
//   node art-scripts/marks.mjs
//   npx flagstone art sprite data/art-out/marks.png --name marks --frame 32x32 --force --anims \
//     'idle=0;star=0,1@220;call_mine=2;call_help=3;call_clear=4;call_bag=5;call_coach=6;lamp_tin=7;lamp_brass=8;lamp_gold=9;silver_horn=10;bar_closed=11;bar_waking=12;bar_open=13;village=14;fork=15;bridge=16;washout=17;coach=18'
//
// The hold ring is a sheet of its own: the dark ring behind it, then the ring in
// 24 steps from the top clockwise, drawn in greys because the game tints it:
//   npx flagstone art sprite data/art-out/hold_ring.png --name hold_ring --frame 40x40 --anims 'idle=0;fill=1-24@80' --force
import { Canvas, scaleFor } from './lib/pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
const GRID = 16; // what we draw on
const SCALE = scaleFor(TILE, GRID);

const K = '#1c1a16'; // the strip's ink
const base = { k: K, p: '#f1ead6', w: '#ffffff' };

// The dizzy star, wide and then drawn in. Its middle is the middle of the frame, give or take half a pixel.
const star = { k: '#5a3d08', y: '#ffd94a', w: '#fff8d0' };
const STARS = [
  ['...k...', '..kyk..', '.kywyk.', 'kywwwyk', '.kywyk.', '..kyk..', '...k...'],
  ['.......', '...k...', '..kyk..', '.kywyk.', '..kyk..', '...k...', '.......'],
];

// The calls are pale and have no outline: they stand on black or on the caller's own dark colour.
const call = { y: '#ffe9a8', o: '#c9a75a' };
const CALLS = {
  // A raised hand.
  mine: ['....yy.yy...', '.yy.yy.yy...', '.yy.yy.yy.yy', '.yy.yy.yy.yy', '.yy.yy.yy.yy', '.yyyyyyyyyyy', '.yyyyyyyyyyy', '.yyyyyyyyyyy', '.yyyyyyyyyyo', '..yyyyyyyyo.', '...yyyyyyo..', '...oooooo...'],
  help: ['....yyyy....', '....yyyy....', '....yyyy....', '....yyyy....', '....yyyy....', '....yyyo....', '.....yy.....', '.....yy.....', '............', '....yyyy....', '....yyyo....', '.....oo.....'],
  clear: ['............', '..........yy', '.........yyy', '........yyyo', '.......yyyo.', 'yy....yyyo..', 'yyy..yyyo...', 'oyyyyyyo....', '.oyyyyo.....', '..oyyo......', '...oo.......', '............'],
  // A sack on its way: three lines behind it.
  bag: ['......yy.yy.', '.......yyy..', 'yy.....ooo..', '......yyyyy.', '.....yyyyyyy', 'yyy..yyyyyyy', '.....yyyyyyy', '.....yyyyyyy', 'yy...yyyyyyo', '.....yyyyyyo', '......ooooo.', '............'],
  // A coach wheel.
  coach: ['....yyyy....', '..yyyyyyyy..', '.yyy.yy.yyy.', '.yyy.yy.yyy.', 'yy..yyyy..yy', 'yyyyyooyyyyy', 'yyyyyooyyyyy', 'yy..yyyy..yy', '.yyy.yy.yyy.', '.yyy.yy.yyy.', '..yyyyyyyy..', '....yyyy....'],
};

// A hand lantern. The better the lamp, the more it shines: tin has a stub of flame, brass a full one and gold throws rays.
const LAMP = [
  '......kkkk......',
  '.....k....k.....',
  '.....kkkkkk.....',
  '....klmmmmdk....',
  '...kkkkkkkkkk...',
  '...kmggggggdk...',
  '...kmggggggdk...',
  '...kmggggggdk...',
  '...kmggggggdk...',
  '...kmggggggdk...',
  '...kmggggggdk...',
  '...kkkkkkkkkk...',
  '...klmmmmmddk...',
  '...kkkkkkkkkk...',
];
const LAMPS = {
  tin: { metal: { k: K, l: '#c3cad0', m: '#8d969d', d: '#5f676e', g: '#4d5257', f: '#e8b45a', w: '#fff0c0' }, flame: ['......', '......', '......', '......', '..ff..', '..ww..'], rays: false },
  brass: { metal: { k: K, l: '#e2a95a', m: '#a8662a', d: '#6f3f17', g: '#6a4a22', f: '#ffb02e', w: '#fff0c0' }, flame: ['......', '..ff..', '..ff..', '.ffff.', '.fwwf.', '..ww..'], rays: false },
  gold: { metal: { k: K, l: '#fff2a0', m: '#f5bd1e', d: '#b87a00', g: '#ffd34a', f: '#fff0a0', w: '#ffffff' }, flame: ['..ff..', '..ff..', '.fwwf.', '.fwwf.', 'ffwwff', '.fwwf.'], rays: true },
};
const RAY = '#c98a00';

const HORN = [
  '................',
  '................',
  '.............kk.',
  '...kkkkkk...kwk.',
  '..kwwllllkkkwsk.',
  '.kwlkkkkllllssk.',
  '.kwk....kklsssk.',
  'kkwkkkkkkkkkssk.',
  'kwwllllllllkksk.',
  'kkkkkkkkkklsk.kk',
  '.kwk.....klsk...',
  '.kwlkkkkkklsk...',
  '..kllllllssk....',
  '...kkkkkkkk.....',
  '................',
  '................',
];
const horn = { k: '#3b434c', w: '#ffffff', l: '#d5dce3', s: '#8f9aa6' };

// The strip's own marks. The line of the road runs through row 8, and none is wider than 11 px, because
// on a phone the bar, the village and the bridge at Dunmere stand 12 px apart.
const strip = { ...base, r: '#b3261e', R: '#7d150f', a: '#d07a00', g: '#1a7044', b: '#2c6fa8', c: '#9cc7e6', s: '#8a8272', y: '#ffd43a', o: '#f59a12', n: '#6b4a24' };
// A toll bar's pole lies across, is on its way up while the keeper comes, and stands on end when the bar is open.
// The shape tells the three apart as well as the colour.
const BAR = [
  '.kkk.......',
  '.kpk.....kk',
  'kkkkkkkkkkk',
  'krrrpprrrrk',
  'krrrpprrrrk',
  'krrrpprrrrk',
  'krrrpprrrrk',
  'krrrpprrrrk',
  'kkkkkkkkkkk',
  '.kpk.....kk',
  '.kpk.....kk',
  '.kpk.....kk',
  'kkkkk....kk',
];
const BAR_WAKING = [
  '........kk.',
  '.......kaak',
  '......kaapk',
  '.....kappk.',
  '.kkkkppak..',
  '.kpkpaak...',
  '.kkaapk....',
  '.kaappk....',
  '.kkppk...kk',
  '.kpkk....kk',
  '.kpk.....kk',
  '.kpk.....kk',
  '.kpk.....kk',
  'kkkkk....kk',
];
const BAR_OPEN = [
  '.kkkkk.....',
  '.kgggk.....',
  '.kgggk.....',
  '.kpppk.....',
  '.kpppk.....',
  '.kgggk.....',
  '.kgggk.....',
  '.kpppk.....',
  '.kpppk.....',
  '.kgggk...kk',
  '.kgggk...kk',
  '.kkkkk...kk',
  '..kpk....kk',
  '.kkkkk...kk',
];
const VILLAGE = [
  '.....k.....',
  '....krkkk..',
  '...krrrkk..',
  '..krrrrrk..',
  '.krrrrrrRk.',
  'krrrrrrrrRk',
  'kkkkkkkkkkk',
  '.kppppppsk.',
  '.kpyykyysk.',
  '.kpyykyysk.',
  '.kppkkkpsk.',
  '.kppknkpsk.',
  '.kkkkkkkkk.',
];
const FORK = [
  '....kkk....',
  'kkkkkpkkkk.',
  'kppppppppkk',
  'kkkkkpkkkk.',
  '....kpk....',
  '.kkkkpkkkkk',
  'kkppppppppk',
  '.kkkkpkkkkk',
  '....kpk....',
  '....kpk....',
  '....kpk....',
  '....kkk....',
];
const BRIDGE = [
  'k.........k',
  'k.k.k.k.k.k',
  'kkkkkkkkkkk',
  'ksssssssssk',
  'kskkkkkkksk',
  'kkbbbbbbbkk',
  'kbcccbbccbk',
  '.bbbccccbb.',
];
const WASHOUT = [
  'Rr.......rR',
  'rrr.....rrr',
  '.rrr...rrr.',
  '..rrr.rrr..',
  'pppprrrpppp',
  'pppprrrpppp',
  'ppprrrrrppp',
  '.rrr...rrr.',
  'rrr.....rrr',
  'Rr.......rR',
];
const COACH = [
  '.....kkkkk.....',
  '....k.....k....',
  '...kkkkkkkkk...',
  '..kkkkkkkkkkk..',
  '..kooyyyyyook..',
  '..koyyyyyyyok..',
  '..kyyywwwyyyk..',
  '..kyywwwwwyyk..',
  '..kyyywwwyyyk..',
  '..koyyyyyyyok..',
  '..kooyyyyyook..',
  '..kkkkkkkkkkk..',
  '...kkkkkkkkk...',
  '.....kkkkk.....',
];

const frames = [];
const frame = (paint) => frames.push(paint);
/** Art rows with their middle on the middle of the frame, or `dy` below it. */
const centred = (rows, palette, dy = 0) =>
  frame((c, x) => c.art(x + Math.floor((GRID - rows[0].length + 1) / 2), Math.floor((GRID - rows.length + 1) / 2) + dy, rows, palette));

for (const rows of STARS) centred(rows, star);
for (const rows of Object.values(CALLS)) centred(rows, call);
for (const { metal, flame, rays } of Object.values(LAMPS))
  frame((c, x) => {
    c.art(x, 1, LAMP, metal);
    c.art(x + 5, 6, flame, metal);
    if (rays) for (const [dx, dy] of [[1, 9], [0, 9], [14, 9], [15, 9], [1, 5], [0, 4], [14, 5], [15, 4], [1, 13], [0, 14], [14, 13], [15, 14]]) c.set(x + dx, dy, RAY);
  });
centred(HORN, horn);
centred(BAR, strip);
centred(BAR_WAKING, strip);
centred(BAR_OPEN, strip);
centred(VILLAGE, strip);
centred(FORK, strip);
centred(BRIDGE, strip);
centred(WASHOUT, strip);
centred(COACH, strip);

const marks = new Canvas(GRID * frames.length, GRID);
frames.forEach((paint, i) => paint(marks, i * GRID));
marks.save('data/art-out/marks.png', SCALE);

const RING = { grid: 20, steps: 24, outer: 8.4, inner: 5.4 };
const ring = new Canvas(RING.grid * (RING.steps + 1), RING.grid);
for (let y = 0; y < RING.grid; y++)
  for (let x = 0; x < RING.grid; x++) {
    const [dx, dy] = [x + 0.5 - RING.grid / 2, y + 0.5 - RING.grid / 2];
    const far = Math.hypot(dx, dy);
    if (far <= RING.outer + 1 && far >= RING.inner - 1) ring.set(x, y, K);
    if (far > RING.outer || far < RING.inner) continue;
    const share = (Math.atan2(dx, -dy) / (2 * Math.PI) + 1) % 1;
    // Lit from the top left, like everything else.
    const grey = far > RING.outer - 1 && dx + dy < 0 ? '#ffffff' : far < RING.inner + 1 && dx + dy < 0 ? '#c4c4c4' : dx + dy > 6 ? '#c4c4c4' : '#e6e6e6';
    for (let step = Math.floor(share * RING.steps) + 1; step <= RING.steps; step++) ring.set(step * RING.grid + x, y, grey);
  }
ring.save('data/art-out/hold_ring.png', SCALE);
