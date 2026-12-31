import { type ChildProcess, fork } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import type { CrewResult, FromBots, FromServer, ServerReport, TickSummary, ToBots, ToServer } from './messages.ts';

/**
 * The load test (issue 66). Starts the game's server on this machine, and fills it with bots on real connections:
 *
 *   node tests/load/run.ts                         100 players: 20 crews of 5 on Election Night
 *   node tests/load/run.ts --solo 40               40 players alone, on 40 copies of the road
 *   node tests/load/run.ts --solo 100 --spread 120 the same for 100, who set out over two minutes
 *   node tests/load/run.ts --crews 10 --radius 20  fewer crews, or another view radius
 *
 * It only ever talks to the server it starts. A run takes the 10 to 15 minutes the coach takes. The numbers go to
 * `data/load/<name>.json`, and what they mean is in `docs/engine-notes.md`, "What the server holds".
 */
const { values } = parseArgs({
  options: {
    crews: { type: 'string', default: '20' },
    solo: { type: 'string' },
    radius: { type: 'string' },
    /** Seconds everybody walks about the yard first. */
    yard: { type: 'string', default: '60' },
    /**
     * Seconds over which the crews set out, one after another. With 0 all go on one tick and then do everything together
     * to the end, bell for bell, which is harder on the server than any real evening.
     */
    spread: { type: 'string', default: '0' },
    /** Stops this many seconds after everybody sets out, to compare two versions quickly. No coach gets far. */
    for: { type: 'string' },
    bots: { type: 'string', default: '3' },
    name: { type: 'string' },
    /** Writes a CPU profile of the server beside the numbers. It makes every tick slower. */
    profile: { type: 'boolean', default: false },
  },
});
const solo = values.solo !== undefined;
const count = Number(values.solo ?? values.crews);
const size = solo ? 1 : 5;
const crews = Array.from({ length: count }, (_, c) => Array.from({ length: size }, (_, i) => `load${c + 1}x${i + 1}`));
const name = values.name ?? `${solo ? 'solo' : 'crews'}-${count}${values.radius === undefined ? '' : `-radius-${values.radius}`}`;
const out = fileURLToPath(new URL('../../data/load/', import.meta.url));
mkdirSync(out, { recursive: true });
const db = `${out}${name}.db`;
for (const end of ['', '-wal', '-shm']) rmSync(db + end, { force: true });

const file = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const children: ChildProcess[] = [];
const start = (path: string, args: string[], execArgv: string[]): ChildProcess => {
  const child = fork(file(path), args, { execArgv, env: { ...process.env, NODE_ENV: 'production', MALLOC_MMAP_THRESHOLD_: '1048576' } });
  children.push(child);
  child.on('exit', (code, signal) => stop(`${path} ended early: ${signal ?? code}`));
  return child;
};
const stop = (why?: string): never => {
  for (const child of children) {
    child.removeAllListeners('exit');
    // Each ends by itself then, and the server writes its profile.
    if (child.connected) child.disconnect();
  }
  if (why !== undefined) console.error(why);
  process.exit(why === undefined ? 0 : 1);
};
const sleep = (seconds: number): Promise<void> => new Promise((done) => setTimeout(done, seconds * 1000));
/** Resolves once `done` is true, looked at after every message. */
const until = async (done: () => boolean): Promise<void> => {
  while (!done()) await sleep(0.1);
};

const server = start('server.ts', [JSON.stringify({ db, names: crews.flat(), viewRadius: values.radius === undefined ? undefined : Number(values.radius) })],
  values.profile ? ['--cpu-prof', `--cpu-prof-dir=${out}`, `--cpu-prof-name=${name}.cpuprofile`] : []);
const toServer = (message: ToServer): void => void server.send(message);
const bots = Array.from({ length: Math.min(Number(values.bots), count) }, () => start('bots.ts', [], ['--import', file('expect_hook.mjs')]));
const toBots = (message: ToBots): void => bots.forEach((child) => child.send(message));

