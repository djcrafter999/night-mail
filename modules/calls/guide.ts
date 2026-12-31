import { GroundItem } from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/parties/shared';
import type { EntityId, z } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { defineSystem, type MapInstance, PlayerControlled, Position } from '@flagstone-engine/sim';
import { roadOf } from '../coach/path.ts';
import { HornBlown } from '../coach/shared.ts';
import { MailPost, NightBoardView, OfficeCounter, RunEnded } from '../run/shared.ts';
import { eighth, type GuideVillage, nextStep, type Practice, towards } from './guide_steps.ts';
import { nearestOnRoad } from './road_line.ts';
import { type callsModule, Guide } from './shared.ts';

/** How often the line is made again. */
const EVERY_MS = 500;

const BAG_ID = 'night-mail:bag_';

type Line = z.output<typeof Guide.schema>;
const NOTHING: Line = { text: '', toward: null };

/**
 * The line that tells a new player what to do next: in the yard until they have finished a night, and on a practice
 * run (R29) all the way to the quay. On a night with a crew nobody is told anything: there the crew has to find out.
 */
export function guide(ctx: ServerContext<typeof callsModule>): void {
  const { world } = ctx;
  const coach = ctx.use('coach');
  const roadworks = ctx.use('roadworks');
  const run = ctx.use('run');

  /** The characters who have seen a practice run to its end since the server started. */
  const practised = new Set<string>();
  /** The road tile of the coach's leaders at the last horn call, on each copy of the road. */
  const heard = new WeakMap<MapInstance, number>();
  ctx.on(HornBlown, (instance) => {
    const status = coach.status(instance);
    if (status !== undefined) heard.set(instance, status.tile);
  });
  ctx.on(RunEnded, (instance, { practice }) => {
    if (!practice) return;
    for (const id of instance.entities.with(PlayerControlled)) {
      const character = instance.entities.get(id, PlayerControlled)?.characterId;
      if (character !== undefined) practised.add(character);
    }
  });

  /** The middle of the way out of each map with a night board. */
  const gates = new Map<string, { x: number; y: number } | undefined>();
  const gateOf = ({ mapId }: MapInstance) => {
    if (!gates.has(mapId)) {
      const portals = (world.project.maps.get(mapId)?.entities ?? []).filter(({ type }) => type === 'portal');
      const middle = portals[Math.floor(portals.length / 2)];
      gates.set(mapId, middle && { x: middle.x, y: middle.y });
    }
    return gates.get(mapId);
  };

  const inYard = (instance: MapInstance, player: EntityId): Line | null => {
    const view = instance.entities.get(player, NightBoardView);
    const me = instance.entities.get(player, Position);
    const out = gateOf(instance);
    if (view === undefined || me === undefined || out === undefined || run.hasFinished(player)) return null;
    if (!view.alone)
      return {
        text: `${view.leader === null ? 'Pick' : `${view.leader} picks`} the night at the blue board by the inn door, with E. Then go out by the yard gate, all of you.`,
        toward: null,
      };
    const toward = eighth(me, out);
    return practised.has(instance.entities.get(player, PlayerControlled)?.characterId ?? '')
      ? { text: "For a real night, make a crew: press P and type a friend's name. Or go out by the yard gate again, for more practice.", toward }
      : { text: 'Go out by the yard gate, on the pale road, for a practice run on your own. Friends here? Press P first.', toward };
  };

  /** Where each village begins and ends never changes, and is slow to look up. */
  const limits = new WeakMap<MapInstance, ReturnType<typeof run.villages>>();
  const limitsOn = (instance: MapInstance) => {
    const known = limits.get(instance) ?? run.villages(instance);
    limits.set(instance, known);
    return known;
  };
  const villagesOn = (instance: MapInstance): GuideVillage[] => {
    const waiting = run.coachBags(instance)?.waiting;
    const posts = instance.entities.with(MailPost, Position).map((id) => ({ ...instance.entities.get(id, MailPost), at: instance.entities.get(id, Position) }));
    const counters = instance.entities.with(OfficeCounter, Position).map((id) => ({ ...instance.entities.get(id, OfficeCounter), at: instance.entities.get(id, Position) }));
    return limitsOn(instance).flatMap(({ village, ...ends }) => {
      const post = posts.find((p) => p.village === village && p.inUse);
      const from = post ?? counters.find((c) => c.village === village);
      if (from?.at === undefined) return [];
      return [{ village, ...ends, waiting: waiting?.includes(village) ?? true, bags: from.bags ?? 0, atPost: post !== undefined, at: from.at }];
    });
  };

  const onRoad = (instance: MapInstance, player: EntityId): Line | null => {
    const road = roadOf(instance.map.meta.properties);
    const me = instance.entities.get(player, Position);
    const status = coach.status(instance);
    // Only practice has a card that is not on the night board. Once the run is over, the way-bill has the word.
    if (road === undefined || me === undefined || run.card(instance).night !== undefined) return null;
    if (status !== undefined && status.state !== 'moving') return null;
    const practice: Practice = {
      me,
      roadTile: nearestOnRoad(road, [], me).roadTile,
      bag: run.carriedBag(player, instance)?.slice(BAG_ID.length),
      heard: status && heard.get(instance),
      coach: status?.tile,
      gates: roadworks.gates(instance).flatMap(({ entity, name, roadTile, state }) => {
        const at = instance.entities.get(entity, Position);
        return at === undefined ? [] : [{ name, roadTile, state, at }];
      }),
      villages: villagesOn(instance),
      dropped: instance.entities.with(GroundItem, Position).flatMap((id) => {
        const village = instance.entities.get(id, GroundItem)?.item?.slice(BAG_ID.length);
        const at = instance.entities.get(id, Position);
        return village === undefined || village === 'up' || at === undefined ? [] : [{ village, at }];
      }),
    };
    const step = nextStep(practice);
    return { text: step.text, toward: towards(road, practice, step) ?? null };
  };

  /** The tick of every half second each copy has its turn on. Each has another, or 100 practice runs would all fall on one tick. */
  const turns = new WeakMap<MapInstance, number>();
  const everyTicks = world.ticksFor(EVERY_MS);
  let copies = 0;
  ctx.system(
    defineSystem({
      id: 'calls:guide',
      after: ['roadworks:gates', 'coach:horn'],
      run: (instance) => {
        let turn = turns.get(instance);
        if (turn === undefined) turns.set(instance, (turn = copies++ % everyTicks));
        if (instance.tick % everyTicks !== turn) return;
        for (const player of instance.entities.with(PlayerControlled, Position)) {
          const line = inYard(instance, player) ?? onRoad(instance, player) ?? NOTHING;
          const now = instance.entities.get(player, Guide) ?? NOTHING;
          if (now.text !== line.text || now.toward !== line.toward) instance.entities.set(player, Guide, line);
        }
      },
    }),
  );
}
