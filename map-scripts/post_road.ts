import type { MapBuilder } from '@flagstone-engine/schema';
import { edgeTile, noise } from './edges.ts';
import { COUNTRYSIDE } from './tiles/countryside.ts';
import { VILLAGE } from './tiles/village.ts';

/**
 * Builds the Saltwick Road, `night-mail:post_road`, from a table of road
 * segments: road tiles 0 to 2,400, Hartle Cross to Saltwick Quay.
 * `world.ts` runs it. The places are listed in docs/content.md, "Places on
 * the road".
 *
 * The coach's path is stored in the map's properties as `road.path`, one
 * [x, y] per road tile, so `road.path[150]` is road tile 150. It takes the
 * High Road and the Old Road; `BRANCHES` has the other way at each fork, which
 * the map's properties hold as `forks`, beside its `bridges`. The route strip
 * reads both.
 */

export type Point = readonly [x: number, y: number];
type Heading = 'north' | 'east' | 'south' | 'west';
type Segment = readonly [Heading, number];

const STEP: Record<Heading, Point> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };

/** The night: a deep blue. The pale road just shows with no light on it; the fields, five tiles from a light, do not. */
export const NIGHT = '#1e2a52';

const WIDTH = 640;
const HEIGHT = 192;

/** Road tile 0, the yard gate at Hartle Cross. */
const START: Point = [4, 24];
/** Where the crew arrives from the yard: on the verge beside road tile 0. */
export const ARRIVAL: Point = [START[0], START[1] + 2];

/** The road tile each segment ends on is in the comment. */
const SEGMENTS: readonly Segment[] = [
  ['east', 60],
  ['south', 8],
  ['east', 48], // 116
  ['south', 46], // 162, Hartle Bar at 150
  ['west', 52],
  ['south', 6],
  ['west', 32],
  ['south', 38], // 290
  ['east', 80], // 370, Mossford 300 to 360
  ['south', 30],
  ['west', 50], // 450, Mossford Common at 440
  ['south', 22],
  ['east', 102], // 574, Mossford Water at 560
  ['north', 124], // 698, Nettle Bar at 650
  ['east', 126], // 824, Nettlecombe 700 to 760
  ['south', 36], // 860, Hobb's Fork
  // The High Road, 180 tiles.
  ['west', 56],
  ['south', 44],
  ['west', 38],
  ['south', 28],
  ['east', 14], // 1,040, the roads rejoin
  ['south', 18],
  ['east', 108], // 1,166, Hobb's End 1,100 to 1,160
  ['north', 158], // 1,324, Half-Way Bar at 1,200
  ['east', 46], // 1,370, Lamb Lane at 1,350
  ['south', 70], // 1,440, the hill path leaves the road
  // The Crowle loop, 160 tiles round the hill.
  ['west', 20],
  ['south', 36],
  ['east', 79], // 1,575, Crowle 1,500 to 1,560
  ['north', 25], // 1,600, the hill path comes back
  ['north', 30],
  ['east', 30],
  ['north', 50], // 1,710, Crowle Bar at 1,700
  ['east', 34],
  ['south', 44], // 1,788, Crowle Down at 1,760
  ['east', 84], // 1,872, Thrush Hill 1,800 to 1,860
  ['south', 40],
  ['west', 38], // 1,950, Gallows Corner
  // The Old Road, 150 tiles.
  ['west', 81],
  ['south', 47],
  ['east', 22], // 2,100, the roads rejoin
  ['south', 26],
  ['east', 149], // 2,275, Dun Bridge at 2,150, Dunmere 2,200 to 2,260
  ['north', 114], // 2,389, Quay Bar at 2,320
  ['east', 11], // 2,400, Saltwick Quay
];

/** Every tile of the coach's path, in order. */
function walk(start: Point, segments: readonly Segment[]): Point[] {
  const path: Point[] = [start];
  let [x, y] = start;
  for (const [heading, length] of segments)
    for (let i = 0; i < length; i++) {
      x += STEP[heading][0];
      y += STEP[heading][1];
      path.push([x, y]);
    }
  return path;
}

export const PATH: readonly Point[] = walk(START, SEGMENTS);

const roadTile = (n: number): Point => {
  const p = PATH[n];
  if (p === undefined) throw new Error(`The road has no tile ${n}.`);
  return p;
};

/** The other way at each fork, which the coach takes when the night card or the swing bar sends it there. */
export const BRANCHES = {
  /** From Hobb's Fork. */
  low_road: {
    fork: "Hobb's Fork",
    from: 860,
    path: walk(roadTile(860), [
      ['south', 58],
      ['west', 26],
      ['north', 14],
      ['west', 10],
      ['south', 28],
      ['west', 44],
    ]),
  },
  /** From Gallows Corner. */
  new_cut: {
    fork: 'Gallows Corner',
    from: 1950,
    path: walk(roadTile(1950), [
      ['south', 20],
      ['east', 22],
      ['south', 27],
      ['west', 81],
    ]),
  },
} as const satisfies Record<string, { fork: string; from: number; path: readonly Point[] }>;

