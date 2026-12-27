import { PartyLeft } from '@flagstone-engine/parties/shared';
import type { EntityId, MapId, z } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { DIRECTION_OFFSETS, defineSystem, type MapInstance, PlayerControlled, Position, TransferFailedEvent } from '@flagstone-engine/sim';
import { roadOf } from '../coach/path.ts';
import { CHAIN_LENGTH } from '../coach/shared.ts';
import { putOn } from '../shared/moves.ts';
import { CrewGoesHome, type CrewMember, type RunApi, RunEnded, type runModule, TurnedAway } from './shared.ts';

/** How long a player refused at the gate takes to slide back out of it, and how soon they are told again. */
const BACK_MS = 200;
const REPEAT_MS = 3000;

export interface Crew {
  readonly crew: RunApi['crew'];
  /** A player who has just arrived but is being sent back to the yard. They start no run. */
  sentHome(entity: EntityId): boolean;
  /** Whether a copy of the road is a crew's own, which closes when they go home. */
  canGoHome(instance: MapInstance): boolean;
  /** Moves everyone on a crew's own road to the yard and closes it (R23). The map's shared copy is left alone. */
  sendHome(instance: MapInstance): void;
}

/**
 * Who a run belongs to (R3, R22), the way home (R23), and who the road has room for (R30). The
 * engine gives each party its own copy of the road, and closes a copy that has
 * been empty for 60 seconds (`emptyLifetimeMs` in flagstone.config.ts), which
 * abandons its run.
 */
