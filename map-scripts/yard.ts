import type { MapBuilder } from '@flagstone-engine/schema';
import { ARRIVAL, type Point } from './post_road.ts';

/**
 * Builds the yard of The Stopped Clock at Hartle Cross, `night-mail:yard`,
 * where every character starts. `world.ts` runs it. The inn stands along the
 * north side with the boards on its front, and the yard gate is in the east
 * wall, because the road leaves Hartle Cross eastwards.
 */

/** Dusk: far lighter than the road's night, so that faces and boards read. */
export const DUSK = '#a79cbc';

const WIDTH = 48;
const HEIGHT = 40;

/** The open ground inside the yard's walls. */
const YARD = { left: 6, top: 11, right: 41, bottom: 32 };
/** The bottom row of the inn's and the stable's fronts, just above the open ground. */
const FRONT = YARD.top - 1;
const INN = { left: 6, right: 32 };
/** The middle of the carriageway out of the stable, which is three tiles wide like the road. */
const STABLE_ARCH = 37;
/** The row of the coach's way through the yard gate. */
const GATE_ROW = 19;

/** Where a new character stands: in sight of the inn door, the boards, the brazier and the gate. */
export const YARD_START: Point = [28, 16];
/** The three tiles of the yard gate. Each is a portal to the road. */
export const YARD_GATE: readonly Point[] = [-1, 0, 1].map((dy) => [YARD.right + 1, GATE_ROW + dy]);

/**
 * What there is to use or stand by. The boards and the notice wall hang on
 * the inn's front and are used from the row below them, y 11.
 */
export const YARD_PLACES = {
  innDoor: [20, FRONT],
  nightBoard: [24, FRONT],
  crewsBoard: [28, FRONT],
  noticeWall: [13, FRONT],
  brazier: [18, 21],
} as const satisfies Record<string, Point>;

/**
 * Who stands where. The pickets wander 1 tile, which leaves the inn door, the
 * boards and the south side of the brazier clear.
 */
export const YARD_PEOPLE = {
  landlady: [[21, FRONT + 1]],
  picket_leader: [[17, 20]],
  picket: [[15, 22], [18, 18], [21, 20], [20, 24]],
} as const satisfies Record<string, readonly Point[]>;

const T = {
  grass: 'placeholder/0',
  tree: 'placeholder/6',
  road: 'countryside/0',
  verge: 'countryside/1',
  cobbles: 'yard/0',
  front: 'yard/1',
  window: 'yard/2',
  door: 'yard/3',
  clock: 'yard/4',
  roof: 'yard/5',
  stone: 'yard/6',
  archLeft: 'yard/7',
  archInside: 'yard/8',
  archRight: 'yard/9',
  brazier: 'yard/10',
  nightBoardLeft: 'yard/11',
  nightBoardRight: 'yard/12',
  crewsBoardLeft: 'yard/13',
  crewsBoardRight: 'yard/14',
  notices: 'yard/15',
  gatePost: 'yard/16',
  barrel: 'yard/17',
  hay: 'yard/18',
  trough: 'yard/19',
} as const;

export function buildYard(b: MapBuilder): string {
  const map = b.newMap('yard', {
    width: WIDTH,
    height: HEIGHT,
    tilesets: ['night-mail:placeholder', 'night-mail:countryside', 'night-mail:yard'],
    layers: [{ id: 'ground', pass: 'ground' }],
  });
  const { left, top, right, bottom } = YARD;

  // Woodland all round, then the yard and its wall.
  map.fill(T.tree);
  map.rect(left - 1, top - 1, right - left + 3, bottom - top + 3, T.stone);
  map.rect(left, top, right - left + 1, bottom - top + 1, T.cobbles);

  // The inn: a slate roof, a row of bedroom windows, and the ground floor.
  const innWidth = INN.right - INN.left + 1;
  map.rect(INN.left, 3, innWidth, FRONT - 5, T.roof);
  map.rect(INN.left, FRONT - 2, innWidth, 3, T.front);
  for (const x of [8, 12, 16, 24, 28, 31]) map.set(x, FRONT - 2, T.window);
  for (const x of [8, 10, 18, 22, 31]) map.set(x, FRONT, T.window);
  const { innDoor, nightBoard, crewsBoard, noticeWall, brazier } = YARD_PLACES;
  map.set(innDoor[0], FRONT - 2, T.clock);
  map.set(innDoor[0], innDoor[1], T.door);
  map.set(nightBoard[0], nightBoard[1], T.nightBoardLeft).set(nightBoard[0] + 1, nightBoard[1], T.nightBoardRight);
  map.set(crewsBoard[0], crewsBoard[1], T.crewsBoardLeft).set(crewsBoard[0] + 1, crewsBoard[1], T.crewsBoardRight);
  map.rect(noticeWall[0], noticeWall[1], 3, 1, T.notices);

  // The stable, with the arch the coach comes out of.
  const stableLeft = INN.right + 1;
  map.rect(stableLeft, 5, right + 2 - stableLeft, FRONT - 6, T.roof);
  map.rect(stableLeft, FRONT - 1, right + 2 - stableLeft, 2, T.stone);
  map.set(STABLE_ARCH - 1, FRONT, T.archLeft).set(STABLE_ARCH, FRONT, T.archInside).set(STABLE_ARCH + 1, FRONT, T.archRight);

  // The coach's way: from the arch, round to the gate, and out of sight along the road.
  map.rect(STABLE_ARCH - 1, top, 3, GATE_ROW + 2 - top, T.road);
  map.rect(STABLE_ARCH - 1, GATE_ROW - 1, WIDTH - STABLE_ARCH + 1, 3, T.road);
  for (const y of [GATE_ROW - 2, GATE_ROW + 2]) {
    map.rect(right + 2, y, WIDTH - right - 2, 1, T.verge);
    map.set(right + 1, y, T.gatePost);
  }

  map.set(brazier[0], brazier[1], T.brazier);
  map.rect(32, 13, 2, 1, T.trough);
  for (const [x, y] of [[7, 12], [8, 12], [7, 13], [34, 30], [40, 24]] as const) map.set(x, y, T.barrel);
  for (const [x, y] of [[40, 11], [41, 11], [41, 12], [8, 30], [9, 30], [8, 31], [24, 31]] as const) map.set(x, y, T.hay);

  map.props({ properties: { lighting: { ambient: DUSK }, music: 'night-mail:yard_music' } });
  map.place({ id: 'start', type: 'spawn_point', x: YARD_START[0], y: YARD_START[1] });
  YARD_GATE.forEach(([x, y], i) =>
    map.place({
      id: `yard_gate_${i + 1}`,
      type: 'portal',
      x,
      y,
      props: { to: { map: 'night-mail:post_road', x: ARRIVAL[0], y: ARRIVAL[1] } },
    }),
  );
  map.place({ id: 'night_board', type: 'night_board', x: nightBoard[0], y: nightBoard[1] });
  map.place({ id: 'crews_board', type: 'crews_board', x: crewsBoard[0], y: crewsBoard[1] });
  map.place({ id: 'notice_wall', type: 'notice_wall', x: noticeWall[0], y: noticeWall[1] });
  for (const [npc, homes] of Object.entries(YARD_PEOPLE))
    homes.forEach(([x, y], i) =>
      map.place({
        id: homes.length === 1 ? npc : `${npc}_${i + 1}`,
        type: 'npc_spawner',
        x,
        y,
        props: { npc: `night-mail:${npc}` },
      }),
    );
  return 'Built the yard of The Stopped Clock.';
}
