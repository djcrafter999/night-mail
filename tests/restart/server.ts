import { type ChildProcess, spawn } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { connect, createServer, type Socket } from 'node:net';
import { fileURLToPath } from 'node:url';
import { GameServer, openProject, SqliteStorage } from '@flagstone-engine/server';
import { YARD_START } from '../../map-scripts/yard.ts';
import { Progress } from '../../modules/run/shared.ts';

/** The game's production server for the restart check, its database, and the network between it and a browser. */
const game = fileURLToPath(new URL('../..', import.meta.url));
const CLI = `${game}node_modules/@flagstone-engine/cli/dist/bin.js`;
export const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** A free port, which the server keeps through its restarts, as a real one does. */
export const freePort = (): Promise<number> =>
  new Promise((done) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => done(port));
    });
  });

export type Saved = ReturnType<typeof Progress.schema.parse>;

/** A database as a season of play would leave it: every player with nights, scores and lamps of their own, and a full best-crews board. */
export async function fill(db: string, crews: readonly (readonly string[])[]): Promise<{ tokens: Record<string, string> }> {
  for (const end of ['', '-wal', '-shm']) rmSync(db + end, { force: true });
  const { project, scripts } = await openProject(game);
  if (project === null) throw new Error('The game has problems: run `npx flagstone validate`.');
  const storage = new SqliteStorage({ path: db });
  const server = new GameServer({ project, storage, scripts, seed: 1, log: () => undefined });
  const [x, y] = YARD_START;
  const tokens: Record<string, string> = {};
  const lamps = ['tin', 'brass', 'gold'] as const;
  for (const [i, name] of crews.flat().entries()) {
    const account = storage.createAccount({ username: name, credential: 'restart:no-password', role: 'player', now: Date.now() });
    if (account === 'name_taken') throw new Error(`${name} is there already.`);
    tokens[name] = server.accounts.issueToken(account.id);
    const nights = 1 + (i % 5);
    const progress: Saved = {
      opened: Array.from({ length: Math.min(nights, 4) }, (_, n) => n + 2),
      best: Object.fromEntries(Array.from({ length: nights }, (_, n) => [`night-mail:night_${n + 1}`, { score: 100 + ((i * 7 + n) % 60), lamp: lamps[(i + n) % 3] as (typeof lamps)[number] }])),
    };
    storage.createCharacter(
      { accountId: account.id, name, mapId: 'night-mail:yard', instance: 'shared', x, y, floor: 0, components: { [Progress.id]: { version: Progress.version, data: Progress.schema.parse(progress) } } },
      Date.now(),
    );
  }
  for (const [size, members] of [['small', 2], ['large', 5]] as const)
    for (const night of [1, 2, 3, 4, 5]) {
      const runs = crews.slice(0, 10).map((crew, i) => ({ score: 170 - i * 5 - night, crew: crew.slice(0, members).map((name) => ({ character: `char:${storage.characterByName(name)?.id}`, name })) }));
      storage.kvSet('run', `crews:${size}:night-mail:night_${night}`, { version: 1, runs });
    }
  server.close();
  storage.close();
  return { tokens };
}

/** What is saved: each character's progress, and everything the run module keeps (the board, the horns and the log of runs). */
export async function readSaved(db: string): Promise<{ progress: Record<string, unknown>; store: Record<string, unknown> }> {
  // A copy, so that reading never touches what the server has to recover by itself.
  const copy = `${db}.copy`;
  const { DatabaseSync, backup } = await import('node:sqlite');
  const live = new DatabaseSync(db, { readOnly: true });
  await backup(live, copy);
  live.close();
  const storage = new SqliteStorage({ path: copy });
  const progress: Record<string, unknown> = {};
  for (let id = 1; ; id++) {
    const character = storage.characterById(id);
    if (character === undefined) break;
    progress[character.name] = character.components[Progress.id];
  }
  const store = Object.fromEntries(storage.kvKeys('run').map((key) => [key, storage.kvGet('run', key)]));
  storage.close();
  for (const end of ['', '-wal', '-shm']) rmSync(copy + end, { force: true });
  return { progress, store };
}

