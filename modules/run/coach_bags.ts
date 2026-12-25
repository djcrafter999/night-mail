import type { InventoryApi } from '@flagstone-engine/inventory/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { followPlaced, type ServerContext } from '@flagstone-engine/server';
import { Blocker, defineSystem, type FloorPoint, type MapInstance, Movement, Name, Position, Sprite, Unsaved } from '@flagstone-engine/sim';
import { roadOf } from '../coach/path.ts';
import { CHAIN_LENGTH } from '../coach/shared.ts';
import {
  ABOARD_POINTS,
  BagAboard,
  BagCaught,
  BagFlung,
  CLEAN_SWAP_POINTS,
  type CoachBags,
  type RunApi,
  type runModule,
  ThrowRefused,
  UP_BAG,
} from './shared.ts';

/** The bags of one coach. */
interface Cargo {
  /** The coach they are on: a new coach starts with a full load. */
  readonly body: EntityId;
  /** Villages whose down bag is still aboard. */
  readonly waiting: Set<string>;
  /** The down bags it left with. */
  readonly loaded: number;
  thrown: number;
  cleanSwaps: number;
}

interface Limits {
  readonly village: string;
  readonly near: number;
  readonly far: number;
  /** The verge tile beside the far sign. */
  readonly verge: FloorPoint;
}

const downBag = (village: string): string => `night-mail:bag_${village}`;

