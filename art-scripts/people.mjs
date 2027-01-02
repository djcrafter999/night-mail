/**
 * Draws everybody: the player (running, carrying a bag, fallen), the six
 * postmasters, the toll keeper, the people of the yard and the villagers, on a
 * 16 px grid saved at 2x for the game's 32 px tiles.
 *
 * Those who walk have 4 rows (south, west, east, north) of 3 frames (stand,
 * step, step). The others have one pose, and the toll keeper a yawn too. A
 * walker is put together from a hat, a face, a coat and legs, so a new one is
 * a hat, a coat and a palette. To rebuild:
 *   node art-scripts/people.mjs
 *   walk='idle=0;idle_south=0;idle_west=3;idle_east=6;idle_north=9;walk=1,0,2,0@75;walk_south=1,0,2,0@75;walk_west=4,3,5,3@75;walk_east=7,6,8,6@75;walk_north=10,9,11,9@75'
 *   for s in character character_carrying; do
 *     npx flagstone art sprite data/art-out/$s.png --name $s --frame 32x32 --force --anims "$walk"
 *   done
 *   for s in picket villager villager_bonnet; do
 *     npx flagstone art sprite data/art-out/$s.png --name $s --frame 32x32 --force --anims "${walk//@75/@150}"
 *   done
 *   for s in character_fallen landlady picket_leader postmaster_{mossford,nettlecombe,hobbs_end,crowle,thrush_hill,dunmere}; do
 *     npx flagstone art sprite data/art-out/$s.png --name $s --frame 32x32 --force --anims 'idle=0;walk=0'
 *   done
 *   npx flagstone art sprite data/art-out/toll_keeper.png --name toll_keeper --frame 32x32 --force --anims 'idle=0,0,0,0,0,0,0,1,1@600;walk=0'
 */
import { Canvas, frameSheet, mirror, scaleFor } from './lib/pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
const GRID = 16; // what we draw on
const SCALE = scaleFor(TILE, GRID);

// The letters mean the same in every palette: k outline, h hat and i its band, s skin and r its shade, e eyes,
// o hair, c coat, d shaded coat, w shirt or apron, x its shade, g brass, p breeches, b boots.
const BASE = { k: '#1d1719', s: '#f0bd94', r: '#cf8f6c', e: '#1d1719', w: '#f4efe0', x: '#cbc3ad', g: '#e8b64a', b: '#3a2a22' };

/** A felt hat with a wide brim. Rows 0 to 4 of a frame. */
const WIDE_HAT = {
  south: ['......kkkk......', '.....khhhhk.....', '.....kiiiik.....', '..kkkhhhhhhkkk..', '..khhhhhhhhhhk..'],
  west: ['......kkkk......', '.....khhhhk.....', '.....kiiiik.....', '..kkkhhhhhkkk...', '..khhhhhhhhhk...'],
};
/** The outriders' tall hat, narrow in the brim. */
const TALL_HAT = {
  south: ['....kkkkkkkk....', '....khhhhhhk....', '....khhhhhhk....', '....kiiiiiik....', '..kkhhhhhhhhkk..'],
  west: ['....kkkkkkkk....', '....khhhhhhk....', '....khhhhhhk....', '....kiiiiiik....', '..kkhhhhhhhkk...'],
};
const BONNET = {
  south: ['................', '.....kkkkkk.....', '....khhhhhhk....', '...khhhhhhhhk...', '...khoooooohk...'],
  west: ['................', '......kkkkk.....', '....kkhhhhhk....', '...khhhhhhhhk...', '...kohhhhhhhk...'],
  north: ['................', '.....kkkkkk.....', '....khhhhhhk....', '...khhhhhhhhk...', '...khhhhhhhhk...'],
};

/** Rows 5 to 7. */
const FACE = {
  south: ['...kksssssskk...', '....ksessesk....', '....kssrrssk....'],
  west: ['...kksssoookk...', '....ksessook....', '....kssssook....'],
  north: ['...kkooooookk...', '....kooooook....', '....kooooook....'],
};
/** The same inside a bonnet, which hides the hair and the neck. */
const BONNET_FACE = {
  south: ['...khsssssshk...', '...khsessehhk...', '....kisrrsik....'],
  west: ['...kssoohhhhk...', '....kseohhhk....', '....kssiikk.....'],
  north: ['...khhhhhhhhk...', '...kihhhhhhik...', '....kkiiiikk....'],
};