let ready: Extract<FromServer, { t: 'ready' }> | undefined;
let report: ServerReport | undefined;
server.on('message', (message: FromServer) => {
  if (message.t === 'ready') ready = message;
  if (message.t === 'report') report = message.report;
  if (message.t === 'dealt') toBots(message);
  if (message.t === 'log') console.log(`server: ${message.line}`);
});
let joined = 0;
const results: CrewResult[] = [];
const lag: { p99: number; max: number }[] = [];
for (const child of bots)
  child.on('message', (message: FromBots) => {
    if (message.t === 'joined') joined++;
    if (message.t === 'lag') lag.push({ p99: message.p99, max: message.max });
    if (message.t === 'result') {
      results.push(message.result);
      console.log(`${results.length}/${count}`, JSON.stringify(message.result));
    }
  });

await until(() => ready !== undefined);
const { url, tokens, viewRadius } = ready as NonNullable<typeof ready>;
console.log(`${name}: ${count * size} players, ${count} copies of the road, view radius ${viewRadius}`);
bots.forEach((child, i) => {
  const settings = { url, tokens, kind: solo ? ('solo' as const) : ('crews' as const), crews: crews.filter((_, c) => c % bots.length === i) };
  child.send({ t: 'start', settings } satisfies ToBots);
});
await until(() => joined === bots.length);
toServer({ t: 'parties', crews });
toServer({ t: 'phase', phase: 'yard' });
toBots({ t: 'wander', on: true });
await sleep(Number(values.yard));
toBots({ t: 'wander', on: false });
toServer({ t: 'phase', phase: 'road' });
if (Number(values.spread) === 0) toServer({ t: 'setOut', names: crews.flat() });
else
  for (const names of crews) {
    toServer({ t: 'setOut', names });
    await sleep(Number(values.spread) / count);
  }
if (values.for !== undefined) await sleep(Number(values.for));
else {
  await until(() => results.length === count);
  toServer({ t: 'phase', phase: 'home' });
  // 20 seconds of the result, the way home, and the roads close.
  await sleep(30);
}
toBots({ t: 'end' });
toServer({ t: 'report' });
await until(() => report !== undefined && lag.length === bots.length);

const { phases, fullRoad, seconds, longestGcMs } = report as unknown as ServerReport;
const finished = results.filter((r) => r.stoppedAt === undefined).length;
const most = (of: (second: ServerReport['seconds'][number]) => number): number => Math.max(...seconds.map(of));
const machine = `${cpus().length} cores, ${cpus()[0]?.model}, Node ${process.version}`;
writeFileSync(`${out}${name}.json`, JSON.stringify({ name, players: count * size, copies: count, viewRadius, machine, finished, results, botLag: lag, ...(report as unknown as ServerReport) }));

console.log(`\n${name} on ${machine}`);
console.table(
  Object.fromEntries(Object.entries({ ...phases, 'all coaches out': fullRoad }).map(([key, s]) => {
    const { p50, p95, p99, max, over, gapP99, bytesPerPlayer, ticks } = s as TickSummary;
    return [key, { ticks, p50, p95, p99, max, 'over 50 ms': over, 'gap p99': gapP99, 'kB/s a player': Math.round(bytesPerPlayer / 100) / 10 }];
  })),
);
console.log(`${values.for === undefined ? `${finished} of ${count} coaches reached the quay. ` : ''}Most at once: ${most((s) => s.copies)} copies, ${most((s) => s.entities)} entities, ${most((s) => s.rssMb)} MB of memory (${most((s) => s.heapMb)} MB heap). Longest garbage collection: ${longestGcMs} ms.`);
console.log(`Lateness of the bots' own processes, p99 and max in ms: ${lag.map((l) => `${l.p99}/${l.max}`).join(', ')}.`);
// The profile is written as the server ends.
server.removeAllListeners('exit');
server.once('exit', () => stop());
server.disconnect();