/** What passes between the crew and the coach: up bags aboard, down bags caught or flung (R9, R10, R11). */
export function coachBags(
  ctx: ServerContext<typeof runModule>,
  inventory: InventoryApi,
  { card, carriedBag }: Pick<RunApi, 'card' | 'carriedBag'>,
  refuseSecondBag: (entity: EntityId) => void,
): Pick<RunApi, 'throwAboard' | 'coachBags' | 'villages'> {
  const { world } = ctx;
  const coach = ctx.use('coach');
  const cargoes = new WeakMap<MapInstance, Cargo>();

  followPlaced(ctx, 'village_sign', (instance, { entity: { x, y, floor }, props }) => {
    const id = instance.entities.create();
    instance.entities.set(id, Unsaved, {});
    instance.entities.set(id, Position, { x, y, floor, facing: 'south' });
    instance.entities.set(id, Name, { name: props.name });
    instance.entities.set(id, Sprite, { spriteId: 'night-mail:village_sign', animation: 'idle' });
    instance.entities.set(id, Blocker, { movement: true, sight: false });
    return id;
  });

  /** Every village on a map with the first and the last of its signs along the road. */
  const signsOn = (instance: MapInstance) => {
    const signs = ctx
      .placed('village_sign')
      .filter((sign) => sign.mapId === instance.mapId)
      .sort((a, b) => a.props.roadTile - b.props.roadTile);
    return [...new Set(signs.map((sign) => sign.props.village))].flatMap((village) => {
      const pair = signs.filter((sign) => sign.props.village === village);
      const [first, last] = [pair[0], pair[pair.length - 1]];
      return first === undefined || last === undefined || first === last ? [] : [{ village, first, last }];
    });
  };
  // R24: the guard blows the village call as the lead horses enter a village's limits.
  coach.landmarks((instance) => signsOn(instance).map(({ village, first }) => ({ kind: 'village', roadTile: first.props.roadTile, place: village })));

  /** The limits of every village on a map: from the first of its signs along the road to the last. */
  const limitsOn = (instance: MapInstance): Limits[] => {
    const villages = signsOn(instance);
    const road = villages.length > 0 ? roadOf(instance.map.meta.properties) : undefined;
    return villages.flatMap(({ village, first, last }) => {
      const beside = road?.[last.props.roadTile];
      if (beside === undefined) return [];
      const { x, y, floor } = last.entity;
      const verge = { x: x + Math.sign(beside.x - x), y: y + Math.sign(beside.y - y), floor };
      return [{ village, near: first.props.roadTile, far: last.props.roadTile, verge }];
    });
  };

  const bodyOf = (instance: MapInstance) => {
    const status = coach.status(instance);
    const id = status?.entities[CHAIN_LENGTH - 1];
    return status === undefined || id === undefined
      ? undefined
      : { id, roadTile: status.tile - (CHAIN_LENGTH - 1), moving: status.state === 'moving' };
  };
  type Body = NonNullable<ReturnType<typeof bodyOf>>;

  const cargoOf = (instance: MapInstance, body: Body): Cargo => {
    let cargo = cargoes.get(instance);
    if (cargo?.body !== body.id) {
      const villages = card(instance).features.includes('bags') ? limitsOn(instance).map((l) => l.village) : [];
      cargo = { body: body.id, waiting: new Set(villages), loaded: villages.length, thrown: 0, cleanSwaps: 0 };
      cargoes.set(instance, cargo);
    }
    return cargo;
  };

  /** The tiles the body is on: while it steps, the one it is leaving too, since that is where players still see it. */
  const tilesOf = (instance: MapInstance, { id }: Body): FloorPoint[] => {
    const at = instance.entities.get(id, Position);
    if (at === undefined) return [];
    const from = instance.entities.get(id, Movement)?.step?.from;
    return [{ x: at.x, y: at.y, floor: at.floor }, ...(from === undefined ? [] : [{ ...from, floor: at.floor }])];
  };

  /** A player within 1 tile of the body throws their up bag aboard, catches the village's bag, or both at once. */
  const exchange = (instance: MapInstance, player: EntityId, body: Body): string | undefined => {
    const cargo = cargoOf(instance, body);
    const village = limitsOn(instance).find(
      (l) => cargo.waiting.has(l.village) && body.roadTile >= l.near && body.roadTile <= l.far,
    )?.village;
    const carried = carriedBag(player);
    if (carried !== undefined && carried !== UP_BAG) {
      if (village === undefined) return 'nothing_to_catch';
      refuseSecondBag(player);
      return 'one_bag';
    }
    if (carried === undefined && village === undefined) return 'nothing_to_catch';
    if (carried === UP_BAG) inventory.take(player, UP_BAG);
    const caught = village !== undefined && inventory.give(player, downBag(village)) === 0;
    if (caught) cargo.waiting.delete(village);
    if (carried === UP_BAG) {
      cargo.thrown += 1;
      if (caught) cargo.cleanSwaps += 1;
      const points = ABOARD_POINTS + (caught ? CLEAN_SWAP_POINTS : 0);
      instance.events.emit(BagAboard, { entity: player, cleanSwap: caught, points });
    }
    if (caught) instance.events.emit(BagCaught, { entity: player, village, cleanSwap: carried === UP_BAG });
    return undefined;
  };

  // The action key works on the body like on any road feature. When the coach has stopped or arrived, scoring is over (R23).
  ctx.use('roadworks').features((instance) => {
    const body = bodyOf(instance);
    if (body === undefined || !body.moving) return [];
    return tilesOf(instance, body).map((at) => ({ at, use: (player) => exchange(instance, player, body) }));
  });

  // R11: once the body is past the far sign, a bag nobody caught lands beside that sign.
  ctx.system(
    defineSystem({
      id: 'run:fling',
      after: ['coach:drive'],
      run: (instance) => {
        const body = bodyOf(instance);
        if (body === undefined) return;
        const cargo = cargoOf(instance, body);
        if (cargo.waiting.size === 0) return;
        for (const { village, far, verge } of limitsOn(instance)) {
          if (body.roadTile <= far || !cargo.waiting.delete(village)) continue;
          inventory.spawnGround(instance, verge, downBag(village), 1);
          instance.events.emit(BagFlung, { village, at: verge });
        }
      },
    }),
  );

  return {
    villages: (instance) =>
      signsOn(instance).map(({ village, first, last }) => ({
        village,
        name: first.props.name,
        near: first.props.roadTile,
        far: last.props.roadTile,
      })),
    throwAboard: (player) => {
      const instance = world.instanceOf(player);
      const me = instance?.entities.get(player, Position);
      const body = instance && bodyOf(instance);
      if (instance === undefined || me === undefined || carriedBag(player) !== UP_BAG) return false;
      const near = (at: FloorPoint): boolean =>
        at.floor === me.floor && Math.abs(at.x - me.x) <= 1 && Math.abs(at.y - me.y) <= 1;
      if (body?.moving && tilesOf(instance, body).some(near)) return exchange(instance, player, body) === undefined;
      ctx.notify(ThrowRefused, { text: 'Get beside the coach first.' }, [player]);
      return false;
    },
    coachBags: (instance): CoachBags | undefined => {
      const body = bodyOf(instance);
      if (body === undefined) return undefined;
      const { waiting, loaded, thrown, cleanSwaps } = cargoOf(instance, body);
      return { waiting: [...waiting], loaded, thrown, cleanSwaps, points: thrown * ABOARD_POINTS + cleanSwaps * CLEAN_SWAP_POINTS };
    },
  };
}