/** The forks, with the road tile on either way where a washout begins. The first way is the one the coach's path takes. */
const FORKS = {
  hobbs: { ways: ['high_road', 'low_road'], washoutTile: 1000 },
  gallows: { ways: ['old_road', 'new_cut'], washoutTile: 2050 },
} as const;

/** The post of a fork's swing bar: in the corner between the two ways, two tiles along each. */
export function barPost(fork: keyof typeof FORKS): Point {
  const { from, path } = BRANCHES[FORKS[fork].ways[1]];
  const [[x, y], [ax, ay], [bx, by]] = [roadTile(from), roadTile(from + 2), path[2] as Point];
  return [ax + bx - x, ay + by - y];
}

/** The scratched milestone at Hobb's Fork: on the grass across from the High Road, so that a runner coming down the road meets it. */
export const MILESTONE: Point = [roadTile(860)[0] + 3, roadTile(860)[1]];

/** Every stretch of road, with the road tile its first tile is. */
const ROADS: readonly { readonly from: number; readonly path: readonly Point[] }[] = [
  { from: 0, path: PATH },
  ...Object.values(BRANCHES),
];

interface Village {
  readonly name: string;
  /** The road tiles its limits run between. */
  readonly limits: readonly [number, number];
  /** The road tile its office is straight across from. */
  readonly at: number;
  /** Which side of the road the office is on: -1 north, 1 south. */
  readonly side: -1 | 1;
  /** Tiles from the coach's path to the office doorstep. */
  readonly away: number;
}

const VILLAGES = {
  mossford: { name: 'Mossford', limits: [300, 360], at: 330, side: -1, away: 14 },
  nettlecombe: { name: 'Nettlecombe', limits: [700, 760], at: 730, side: 1, away: 22 },
  hobbs_end: { name: "Hobb's End", limits: [1100, 1160], at: 1130, side: -1, away: 10 },
  crowle: { name: 'Crowle', limits: [1500, 1560], at: 1530, side: -1, away: 26 },
  thrush_hill: { name: 'Thrush Hill', limits: [1800, 1860], at: 1830, side: 1, away: 18 },
  dunmere: { name: 'Dunmere', limits: [2200, 2260], at: 2230, side: -1, away: 30 },
} as const satisfies Record<string, Village>;

/**
 * Where things stand in a village's office. The door is the doorstep. The
 * counter is used from the tile between it and the door, and the
 * postmaster stands behind it.
 */
export function office(village: keyof typeof VILLAGES): { door: Point; counter: Point; postmaster: Point } {
  const { at, side, away } = VILLAGES[village];
  const [x, y] = roadTile(at);
  const door = y + side * away;
  return { door: [x, door], counter: [x, door + side * 2], postmaster: [x, door + side * 3] };
}

/**
 * The signs at the two ends of a village's limits, and the road tile each is
 * across from. They stand just off the verge, on the office's side.
 */
export function signs(village: keyof typeof VILLAGES): { roadTile: number; at: Point }[] {
  const { limits, side } = VILLAGES[village];
  return limits.map((n) => {
    const [x, y] = roadTile(n);
    return { roadTile: n, at: [x, y + side * 3] };
  });
}

/** The mail post is this many tiles east of the road tile the office is across from, clear of the widest street. */
const POST_EAST = 2;
/** A village's roadside mail post: just off the verge, on the office's side, beside the end of its lane. */
export function mailPost(village: keyof typeof VILLAGES): Point {
  const { at, side } = VILLAGES[village];
  const [x, y] = roadTile(at);
  return [x + POST_EAST, y + side * 3];
}

/**
 * Where the villagers of each village live, as tiles east and south of the
 * road tile the office is across from. They wander 3 tiles from here, so a
 * home is 5 or more from the coach's path (they come to the verge, never onto
 * the road) and more than 3 from a lane, a street or an office door, where one
 * standing still would shut a runner out.
 */
const VILLAGER_HOMES: Record<keyof typeof VILLAGES, readonly Point[]> = {
  mossford: [[-14, -6], [13, -6], [-17, 5], [12, 5]],
  nettlecombe: [[-4, -6], [12, -6], [22, 9]],
  hobbs_end: [[-15, -6], [6, -6], [0, 6]],
  crowle: [[-14, -6], [14, -6], [-17, 6], [11, 6]],
  thrush_hill: [[-4, -6], [-7, 10], [7, 12]],
  dunmere: [[-4, 6], [12, 6]],
};

/** The homes of a village's villagers, on the map. */
export function villagers(village: keyof typeof VILLAGES): Point[] {
  const [x, y] = roadTile(VILLAGES[village].at);
  return VILLAGER_HOMES[village].map(([dx, dy]) => [x + dx, y + dy]);
}

/** Biscuit's kennel, in the garden west of the lane to Hobb's End post office. He lies on the tile south of it. */
export const KENNEL: Point = [roadTile(VILLAGES.hobbs_end.at)[0] - 2, roadTile(VILLAGES.hobbs_end.at)[1] - 7];

/** Crumb's kennel, at the shore end of the planks to Dunmere's office, in the marsh beside them: out of his sight of the mail post. */
export const CRUMBS_KENNEL_AT: Point = [office('dunmere').door[0] - 2, office('dunmere').door[1] + 11];

