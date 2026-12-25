import { GroundItem, type InventoryApi } from '@flagstone-engine/inventory/shared';
import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { defineSystem, type MapInstance } from '@flagstone-engine/sim';
import {
  ABOARD_POINTS,
  CLEAN_SWAP_POINTS,
  DELIVERY_POINTS,
  type Lamp,
  LOST_POINTS,
  MAILBAG_TAG,
  QUAY_POINTS,
  type RunApi,
  type RunScore,
  type runModule,
} from './shared.ts';

/** What a crew did in a run, as the score counts it (R19). */
export type Tally = Omit<RunScore, 'score' | 'best' | 'bags'>;

/** The score of a run: never below zero (R19). */
export function scoreOf({ aboard, delivered, cleanSwaps, lost, atQuay }: Tally): number {
  const points =
    aboard * ABOARD_POINTS +
    delivered * DELIVERY_POINTS +
    cleanSwaps * CLEAN_SWAP_POINTS +
    (atQuay ? QUAY_POINTS : 0) -
    lost * LOST_POINTS;
  return Math.max(0, points);
}

/** The best score a night allows: every up bag aboard, every down bag swapped for one and delivered, and the quay. */
export function bestScore({ upBags, downBags }: { readonly upBags: number; readonly downBags: number }): number {
  // A village has one down bag, so it allows one clean swap, and that takes an up bag.
  const cleanSwaps = Math.min(upBags, downBags);
  return scoreOf({ aboard: upBags, delivered: downBags, cleanSwaps, lost: 0, atQuay: true });
}

/** The share of a night's best score that earns each lamp, in percent, the best lamp first. */
const LAMP_PERCENT: readonly (readonly [Lamp, number])[] = [
  ['gold', 95],
  ['brass', 80],
  ['tin', 60],
];

/** The lamp a run earns, if any. A run that did not reach the quay earns none. */
export function lampOf({ score, best, atQuay }: Pick<RunScore, 'score' | 'best' | 'atQuay'>): Lamp | undefined {
  return atQuay ? LAMP_PERCENT.find(([, percent]) => score * 100 >= best * percent)?.[0] : undefined;
}

/** Keeps the score of the coach on each copy of the road (R19). */
export function keepScore(
  ctx: ServerContext<typeof runModule>,
  inventory: InventoryApi,
  run: Pick<RunApi, 'coachBags' | 'deliveries'>,
  /** The up bags the offices of a copy opened with. */
  upBagsOn: (instance: MapInstance) => number,
): { readonly score: RunApi['score']; readonly startAfresh: (instance: MapInstance) => void } {
  const coach = ctx.use('coach');
  const lost = new WeakMap<MapInstance, number>();
  /** The mailbags on the ground before this tick's systems. */
  let lying: EntityId[] = [];

  // A bag is lost when it goes from the ground and nobody picked it up. Players act before any system runs, so between
  // these two systems only the 90 seconds running out, or the coach's wheels (R6, issue 32), can take one away.
  ctx.system(
    defineSystem({
      id: 'run:lying',
      after: ['core:movement'],
      before: ['coach:drive', 'inventory:ground'],
      run: (instance) => {
        lying = instance.entities.with(GroundItem).filter((id) => {
          const item = instance.entities.get(id, GroundItem)?.item;
          return item != null && inventory.item(item)?.tags.includes(MAILBAG_TAG);
        });
      },
    }),
  );
  ctx.system(
    defineSystem({
      id: 'run:lost',
      after: ['coach:drive', 'inventory:ground'],
      run: (instance) => {
        const gone = lying.filter((id) => !instance.entities.has(id, GroundItem)).length;
        if (gone > 0) lost.set(instance, (lost.get(instance) ?? 0) + gone);
      },
    }),
  );

  return {
    score: (instance) => {
      const bags = run.coachBags(instance);
      if (bags === undefined) return undefined;
      const tally: Tally = {
        aboard: bags.thrown,
        delivered: run.deliveries(instance).villages.length,
        cleanSwaps: bags.cleanSwaps,
        lost: lost.get(instance) ?? 0,
        atQuay: coach.status(instance)?.state === 'arrived',
      };
      const [upBags, downBags] = [upBagsOn(instance), bags.loaded];
      return { ...tally, score: scoreOf(tally), best: bestScore({ upBags, downBags }), bags: upBags + downBags };
    },
    startAfresh: (instance) => void lost.delete(instance),
  };
}
