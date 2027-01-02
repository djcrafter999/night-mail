/** A tile, on the one floor there is. */
export interface Spot {
  readonly x: number;
  readonly y: number;
}

/** A toll gate as the guide sees it. `at` is its bell. */
export interface GuideGate {
  readonly name: string;
  readonly roadTile: number;
  readonly state: 'closed' | 'waking' | 'open';
  readonly at: Spot;
}

/** A village as the guide sees it. */
export interface GuideVillage {
  readonly village: string;
  readonly name: string;
  readonly near: number;
  readonly far: number;
  /** Its down bag is still on the coach. */
  readonly waiting: boolean;
  /** The up bags its post office, or its mail post, has left. */
  readonly bags: number;
  /** The mail post by the road stands in for the office (R21). */
  readonly atPost: boolean;
  /** The counter, or the post. */
  readonly at: Spot;
}

/** What the guide goes by, for one player on a practice run. */
export interface Practice {
  readonly me: Spot;
  /** The road tile nearest to the player. */
  readonly roadTile: number;
  /** What they carry: `up`, or a village's short name for its down bag. */
  readonly bag: string | undefined;
  /** Where the coach's leaders were at the last horn call, as on the route strip (R24). Undefined before the first. */
  readonly heard: number | undefined;
  /** Where they are. Only for what is over and done with, never for a hint of where the coach is. */
  readonly coach: number | undefined;
  readonly gates: readonly GuideGate[];
  readonly villages: readonly GuideVillage[];
  /** Down bags lying on the ground, by the short name of their village. */
  readonly dropped: readonly { readonly village: string; readonly at: Spot }[];
}

/** What to do next: the words, and where. `roadTile` is that place's on the road. No place: wherever the coach is. */
export interface Step {
  readonly text: string;
  readonly to?: { readonly at?: Spot; readonly roadTile: number };
}

/**
 * How far off the coach may be when a bell is rung, in road tiles. The gate shuts 53 seconds after the bell (R13),
 * unless the horses are within 10 tiles: 147 tiles at practice's pace, and the coach is never behind where it was heard.
 */
export const RING_FROM = 150;
/** With the coach this near a gate that is shut, nothing else matters: it takes 8 seconds to open, or 22 tiles, and the runner has to get there. */
const RING_AT_ONCE = 45;
/** A gate this close behind a village is rung before the coach comes to the village, or there is no time after. */
const SOON_AFTER = 100;
/** A bag on the ground is worth going back for from this many tiles. */
const FETCH_FROM = 40;

const away = (a: Spot, b: Spot): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

function ring({ me, roadTile, heard }: Practice, { name, roadTile: at, at: bell }: GuideGate): Step {
  const to = { at: bell, roadTile: at };
  const soon = heard !== undefined && heard >= at - RING_FROM;
  if (away(me, bell) <= 2)
    return soon ? { text: `Now! Press E beside the bell of ${name}.`, to } : { text: 'Wait here by the bell. Ring too soon, and the gate shuts again before the coach is through.', to };
  const go = roadTile > at + 5 ? 'Go back to' : 'Run on to';
  return { text: `${go} ${name}, where a gate is shut across the road${soon ? ', and ring the bell with E' : ''}.`, to };
}

/** What a player on a practice run does next. Someone who does as it says brings in every bag. */
export function nextStep(p: Practice): Step {
  const { me, bag, heard, coach } = p;
  const past = (roadTile: number): boolean => coach !== undefined && coach > roadTile;
  const gate = p.gates.find((g) => g.state === 'closed' && !past(g.roadTile));
  if (gate !== undefined && heard !== undefined && heard >= gate.roadTile - RING_AT_ONCE) return ring(p, gate);

  const home = p.villages.find((v) => v.village === bag);
  if (home !== undefined)
    return {
      text: home.atPost ? `Hang the bag on ${home.name}'s lit post, beside the road, with E.` : `Run the bag to ${home.name}'s post office, in at the door.`,
      to: { at: home.at, roadTile: (home.near + home.far) / 2 },
    };
  const [lying] = bag === undefined ? p.dropped.filter(({ at }) => away(me, at) <= FETCH_FROM) : [];
  const from = p.villages.find((v) => v.village === lying?.village);
  if (lying !== undefined && from !== undefined)
    return { text: `${from.name}'s bag lies on the ground. Pick it up, and run it to ${from.name}.`, to: { at: lying.at, roadTile: from.far } };

  // The coach's body is two road tiles behind its leaders.
  const next = p.villages.find((v) => !past(v.far + 2) && (v.waiting || (v.bags > 0 && bag === undefined)));
  if (gate !== undefined && (next === undefined || gate.roadTile < next.near)) return ring(p, gate);
  if (next !== undefined) {
    const middle = Math.round((next.near + next.far) / 2);
    if (bag === undefined && next.bags > 0)
      return {
        text: next.atPost
          ? `Take the mailbag from the lit post beside the road at ${next.name}, with E.`
          : `Fetch the mailbag from ${next.name}'s post office: press E at the counter.`,
        to: { at: next.at, roadTile: middle },
      };
    if (gate !== undefined && gate.roadTile - next.far <= SOON_AFTER) return ring(p, gate);
    return {
      text: `Wait at the edge of the road in ${next.name}. Press E as the coach goes by, and the guard hands you ${next.name}'s own bag${bag === undefined ? '' : ' for yours'}.`,
      to: { roadTile: middle },
    };
  }
  if (bag !== undefined) return { text: 'Get beside the coach, and press E to throw your bag aboard.' };
  return { text: 'That is all the work done. Run on to Saltwick Quay, and see the coach in.', to: { roadTile: Number.POSITIVE_INFINITY } };
}

/** From here a place is pointed at straight. One further off is pointed at along the road, or the way would lead through hedges. */
const IN_SIGHT = 25;
/** How far along the road the arrow looks. */
const AHEAD = 8;

/** Which way to go for a step: eighths of a turn clockwise from east. Undefined for somebody who is there. */
export function towards(road: readonly Spot[], { me, roadTile }: Pick<Practice, 'me' | 'roadTile'>, { to }: Step): number | undefined {
  if (to === undefined) return undefined;
  const goal = Math.min(to.roadTile, road.length - 1);
  const left = goal - roadTile;
  const at = Math.abs(left) > IN_SIGHT ? road[roadTile + Math.sign(left) * Math.min(AHEAD, Math.abs(left))] : (to.at ?? road[Math.round(goal)]);
  return at === undefined || away(me, at) <= 2 ? undefined : eighth(me, at);
}

/** The direction from one tile to another: eighths of a turn clockwise from east. */
export function eighth(from: Spot, to: Spot): number {
  return (Math.round(Math.atan2(to.y - from.y, to.x - from.x) / (Math.PI / 4)) + 8) % 8;
}