/** The toll bars, by the road tile their gate lies across. */
const TOLL_BARS = {
  hartle_bar: { name: 'Hartle Bar', at: 150 },
  nettle_bar: { name: 'Nettle Bar', at: 650 },
  half_way_bar: { name: 'Half-Way Bar', at: 1200 },
  crowle_bar: { name: 'Crowle Bar', at: 1700 },
  quay_bar: { name: 'Quay Bar', at: 2320 },
} as const satisfies Record<string, { name: string; at: number }>;

/**
 * Where things are at a toll bar. The lodge, 3 by 3, stands on the east verge
 * of a road that runs north or south. The keeper stands behind his window;
 * the bell hangs on the front wall beside it and is rung from the verge.
 */
export function tollBar(bar: keyof typeof TOLL_BARS): { gate: Point; window: Point; keeper: Point; bell: Point } {
  const [x, y] = roadTile(TOLL_BARS[bar].at);
  return { gate: [x, y], window: [x + 3, y], keeper: [x + 4, y], bell: [x + 3, y + 1] };
}

/** Branch sites 1 to 8, by road tile. */
export const BRANCH_SITES = [480, 620, 1070, 1260, 1400, 1650, 1900, 2290];

/** How far a sheep wanders from home (`content/npcs/sheep.json`). */
const SHEEP_WANDER = 6;
/**
 * The sheep crossings, by road tile and the side of the road the sheep live
 * on. Their homes are 4 tiles off the road, 5 from the coach's path, so
 * their wandering takes them onto it.
 */
const CROSSINGS = {
  common: { name: 'Mossford Common', at: 440, side: 'north' },
  lamb_lane: { name: 'Lamb Lane', at: 1350, side: 'north' },
  down: { name: 'Crowle Down', at: 1760, side: 'west' },
} as const satisfies Record<string, { name: string; at: number; side: Heading }>;
const SHEEP_HOME = 5;

/** The middle of a crossing's homes. */
export function sheepHome(crossing: keyof typeof CROSSINGS): Point {
  const { at, side } = CROSSINGS[crossing];
  const [x, y] = roadTile(at);
  return [x + STEP[side][0] * SHEEP_HOME, y + STEP[side][1] * SHEEP_HOME];
}

/** Every bridge is this long, on a road that runs east or west, and the water under it as wide. */
const BRIDGE_LENGTH = 6;
const eastwardFrom = (path: readonly Point[], n: number): Point => {
  const ends = [path[n], path[n + BRIDGE_LENGTH - 1]] as [Point, Point];
  return ends[0][0] < ends[1][0] ? ends[0] : ends[1];
};
/** The road tile each bridge starts at. `otherWay`: it is on the way at a fork that the coach's path does not take. */
const BRIDGE_TILES = {
  mossford: { name: 'Mossford Water', roadTile: 560, otherWay: false },
  low_road: { name: 'Low Road Bridge', roadTile: 960, otherWay: true },
  dun: { name: 'Dun Bridge', roadTile: 2150, otherWay: false },
} as const;
/** The west end of each bridge. */
const BRIDGES = {
  mossford: eastwardFrom(PATH, BRIDGE_TILES.mossford.roadTile),
  low_road: eastwardFrom(BRANCHES.low_road.path, BRIDGE_TILES.low_road.roadTile - BRANCHES.low_road.from),
  dun: eastwardFrom(PATH, BRIDGE_TILES.dun.roadTile),
};
/** Where a bridge's lamps stand: in the verge, north of the road just before it and south of the road just after. */
export function bridgeLamps(bridge: keyof typeof BRIDGE_TILES): { first: Point; lamps: [Point, Point] } {
  const { roadTile: n, otherWay } = BRIDGE_TILES[bridge];
  const { path, from }: { path: readonly Point[]; from: number } = otherWay ? BRANCHES.low_road : { path: PATH, from: 0 };
  const [before, first, after] = [n - 1, n, n + BRIDGE_LENGTH].map((tile) => path[tile - from]) as [Point, Point, Point];
  return {
    first,
    lamps: [
      [before[0], before[1] - 2],
      [after[0], after[1] + 2],
    ],
  };
}
/** The ford lies against Mossford bridge's north side, this many tiles up the river. */
const FORD_LENGTH = 12;

/**
 * The footpath over Crowle hill, 70 tiles from road tile 1,440 past the office
 * door to road tile 1,600. It is the one way to cut off a loop of the road.
 */
export const HILL_PATH: readonly Point[] = walk(roadTile(1440), [
  ['south', 11],
  ['east', 59],
]);

/** `night-mail:light_office`, at each office door: the one pale blue light on the road, so a runner in a field can aim for it. */
export const OFFICE_LIGHT = { radius: 4, color: '#8fb4ff', intensity: 1 } as const;
/** `night-mail:light_quay`, the packet boat's lamp. */
export const QUAY_LIGHT = { radius: 7, color: '#5cff8c', intensity: 1 } as const;
/** Where the packet boat's lamp hangs: over the water, just off the end of the road. */
export const QUAY_LAMP: Point = [roadTile(2400)[0] + 6, roadTile(2400)[1]];

/** The village tileset's tiles. */
const V = VILLAGE;

