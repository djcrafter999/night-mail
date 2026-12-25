import { Bag, ItemRemoved, PickUpIntent } from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/lighting/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { type FloorPoint, type MapInstance, Position, Sprite, Unsaved } from '@flagstone-engine/sim';
import { roadOf } from '../coach/path.ts';
import { BISCUITS_KENNEL } from '../roadworks/shared.ts';
import { coachBags } from './coach_bags.ts';
import { crews } from './crew.ts';
import { nightLoad, SMALLEST_CREW } from './crew_size.ts';
import { crewNotices } from './crew_notices.ts';
import { nightBoard } from './night_board.ts';
import { nightProgress } from './night_progress.ts';
import type { NightCard } from './night_card.ts';
import {
  BagCaught,
  BagDelivered,
  BagFlung,
  BagTaken,
  BagThump,
  DELIVERY_POINTS,
  LANTERN,
  MAILBAG_TAG,
  NoBagsLeft,
  OfficeCounter,
  type RunApi,
  runModule,
  SecondBagRefused,
  UP_BAG,
  WrongBag,
} from './shared.ts';
import { keepScore } from './score.ts';
import { startAndEnd } from './start_end.ts';

export const run = defineServer(runModule, (ctx): RunApi => {
  const { config, world } = ctx;
  const inventory = ctx.use('inventory');
  const roadworks = ctx.use('roadworks');
  const coach = ctx.use('coach');
  const lighting = ctx.use('lighting');
  const cards = ctx.content('night_cards');
  const progress = nightProgress(ctx);
  const chosenFor = nightBoard(ctx, progress);
  crewNotices(ctx);
  /** The card of each copy of the map, kept as it was when the copy opened. */
  const dealt = new WeakMap<MapInstance, { readonly id: string; readonly card: NightCard }>();
  const deal = (instance: MapInstance): { readonly id: string; readonly card: NightCard } => {
    const known = dealt.get(instance);
    if (known !== undefined) return known;
    const id = chosenFor(instance) ?? config.card;
    const found = cards.get(id);
    if (found === undefined) throw new Error(`There is no night card ${id}.`);
    const fresh = { id, card: found };
    dealt.set(instance, fresh);
    return fresh;
  };
  const card: RunApi['card'] = (instance) => deal(instance).card;
  /** The up bags the offices of each copy of the map opened with. */
  const upBags = new WeakMap<MapInstance, number>();
  /** The villages that have had their down bag, on each copy of the map. */
  const delivered = new WeakMap<MapInstance, string[]>();

  const carriedBag: RunApi['carriedBag'] = (entity) =>
    world
      .instanceOf(entity)
      ?.entities.get(entity, Bag)
      ?.slots.find((s) => s !== null && inventory.item(s.item)?.tags.includes(MAILBAG_TAG))?.item;

  const refuseSecondBag = (entity: EntityId): void =>
    ctx.notify(SecondBagRefused, { text: "You've only two arms." }, [entity]);

  // R7: one bag each. The only things to pick up in this game are mailbags.
  ctx.guard((_instance, entity, intent) => {
    if (intent !== PickUpIntent.name || carriedBag(entity) === undefined) return undefined;
    refuseSecondBag(entity);
    return 'one_bag';
  });

  // A bag that leaves someone's hands is thrown, dropped or delivered. In a clean swap that thump does for the catch too.
  const thump = (instance: MapInstance, entity: EntityId): void => {
    const at = instance.entities.get(entity, Position);
    if (at !== undefined) instance.events.emit(BagThump, { at: { x: at.x, y: at.y, floor: at.floor } });
  };
  ctx.on(ItemRemoved, (instance, { entity, item }) => {
    if (inventory.item(item)?.tags.includes(MAILBAG_TAG)) thump(instance, entity as EntityId);
  });
  ctx.on(BagCaught, (instance, { entity, cleanSwap }) => {
    if (!cleanSwap) thump(instance, entity as EntityId);
  });
  ctx.on(BagFlung, (instance, { at }) => instance.events.emit(BagThump, { at }));

  // R28: a lantern for whoever comes onto a map with a road, and none on any other map.
  ctx.onPlayerArrive((instance, entity) => {
    const onRoad = roadOf(instance.map.meta.properties) !== undefined;
    lighting.setLight(entity, onRoad ? { ...LANTERN, radius: card(instance).lanternRadius } : null);
  });

  /** Sets how many bags a counter has left. A bag lies on it while there are any, and then only the bell. */
  const stock = (instance: MapInstance, counter: EntityId, village: string, bags: number): void => {
    instance.entities.set(counter, OfficeCounter, { village, bags });
    instance.entities.set(counter, Sprite, { spriteId: 'night-mail:bags', animation: bags > 0 ? 'up' : 'bell' });
  };

  // R8: every copy of a map has its own counters, full when it opens.
  const openOffices = (instance: MapInstance, bagsAt: (village: string) => number): void => {
    let total = 0;
    for (const { mapId, entity, props } of ctx.placed('office_counter')) {
      if (mapId !== instance.mapId) continue;
      const counter = instance.entities.create();
      instance.entities.set(counter, Unsaved, {});
      instance.entities.set(counter, Position, { x: entity.x, y: entity.y, floor: entity.floor, facing: 'south' });
      const bags = bagsAt(props.village);
      stock(instance, counter, props.village, bags);
      total += bags;
    }
    upBags.set(instance, total);
  };
  /**
   * Sets a copy of the map up from its night card, for the smallest crew: how
   * many are coming is known when the coach leaves. The toll gates are already there, closed.
   */
  const setOut = (instance: MapInstance): void => {
    const { features } = card(instance);
    const load = nightLoad(card(instance), SMALLEST_CREW);
    openOffices(instance, load.upBags);
    roadworks.dropBranches(instance, load.branchSites);
    if (load.sheepPerCrossing > 0) roadworks.putSheep(instance, load.sheepPerCrossing);
    if (load.biscuit) roadworks.letDogsOut(instance, [BISCUITS_KENNEL]);
    if (!features.includes('toll_gates')) for (const { entity } of roadworks.gates(instance)) roadworks.removeGate(instance, entity);
  };
  for (const instance of world.instances.list()) setOut(instance);
  ctx.onInstanceCreated(setOut);

  /** The copies whose load has been sized. Another coach on one, which only an admin can start, changes nothing. */
  const sized = new WeakSet<MapInstance>();
  /**
   * R21: adds what a bigger crew has over the smallest one, as the coach leaves.
   * Nobody can have come as far as the first office or branch by then.
   */
  const sizeToCrew = (instance: MapInstance, crewSize: number): void => {
    if (sized.has(instance)) return;
    sized.add(instance);
    const [before, load] = [nightLoad(card(instance), SMALLEST_CREW), nightLoad(card(instance), crewSize)];
    let total = upBags.get(instance) ?? 0;
    for (const counter of instance.entities.with(OfficeCounter)) {
      const { village, bags } = instance.entities.get(counter, OfficeCounter) ?? { village: '', bags: 0 };
      const more = load.upBags(village) - before.upBags(village);
      if (more > 0) stock(instance, counter, village, bags + more);
      total += more;
    }
    upBags.set(instance, total);
    roadworks.dropBranches(instance, load.branchSites.slice(before.branchSites.length));
    if (load.sheepPerCrossing !== before.sheepPerCrossing) roadworks.putSheep(instance, load.sheepPerCrossing);
    if (load.biscuit) roadworks.letDogsOut(instance, [BISCUITS_KENNEL]);
    roadworks.setBranchHold(instance, load.dragMs);
  };

  const takeBag = (instance: MapInstance, entity: EntityId, counter: EntityId): string | undefined => {
    const { village, bags } = instance.entities.get(counter, OfficeCounter) ?? { village: '', bags: 0 };
    if (carriedBag(entity) !== undefined) {
      refuseSecondBag(entity);
      return 'one_bag';
    }
    if (bags === 0) {
      instance.events.emit(NoBagsLeft, { entity, village });
      return 'none_left';
    }
    if (inventory.give(entity, UP_BAG) > 0) return 'bag_full';
    stock(instance, counter, village, bags - 1);
    instance.events.emit(BagTaken, { entity, village });
    return undefined;
  };
  // The action key takes a bag from the counter beside the player.
  roadworks.features((instance) =>
    instance.entities.with(OfficeCounter, Position).map((counter) => ({
      at: instance.entities.get(counter, Position) as FloorPoint,
      use: (entity) => takeBag(instance, entity, counter),
    })),
  );

  const { crew, ...wayHome } = crews(ctx, { carriedBag });
  const kept: Omit<RunApi, 'score'> = {
    ...coachBags(ctx, inventory, { card, carriedBag }, refuseSecondBag),
    card,
    crew,
    hasFinished: progress.hasFinished,
    nightsOpen: (player) => [...cards.values()].flatMap((c) => (c.night !== undefined && progress.isOpen(player, c) ? [c.night] : [])),
    carriedBag,
    deliver: (entity, village) => {
      const instance = world.instanceOf(entity);
      const bag = carriedBag(entity);
      if (instance === undefined || bag === undefined || bag === UP_BAG) return 'no_down_bag';
      // R23: scoring is over, so the office takes nothing more.
      if ((coach.status(instance)?.state ?? 'moving') !== 'moving') return 'run_over';
      if (bag !== `night-mail:bag_${village}`) {
        instance.events.emit(WrongBag, { entity, village, bag });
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
  const { score, settle, startAfresh } = keepScore(ctx, inventory, kept, (instance) => upBags.get(instance) ?? 0);
  startAndEnd(
    ctx,
    { card, settle, ...wayHome },
    (instance) => {
      delivered.delete(instance);
      startAfresh(instance);
      sizeToCrew(instance, crew(instance).length);
    },
    (instance, result) => {
      const { id, card } = deal(instance);
      progress.finish(instance, { id, night: card.night }, result);
    },
  );
  return { ...kept, score };
});
