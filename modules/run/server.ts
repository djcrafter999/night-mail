import { Bag, ItemRemoved, PickUpIntent } from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/lighting/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { type MapInstance, Position } from '@flagstone-engine/sim';
import { roadOf } from '../coach/path.ts';
import { BISCUITS_KENNEL, CRUMBS_KENNEL } from '../roadworks/shared.ts';
import { adminCommands } from './admin_commands.ts';
import { coachBags } from './coach_bags.ts';
import { crews } from './crew.ts';
import { nightLoad, SMALLEST_CREW } from './crew_size.ts';
import { crewsBoard } from './crews_board.ts';
import { nightBoard } from './night_board.ts';
import { nightProgress } from './night_progress.ts';
import { type DealtCard, dealCard, rollOf } from './roll.ts';
import { runLog } from './run_log.ts';
import {
  BagCaught,
  BagDelivered,
  BagFlung,
  BagThump,
  DELIVERY_POINTS,
  type Delivery,
  LANTERN,
  MAILBAG_TAG,
  type RunApi,
  runModule,
  SecondBagRefused,
  UP_BAG,
  WrongBag,
} from './shared.ts';
import { noticeWall } from './notice_wall.ts';
import { offices } from './offices.ts';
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
  const { nightFor, addRunCommands } = adminCommands(ctx, progress);
  const bestCrews = crewsBoard(ctx, progress);
  const log = runLog(ctx);
  noticeWall(ctx, progress);
  /** The villages with an office on a map, in the order the road comes to them. */
  const villagesOn = (instance: MapInstance) =>
    ctx
      .placed('office_counter')
      .filter(({ mapId }) => mapId === instance.mapId)
      .flatMap(({ props: { village } }) => {
        const signs = ctx.placed('village_sign').filter(({ mapId, props }) => mapId === instance.mapId && props.village === village);
        const [sign] = signs;
        if (sign === undefined) return [];
        return [{ village, name: sign.props.name, roadTile: signs.reduce((sum, { props }) => sum + props.roadTile, 0) / signs.length }];
      })
      .sort((a, b) => a.roadTile - b.roadTile);
  /** The card of each copy of the map, kept as it was when the copy opened: rolled then, if it is one that rolls. */
  const dealt = new WeakMap<MapInstance, { readonly id: string; readonly card: DealtCard }>();
  const deal = (instance: MapInstance): { readonly id: string; readonly card: DealtCard } => {
    const known = dealt.get(instance);
    if (known !== undefined) return known;
    const id = nightFor(instance) ?? chosenFor(instance) ?? config.card;
    const found = cards.get(id);
    if (found === undefined) throw new Error(`There is no night card ${id}.`);
    const villages = villagesOn(instance).map(({ village }) => village);
    const fresh = { id, card: dealCard(found, villages, instance.rng) };
    dealt.set(instance, fresh);
    return fresh;
  };
  const card = (instance: MapInstance): DealtCard => deal(instance).card;
  /** The villages that have had their down bag, on each copy of the map. */
  const delivered = new WeakMap<MapInstance, string[]>();

  const carriedBag: RunApi['carriedBag'] = (entity, on = world.instanceOf(entity)) =>
    on?.entities
      .get(entity, Bag)
      ?.slots.find((s) => s !== null && inventory.item(s.item)?.tags.includes(MAILBAG_TAG))?.item;

  const refuseSecondBag = (entity: EntityId): void =>
    ctx.notify(SecondBagRefused, { text: "You've only two arms." }, [entity]);

  // R7: one bag each. The only things to pick up in this game are mailbags.
  ctx.guard(PickUpIntent, (_instance, entity) => {
    if (carriedBag(entity) === undefined) return undefined;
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

  /** Hands in the down bag a character carries, on the doorstep or at the mail post. */
  const deliver = (entity: EntityId, village: string, atPost = false): Delivery => {
    const instance = world.instanceOf(entity);
    const bag = carriedBag(entity);
    if (instance === undefined || bag === undefined || bag === UP_BAG) return 'no_down_bag';
    // R23: scoring is over, so the post takes nothing more.
    if ((coach.status(instance)?.state ?? 'moving') !== 'moving') return 'run_over';
    if (bag !== `night-mail:bag_${village}`) {
      // At the mail post there is no postmaster to say so.
      if (!atPost) instance.events.emit(WrongBag, { entity, village, bag });
      return 'wrong_village';
    }
    inventory.take(entity, bag);
    delivered.set(instance, [...(delivered.get(instance) ?? []), village]);
    instance.events.emit(BagDelivered, { entity, village, points: DELIVERY_POINTS, ...(atPost && { atPost }) });
    return 'delivered';
  };
  const post = offices(ctx, inventory, { carriedBag }, refuseSecondBag, (entity, village) => {
    const came = deliver(entity, village, true);
    return came === 'delivered' ? undefined : came;
  });

  /**
   * Sets a copy of the map up from its night card, for the smallest crew: how
   * many are coming is known when the coach leaves. The toll gates are already there, closed.
   */
  const setOut = (instance: MapInstance): void => {
    const { features, forks, swingBars, lampMs } = card(instance);
    const load = nightLoad(card(instance), SMALLEST_CREW);
    post.open(instance, load.upBags);
    roadworks.dropBranches(instance, load.branchSites);
    if (load.sheepPerCrossing > 0) roadworks.putSheep(instance, load.sheepPerCrossing);
    if (load.biscuit) roadworks.letDogsOut(instance, [BISCUITS_KENNEL]);
    if (load.crumb) roadworks.letDogsOut(instance, [CRUMBS_KENNEL]);
    for (const fork of ['hobbs', 'gallows'] as const)
      roadworks.setFork(instance, `fork_${fork}`, { open: forks[fork], bar: swingBars.includes(fork) });
    if (lampMs !== undefined) roadworks.putLamps(instance, lampMs);
    if (!features.includes('toll_gates')) for (const { entity } of roadworks.gates(instance)) roadworks.removeGate(instance, entity);
  };
  for (const instance of world.instances.list()) setOut(instance);
  ctx.onInstanceCreated(setOut);

  /** The copies whose load has been sized. Another coach on one, which only an admin can start, changes nothing. */
  const sized = new WeakSet<MapInstance>();
  /** The road tiles where a branch lay on each copy when its coach left. */
  const fallen = new WeakMap<MapInstance, readonly number[]>();
  /**
   * R21: adds what a bigger crew has over the smallest one, as the coach leaves, and shuts the offices whose mail post is used.
   * Nobody can have come as far as the first office or branch by then.
   */
  const sizeToCrew = (instance: MapInstance, crewSize: number): void => {
    if (sized.has(instance)) return;
    sized.add(instance);
    const [before, load] = [nightLoad(card(instance), SMALLEST_CREW), nightLoad(card(instance), crewSize)];
    post.add(instance, (village) => load.upBags(village) - before.upBags(village));
    // The smaller the crew, the more posts. No run changes back, so none is in use until the crew is known.
    post.usePosts(instance, load.mailPosts);
    roadworks.dropBranches(instance, load.branchSites.slice(before.branchSites.length));
    fallen.set(instance, roadworks.branches(instance).map(({ roadTile }) => roadTile));
    if (load.sheepPerCrossing !== before.sheepPerCrossing) roadworks.putSheep(instance, load.sheepPerCrossing);
    if (load.biscuit) roadworks.letDogsOut(instance, [BISCUITS_KENNEL]);
    roadworks.setBranchHold(instance, load.dragMs);
  };

  const { crew, ...wayHome } = crews(ctx, { carriedBag });
  addRunCommands(wayHome);
  const kept: Omit<RunApi, 'score'> = {
    ...coachBags(ctx, inventory, { card, carriedBag }, refuseSecondBag),
    card,
    crew,
    hasFinished: progress.hasFinished,
    hasFinishedNight: progress.hasFinishedNight,
    nightsOpen: (player) => [...cards.values()].flatMap((c) => (c.night !== undefined && progress.isOpen(player, c) ? [c.night] : [])),
    carriedBag,
    deliver: (entity, village) => deliver(entity, village),
    stepOnDoorstep: (entity, village) => {
      const instance = world.instanceOf(entity);
      if (instance === undefined || !post.isShut(instance, village)) return deliver(entity, village);
      if ((carriedBag(entity) ?? UP_BAG) !== UP_BAG) post.sayShut(entity);
      return 'shut';
    },
    deliveries: (instance) => {
      const villages = delivered.get(instance) ?? [];
      return { villages, points: villages.length * DELIVERY_POINTS };
    },
  };
  const { score, settle, startAfresh } = keepScore(ctx, inventory, kept, post.upBags);
  startAndEnd(
    ctx,
    {
      card,
      settle,
      ...wayHome,
      roll: (instance) => rollOf(card(instance), fallen.get(instance) ?? [], villagesOn(instance)),
    },
    (instance) => {
      delivered.delete(instance);
      startAfresh(instance);
      log.startAfresh(instance);
      sizeToCrew(instance, crew(instance).length);
    },
    (instance, result) => {
      // An admin has moved the coach: the run is shown, and counts for nothing.
      if (coach.status(instance)?.moved) return;
      const { id, card } = deal(instance);
      const night = { id, night: card.night };
      progress.finish(instance, night, result);
      bestCrews.record(instance, night, result, crew(instance));
      // The shared copy is no crew's road: only tests and admins run a coach there.
      if (wayHome.canGoHome(instance)) log.record(instance, id, crew(instance).length, result);
    },
  );
  return { ...kept, score };
});