/** Fields reach this far from the road. Past that is woodland. */
const FIELD_DEPTH = 24;
/**
 * A hedge grows midway between two stretches of road that are more than
 * this many road tiles apart, so a runner can cut a corner but cannot skip
 * a loop of the road.
 */
const SHORTCUT = 40;

/** What a cell is. How it looks (`tileAt`) also depends on what is round it. */
type Tile =
  | 'grass' | 'lane' | 'street' | 'floor' | 'wall' | 'water' | 'tree' | 'door' | 'roof' | 'road' | 'verge' | 'plough'
  | 'ford' | 'hedge' | 'bridge' | 'counter' | 'bell' | 'marsh' | 'planks' | 'window' | 'milestone';
const BLOCKING: ReadonlySet<Tile> = new Set(['wall', 'water', 'tree', 'roof', 'hedge', 'counter', 'bell', 'window', 'milestone']);

/** The map while it is being drawn: what each cell is, and its tile where a drawing chose one. */
class Land {
  readonly cells: Tile[] = new Array<Tile>(WIDTH * HEIGHT).fill('tree');
  readonly looks = new Map<number, string>();

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT;
  }
  get(x: number, y: number): Tile {
    return (this.inside(x, y) ? this.cells[y * WIDTH + x] : undefined) ?? 'tree';
  }
  set(x: number, y: number, tile: Tile): void {
    if (!this.inside(x, y)) return;
    this.cells[y * WIDTH + x] = tile;
    this.looks.delete(y * WIDTH + x);
  }
  /** Sets a cell, and the tile of the village tileset that shows it. */
  build(x: number, y: number, tile: Tile, look: number): void {
    this.set(x, y, tile);
    if (this.inside(x, y)) this.looks.set(y * WIDTH + x, `village/${look}`);
  }
  rect(x: number, y: number, w: number, h: number, tile: Tile): void {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, tile);
  }
  /** An oval that reaches `rx` and `ry` tiles from its middle. */
  oval(x: number, y: number, rx: number, ry: number, tile: Tile): void {
    for (let j = -ry; j <= ry; j++)
      for (let i = -rx; i <= rx; i++) if ((i / rx) ** 2 + (j / ry) ** 2 <= 1) this.set(x + i, y + j, tile);
  }

  /** Visits cells outwards from `from`, 4-way, wherever `enter` allows. */
  spread(from: readonly Point[], enter: (x: number, y: number, previous: number) => boolean): void {
    const queue = from.map(([x, y]) => y * WIDTH + x);
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i] as number;
      for (const [dx, dy] of Object.values(STEP)) {
        const x = (cell % WIDTH) + dx;
        const y = Math.floor(cell / WIDTH) + dy;
        if (this.inside(x, y) && enter(x, y, cell)) queue.push(y * WIDTH + x);
      }
    }
  }
}

/** Fields, plough, scattered trees, and the hedges that part one stretch of road from the next. */
function drawFields(land: Land): void {
  const nearest = new Int32Array(WIDTH * HEIGHT).fill(-1);
  const distance = new Int32Array(WIDTH * HEIGHT);
  for (const { from, path } of ROADS)
    path.forEach(([x, y], i) => {
      nearest[y * WIDTH + x] = from + i;
    });
  land.spread(ROADS.flatMap(({ path }) => path), (x, y, previous) => {
    const cell = y * WIDTH + x;
    if (nearest[cell] !== -1) return false;
    nearest[cell] = nearest[previous] as number;
    distance[cell] = (distance[previous] as number) + 1;
    return true;
  });
  const inVillage = (n: number): boolean =>
    Object.values(VILLAGES).some(({ limits: [from, to] }) => n >= from - 6 && n <= to + 6);

  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++) {
      const cell = y * WIDTH + x;
      const away = distance[cell] as number;
      if (away > FIELD_DEPTH) continue;
      const n = nearest[cell] as number;
      const parted = Object.values(STEP).some(
        ([dx, dy]) => land.inside(x + dx, y + dy) && n - (nearest[(y + dy) * WIDTH + x + dx] as number) > SHORTCUT,
      );
      const open = away > 5 && !inVillage(n);
      const field = noise(Math.floor(x / 14), Math.floor(y / 10), 1);
      if (parted) land.set(x, y, 'hedge');
      else if (open && field < 0.3) land.set(x, y, 'plough');
      else if (open && noise(x, y, 2) < 0.03) land.set(x, y, 'tree');
      else land.set(x, y, 'grass');
    }
}

/** Mossford Water, from the north edge of the map to the south, with the ford beside the bridge. */
function drawMossfordWater(land: Land): void {
  const [bridgeX, bridgeY] = BRIDGES.mossford;
  const straightFrom = bridgeY - FORD_LENGTH - 4;
  for (let y = 0; y < HEIGHT; y++) {
    const bend = y < straightFrom ? Math.round(5 * Math.sin((straightFrom - y) / 14)) - 5 : -5;
    land.rect(bridgeX + bend + 5, y, BRIDGE_LENGTH, 1, 'water');
  }
  land.rect(bridgeX, bridgeY - 1 - FORD_LENGTH, BRIDGE_LENGTH, FORD_LENGTH, 'ford');
}