export function crews(ctx: ServerContext<typeof runModule>, run: Pick<RunApi, 'carriedBag'>): Crew {
  const { world } = ctx;
  const coach = ctx.use('coach');
  const inventory = ctx.use('inventory');
  const instances = ctx.use('instances');
  const parties = ctx.use('parties');
  /** The crew of each copy's coach, by its body: a new coach is a new run. */
  const lists = new WeakMap<MapInstance, { readonly body: EntityId; readonly crew: readonly CrewMember[] }>();
  /** Copies somebody has come to through the gate. */
  const opened = new WeakSet<MapInstance>();
  const results = new WeakMap<MapInstance, z.output<typeof RunEnded.schema>>();
  const goesHome = new WeakMap<MapInstance, z.output<typeof CrewGoesHome.schema>>();
  /** Players on their way back to the yard, and what they are told there. A crew whose run is over has read its result. */
  const homeward = new Map<EntityId, string | undefined>();

  const isRoad = (instance: MapInstance): boolean => roadOf(instance.map.meta.properties) !== undefined;
  /** A crew's own copy. The map's shared copy belongs to nobody, and only tests use it. */
  const isPrivateRoad = (instance: MapInstance): boolean => isRoad(instance) && instance.instanceKey !== 'shared';
  const crew: RunApi['crew'] = (instance) => lists.get(instance)?.crew ?? [];
  const inCrew = (instance: MapInstance, entity: EntityId): boolean => {
    const character = instance.entities.get(entity, PlayerControlled)?.characterId;
    return crew(instance).some((member) => member.character === character);
  };

  ctx.system(
    defineSystem({
      id: 'run:crew',
      // On the tick the coach leaves, before anything can end the run.
      after: ['coach:drive'],
      before: ['run:result'],
      run: (instance) => {
        const body = coach.status(instance)?.entities[CHAIN_LENGTH - 1];
        if (body === undefined || lists.get(instance)?.body === body) return;
        const present = ctx.players().flatMap(({ entity, name }) => {
          const character = instance.entities.get(entity, PlayerControlled)?.characterId;
          return character === undefined ? [] : [{ character, name }];
        });
        lists.set(instance, { body, crew: present });
        results.delete(instance);
        goesHome.delete(instance);
      },
    }),
  );

  /**
   * R22: whoever logs back in on their crew's road is put in the party again.
   *
   * ENGINE-GAP: https://github.com/djcrafter999/night-mail/issues/158. The engine takes whoever logs out from their party
   * at once. Remove when it keeps a member's place for a while. Here are the characters it took on each road. Whoever
   * left by choice, or was put out, stays out.
   */
  const dropped = new WeakMap<MapInstance, Set<string>>();
  const characterOf = (instance: MapInstance, entity: EntityId): string => instance.entities.get(entity, PlayerControlled)?.characterId ?? '';
  ctx.on(PartyLeft, (instance, { entity, reason }) => {
    if (reason !== 'logout' || !isPrivateRoad(instance)) return;
    dropped.set(instance, (dropped.get(instance) ?? new Set()).add(characterOf(instance, entity as EntityId)));
  });
  // On entering and not on arriving: the browser is not on the map yet, so it opens no window for the invitation.
  ctx.onPlayerEnter((instance, entity) => {
    const away = dropped.get(instance);
    if (away?.has(characterOf(instance, entity)) !== true) return;
    const mates = ctx.players().map((player) => player.entity).filter((id) => id !== entity && world.instanceOf(id) === instance);
    // The party that goes on, or else a mate left without one when it ended.
    const leader =
      mates.map((id) => parties.leader(id)).find((id) => id !== undefined && mates.includes(id)) ??
      mates.find((id) => parties.partyOf(id) === undefined);
    if (leader === undefined || !parties.invite(leader, entity).ok || !parties.answer(entity, leader, true).ok) return;
    for (const id of [leader, entity]) away.delete(characterOf(instance, id));
  });

  // Back in after the run was abandoned or the server restarted: the engine opens a new copy where they stood.
  ctx.onPlayerEnter((instance, entity) => {
    if (!isPrivateRoad(instance) || opened.has(instance)) return;
    homeward.set(entity, 'That run is over.');
    instances.close(instance);
  });

  ctx.on(RunEnded, (instance, result) => void results.set(instance, result));
  ctx.on(CrewGoesHome, (instance, when) => void goesHome.set(instance, when));

  ctx.onPlayerArrive((instance, entity) => {
    if (!isRoad(instance)) {
      if (!homeward.has(entity)) return;
      const text = homeward.get(entity);
      homeward.delete(entity);
      // A mailbag they still carry belongs to the run they come from.
      const bag = run.carriedBag(entity);
      if (bag !== undefined) inventory.take(entity, bag);
      if (text !== undefined) ctx.notify(TurnedAway, { text }, [entity]);
      return;
    }
    if (!isPrivateRoad(instance) || homeward.has(entity)) return;
    opened.add(instance);
    if (!lists.has(instance)) return;
    if (!inCrew(instance, entity)) {
      homeward.set(entity, 'Your crew is already on the road.');
      instance.requestTransfer(entity, { map: world.config.startMap as MapId, ...world.config.startPosition });
      return;
    }
    // The run ended while they were away: they still get its result.
    const result = results.get(instance);
    if (result !== undefined) ctx.notify(RunEnded, result, [entity]);
    const when = goesHome.get(instance);
    if (when !== undefined) ctx.notify(CrewGoesHome, when, [entity]);
  });
  ctx.onPlayerLeave((_instance, entity) => void homeward.delete(entity));

  // R30: the instances module has no room for another copy. The gate puts them back a step, or they would walk on past it.
  const refusedAt = new Map<EntityId, number>();
  ctx.onPlayerLeave((_instance, entity) => void refusedAt.delete(entity));
  ctx.on(TransferFailedEvent, (instance, { entity: id, map, reason }) => {
    const entity = id as EntityId;
    const properties = world.project.maps.get(map as MapId)?.meta.properties;
    if (reason !== 'no_instance' || properties === undefined || roadOf(properties) === undefined) return;
    const at = instance.entities.get(entity, Position);
    if (at !== undefined) {
      const { x, y } = DIRECTION_OFFSETS[at.facing];
      const back = { x: at.x - x, y: at.y - y, floor: at.floor };
      if (instance.isFree(back.x, back.y, back.floor)) putOn(instance, entity, back, BACK_MS);
    }
    // Someone who keeps pushing at the gate is not told at every step.
    const last = refusedAt.get(entity);
    if (last !== undefined && world.tick - last < world.ticksFor(REPEAT_MS)) return;
    refusedAt.set(entity, world.tick);
    ctx.notify(TurnedAway, { text: 'The road is full tonight.' }, [entity]);
  });

  return {
    crew,
    sentHome: (entity) => homeward.has(entity),
    canGoHome: isPrivateRoad,
    sendHome: (instance) => {
      if (!isPrivateRoad(instance)) return;
      for (const id of instance.entities.with(PlayerControlled)) if (!homeward.has(id)) homeward.set(id, undefined);
      // Players move at the end of this tick. The module keeps the copy until all of them are out.
      instances.close(instance);
    },
  };
}
