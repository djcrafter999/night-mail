import { fileURLToPath } from 'node:url';
import { PerformanceObserver } from 'node:perf_hooks';
import type { EntityId } from '@flagstone-engine/schema';
import { GameServer, openProject, SqliteStorage, startHost } from '@flagstone-engine/server';
import type { MapInstance } from '@flagstone-engine/sim';
import type { TestWorld } from '@flagstone-engine/testkit';
import { ARRIVAL } from '../../map-scripts/post_road.ts';
import type {} from '../../modules/coach/shared.ts';
import { dealtOn } from '../dealt.ts';
import type { FromServer, Phase, Second, ServerSettings, TickSummary, ToServer } from './messages.ts';

/**
 * The game as `flagstone start` serves it, on this machine only, with a watch on every tick. `run.ts` starts it. The
 * engine's own numbers (`flagstone inspect ticks`) keep one minute, and a run takes ten.
 */
const settings = JSON.parse(process.argv[2] ?? '') as ServerSettings;
const game = fileURLToPath(new URL('../..', import.meta.url));
const ROAD = 'night-mail:post_road';
const say = (message: FromServer): void => void process.send?.(message);

const { project, scripts } = await openProject(game);
if (project === null) throw new Error('The game has problems: run `npx flagstone validate`.');
const modules = (project.config.modules as [{ def: { id: string } }, object][]).map(([module, config]) =>
  // Every crew plays the fullest night without having to open it first.
  module.def.id === 'run' ? [module, { ...config, card: 'night-mail:night_5' }] : [module, config],
);
project.config = { ...project.config, modules, ...(settings.viewRadius !== undefined && { viewRadius: settings.viewRadius }) } as typeof project.config;

const log = (line: string): void => say({ t: 'log', line });
const storage = new SqliteStorage({ path: settings.db });
const server = new GameServer({ project, storage, scripts, seed: 1, log });

// The watch: what goes out, and every tick.
let bytes = 0;
const open = server.openConnection.bind(server);
server.openConnection = (conn) =>
  open({
    ...conn,
    send: (frame) => {
      bytes += typeof frame === 'string' ? frame.length : frame.byteLength;
      conn.send(frame);
    },
  });

interface Tick {
  readonly at: number;
  readonly ms: number;
  readonly phase: Phase;
  readonly full: boolean;
  readonly bytes: number;
  readonly players: number;
}
const ticks: Tick[] = [];
const seconds: Second[] = [];
let phase: Phase = 'login';
let crews: readonly (readonly string[])[] = [];
let leaders: { readonly leader: string; readonly entity: EntityId }[] = [];
const roads = (): MapInstance[] => server.world.instances.list().filter((i) => i.mapId === ROAD);
const coach = server.modules.use('coach');

const coachLeft = new Set<string>();
/** Each crew's own road, once it is on it, as `dealtOn` reads it. */
function tellDealt(everyone: boolean): void {
  for (const { leader, entity } of leaders) {
    const road = server.world.instanceOf(entity);
    if (road?.mapId !== ROAD) continue;
    // The branches fall when the coach leaves, and a runner at the first bell looks for them on that very tick.
    const left = coach.status(road) !== undefined && !coachLeft.has(leader);
    if (left) coachLeft.add(leader);
    if (!left && !everyone) continue;
    const { branches, twoBagsAt, ...rest } = dealtOn({ server } as unknown as TestWorld, { name: leader, self: () => ({ id: entity }) } as never);
    say({ t: 'dealt', leader, dealt: { ...rest, branches: branches(), twoBagsAt: twoBagsAt() } });
  }
}

