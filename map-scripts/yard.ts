import type { MapBuilder } from '@flagstone-engine/schema';
import { edgeTile, noise } from './edges.ts';
import { ARRIVAL, type Point } from './post_road.ts';
import { COUNTRYSIDE } from './tiles/countryside.ts';
import { VILLAGE } from './tiles/village.ts';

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

const country = (index: number): string => `countryside/${index}`;
const village = (index: number): string => `village/${index}`;

export function buildYard(b: MapBuilder): string {
  const map = b.newMap('yard', {
    width: WIDTH,
    height: HEIGHT,
    tilesets: ['night-mail:countryside', 'night-mail:village'],
    layers: [{ id: 'ground', pass: 'ground' }],
  });
  const { left, top, right, bottom } = YARD;

  const { innDoor, nightBoard, crewsBoard, noticeWall, brazier } = YARD_PLACES;
  const V = VILLAGE;
  const C = COUNTRYSIDE;

  // Woodland all round, cut through by the road out of the gate.
  const cleared = (x: number, y: number): boolean => x > right && Math.abs(y - GATE_ROW) <= 2;
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++) map.set(x, y, country(edgeTile(C.wood, (dx, dy) => cleared(x + dx, y + dy))));

  // The yard, and the top of its wall.
  for (let y = top; y <= bottom; y++) {
    map.set(left - 1, y, village(V.wallTopSouth)).set(right + 1, y, village(V.wallTopSouth));
    for (let x = left; x <= right; x++) map.set(x, y, village(V.cobbles[noise(x, y, 6) < 0.6 ? 0 : noise(x, y, 7) < 0.85 ? 1 : 2]));
  }
  for (const y of [top - 1, bottom + 1]) {
    map.rect(left, y, right - left + 1, 1, village(V.wallTopEast));
    map.set(left - 1, y, village(V.wallTop)).set(right + 1, y, village(V.wallTop));
  }
  map.rect(left, top, right - left + 1, 1, village(V.cobblesShade));

  /** A slate roof over these columns and rows, with chimneys on its ridge. */
  const roof = (from: number, to: number, ridge: number, eaves: number, chimneys: readonly number[]): void => {
    for (let y = ridge; y <= eaves; y++)
      for (let x = from; x <= to; x++) {
        const row = y === ridge ? 0 : y === eaves ? 2 : 1;
        map.set(x, y, village(V.slateRoof[row * 3 + (x === from ? 0 : x === to ? 2 : 1)] as number));
      }
    for (const x of chimneys) map.set(x, ridge, village(V.slateChimney));
  };

  // The inn: a slate roof, a row of bedroom windows, and the ground floor.
  roof(INN.left, INN.right, 3, FRONT - 3, [9, 19, 30]);
  for (let x = INN.left; x <= INN.right; x++) {
    const post = (x - INN.left) % 4;
    map.set(x, FRONT - 2, village(post === 1 ? V.inn[1] : post === 3 ? V.inn[2] : V.inn[0]));
    map.set(x, FRONT - 1, village(post === 0 ? V.inn[3] : V.inn[0]));
    map.set(x, FRONT, village(V.innGround));
  }
  for (const x of [8, 12, 16, 24, 28, 31]) map.set(x, FRONT - 2, village(V.innWindow));
  for (const x of [8, 10, 18, 22, 31]) map.set(x, FRONT, village(V.innGroundWindow));
  map.set(innDoor[0], FRONT - 2, village(V.innClock));
  map.set(innDoor[0], innDoor[1], village(V.innDoor));
  for (const [[x, y], looks] of [[nightBoard, V.nightBoard], [crewsBoard, V.crewsBoard], [noticeWall, V.notices]] as const)
    looks.forEach((look, i) => map.set(x + i, y, village(look)));

  // The stable, with the arch the coach comes out of.
  const stableLeft = INN.right + 1;
  roof(stableLeft, right + 1, 5, FRONT - 2, [40]);
  map.rect(stableLeft, FRONT - 1, right + 2 - stableLeft, 2, village(V.lodgeWall));
  V.arch.forEach((look, i) => map.set(STABLE_ARCH - 1 + i, FRONT, village(look)));

  // The coach's way: from the arch, round to the gate, and out of sight along the road.
  const isRoad = (x: number, y: number): boolean =>
    (Math.abs(x - STABLE_ARCH) <= 1 && y < GATE_ROW + 2) || (x >= STABLE_ARCH - 1 && Math.abs(y - GATE_ROW) <= 1);
  for (let y = top; y <= GATE_ROW + 1; y++)
    for (let x = STABLE_ARCH - 1; x < WIDTH; x++) {
      if (!isRoad(x, y)) continue;
      // The road's soft edge is grass, so on the cobbles it has none.
      const onVerge = x > right + 1;
      const straight = y === GATE_ROW && x > STABLE_ARCH + 1 ? C.roadEast : x === STABLE_ARCH && y < GATE_ROW - 1 ? C.roadSouth : undefined;
      map.set(x, y, country(straight ?? (onVerge ? edgeTile(C.road, (dx, dy) => !isRoad(x + dx, y + dy)) : C.road[0])));
    }
  for (const [y, side] of [[GATE_ROW - 2, 1], [GATE_ROW + 2, 4]] as const) {
    map.rect(right + 2, y, WIDTH - right - 2, 1, country(C.verge[side]));
    map.set(right + 1, y, village(V.gatePost));
  }

  map.set(brazier[0], brazier[1], village(V.brazier));
  V.trough.forEach((look, i) => map.set(32 + i, 13, village(look)));
  for (const [x, y] of [[7, 12], [8, 12], [7, 13], [34, 30], [40, 24]] as const) map.set(x, y, village(V.barrel));
  for (const [x, y] of [[40, 11], [41, 11], [41, 12], [8, 30], [9, 30], [8, 31], [24, 31]] as const) map.set(x, y, village(V.hay));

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
