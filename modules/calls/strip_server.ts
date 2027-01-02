import type { EntityId, z } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { defineSystem, type FloorPoint, type MapInstance, PlayerControlled, Position } from '@flagstone-engine/sim';
import { type Fork, roadOf } from '../coach/path.ts';
import { HornBlown } from '../coach/shared.ts';
import { forksAndBridges, nearestOnRoad } from './road_line.ts';
import { type callsModule, StripCrew, StripRoad } from './shared.ts';

/** How often the crew's dots move. In that time a runner covers less than two pixels of the strip. */
const CREW_EVERY_MS = 500;

/** What every mailbag's item ID begins with. */
const BAG_ID = 'night-mail:bag_';

type Road = z.output<typeof StripRoad.schema>;
type Dots = z.output<typeof StripCrew.schema>;

/** What the route strip shows on one copy of the road. */
interface Strip {
  /** The tick of every half second this copy's dots move on. Each copy has another, or 20 crews' dots would all fall on one tick. */
  readonly turn: number;
  /** The leaders' road tile at the last horn call. */
  coach: number | null;
  coachOtherWay: boolean;
  /** The characters who have come to this copy, in that order: it gives each a colour that stays theirs. */
  readonly seats: string[];
  /** What each of the crew carried when the dots were last made. */
  carried: string;
  /** The components as they are now, and what they were made from: the same object until something changes. */
  road: { readonly key: string; readonly value: Road } | undefined;
  crew: { readonly key: string; readonly value: Dots } | undefined;
}

/**
 * The server's part of the route strip. Each player on the road has two components only they are sent: the
 * road with its marks and the coach, and the crew's dots, which change far more often.
 */
export function routeStrip(ctx: ServerContext<typeof callsModule>): void {
  const { world } = ctx;
  const coach = ctx.use('coach');
  const roadworks = ctx.use('roadworks');
  const run = ctx.use('run');
  const strips = new WeakMap<MapInstance, Strip>();
  const dotTicks = world.ticksFor(CREW_EVERY_MS);
  let copies = 0;
  /** What each player was sent last. */
  const sent = new Map<EntityId, { road?: Road; crew?: Dots }>();

  const stripOf = (instance: MapInstance): Strip => {
    let strip = strips.get(instance);
    if (strip === undefined) {
      strip = { turn: copies++ % dotTicks, coach: null, coachOtherWay: false, seats: [], carried: '', road: undefined, crew: undefined };
      strips.set(instance, strip);
    }
    return strip;
  };

  // R24: the only thing that moves the coach's marker. The place in the horn's sound is not the coach's (issue 90).
  ctx.on(HornBlown, (instance) => {
    const status = coach.status(instance);
    Object.assign(stripOf(instance), { coach: status?.tile ?? null, coachOtherWay: status?.otherWay ?? false });
  });

  /** What of a road never changes: it is as it was when the first player came to that copy. */
  const lies = new WeakMap<MapInstance, Pick<Road, 'length' | 'villages' | 'forks' | 'bridges'> & { readonly ways: readonly Fork[] }>();
  const lieOf = (instance: MapInstance, road: readonly FloorPoint[]) => {
    const known = lies.get(instance);
    if (known !== undefined) return known;
    const { forks, bridges } = forksAndBridges(instance.map.meta.properties);
    const lie = {
      length: road.length - 1,
      villages: run.villages(instance).map(({ name, near, far }) => ({ name, near, far })),
      forks: forks.map(({ name, roadTile, path }) => ({ name, from: roadTile, to: roadTile + path.length - 1 })),
      bridges: [...bridges],
      ways: forks,
    };
    lies.set(instance, lie);
    return lie;
  };

  const bagOf = (entity: EntityId, instance: MapInstance): string | null => run.carriedBag(entity, instance)?.slice(BAG_ID.length) ?? null;

  const crewNow = (
    instance: MapInstance,
    players: readonly { readonly entity: EntityId; readonly name: string }[],
    { seats }: Strip,
    road: readonly FloorPoint[],
    forks: readonly Fork[],
  ): Dots => ({
    dots: players.flatMap(({ entity, name }) => {
      const at = instance.entities.get(entity, Position);
      const character = instance.entities.get(entity, PlayerControlled)?.characterId;
      if (at === undefined || character === undefined) return [];
      if (!seats.includes(character)) seats.push(character);
      return [{ entity, name, seat: seats.indexOf(character), ...nearestOnRoad(road, forks, at), bag: bagOf(entity, instance) }];
    }),
  });

  ctx.system(
    defineSystem({
      id: 'calls:strip',
      // Once the gates have moved and the guard has blown.
      after: ['roadworks:gates', 'coach:horn'],
      run: (instance) => {
        const road = roadOf(instance.map.meta.properties);
        if (road === undefined || !world.instances.hasPlayers(instance)) return;
        const strip = stripOf(instance);
        // Every copy does this every tick, so it asks the copy: `world.instanceOf` looks through all of them.
        const players = ctx.players().filter(({ entity, online }) => online && instance.entities.exists(entity));
        const { ways, ...lie } = lieOf(instance, road);
        const bars = roadworks.gates(instance).map(({ entity, name, roadTile, state }) => ({ gate: entity, name, roadTile, state }));
        const washouts = roadworks.bars(instance).map(({ name, washout }) => ({ name, ...washout }));
        const key = JSON.stringify([strip.coach, strip.coachOtherWay, bars, washouts]);
        if (strip.road?.key !== key) strip.road = { key, value: { ...lie, coach: strip.coach, coachOtherWay: strip.coachOtherWay, bars, washouts } };
        const isNew = players.some(({ entity }) => sent.get(entity)?.crew === undefined);
        // A dot can wait half a second to move, but a bag shows at once.
        const carried = JSON.stringify(players.map(({ entity }) => bagOf(entity, instance)));
        if (isNew || carried !== strip.carried || instance.tick % dotTicks === strip.turn) {
          strip.carried = carried;
          const value = crewNow(instance, players, strip, road, ways);
          const key = JSON.stringify(value);
          if (strip.crew?.key !== key) strip.crew = { key, value };
        }
        for (const { entity } of players) {
          const last = sent.get(entity) ?? {};
          if (last.road !== strip.road.value) instance.entities.set(entity, StripRoad, strip.road.value);
          if (strip.crew !== undefined && last.crew !== strip.crew.value) instance.entities.set(entity, StripCrew, strip.crew.value);
          sent.set(entity, { road: strip.road.value, ...(strip.crew !== undefined && { crew: strip.crew.value }) });
        }
      },
    }),
  );
  // Whoever comes back, or to another copy, is sent it all again.
  ctx.onPlayerArrive((_instance, player) => void sent.delete(player));
  ctx.onPlayerLeave((_instance, player) => void sent.delete(player));
}
