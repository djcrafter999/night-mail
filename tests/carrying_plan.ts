import { CRUMBS_KENNEL_AT, KENNEL, type Point } from '../map-scripts/post_road.ts';
import { along, beside, cleanSwapAtPost, OFFICES, toOffice } from './crew_plan.ts';
import type { Drover } from './lambing_plan.ts';

/** How one runner deals with a dog, or with two bags at an office, on the nights that have them. */
export interface Carrier extends Drover {
  /** Puts the bag in hand on the ground here. */
  drop(): Promise<void>;
  /** Picks up the bag lying here. */
  pickUp(): Promise<void>;
  /** Runs along the road from a road tile until they are level with the coach's body, and throws the bag in hand aboard. Returns the road tile. */
  chaseCoach(from: number, side: -1 | 1, path?: readonly Point[]): Promise<number>;
}

type Village = keyof typeof OFFICES;
const besideDog = ([x, y]: Point): Point => [x + 1, y + 1];
/** The limits of Mossford and Hobb's End end this many road tiles past the office. A bag thrown beyond brings no down bag back. */
const PAST_LIMITS = 33;

/** From the doorstep of an office with two bags, or from its mail post: takes the other bag and runs after the coach with it. */
export async function otherBag(r: Carrier, village: Exclude<Village, 'hobbs_end'>, path?: readonly Point[]): Promise<number> {
  const { at, side } = OFFICES[village];
  const { inside, back } = toOffice(village, side);
  await r.walk([inside]);
  await r.act();
  await r.walk(back);
  return r.chaseCoach(at, side, path);
}

/** At a mail post with two bags: a clean swap, and the other bag thrown aboard further on. */
export async function bothAtPost(r: Carrier, village: Village, from: number, path?: readonly Point[]): Promise<number> {
  await cleanSwapAtPost(r, village, from);
  await r.act();
  const { at, side } = OFFICES[village];
  await r.walk([beside(at + 2, side)]);
  return r.chaseCoach(at + 2, side, path);
}

/** From the road at Mossford, well ahead of the coach: both up bags aboard one after the other, just past the village, and its down bag left. */
export async function bothPastMossford(r: Carrier): Promise<number> {
  const { at, side } = OFFICES.mossford;
  const { there, back } = toOffice('mossford', side);
  const stand = at + PAST_LIMITS;
  await r.walk(there);
  await r.act();
  await r.walk([...back, ...along(at, stand, side)]);
  await r.drop();
  await r.walk([...along(at, stand, side).reverse(), beside(at, side), ...there]);
  await r.act();
  await r.walk([...back, ...along(at, stand, side)]);
  await r.coachAt(stand, 'body');
  await r.act();
  await r.pickUp();
  await r.act();
  return stand;
}

/** Hobb's End for one runner with Biscuit out (R16), from the road at the office. A bag in hand never goes near him unless he has just been petted. */
export async function pastBiscuit(r: Carrier): Promise<void> {
  const { at, side } = OFFICES.hobbs_end;
  const { there, back } = toOffice('hobbs_end', side);
  // Ten tiles from his kennel: out of his sight.
  const waitsAt = at + 8;
  await r.walk([besideDog(KENNEL)]);
  await r.act();
  await r.walk([there.at(-1) as Point]);
  await r.act();
  await r.walk([...back, beside(waitsAt, side)]);
  await r.drop();
  await r.walk([beside(at, side), besideDog(KENNEL)]);
  // The way back to the bag takes 17 steps, and he sits for 10 seconds.
  await r.coachAt(waitsAt - 19, 'body');
  await r.act();
  await r.walk([beside(at, side), beside(waitsAt, side)]);
  await r.pickUp();
  await r.coachAt(waitsAt, 'body');
  await r.act();
  await r.walk([beside(at, side), ...there]);
}

/** The same with less time in hand: one up bag, thrown aboard past the village. */
export async function dashPastBiscuit(r: Carrier): Promise<number> {
  const { at, side } = OFFICES.hobbs_end;
  const { there, back } = toOffice('hobbs_end', side);
  await r.walk([besideDog(KENNEL)]);
  await r.act();
  await r.walk([there.at(-1) as Point]);
  await r.act();
  await r.walk([...back, ...along(at, at + PAST_LIMITS, side)]);
  await r.coachAt(at + PAST_LIMITS, 'body');
  await r.act();
  return at + PAST_LIMITS;
}

/**
 * Dunmere's office for two, from the road at the office: its up bags aboard, and the village's bag delivered. The mate of
 * the one who `delivers` `throws` the other up bag, or only `pets` Crumb, who is on the causeway some nights, each time a bag goes by.
 */
export async function shareDunmere(r: Carrier, part: 'delivers' | 'throws' | 'pets', crumb: boolean): Promise<void> {
  const { at, side } = OFFICES.dunmere;
  const { inside, there, back } = toOffice('dunmere', side);
  const besideCrumb = besideDog(CRUMBS_KENNEL_AT);
  if (part === 'delivers') {
    await r.walk([...there, [inside[0] - 1, inside[1]]]);
    await r.act();
    // Not at the end of the planks, where the mate has to get by.
    await r.walk([inside, ...back, beside(at - 2, side)]);
    await r.coachAt(at - 2, 'body');
    await r.act();
    // Once the mate has run back to Crumb.
    if (crumb) await r.coachAt(at + 22, 'body');
    return r.walk(there);
  }
  if (crumb) {
    await r.walk([besideCrumb]);
    await r.act();
  }
  if (part === 'throws') {
    await r.walk([[inside[0] + 1, inside[1]]]);
    await r.act();
    await r.walk([inside, ...back, beside(at + 3, side)]);
    await r.coachAt(at + 3, 'body');
    await r.act();
    await r.walk([beside(at, side)]);
  } else await r.coachAt(at - 5, 'body');
  if (!crumb) return;
  await r.walk([besideCrumb]);
  await r.act();
}
