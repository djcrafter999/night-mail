import { Bag, PickUpIntent } from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/npc/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { type MapInstance, OK, Position, reject, Sprite, Unsaved } from '@flagstone-engine/sim';
import {
  BagDelivered,
  BagTaken,
  COUNTER_RANGE,
  DELIVERY_POINTS,
  MAILBAG_TAG,
  OfficeCounter,
  PostmasterSays,
  type RunApi,
  runModule,
  SecondBagRefused,
  TakeBagIntent,
  UP_BAG,
} from './shared.ts';

export const run = defineServer(runModule, (ctx): RunApi => {
  const { world } = ctx;
  const inventory = ctx.use('inventory');
  const npc = ctx.use('npc');
  /** The villages that have had their down bag, on each copy of the map. */
  const delivered = new WeakMap<MapInstance, string[]>();

  const carriedBag: RunApi['carriedBag'] = (entity) =>
    world
      .instanceOf(entity)
      ?.entities.get(entity, Bag)
      ?.slots.find((s) => s !== null && inventory.item(s.item)?.tags.includes(MAILBAG_TAG))?.item;

  const refuseSecondBag = (entity: EntityId): void =>
    ctx.notify(SecondBagRefused, { text: "You've only two arms." }, [entity]);

  /** Shows a line over the village's postmaster, to one player. */
  const postmasterSays = (instance: MapInstance, village: string, to: EntityId, text: string): void => {
    const postmaster = npc.list(instance).find((id) => npc.npcOf(id) === `night-mail:postmaster_${village}`);
    ctx.notify(PostmasterSays, { entity: postmaster ?? to, text }, [to]);
  };

  // R7: one bag each. The only things to pick up in this game are mailbags.
  ctx.guard((_instance, entity, intent) => {
    if (intent !== PickUpIntent.name || carriedBag(entity) === undefined) return undefined;
    refuseSecondBag(entity);
    return 'one_bag';
  });

  /** Sets how many bags a counter has left. A bag lies on it while there are any, and then only the bell. */
  const stock = (instance: MapInstance, counter: EntityId, village: string, bags: number): void => {
    instance.entities.set(counter, OfficeCounter, { village, bags });
    instance.entities.set(counter, Sprite, { spriteId: 'night-mail:bags', animation: bags > 0 ? 'up' : 'bell' });
  };

  // R8: every copy of a map has its own counters, full when it opens.
  const openOffices = (instance: MapInstance): void => {
    for (const { mapId, entity, props } of ctx.placed('office_counter')) {
      if (mapId !== instance.mapId) continue;
      const counter = instance.entities.create();
      instance.entities.set(counter, Unsaved, {});
      instance.entities.set(counter, Position, { x: entity.x, y: entity.y, floor: entity.floor, facing: 'south' });
      stock(instance, counter, props.village, props.bags);
    }
  };
  for (const instance of world.instances.list()) openOffices(instance);
  ctx.onInstanceCreated(openOffices);

  ctx.intent(TakeBagIntent, (instance, entity) => {
    const me = instance.entities.get(entity, Position);
    const counter = instance.entities.with(OfficeCounter).find((id) => {
      const at = instance.entities.get(id, Position);
      if (me === undefined || at === undefined || at.floor !== me.floor) return false;
      return Math.max(Math.abs(at.x - me.x), Math.abs(at.y - me.y)) <= COUNTER_RANGE;
    });
    const office = counter === undefined ? undefined : instance.entities.get(counter, OfficeCounter);
    if (counter === undefined || office === undefined) return reject('no_counter');
    if (carriedBag(entity) !== undefined) {
      refuseSecondBag(entity);
      return reject('one_bag');
    }
    if (office.bags === 0) {
      postmasterSays(instance, office.village, entity, 'No more bags here.');
      return reject('none_left');
    }
    if (inventory.give(entity, UP_BAG) > 0) return reject('bag_full');
    stock(instance, counter, office.village, office.bags - 1);
    instance.events.emit(BagTaken, { entity, village: office.village });
    return OK;
  });

  return {
    carriedBag,
    deliver: (entity, village) => {
      const instance = world.instanceOf(entity);
      const bag = carriedBag(entity);
      if (instance === undefined || bag === undefined || bag === UP_BAG) return 'no_down_bag';
      if (bag !== `night-mail:bag_${village}`) {
        postmasterSays(instance, village, entity, `Not ours. That's the ${inventory.item(bag)?.name}.`);
        return 'wrong_village';
      }
      inventory.take(entity, bag);
      delivered.set(instance, [...(delivered.get(instance) ?? []), village]);
      instance.events.emit(BagDelivered, { entity, village, points: DELIVERY_POINTS });
      return 'delivered';
    },
    deliveries: (instance) => {
      const villages = delivered.get(instance) ?? [];
      return { villages, points: villages.length * DELIVERY_POINTS };
    },
  };
});