export interface PlayerNow {
  readonly name: string;
  readonly entity: number;
  readonly online: boolean;
  readonly instance: string;
  readonly x: number;
  readonly y: number;
}

/** `flagstone start` in a process of its own. */
export class Production {
  readonly url: string;
  private child: ChildProcess | undefined;
  private readonly db: string;
  private readonly port: number;

  constructor(db: string, port: number) {
    this.db = db;
    this.port = port;
    this.url = `http://127.0.0.1:${port}`;
  }

  /** Starts it, and answers with the milliseconds until it serves. */
  async start(): Promise<number> {
    const from = performance.now();
    const child = spawn(process.execPath, [CLI, 'start', game, '--port', String(this.port), '--db', this.db, '--json'], { env: { ...process.env, NODE_ENV: 'production' }, stdio: ['ignore', 'pipe', 'inherit'] });
    this.child = child;
    // Never left behind, however the check ends.
    process.once('exit', () => child.kill('SIGKILL'));
    child.stdout?.on('data', (text: Buffer) => {
      for (const line of text.toString().split('\n')) if (/slow|fail|error/i.test(line)) console.log(`server: ${line}`);
    });
    for (;;) {
      if (child.exitCode !== null) throw new Error(`The server ended with ${child.exitCode}.`);
      if (await fetch(`${this.url}/health`).then((r) => r.ok, () => false)) return performance.now() - from;
      await sleep(20);
    }
  }

  /** SIGTERM is a planned stop, as `docker compose` and systemd make one. SIGKILL is a crash: nothing is saved any more. */
  async stop(signal: 'SIGTERM' | 'SIGKILL'): Promise<number> {
    const { child } = this;
    if (child === undefined || child.exitCode !== null) return 0;
    const from = performance.now();
    const ended = new Promise((done) => child.once('exit', done));
    child.kill(signal);
    await ended;
    return performance.now() - from;
  }

  private async ask(path: string, body: object): Promise<{ ok: boolean; output?: string; result?: unknown }> {
    const { token } = JSON.parse(readFileSync(`${game}data/admin.json`, 'utf8')) as { token: string };
    const response = await fetch(this.url + path, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return (await response.json()) as { ok: boolean };
  }

  async command(line: string): Promise<void> {
    const { ok, output } = await this.ask('/admin/command', { line });
    if (!ok) throw new Error(`${line}: ${output}`);
  }

  async inspect<T>(...args: string[]): Promise<T> {
    return (await this.ask('/admin/inspect', { args })).result as T;
  }
}

/** The network between one browser and the server. */
export class Wire {
  readonly url: string;
  private state: 'up' | 'cut' | 'frozen' = 'up';
  private readonly pairs = new Set<readonly [Socket, Socket]>();

  private constructor(port: number) {
    this.url = `http://127.0.0.1:${port}`;
  }

  static async open(to: number): Promise<Wire> {
    const port = await freePort();
    const wire = new Wire(port);
    await new Promise<void>((done) => createServer((near) => wire.join(near, to)).listen(port, '127.0.0.1', done));
    return wire;
  }

  private join(near: Socket, to: number): void {
    if (this.state === 'cut') return void near.destroy();
    const far = connect(to, '127.0.0.1');
    const pair = [near, far] as const;
    this.pairs.add(pair);
    for (const [one, other] of [pair, [far, near]] as const) {
      one.pipe(other);
      one.on('error', () => undefined);
      one.on('close', () => {
        other.destroy();
        this.pairs.delete(pair);
      });
    }
    if (this.state === 'frozen') for (const socket of pair) socket.pause();
  }

  /** Closes every connection and refuses new ones: the wifi goes off. */
  cut(): void {
    this.state = 'cut';
    for (const pair of this.pairs) for (const socket of pair) socket.destroy();
  }

  /** Nothing gets through either way, and nobody is told: a train in a tunnel. */
  freeze(): void {
    this.state = 'frozen';
    for (const pair of this.pairs) for (const socket of pair) socket.unpipe().pause();
  }

  mend(): void {
    if (this.state === 'frozen')
      for (const [near, far] of this.pairs) {
        near.pipe(far);
        far.pipe(near);
      }
    this.state = 'up';
  }
}
