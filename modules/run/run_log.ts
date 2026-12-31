import { type EntityId, z } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { defineSystem, type MapInstance } from '@flagstone-engine/sim';
import { GateMoved } from '../roadworks/shared.ts';
import type { NightCard } from './night_card.ts';
import type { RunScore, runModule } from './shared.ts';

const Count = z.int().nonnegative();

/**
 * What the module's store holds for a night and a crew size, under `log:<crew size>:<card ID>`: sums over their runs.
 * It names no character, so it is not progress anyone could lose. A change of shape needs a new version and code that
 * reads the old one.
 */
const TotalsSchema = z.strictObject({
  version: z.literal(1),
  runs: Count,
  atQuay: Count,
  /** All the bags on the road, up and down, and what became of them. The rest were left lying, carried or never fetched. */
  bags: Count,
  aboard: Count,
  delivered: Count,
  lost: Count,
  cleanSwaps: Count,
  /** How many runs ended at each place: what stopped the coach, and the road tile it lay on. */
  stops: z.record(z.string(), Count),
  /** For each toll gate, the least time it stood open before the horses came to it. */
  gates: z.record(z.string(), z.strictObject({ roadTile: Count, tightestMs: Count })),
});
export type Totals = z.output<typeof TotalsSchema>;

/** One run that reached the quay or was stopped. */
export interface LoggedRun extends Pick<RunScore, 'atQuay' | 'bags' | 'aboard' | 'delivered' | 'lost' | 'cleanSwaps'> {
  readonly stop?: string | undefined;
  readonly gates: Totals['gates'];
}

const NONE: Totals = { version: 1, runs: 0, atQuay: 0, bags: 0, aboard: 0, delivered: 0, lost: 0, cleanSwaps: 0, stops: {}, gates: {} };

/** The totals after another run. */
export function totalsAfter(totals: Totals | undefined, run: LoggedRun): Totals {
  const old = totals ?? NONE;
  const gates = { ...old.gates };
  for (const [name, gate] of Object.entries(run.gates))
    gates[name] = { ...gate, tightestMs: Math.min(gate.tightestMs, gates[name]?.tightestMs ?? Infinity) };
  return {
    version: 1,
    runs: old.runs + 1,
    atQuay: old.atQuay + (run.atQuay ? 1 : 0),
    bags: old.bags + run.bags,
    aboard: old.aboard + run.aboard,
    delivered: old.delivered + run.delivered,
    lost: old.lost + run.lost,
    cleanSwaps: old.cleanSwaps + run.cleanSwaps,
    stops: run.stop === undefined ? old.stops : { ...old.stops, [run.stop]: (old.stops[run.stop] ?? 0) + 1 },
    gates,
  };
}

/** A row of the log: the totals of one night and crew size. */
export interface LogRow {
  readonly night: string;
  readonly crew: number;
  readonly totals: Totals;
}

/** Columns lined up with spaces: the first to the left, the others to the right. */
function table(rows: readonly (readonly string[])[]): string {
  const widths = (rows[0] ?? []).map((_, column) => Math.max(...rows.map((row) => (row[column] ?? '').length)));
  return rows
    .map((row) => row.map((cell, i) => (i === 0 ? cell.padEnd(widths[i] ?? 0) : cell.padStart(widths[i] ?? 0))).join('  '))
    .join('\n');
}

/** What the admin command prints. */
export function logText(rows: readonly LogRow[]): string {
  if (rows.length === 0) return 'No run has ended yet.';
  const runs = table([
    ['Night', 'Crew', 'Runs', 'At quay', 'Stopped', 'Bags', 'Aboard', 'Delivered', 'Lost', 'Left', 'Clean swaps'],
    ...rows.map(({ night, crew, totals: t }) => [
      night,
      ...[crew, t.runs, t.atQuay, t.runs - t.atQuay, t.bags, t.aboard, t.delivered, t.lost, t.bags - t.aboard - t.delivered - t.lost, t.cleanSwaps].map(String),
    ]),
  ]);
  const parts = [runs];

  const stops = rows.flatMap(({ night, crew, totals }) =>
    Object.entries(totals.stops)
      .sort(([, a], [, b]) => b - a)
      .map(([place, times]) => [night, String(crew), String(times), place]),
  );
  if (stops.length > 0) {
    // The place comes last and is not lined up, because places differ much in length.
    const counts = table([['Night', 'Crew', 'Runs'], ...stops.map((row) => row.slice(0, 3))]).split('\n');
    parts.push(['What stopped the coach', ...counts.map((line, i) => `${line}  ${i === 0 ? 'Stopped at' : stops[i - 1]?.[3]}`)].join('\n'));
  }

  const roadTiles = new Map(rows.flatMap(({ totals }) => Object.entries(totals.gates).map(([name, { roadTile }]) => [name, roadTile] as const)));
  const names = [...roadTiles.keys()].sort((a, b) => (roadTiles.get(a) ?? 0) - (roadTiles.get(b) ?? 0));
  if (names.length > 0)
    parts.push(
      `Tightest gates: seconds a gate had stood open when the horses came to it\n${table([
        ['Night', 'Crew', ...names],
        ...rows.map(({ night, crew, totals }) => [
          night,
          String(crew),
          ...names.map((name) => {
            const gate = totals.gates[name];
            return gate === undefined ? '-' : (gate.tightestMs / 1000).toFixed(1);
          }),
        ]),
      ])}`,
    );
  return parts.join('\n\n');
}