/** The beck under the Low Road, from a tarn to a pool, and the Dun, from its mere to the south edge of the map. */
function drawBeckAndDun(land: Land): void {
  const [beckX, beckY] = BRIDGES.low_road;
  land.oval(beckX + 2, beckY - 20, 12, 6, 'water');
  land.rect(beckX, beckY - 18, BRIDGE_LENGTH, 40, 'water');
  land.oval(beckX + 11, beckY + 22, 11, 4, 'water');

  const [dunX, dunY] = BRIDGES.dun;
  land.oval(dunX + 26, dunY - 13, 26, 7, 'water');
  land.rect(dunX, dunY - 13, BRIDGE_LENGTH, HEIGHT, 'water');
}

/** Grass at the crossings, with no plough and no tree, wherever a sheep may wander. Homes reach 4 tiles to each side of the middle one. */
function drawPastures(land: Land): void {
  const reach = SHEEP_WANDER + 4;
  for (const crossing of Object.keys(CROSSINGS) as (keyof typeof CROSSINGS)[]) {
    const [x, y] = sheepHome(crossing);
    for (let j = y - reach; j <= y + reach; j++)
      for (let i = x - reach; i <= x + reach; i++) if (['plough', 'tree'].includes(land.get(i, j))) land.set(i, j, 'grass');
  }
}

/** The road, three tiles wide, a verge each side, and the bridge decks. */
function drawRoad(land: Land): void {
  const around = (reach: number, paint: (x: number, y: number) => void): void => {
    for (const { path } of ROADS)
      for (const [x, y] of path)
        for (let j = y - reach; j <= y + reach; j++) for (let i = x - reach; i <= x + reach; i++) paint(i, j);
  };
  around(2, (x, y) => {
    if (land.get(x, y) !== 'water' && land.get(x, y) !== 'ford') land.set(x, y, 'verge');
  });
  around(1, (x, y) => land.set(x, y, 'road'));
  for (const [x, y] of Object.values(BRIDGES)) land.rect(x, y - 1, BRIDGE_LENGTH, 3, 'bridge');
}

/** A post office, 7 by 5, with its door towards the road. The front, with the letter slot, is on the door's side. */
function drawOffice(land: Land, village: keyof typeof VILLAGES): void {
  const { side } = VILLAGES[village];
  const { door, counter } = office(village);
  const [x, y] = door;
  const front = [V.officeWest, V.officeFront, V.officeSlot, side < 0 ? V.officeDoorSouth : V.officeDoorNorth, V.officeSign, V.officeFront, V.officeEast];
  for (let depth = 0; depth < 5; depth++)
    for (let i = 0; i < 7; i++) {
      const at = [x - 3 + i, y + side * depth] as const;
      if (depth === 0) land.build(...at, i === 3 ? 'door' : 'wall', front[i] as number);
      else if (i === 0 || i === 6) land.build(...at, 'wall', V.wallTopSouth);
      else if (depth === 4) land.build(...at, 'wall', side < 0 ? V.stoneFace : V.wallTopEast);
      else land.build(...at, 'floor', V.floor);
    }
  V.counter.forEach((look, i) => land.build(counter[0] - 1 + i, counter[1], 'counter', look));
}

/** A cottage, 5 by 4, that nobody goes into. Its two windows are lit: the tile itself gives the light. */
function drawCottage(land: Land, x: number, y: number): void {
  const thatched = noise(x, y, 3) < 0.5;
  const roof = thatched ? V.thatchRoof : V.slateRoof;
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 5; i++) land.build(x + i, y + row, 'roof', roof[row * 3 + (i === 0 ? 0 : i === 4 ? 2 : 1)] as number);
  land.build(x + 3, y, 'roof', thatched ? V.thatchChimney : V.slateChimney);
  const door = V.cottageDoor[noise(x, y, 4) < 0.5 ? 0 : 1];
  const front = [V.cottageWest, V.cottageWindow, door, V.cottageWindow, V.cottageEast];
  front.forEach((look, i) => land.build(x + i, y + 3, look === V.cottageWindow ? 'window' : 'wall', look));
}

