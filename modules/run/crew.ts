import type { EntityId, MapId, z } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { defineSystem, type MapInstance, PlayerControlled, TransferFailedEvent } from '@flagstone-engine/sim';
import { roadOf } from '../coach/path.ts';
import { CHAIN_LENGTH } from '../coach/shared.ts';
import { type CrewMember, type RunApi, RunEnded, type runModule, TurnedAway } from './shared.ts';

export interface Crew {
  readonly crew: RunApi['crew'];
  /** A player who has just arrived but is being sent back to the yard. They start no run. */
  sentHome(entity: EntityId): boolean;
}

/**
 * Who a run belongs to (R3, R22), and who the road has room for (R30). The
 * engine gives each party its own copy of the road, and closes a copy that has
 * been empty for 60 seconds (`emptyLifetimeMs` in flagstone.config.ts), which
 * abandons its run.
 */
export function crews(ctx: ServerContext<typeof runModule>, run: Pick<RunApi, 'carriedBag'>): Crew {
  const { world } = ctx;
  const coach = ctx.use('coach');
  const inventory = ctx.use('inventory');
  const instances = ctx.use('instances');
  /** The crew of each copy's coach, by its body: a new coach is a new run. */
  const lists = new WeakMap<MapInstance, { readonly body: EntityId; readonly crew: readonly CrewMember[] }>();
  /** Copies somebody has come to through the gate. */
  const opened = new WeakSet<MapInstance>();
  const results = new WeakMap<MapInstance, z.output<typeof RunEnded.schema>>();
  /** Players on their way back to the yard, and what they are told there. */
  const homeward = new Map<EntityId, string>();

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
      },
    }),
  );

  // Back in after the run was abandoned or the server restarted: the engine opens a new copy where they stood.
  ctx.onPlayerEnter((instance, entity) => {
    if (!isPrivateRoad(instance) || opened.has(instance)) return;
    homeward.set(entity, 'That run is over.');
    instances.close(instance);
  });

  ctx.on(RunEnded, (instance, result) => void results.set(instance, result));

  ctx.onPlayerArrive((instance, entity) => {
    if (!isRoad(instance)) {
      const text = homeward.get(entity);
      if (text === undefined) return;
      homeward.delete(entity);
      // A mailbag they still carry belongs to the run they lost.
      const bag = run.carriedBag(entity);
      if (bag !== undefined) inventory.take(entity, bag);
      ctx.notify(TurnedAway, { text }, [entity]);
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
  });
  ctx.onPlayerLeave((_instance, entity) => void homeward.delete(entity));

  // R30: the instances module has no room for another copy, so the gate leaves them in the yard.
  ctx.on(TransferFailedEvent, (_instance, { entity, map, reason }) => {
    const properties = world.project.maps.get(map as MapId)?.meta.properties;
    if (reason !== 'no_instance' || properties === undefined || roadOf(properties) === undefined) return;
    ctx.notify(TurnedAway, { text: 'The road is full tonight.' }, [entity as EntityId]);
  });

  return { crew, sentHome: (entity) => homeward.has(entity) };
}