export interface RunLog {
  /** A coach sets off on a copy of the road. */
  startAfresh(instance: MapInstance): void;
  /** A run is over: adds it to the totals of its night and crew size. */
  record(instance: MapInstance, cardId: string, crewSize: number, result: RunScore): void;
}

/** Counts how runs end, by night and crew size, for tuning the nights. `run:log` prints it. */
export function runLog(ctx: ServerContext<typeof runModule>): RunLog {
  const { store } = ctx;
  const coach = ctx.use('coach');
  const roadworks = ctx.use('roadworks');
  const cards = ctx.content('night_cards');
  const PREFIX = 'log:';
  const read = (key: string): Totals | undefined => {
    const saved = store.get(key);
    return saved === undefined ? undefined : TotalsSchema.parse(saved);
  };
  // Totals of a shape this version cannot read stop the server here, and not at the end of somebody's run.
  for (const key of store.keys(PREFIX)) read(key);

  /** The tick each open gate opened on. The crew may open the first before the coach leaves. */
  const opened = new WeakMap<MapInstance, Map<EntityId, number>>();
  ctx.on(GateMoved, (instance, { gate, open }) => {
    const gates = opened.get(instance) ?? new Map<EntityId, number>();
    opened.set(instance, gates);
    if (open) gates.set(gate as EntityId, instance.tick);
    else gates.delete(gate as EntityId);
  });

  /** The gates the coach has come to on each copy. */
  const passed = new WeakMap<MapInstance, Totals['gates']>();
  ctx.system(
    defineSystem({
      id: 'run:gateMargins',
      after: ['coach:drive'],
      before: ['run:result'],
      run: (instance) => {
        const status = coach.status(instance);
        const open = opened.get(instance);
        if (status?.state !== 'moving' || open === undefined || open.size === 0) return;
        for (const { entity, name, roadTile } of roadworks.gates(instance)) {
          const since = open.get(entity);
          // The coach has just moved, so a coach still on the go one tile short of the gate is stepping through it.
          if (since === undefined || status.tile !== roadTile - 1 || passed.get(instance)?.[name] !== undefined) continue;
          const tightestMs = Math.round(((instance.tick - since) * 1000) / ctx.world.tickRate);
          passed.set(instance, { ...passed.get(instance), [name]: { roadTile, tightestMs } });
        }
      },
    }),
  );

  const rows = (): LogRow[] => {
    const nightOf = (card: NightCard | undefined): number => card?.night ?? 0;
    return store
      .keys(PREFIX)
      .flatMap((key) => {
        const [, size = '', ...id] = key.split(':');
        const totals = read(key);
        const card = cards.get(id.join(':'));
        return totals === undefined ? [] : [{ night: card?.name ?? id.join(':'), crew: Number(size), totals, order: nightOf(card) }];
      })
      .sort((a, b) => a.order - b.order || a.crew - b.crew);
  };
  ctx.command({
    name: 'run:log',
    role: 'admin',
    usage: '',
    description: 'Prints how runs have ended so far, by night and crew size: bags, what stopped the coach, and the tightest gates.',
    run: () => ({ ok: true, output: logText(rows()) }),
  });

  return {
    startAfresh: (instance) => void passed.delete(instance),
    record: (instance, cardId, crewSize, result) => {
      const status = coach.status(instance);
      if (crewSize === 0 || status === undefined) return;
      const { stoppedAt } = status;
      const tile = `road tile ${status.tile + 1}`;
      const stop = stoppedAt === undefined || stoppedAt === tile ? stoppedAt : `${stoppedAt}, ${tile}`;
      const key = `${PREFIX}${crewSize}:${cardId}`;
      store.set(key, totalsAfter(read(key), { ...result, stop, gates: passed.get(instance) ?? {} }));
    },
  };
}