function drawVillages(land: Land): void {
  // Mossford: a street straight up to the office, cottages along it.
  const mossford = office('mossford').door;
  const mossfordRoad = roadTile(VILLAGES.mossford.at)[1];
  land.rect(mossford[0] - 1, mossford[1] + 1, 3, mossfordRoad - 2 - mossford[1], 'street');
  for (const dx of [-20, -11, 7, 16]) drawCottage(land, mossford[0] + dx, mossfordRoad - 8);
  for (const dx of [-24, -13, 4, 15]) drawCottage(land, mossford[0] + dx, mossfordRoad + 4);

  // Nettlecombe: plough between the road and the office, and a lane of 34
  // tiles that leaves the road 12 tiles further on.
  const nettlecombe = office('nettlecombe').door;
  const nettlecombeRoad = roadTile(VILLAGES.nettlecombe.at)[1];
  const front = nettlecombe[1] - 1;
  const laneX = nettlecombe[0] + 12;
  land.rect(nettlecombe[0] - 18, nettlecombeRoad + 3, 30, front - nettlecombeRoad - 2, 'plough');
  land.rect(laneX, nettlecombeRoad + 2, 1, front - nettlecombeRoad - 1, 'lane');
  land.rect(nettlecombe[0], front, 13, 1, 'lane');
  for (const dx of [-26, -14, 3, 17]) drawCottage(land, nettlecombe[0] + dx, nettlecombeRoad - 8);
  for (const dy of [5, 13]) drawCottage(land, laneX + 3, nettlecombeRoad + dy);

  // Hobb's End: one lane north to the office.
  const hobbs = office('hobbs_end').door;
  const hobbsRoad = roadTile(VILLAGES.hobbs_end.at)[1];
  land.rect(hobbs[0], hobbs[1] + 1, 1, hobbsRoad - 2 - hobbs[1], 'lane');
  for (const dx of [-22, -12, 10, 20]) drawCottage(land, hobbs[0] + dx, hobbsRoad - 8);
  for (const dx of [-16, 6]) drawCottage(land, hobbs[0] + dx, hobbsRoad + 4);

  // Crowle: the office is on the hill the road loops round. The footpath over
  // the hill goes by its door, and a lane comes up from the village.
  const crowle = office('crowle').door;
  const crowleRoad = roadTile(VILLAGES.crowle.at)[1];
  for (const [x, y] of HILL_PATH) land.set(x, y, 'lane');
  land.rect(crowle[0], crowle[1] + 1, 1, crowleRoad - 2 - crowle[1], 'lane');
  for (const dx of [-20, -11, 7, 17]) drawCottage(land, crowle[0] + dx, crowleRoad - 8);
  for (const dx of [-24, -13, 4, 15]) drawCottage(land, crowle[0] + dx, crowleRoad + 4);

  // Thrush Hill: the office is across a green, with nothing in the way.
  const thrush = office('thrush_hill').door;
  const thrushRoad = roadTile(VILLAGES.thrush_hill.at)[1];
  land.rect(thrush[0] - 12, thrushRoad + 3, 25, thrush[1] - thrushRoad - 3, 'grass');
  for (const dx of [-26, -14, 3, 17]) drawCottage(land, thrush[0] + dx, thrushRoad - 8);
  for (const dx of [-20, 16]) drawCottage(land, thrush[0] + dx, thrushRoad + 6);

  // Dunmere: the office stands in the water at the end of a plank causeway,
  // with marsh either side of the nearer half. Hedges stay where they are.
  const dunmere = office('dunmere').door;
  const dunmereRoad = roadTile(VILLAGES.dunmere.at)[1];
  const shore = dunmere[1] + 11;
  for (let y = shore; y < dunmereRoad - 2; y++)
    for (let x = dunmere[0] - 18; x <= dunmere[0] + 18; x++) if (land.get(x, y) !== 'hedge') land.set(x, y, 'marsh');
  land.rect(dunmere[0] - 16, dunmere[1] - 8, 33, shore - dunmere[1] + 8, 'water');
  land.rect(dunmere[0] - 1, dunmere[1] + 1, 3, dunmereRoad - 2 - dunmere[1], 'planks');
  for (const dx of [-25, 20]) drawCottage(land, dunmere[0] + dx, dunmereRoad - 8);
  for (const dx of [-26, -14, 3, 17]) drawCottage(land, dunmere[0] + dx, dunmereRoad + 4);

  for (const village of Object.keys(VILLAGES) as (keyof typeof VILLAGES)[]) drawOffice(land, village);
}

/** Saltwick Quay: the road ends on paved ground at the edge of the harbour. */
function drawQuay(land: Land): void {
  const [x, y] = roadTile(PATH.length - 1);
  for (let j = y - 7; j <= y + 7; j++)
    for (let i = x - 5; i <= x + 3; i++) if (land.get(i, j) !== 'road') land.set(i, j, 'street');
  for (let j = y - 7; j <= y + 7; j++) land.build(x + 3, j, 'street', V.quay[(j - y) % 3 === 0 && j !== y ? 1 : 0]);
  land.rect(x + 4, y - 24, WIDTH, 49, 'water');
}

/** A toll keeper's lodge, on cleared ground, with a door at the back. */
function drawLodge(land: Land, bar: keyof typeof TOLL_BARS): void {
  const { window, keeper, bell } = tollBar(bar);
  const [x, y] = window;
  land.rect(x, y - 2, 4, 5, 'grass');
  for (const i of [0, 1, 2]) {
    land.build(x + i, y - 1, 'roof', i === 1 ? V.slateChimney : (V.slateRoof[i] as number));
    land.build(x + i, y + 1, 'wall', V.lodgeWall);
  }
  land.build(...window, 'counter', V.lodgeWindow);
  land.build(...keeper, 'floor', V.floor);
  land.build(...bell, 'bell', V.lodgeBell);
  land.build(x + 2, y, 'door', V.lodgeDoor);
}

/** Corners of field shut in by hedges and water become woodland. */
function closePockets(land: Land): void {
  const reached = new Set<number>([START[1] * WIDTH + START[0]]);
  land.spread([START], (x, y) => {
    const cell = y * WIDTH + x;
    if (reached.has(cell) || BLOCKING.has(land.get(x, y))) return false;
    reached.add(cell);
    return true;
  });
  land.cells.forEach((tile, cell) => {
    if (!BLOCKING.has(tile) && !reached.has(cell)) land.set(cell % WIDTH, Math.floor(cell / WIDTH), 'tree');
  });
}