/** Rows 8 to 12: a coat with a shirt front and a belt. */
const COAT = {
  south: ['...kccwwwwcck...', '..kcccdwwdccck..', '..kckccggcckck..', '..kckiigwiikck..', '..kskccddccksk..'],
  west: ['....kwccccck....', '....kwcddccck...', '....kwcddccck...', '....kiiddiiik...', '....kccssccck...'],
  north: ['...kcccccccck...', '..kccccddcccck..', '..kckccddcckck..', '..kckiiiiiikck..', '..kskccddccksk..'],
};
/** The outriders' greatcoat: capes on the shoulders and a white band on the arm, for the strike. */
const GREATCOAT = {
  south: ['..kkddddddddkk..', '..kcdddggdddck..', '..kwkccggcckck..', '..kwkccccccksk..', '..kskccggcckkk..'],
  west: ['....kddddddk....', '...kdddddddck...', '....kccwwcck....', '....kcccccck....', '....kccsscck....'],
  north: ['..kkddddddddkk..', '..kcddddddddck..', '..kckccccckwkk..', '..kckccddcckck..', '..kskccddccksk..'],
};
const SHAWL = {
  south: ['...kcccccccck...', '..kccccggcccck..', '..kcdccccccdck..', '..kkddccccddkk..', '...kswwwwwwsk...'],
  west: ['....kcccccck....', '....kccccccck...', '...kcccccccdk...', '....ksddcddkk...', '....kwwwwppk....'],
  north: ['...kcccccccck...', '..kcccccccccck..', '..kdccccccccdk..', '..kkddccccddkk..', '...kkppddppkk...'],
};

/** Rows 13 to 15, for stand, step and step. */
const LEGS = {
  end: [
    ['....kppkkppk....', '....kbbkkbbk....', '....kkk..kkk....'],
    ['....kppkkbbk....', '....kbbk.kkk....', '....kkk.........'],
    ['....kbbkkppk....', '....kkk.kbbk....', '.........kkk....'],
  ],
  side: [
    ['.....kppppk.....', '.....kbbbbk.....', '.....kkkkkk.....'],
    ['....kppkkppk....', '...kbbk..kbbk...', '...kkk....kkk...'],
    ['.....kppppk.....', '....kbbkkbbk....', '....kkk..kkk....'],
  ],
};
const SKIRT = {
  end: [
    ['...kppwwwwppk...', '..kpppwwwwpppk..', '..kkkkkkkkkkkk..'],
    ['...kppwwwwppk...', '..kpppwwwwpppk..', '..kkkbbkkkkkkk..'],
    ['...kppwwwwppk...', '..kpppwwwwpppk..', '..kkkkkkkbbkkk..'],
  ],
  side: [
    ['....kwwppppk....', '...kwwpppppk....', '...kkkkkkkkk....'],
    ['....kwwppppk....', '...kwwpppppppk..', '...kbbkkkkkkkk..'],
    ['....kwwppppk....', '...kwwppppppk...', '...kkkkkkbbkk...'],
  ],
};

/** A walker's sheet: south, west, east and north, three frames each. */
function walker(palette, { hat, face = FACE, coat, legs = LEGS }) {
  const facing = (way, under) => under.map((l) => [...(hat[way] ?? hat.south), ...face[way], ...coat[way], ...l]);
  const west = facing('west', legs.side);
  return frameSheet([facing('south', legs.end), west, west.map(mirror), facing('north', legs.end)], { ...BASE, ...palette }, { size: GRID });
}
const save = (canvas, name) => canvas.save(`data/art-out/${name}.png`, SCALE);

// The player: the tavern's buff hat and the Mail's scarlet coat, which nobody else on the road wears.
const RUNNER = { h: '#d8b070', i: '#8a2430', o: '#6b3d22', c: '#d63a35', d: '#9c2430', p: '#e6d8b4' };
save(walker(RUNNER, { hat: WIDE_HAT, coat: COAT }), 'character');

// The mailbag over the shoulder: a canvas sack with the neck in the runner's fist.
const SACK = { k: '#1d1719', w: '#e2d3ab', x: '#b7a577', s: '#f0bd94', c: '#d63a35' };
const SACK_SIDE = ['..kk....', '.kwwkk..', 'kwwwwwk.', 'kwwwwwwk', 'kwwwwwxk', 'kwwwwxxk', '.kxxxxk.', '..kkkk..'];
const SACK_BACK = ['...kkkk...', '..kwwwwk..', '.kwwwwwwk.', 'kwwwwwwwxk', 'kwwwwwwwxk', 'kwwwwwwxxk', '.kxxxxxxk.', '..kkkkkk..'];
const carrying = walker(RUNNER, { hat: WIDE_HAT, coat: COAT });
for (let frame = 0; frame < 3; frame++) {
  const x = frame * GRID;
  carrying.art(x + 9, 5, SACK_SIDE.map((r) => r.slice(0, 7)), SACK);
  carrying.art(x + 9, 10, ['ks', 'kc'], SACK);
  carrying.art(x + 8, GRID + 5, SACK_SIDE, SACK);
  carrying.art(x, GRID * 2 + 5, mirror(SACK_SIDE), SACK);
  carrying.art(x + 3, GRID * 3 + 5, SACK_BACK, SACK);
}
save(carrying, 'character_carrying');

