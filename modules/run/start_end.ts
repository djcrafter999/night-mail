import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { defineSystem, type MapInstance, PlayerControlled } from '@flagstone-engine/sim';
import { behindStart, roadOf } from '../coach/path.ts';
import { CHAIN_LENGTH } from '../coach/shared.ts';
import { putOn } from '../shared/moves.ts';
import type { Crew } from './crew.ts';
import type { rollOf } from './roll.ts';
import type { keepScore } from './score.ts';
import {
  CLOCK_STRIKES_MS,
  ClockStrikes,
  CoachLeaves,
  CrewGoesHome,
  HEAD_START_MS,
  RESULT_MS,
  type RunApi,
  type RunScore,
  RunEnded,
  type runModule,
} from './shared.ts';

/** How long a player who stands where the coach appears takes to slide aside. */
const ASIDE_MS = 200;

/** The start of a run, 30 seconds after the first player arrives (R3), its result (R19), and the way home (R23). */
export function startAndEnd(
  ctx: ServerContext<typeof runModule>,
  run: Pick<RunApi, 'card'> & {
    /** What a rolled night rolled on a copy of the road, for the result. */
    readonly roll: (instance: MapInstance) => ReturnType<typeof rollOf>;
  } & Pick<Crew, 'sentHome' | 'sendHome' | 'canGoHome'> & Pick<ReturnType<typeof keepScore>, 'settle'>,
  /** Called when a copy of the road gets a coach, before anything is scored with it. */
  onNewCoach: (instance: MapInstance) => void,
  /** Called once when a run is over, just before everyone is told. */
  onEnd: (instance: MapInstance, result: RunScore) => void,
): void {
  const { world } = ctx;
  const coach = ctx.use('coach');
  /** The tick the coach leaves on, for each copy of the road somebody has come to. */
  const leaves = new WeakMap<MapInstance, number>();
  /** The coach of each copy, by its body, and the tick its result was shown on. */
  const runs = new WeakMap<MapInstance, { readonly body: EntityId; endedOn: number | undefined }>();

  ctx.onPlayerArrive((instance, player) => {
    if (roadOf(instance.map.meta.properties) === undefined || coach.status(instance) !== undefined || run.sentHome(player)) return;
    const tick = leaves.get(instance) ?? world.tick + world.ticksFor(HEAD_START_MS);
    leaves.set(instance, tick);
    ctx.notify(CoachLeaves, { atMs: (tick * 1000) / world.tickRate }, [player]);
  });

  /** Players on the three tiles the coach starts on slide to the verge, or it could not leave on time. */
  const clearStart = (instance: MapInstance): void => {
    const path = roadOf(instance.map.meta.properties) ?? [];
    const [body, wheelers] = behindStart(path);
    const start = { ...wheelers, x: 2 * wheelers.x - body.x, y: 2 * wheelers.y - body.y };
    // Across the road, two tiles from its middle.
    const [dx, dy] = [2 * (wheelers.y - body.y), 2 * (wheelers.x - body.x)];
    for (const { x, y, floor } of [body, wheelers, start])
      for (const id of [...instance.index.at(x, y, floor)]) {
        if (!instance.entities.has(id, PlayerControlled)) continue;
        const aside = instance.findFreeTile({ x: x + dx, y: y + dy, floor });
        if (aside !== null) putOn(instance, id, aside, ASIDE_MS);
      }
  };

  ctx.system(
    defineSystem({
      id: 'run:start',
      // Before the coach's own system, so that it leaves on this very tick.
      after: ['core:movement'],
      before: ['coach:drive'],
      run: (instance) => {
        const tick = leaves.get(instance);
        // A coach an admin has already sent off is this copy's coach.
        if (tick === undefined || coach.status(instance) !== undefined) return;
        if (instance.tick === tick - instance.ticksFor(CLOCK_STRIKES_MS)) {
          const [start] = roadOf(instance.map.meta.properties) ?? [];
          if (start !== undefined) instance.events.emit(ClockStrikes, { at: start });
        }
        if (instance.tick !== tick) return;
        if (!world.instances.hasPlayers(instance)) {
          // Everyone left during the count: there is no crew, and the next to arrive starts a new count.
          leaves.delete(instance);
          return;
        }
        clearStart(instance);
        coach.startOnRoad(instance, run.card(instance).paceMs);
      },
    }),
  );

  ctx.system(
    defineSystem({
      id: 'run:result',
      after: ['coach:drive', 'run:fling', 'run:lost'],
      run: (instance) => {
        const status = coach.status(instance);
        const body = status?.entities[CHAIN_LENGTH - 1];
        if (status === undefined || body === undefined) return;
        let current = runs.get(instance);
        if (current?.body !== body) {
          current = { body, endedOn: undefined };
          runs.set(instance, current);
          onNewCoach(instance);
        }
        if (status.state === 'moving') return;
        const resultTicks = instance.ticksFor(RESULT_MS);
        if (current.endedOn !== undefined) {
          // Asked every tick until the copy is gone, so that nobody who comes in late is left on it.
          if (instance.tick >= current.endedOn + resultTicks) run.sendHome(instance);
          return;
        }
        current.endedOn = instance.tick;
        const result = run.settle(instance);
        if (result === undefined) return;
        onEnd(instance, result);
        const { atQuay: _, bags: __, ...counts } = result;
        const roll = run.roll(instance);
        instance.events.emit(RunEnded, {
          ...counts,
          ...(status.stoppedAt !== undefined && { stoppedAt: status.stoppedAt }),
          ...(roll !== undefined && { roll }),
          // R29: only a night on the board has lamps.
          ...(run.card(instance).night === undefined && { practice: true as const, lamp: undefined }),
          // Nor does a run whose coach an admin has moved earn one.
          ...(status.moved && { lamp: undefined }),
        });
        if (run.canGoHome(instance))
          instance.events.emit(CrewGoesHome, { atMs: ((instance.tick + resultTicks) * 1000) / world.tickRate });
      },
    }),
  );
}