/** Grounds that a path or the water's bank ends against. */
const SOFT: ReadonlySet<Tile> = new Set(['grass', 'plough', 'tree', 'hedge', 'marsh']);
const without = (...tiles: Tile[]) => (tile: Tile): boolean => !tiles.includes(tile);
/** Where each edged ground ends: at a neighbour of these kinds. */
const ENDS_AT = {
  verge: (tile) => SOFT.has(tile),
  lane: (tile) => SOFT.has(tile),
  street: (tile) => SOFT.has(tile),
  road: (tile) => SOFT.has(tile) || tile === 'verge',
  water: (tile) => SOFT.has(tile) || tile === 'verge' || tile === 'road',
  ford: (tile) => SOFT.has(tile) || tile === 'verge' || tile === 'road',
  plough: without('plough'),
  marsh: without('marsh', 'water', 'planks'),
  tree: without('tree'),
} as const satisfies Partial<Record<Tile, (neighbour: Tile) => boolean>>;

/** The tile that shows a cell. */
function tileAt(land: Land, x: number, y: number): string {
  const look = land.looks.get(y * WIDTH + x);
  if (look !== undefined) return look;
  const C = COUNTRYSIDE;
  const tile = land.get(x, y);
  // Past the edge of the map everything goes on as it is.
  const neighbour = (dx: number, dy: number): Tile => (land.inside(x + dx, y + dy) ? land.get(x + dx, y + dy) : tile);
  const edged = (tiles: readonly number[], ground: keyof typeof ENDS_AT): number =>
    edgeTile(tiles, (dx, dy) => ENDS_AT[ground](neighbour(dx, dy)));
  const chance = noise(x, y, 5);
  switch (tile) {
    case 'grass':
      return `countryside/${C.grass[chance < 0.62 ? 0 : chance < 0.78 ? 1 : chance < 0.95 ? 2 : 3]}`;
    case 'tree': {
      const wood = edged(C.wood, 'tree');
      return `countryside/${wood === C.wood[15] ? C.tree[Math.floor(chance * 3)] : wood}`;
    }
    case 'water': {
      const water = edged(C.water, 'water');
      return `countryside/${water === C.water[0] && chance < 0.4 ? C.waterOpen : water}`;
    }
    case 'hedge': {
      // A hedge that steps from one corner to the next has no gap to run through, so it is drawn with none.
      const hedge = (dx: number, dy: number): boolean => neighbour(dx, dy) === 'hedge';
      const goesOn = (dx: number, dy: number): boolean =>
        hedge(dx, dy) || (dx === 0 ? hedge(-1, dy) || hedge(1, dy) : dy === 0 && (hedge(dx, -1) || hedge(dx, 1)));
      return `countryside/${edgeTile(C.hedge, (dx, dy) => (dx === 0 || dy === 0) && !goesOn(dx, dy))}`;
    }
    case 'verge':
    case 'lane':
    case 'road':
    case 'ford':
    case 'plough':
    case 'marsh':
      return `countryside/${edged(C[tile], tile)}`;
    case 'street':
      return `village/${edged(V.street, 'street')}`;
    case 'milestone':
      return `countryside/${C.milestone}`;
    case 'bridge':
      return `countryside/${neighbour(0, -1) !== 'bridge' ? C.bridgeNorth : neighbour(0, 1) !== 'bridge' ? C.bridgeSouth : C.bridge}`;
    case 'planks':
      return `countryside/${neighbour(-1, 0) !== 'planks' ? C.planksWest : neighbour(1, 0) !== 'planks' ? C.planksEast : C.planks}`;
    default:
      throw new Error(`Nothing drew the ${tile} at ${x}, ${y}.`);
  }
}

/** The ruts down the middle of the road, wherever it runs straight. */
function wearRuts(land: Land): void {
  for (const { path } of ROADS)
    path.forEach(([x, y], i) => {
      const [before, after] = [path[i - 1], path[i + 1]];
      if (before === undefined || after === undefined || land.get(x, y) !== 'road') return;
      if (before[1] === after[1]) land.looks.set(y * WIDTH + x, `countryside/${COUNTRYSIDE.roadEast}`);
      else if (before[0] === after[0]) land.looks.set(y * WIDTH + x, `countryside/${COUNTRYSIDE.roadSouth}`);
    });
}