// Flat on their back with the hat off. The dropped bag lies low and to the right, so they lie high and to the left.
const FALLEN = [
  '................',
  '................',
  '................',
  '...........kkkk.',
  '..........khhhhk',
  '........kkkiiikk',
  '..kkkk..khhhhhhk',
  '.kooookkkkkkkkk.',
  '.kosessrccccckkk',
  '.koossswwcccppbk',
  '.kosessrwccckkkk',
  '.kooookccccgppbk',
  '..kkkkkscckkkkk.',
  '.....kkkkk......',
];
save(frameSheet([[FALLEN]], { ...BASE, ...RUNNER }, { size: GRID }), 'character_fallen');

// The yard.
save(walker({ h: '#39404f', i: '#8f98a8', o: '#4a3020', c: '#8a6a45', d: '#64492e', p: '#54504a' }, { hat: TALL_HAT, coat: GREATCOAT }), 'picket');

// The villages: a countryman in a green hat and a woman in a bonnet.
save(walker({ h: '#5f7a45', i: '#3f5530', o: '#8a6238', c: '#a9b7a0', d: '#7d8d76', p: '#6e5a44', g: '#7d8d76' }, { hat: WIDE_HAT, coat: COAT }), 'villager');
save(
  walker({ h: '#f4efe0', i: '#d0607c', o: '#8a4a28', c: '#5c86ad', d: '#3f6184', p: '#8c5a78' }, { hat: BONNET, face: BONNET_FACE, coat: SHAWL, legs: SKIRT }),
  'villager_bonnet',
);

/** People who stand where they are, one frame for each pose. */
const standing = (name, palette, ...poses) => save(frameSheet([poses], { ...BASE, ...palette }, { size: GRID }), name);

// Mrs Stott: a mob cap, a wide apron and her fists on her hips.
standing('landlady', { h: '#f4efe0', i: '#c0392f', o: '#a8582c', c: '#3f7a63', d: '#2b5746' }, [
  '.....kkkkkk.....',
  '....khhhhhhk....',
  '...khhhhhhhhk...',
  '...kiiiiiiiik...',
  '...kookssokok...',
  '...kosssssook...',
  '....ksessesk....',
  '....krsrrsrk....',
  '...kccksskcck...',
  '..kcccwwwwccck..',
  '.kcckcwwwwckcck.',
  '.kcckwwwwwwkcck.',
  '..kksswwwwsskk..',
  '...kcwwwwwwck...',
  '..kccwwwwwwcck..',
  '..kkkxxxxxxkkk..',
]);

// Ned Farthing: the outriders' hat with a cock's feather, a ginger moustache and his arms folded.
standing('picket_leader', { h: '#39404f', i: '#e8b64a', o: '#c8682c', c: '#8a6a45', d: '#64492e', p: '#54504a', f: '#d63a35' }, [
  '....kkkkkkkkkf..',
  '....khhhhhhkff..',
  '....khhhhhhkf...',
  '....kiiiiiikf...',
  '..kkhhhhhhhhkk..',
  '...kksssssskk...',
  '....ksessesk....',
  '...kooorroook...',
  '..kkddsrrsddkk..',
  '..kcddffffddck..',
  '..kcccccccccck..',
  '..kwksssccccwk..',
  '..kkcccccssskk..',
  '....kccggcck....',
  '....kbbkkbbk....',
  '....kkk..kkk....',
]);

// Miss Agnew, Mossford: a tight bun, spectacles, a high collar and a receipt.
standing('postmaster_mossford', { o: '#7d5a48', c: '#7a5a9c', d: '#573f73', q: '#bfe3ee' }, [
  '......kkkk......',
  '.....koooook....',
  '......kkkk......',
  '....kkooookk....',
  '...kooooooook...',
  '...kosssssook...',
  '....gqeggeqg....',
  '....kggssggk....',
  '....kksrrskk....',
  '....kwwwwwwk....',
  '...kccwggwcck...',
  '..kcckcccckcck..',
  '..kckwwwwcdkck..',
  '..kkswxxwsckkk..',
  '...kcwwwwcdck...',
  '...kkkkkkkkkk...',
]);

// Old Josiah Crabb, Nettlecombe: asleep on his feet, chin on his beard.
standing('postmaster_nettlecombe', { o: '#e6e2d8', c: '#7c6a4a', d: '#5a4c34', y: '#b9b3a4' }, [
  '................',
  '................',
  '................',
  '.....kkkkkk.....',
  '....kssssssk....',
  '...kossssssok...',
  '..koossssssook..',
  '..kookksskkook..',
  '..koossrrssook..',
  '..kkoooyyoookk..',
  '..kckooooookck..',
  '.kcckoyooyokcck.',
  '.kcckkooookkcck.',
  '.kcsscccccccssk.',
  '..kkcdccccdckk..',
  '...kkkkkkkkkk...',
]);