const tick = server.tick.bind(server);
let sampled = { at: performance.now(), cpu: process.cpuUsage(), bytes: 0, tick: 0 };
let full = false;
server.tick = () => {
  const [at, sent] = [performance.now(), bytes];
  const result = tick();
  const now = performance.now();
  ticks.push({ at, ms: now - at, phase, full, bytes: bytes - sent, players: server.connectionCount() });
  // Between ticks, so that the watch is not in the numbers.
  if (server.world.tick % 20 === 0) {
    const copies = roads();
    full = crews.length > 0 && copies.filter((road) => coach.status(road)?.state === 'moving').length === crews.length;
    const [cpu, memory, since] = [process.cpuUsage(sampled.cpu), process.memoryUsage(), ticks.slice(sampled.tick)];
    seconds.push({
      at: Math.round(now),
      phase,
      players: server.connectionCount(),
      copies: copies.length,
      entities: server.world.instances.list().reduce((n, i) => n + i.entities.ids().length, 0),
      rssMb: Math.round(memory.rss / 2 ** 20),
      heapMb: Math.round(memory.heapUsed / 2 ** 20),
      cpu: (cpu.user + cpu.system) / 1000 / (now - sampled.at),
      bytes: bytes - sampled.bytes,
      tickMean: since.reduce((sum, t) => sum + t.ms, 0) / since.length,
      tickMax: Math.max(...since.map((t) => t.ms)),
    });
    sampled = { at: now, cpu: process.cpuUsage(), bytes, tick: ticks.length };
  }
  if (phase === 'road') tellDealt(server.world.tick % 20 === 0);
  return result;
};

let longestGcMs = 0;
new PerformanceObserver((list) => {
  for (const { duration } of list.getEntries()) longestGcMs = Math.max(longestGcMs, duration);
}).observe({ entryTypes: ['gc'] });

function summary(of: readonly Tick[]): TickSummary {
  const at = (values: number[], q: number): number => {
    const sorted = values.sort((a, b) => a - b);
    return Math.round((sorted[Math.max(0, Math.ceil(q * sorted.length) - 1)] ?? 0) * 10) / 10;
  };
  const ms = of.map((t) => t.ms);
  const gaps = of.slice(1).map((t, i) => t.at - (of[i] as Tick).at);
  const playerSeconds = of.reduce((sum, t) => sum + t.players, 0) / 20;
  return {
    ticks: of.length,
    p50: at(ms, 0.5),
    p95: at(ms, 0.95),
    p99: at(ms, 0.99),
    max: at(ms, 1),
    over: ms.filter((t) => t > 50).length,
    gapP99: at(gaps, 0.99),
    bytesPerPlayer: Math.round(of.reduce((sum, t) => sum + t.bytes, 0) / Math.max(1, playerSeconds)),
  };
}

const entityOf = (name: string): EntityId => {
  const player = server.players().find((p) => p.name === name);
  if (player === undefined) throw new Error(`${name} is not in the game.`);
  return player.entity as EntityId;
};

process.on('disconnect', () => process.exit(0));
process.on('message', (message: ToServer) => {
  if (message.t === 'phase') phase = message.phase;
  if (message.t === 'parties') {
    crews = message.crews;
    leaders = crews.map(([leader = '']) => ({ leader, entity: entityOf(leader) }));
    const parties = server.modules.use('parties');
    for (const [leader = '', ...others] of crews)
      for (const other of others) {
        const [a, b] = [entityOf(leader), entityOf(other)];
        if (!parties.invite(a, b).ok || !parties.answer(b, a, true).ok) throw new Error(`${other} could not join ${leader}.`);
      }
  }
  // All of them on one tick, as if every crew stepped through the yard gate together: a harder start than any real one.
  if (message.t === 'setOut')
    for (const name of crews.flat()) {
      const entity = entityOf(name);
      server.world.instanceOf(entity)?.requestTransfer(entity, { map: ROAD as never, x: ARRIVAL[0], y: ARRIVAL[1], floor: 0 });
    }
  if (message.t === 'report') {
    const phases = Object.fromEntries(
      (['login', 'yard', 'road', 'home'] as const).map((name) => [name, summary(ticks.filter((t) => t.phase === name))]),
    );
    say({ t: 'report', report: { phases, fullRoad: summary(ticks.filter((t) => t.full && t.phase === 'road')), seconds, longestGcMs: Math.round(longestGcMs), tickMs: ticks.map((t) => Math.round(t.ms * 10) / 10) } });
  }
});

const host = await startHost({ server, gameDir: game, port: 0, host: '127.0.0.1', log, mode: 'production' });
const tokens: Record<string, string> = {};
for (const name of settings.names) {
  const account = storage.createAccount({ username: name, credential: 'load:no-password', role: 'player', now: Date.now() });
  if (account === 'name_taken') throw new Error(`${name} is there already.`);
  tokens[name] = server.accounts.issueToken(account.id);
}
say({ t: 'ready', url: host.url, tokens, viewRadius: project.config.viewRadius });