export function buildPostRoad(b: MapBuilder): string {
  const land = new Land();
  drawFields(land);
  drawPastures(land);
  drawMossfordWater(land);
  drawBeckAndDun(land);
  drawVillages(land);
  drawRoad(land);
  drawQuay(land);
  const bars = Object.keys(TOLL_BARS) as (keyof typeof TOLL_BARS)[];
  for (const bar of bars) drawLodge(land, bar);
  land.set(...MILESTONE, 'milestone');
  closePockets(land);
  wearRuts(land);

  const map = b.newMap('post_road', {
    width: WIDTH,
    height: HEIGHT,
    tilesets: ['night-mail:countryside', 'night-mail:village', 'night-mail:road_features'],
    layers: [
      { id: 'ground', pass: 'ground' },
      { id: 'objects', pass: 'sorted' },
    ],
  });
  const cells = new Map<string, { x: number; y: number }[]>();
  land.cells.forEach((_, cell) => {
    const at = { x: cell % WIDTH, y: Math.floor(cell / WIDTH) };
    const tile = tileAt(land, at.x, at.y);
    const same = cells.get(tile);
    if (same === undefined) cells.set(tile, [at]);
    else same.push(at);
  });
  for (const [tile, at] of cells) map.cells(at, tile);
  map.props({
    instancePolicy: 'perParty',
    properties: {
      lighting: { ambient: NIGHT },
      road: { path: PATH.map(([x, y]) => [x, y]) },
      forks: Object.values(BRANCHES).map(({ fork, from, path }) => ({ name: fork, roadTile: from, path: path.map(([x, y]) => [x, y]) })),
      bridges: Object.values(BRIDGE_TILES).map((bridge) => ({ ...bridge })),
    },
  });
  map.place({ id: 'arrival', type: 'spawn_point', x: ARRIVAL[0], y: ARRIVAL[1] });
  for (const bar of bars) {
    const { name, at } = TOLL_BARS[bar];
    const { bell, keeper } = tollBar(bar);
    map.place({ id: `gate_${bar}`, type: 'toll_gate', x: bell[0], y: bell[1], props: { name, roadTile: at } });
    map.place({
      id: `keeper_${bar}`,
      type: 'npc_spawner',
      x: keeper[0],
      y: keeper[1],
      props: { npc: 'night-mail:toll_keeper' },
    });
  }
  BRANCH_SITES.forEach((n, i) => {
    const [x, y] = roadTile(n);
    map.place({ id: `branch_site_${i + 1}`, type: 'branch_site', x, y, props: { roadTile: n } });
  });
  for (const id of Object.keys(FORKS) as (keyof typeof FORKS)[]) {
    const { ways, washoutTile } = FORKS[id];
    const { fork: name, from } = BRANCHES[ways[1]];
    const [x, y] = barPost(id);
    map.place({ id: `fork_${id}`, type: 'fork', x, y, props: { name, roadTile: from, ways: [...ways], washoutTile } });
  }
  for (const id of Object.keys(BRIDGE_TILES) as (keyof typeof BRIDGE_TILES)[]) {
    const { first, lamps } = bridgeLamps(id);
    map.place({ id: `bridge_${id}`, type: 'bridge', x: first[0], y: first[1], props: { ...BRIDGE_TILES[id], lamps: lamps.map(([x, y]) => [x, y]) } });
  }
  for (const crossing of Object.keys(CROSSINGS) as (keyof typeof CROSSINGS)[]) {
    const [x, y] = sheepHome(crossing);
    const { name, at } = CROSSINGS[crossing];
    map.place({ id: `crossing_${crossing}`, type: 'sheep_crossing', x, y, props: { name, roadTile: at } });
  }
  for (const village of Object.keys(VILLAGES) as (keyof typeof VILLAGES)[]) {
    const { door, counter, postmaster } = office(village);
    const at = ([x, y]: Point) => ({ x, y });
    signs(village).forEach((sign, i) =>
      map.place({
        id: `sign_${village}_${i === 0 ? 'near' : 'far'}`,
        type: 'village_sign',
        ...at(sign.at),
        props: { village, name: VILLAGES[village].name, roadTile: sign.roadTile },
      }),
    );
    map.place({ id: `counter_${village}`, type: 'office_counter', ...at(counter), props: { village } });
    map.place({ id: `mail_post_${village}`, type: 'mail_post', ...at(mailPost(village)), props: { village } });
    map.place({ id: `light_office_${village}`, type: 'light', ...at(door), props: { ...OFFICE_LIGHT } });
    // The doorstep script reads the village from this ID.
    map.place({ id: `doorstep_${village}`, type: 'trigger', ...at(door), props: { onEnter: 'night-mail:office_doorstep' } });
    map.place({
      id: `postmaster_${village}`,
      type: 'npc_spawner',
      ...at(postmaster),
      props: { npc: `night-mail:postmaster_${village}` },
    });
    villagers(village).forEach((home, i) =>
      map.place({
        id: `villager_${village}_${i + 1}`,
        type: 'npc_spawner',
        ...at(home),
        props: { npc: 'night-mail:villager' },
      }),
    );
  }
  map.place({ id: 'kennel_hobbs_end', type: 'kennel', x: KENNEL[0], y: KENNEL[1], props: { name: 'Biscuit' } });
  map.place({
    id: 'kennel_dunmere',
    type: 'kennel',
    x: CRUMBS_KENNEL_AT[0],
    y: CRUMBS_KENNEL_AT[1],
    props: { name: 'Crumb', sprite: 'night-mail:dog_crumb' },
  });
  map.place({ id: 'light_quay', type: 'light', x: QUAY_LAMP[0], y: QUAY_LAMP[1], props: { ...QUAY_LIGHT } });
  return `Built the post road (road tiles 0 to ${PATH.length - 1}).`;
}