// The Widow Yeo, Hobb's End: black from bonnet to hem, and one white collar.
standing('postmaster_hobbs_end', { h: '#4a4459', o: '#a89a90', c: '#4a4459', d: '#332e40', s: '#ecc6a6', q: '#7a7290' }, [
  '................',
  '.....kkkkkk.....',
  '....khhhhhhk....',
  '...khhqqqqhhk...',
  '..khhqooooqhhk..',
  '..khqossssoqhk..',
  '..khqsessesqhk..',
  '..khqssrrssqhk..',
  '..khhqqssqqhhk..',
  '..khcccwwccchk..',
  '..kcckcwwckcck..',
  '..kcckcccckcck..',
  '...kkcssssckk...',
  '...kcccssccck...',
  '..kcdccccccdck..',
  '..kkkkkkkkkkkk..',
]);

// Mr Wren, Crowle: the curate's shovel hat and preaching bands.
standing('postmaster_crowle', { h: '#3b414e', i: '#5a6274', o: '#b98a4a', c: '#525a6c', d: '#3b414e' }, [
  '................',
  '.....kkkkkk.....',
  '....khhhhhhk....',
  'kkkkkiiiiiikkkkk',
  'khhhhhhhhhhhhhhk',
  '.kkkksssssskkkk.',
  '...kosesseok....',
  '....kssrrssk....',
  '....kksssskk....',
  '...kccwwwwcck...',
  '..kcckwwwwkcck..',
  '..kckcwccwckck..',
  '..kckcssssckck..',
  '..kkccdssdcckk..',
  '...kccccccccck..',
  '...kkkkkkkkkk...',
]);

// Dot and Dash Pargeter, Thrush Hill: twins at one counter, one in blue and one in rose.
const TWIN = [
  '..kkkk..',
  '.kooook.',
  'kooiiook',
  'kosssssk',
  'ksessesk',
  'kssrrssk',
  '.kksskk.',
  'kccwwcck',
  'kcwccwck',
  'kckcckck',
  'ksccccsk',
  '.kcccck.',
  'kcccccck',
  'kkkkkkkk',
];
const twins = new Canvas(GRID, GRID);
twins.art(0, 2, TWIN, { ...BASE, o: '#d99a3c', i: '#4f8fc0', c: '#4f8fc0' });
twins.art(8, 2, mirror(TWIN), { ...BASE, o: '#d99a3c', i: '#d0607c', c: '#d0607c' });
save(twins, 'postmaster_thrush_hill');

// Captain Loveday, Dunmere: a cocked hat, white whiskers and what is left of his gold braid.
standing('postmaster_dunmere', { h: '#27406e', i: '#e8b64a', o: '#f4efe0', c: '#3a66a8', d: '#27406e', q: '#d63a35' }, [
  '......kkkk......',
  '....kkhhhhkk....',
  '..kkhhhqqhhhkk..',
  '.khhhhhqqhhhhhk.',
  '.kiiiiiiiiiiiik.',
  '..kkksssssskkk..',
  '...kosesseok....',
  '...koosrrsook...',
  '...kooooooook...',
  '..kggkooookggk..',
  '..kcccdoodccck..',
  '..kckcgddgckck..',
  '..kckccddcckck..',
  '..kskcgddgcksk..',
  '...kkccddcckk...',
  '....kkkkkkkk....',
]);

// Mr Slow, at all five toll bars: nightcap, nightshirt and a candle, and every few seconds a yawn.
const slow = (...middle) => [
  '................',
  '......kkkk......',
  '....kkhhhhk.....',
  '...khhhhhhhk....',
  '..khhkhhhhhhk...',
  '.kwwkkiiiiiik...',
  '.kwwkssssssk....',
  ...middle,
  '...kwwwwwwwwk...',
  '...kwxwwwwxwk...',
  '...kkkkkkkkkk...',
];
standing(
  'toll_keeper',
  { h: '#6f8fc2', i: '#c9d6ea', y: '#ffe08a', m: '#7a2a2c' },
  slow('..kkkkskkskk....', '....kssrrssk....', '.....kkkkkk.....', '...kwwwwwwwk.y..', '..kwwxwwxwwwkwk.', '..kwkwwwwkwwswk.'),
  slow('..kkkkskkskk....', '....ksmmmssk....', '....ksmmmssk....', '...kwwkssssk.y..', '..kwwxwksskwkwk.', '..kwkwwwwkwwswk.'),
);
