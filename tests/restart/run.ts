import { deepStrictEqual } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Bot, realtimeClock, webSocketTransport } from '@flagstone-engine/bots';
import { Bag } from '@flagstone-engine/inventory/shared';
import { PartyFrame } from '@flagstone-engine/parties/shared';
import { type Browser, chromium, type Page } from 'playwright';
import { tollBar } from '../../map-scripts/post_road.ts';
import { YARD_PLACES } from '../../map-scripts/yard.ts';
import { beside } from '../crew_plan.ts';
import { fill, freePort, type PlayerNow, Production, readSaved, sleep, Wire } from './server.ts';

/**
 * The restart check (issue 67). Runs the game as `flagstone start` serves it, with 100 players in 20 crews on the road:
 * 98 bots on real connections and two real browsers. Build the client first:
 *
 *   npx flagstone build
 *   node tests/restart/run.ts                  all of it, in about 6 minutes
 *   node tests/restart/run.ts --crews 2        the same with fewer players
 *   node tests/restart/run.ts --only drops     only the browser that loses its connection (or `restarts`)
 *
 * It only ever talks to the server it starts, and fails if a player or anything saved is not where it should be. The
 * numbers and pictures go to `data/restart/`; what they mean is in `docs/engine-notes.md`, "Restarts and dropped players".
 */
const { values } = parseArgs({ options: { crews: { type: 'string', default: '20' }, only: { type: 'string' } } });
const ROAD = 'night-mail:post_road';
const YARD = 'night-mail:yard';
/** The two who play in a browser, in the first crew. */
const PAGES = ['wren', 'robin'] as const;
const crews = Array.from({ length: Number(values.crews) }, (_, c) =>
  c === 0 ? ['jay', ...PAGES, 'finch', 'linnet'] : Array.from({ length: 5 }, (_, i) => `rider${c}x${i + 1}`),
);
const everyone = crews.flat();
const botNames = everyone.filter((name) => !PAGES.some((page) => page === name));

const out = fileURLToPath(new URL('../../data/restart/', import.meta.url));
mkdirSync(out, { recursive: true });
const db = `${out}restart.db`;
const report: Record<string, unknown> = { players: everyone.length, machine: `${cpus().length} cores, Node ${process.version}` };
const seconds = (ms: number): number => Math.round(ms / 100) / 10;
const note = (key: string, value: unknown): void => {
  report[key] = value;
  console.log(`${key}:`, value);
};

const { tokens } = await fill(db, crews);
const port = await freePort();
const server = new Production(db, port);
note('first start, s', seconds(await server.start()));

const players = (): Promise<PlayerNow[]> => server.inspect<PlayerNow[]>('players');
async function until<T>(what: string, ask: () => Promise<T | undefined> | T | undefined, withinMs = 60_000): Promise<T> {
  for (const end = performance.now() + withinMs; performance.now() < end; await sleep(100)) {
    const answer = await ask();
    if (answer !== undefined) return answer;
  }
  throw new Error(`${what} did not happen within ${withinMs / 1000} s.`);
}

// The bots. Each comes back as the browser client does: after 0.5 s, then 1, 2, 4 and 8.
const bots = new Map<string, Bot>();
let over = false;
async function keepPlaying(name: string): Promise<void> {
  for (let tries = 0; !over; ) {
    try {
      const bot = await Bot.join(await webSocketTransport(`ws://127.0.0.1:${port}/ws`), { name, gameId: 'night-mail', token: tokens[name] ?? '', clock: realtimeClock(20), timeoutTicks: 600 });
      bots.set(name, bot);
      tries = 0;
      const alive = setInterval(() => bot.ping(), 15_000);
      while (bot.closedReason === null) await sleep(50);
      clearInterval(alive);
    } catch {
      // The server is away.
    }
    bots.delete(name);
    await sleep(Math.min(8000, 500 * 2 ** tries++));
  }
}
for (const name of botNames) void keepPlaying(name);
await until('every bot in the yard', () => (bots.size === botNames.length ? true : undefined));

// The browsers, each on a wire of its own.
interface Window {
  readonly name: string;
  readonly page: Page;
  readonly wire: Wire;
}
const chrome = process.env['PLAYWRIGHT_EXECUTABLE_PATH'];
const browser: Browser = await chromium.launch({ args: ['--mute-audio'], ...(chrome !== undefined && { executablePath: chrome }) });
const windows: Window[] = [];
for (const name of PAGES) {
  const wire = await Wire.open(port);
  const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  page.on('pageerror', (error) => console.log(`${name}'s page: ${error.message}`));
  await page.addInitScript((token) => localStorage.setItem('flagstone:token', token), tokens[name] ?? '');
  await page.goto(wire.url);
  await page.getByRole('button', { name: 'Play' }).click();
  await page.waitForSelector('#app[data-state=playing]');
  windows.push({ name, page, wire });
}
const [wren, robin] = windows as [Window, Window];

/** What a player reads on the page: the engine's line, and its screens when they cover the game. */
const reads = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const shown = (selector: string): string => [...document.querySelectorAll<HTMLElement>(selector)].filter((el) => el.offsetParent !== null).map((el) => el.innerText.replace(/\s+/g, ' ')).join(' | ');
    const state = document.querySelector<HTMLElement>('#app')?.dataset['state'];
    return shown('.tw-ui-panel') || (state === 'playing' ? 'playing' : shown('.tw-status'));
  });
const panel = (page: Page, id: string): Promise<string | null> =>
  page.evaluate((id) => {
    const el = document.querySelector<HTMLElement>(`[data-panel="${id}"]`);
    return el === null || el.hidden || el.offsetParent === null ? null : el.innerText;
  }, id);
/** What a page shows from now on, each thing once with the second it first showed. */
function watch(page: Page): () => string[] {
  const from = performance.now();
  const seen: string[] = [];
  let last = '';
  let on = true;
  void (async () => {
    while (on) {
      const now = await reads(page).catch(() => 'the page is loading');
      if (now !== last) seen.push(`${seconds(performance.now() - from)} s: ${now}`);
      last = now;
      await sleep(50);
    }
  })();
  return () => {
    on = false;
    return seen;
  };
}
const shot = (page: Page, name: string): Promise<unknown> => page.screenshot({ path: `${out}${name}.png` });
const enterGame = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'Play' }).click();
  await page.waitForSelector('#app[data-state=playing]');
};

/** Makes the crews and puts each on a road of its own. */
async function setOut(): Promise<void> {
  const byName = new Map((await players()).map((p) => [p.name, p]));
  const answer = async (leader: string, mate: string): Promise<void> => {
    const boss = bots.get(leader) as Bot;
    const { ok } = await boss.intent('parties:invite', { name: mate });
    if (!ok) throw new Error(`${leader} could not invite ${mate}.`);
    const window = windows.find((w) => w.name === mate);
    if (window === undefined) await bots.get(mate)?.intent('parties:answer', { entity: byName.get(leader)?.entity, accept: true });
    else await window.page.locator('[data-panel="parties:invites"]').getByRole('button', { name: 'Join' }).click();
  };
  for (const [leader = '', ...mates] of crews) for (const mate of mates) await answer(leader, mate);
  for (const [i, [leader = '']] of crews.entries()) await server.command(`run:night ${leader} ${1 + (i % 5)}`);
  await until('every crew on the road', async () => ((await players()).every((p) => p.instance.startsWith(ROAD)) ? true : undefined));
  const roads = new Map((await players()).map((p) => [p.name, p.instance]));
  if (new Set(roads.values()).size !== crews.length) throw new Error('The crews do not each have a road of their own.');
}
const teleport = (name: string, [x, y]: readonly [number, number], map: string): Promise<void> => server.command(`teleport ${name} ${x} ${y} 0 ${map}`);
const tell = (name: string, event: string): string[] => (bots.get(name)?.events() ?? []).flatMap((e) => (e.name === event ? [(e.data as { text?: string }).text ?? ''] : []));

/** The best-crews board as a player reads it in the yard. */
async function readBoard({ name, page }: Window, picture: string): Promise<string> {
  const [x, y] = YARD_PLACES.crewsBoard;
  // A hundred stand about the yard, and one of them may be in the way.
  for (const other of await players()) if (other.name !== name && other.x === x && other.y === y + 1) await teleport(other.name, [x, y + 14], YARD);
  await teleport(name, [x, y + 1], YARD);
  await sleep(1000);
  await page.keyboard.press('KeyE');
  const text = await until('the crews board opens', async () => (await panel(page, 'run:crewsBoard')) ?? undefined);
  await shot(page, picture);
  await page.keyboard.press('Escape');
  return text;
}

const same = (what: string, now: unknown, before: unknown): void => {
  try {
    deepStrictEqual(now, before);
  } catch (error) {
    throw new Error(`${what} changed: ${error instanceof Error ? error.message : ''}`);
  }
};

async function restarts(): Promise<void> {
  const board = await readBoard(wren, 'board-before');
  const saved = await readSaved(db);
  if (Object.keys(saved.progress).length !== everyone.length) throw new Error('Not every player has something saved.');
  for (const [signal, name] of [['SIGTERM', 'planned stop'], ['SIGKILL', 'crash']] as const) {
    await setOut();
    // Somebody in each crew has a mailbag in hand when it happens, and every coach is out.
    await sleep(33_000);
    for (const [leader = ''] of crews) await server.command(`inventory:give ${leader} night-mail:bag_up`);
    await server.command('inventory:give wren night-mail:bag_up');
    await sleep(2_000);
    await shot(wren.page, `${name.replace(' ', '-')}-1-before`);
    const watching = windows.map(({ page }) => watch(page));
    const from = performance.now();
    note(`${name}: the server took, s`, { 'to stop': seconds(await server.stop(signal)), 'to serve again': seconds(await server.start()) });
    await until(`every bot back after the ${name}`, () => (bots.size === botNames.length ? true : undefined));
    note(`${name}: the last bot was back after, s`, seconds(performance.now() - from));
    await until('all of them in the yard', async () => ((await players()).filter((p) => p.instance.startsWith(YARD)).length >= botNames.length ? true : undefined));
    note(`${name}: ticks since, ms`, await server.inspect<Record<string, number>>('ticks'));
    await sleep(3000);
    const pages: Record<string, { readonly saw: unknown; readonly 'came back by itself': boolean }> = {};
    for (const [i, { name: player, page }] of windows.entries()) {
      await shot(page, `${name.replace(' ', '-')}-2-${player}`);
      const now = await reads(page);
      pages[player] = { saw: watching[i]?.(), 'came back by itself': now === 'playing' };
      if (now !== 'playing') {
        // What a player would do: whatever the page says, load it again and press Play.
        if (!/Characters/.test(now)) await page.reload();
        await enterGame(page);
      }
    }
    note(`${name}: the browsers`, pages);
    const stuck = Object.entries(pages).flatMap(([player, page]) => (page['came back by itself'] ? [] : [player]));
    if (stuck.length > 0) throw new Error(`${stuck.join(' and ')} did not come back into the game without a hand.`);
    await sleep(2000);
    const now = await players();
    if (now.length !== everyone.length) throw new Error(`${now.length} of ${everyone.length} players came back.`);
    const astray = now.filter((p) => !p.instance.startsWith(YARD));
    if (astray.length > 0) throw new Error(`Not in the yard: ${astray.map((p) => `${p.name} at ${p.instance}`).join(', ')}`);
    const roads = (await server.inspect<{ mapId: string; instance: string }[]>('instances')).filter((i) => i.mapId === ROAD && i.instance !== 'shared');
    if (roads.length > 0) throw new Error(`${roads.length} roads are still open.`);
    for (const bot of bots.values()) {
      if (bot.self().get(Bag)?.slots.some((slot) => slot !== null)) throw new Error(`${bot.name} still has a mailbag.`);
      same(`What ${bot.name} is told`, tell(bot.name, 'run:turnedAway'), ['That run is over.']);
    }
    same('What is saved', await readSaved(db), saved);
    same('The best-crews board', await readBoard(wren, `${name.replace(' ', '-')}-3-board`), board);
    note(name, `all ${now.length} players in the yard, everything saved is the same`);
  }
}

async function drops(): Promise<void> {
  await setOut();
  const names = (): Promise<PlayerNow[]> => players();
  const entity = (await names()).find((p) => p.name === 'wren')?.entity as number;
  const road = (await names()).find((p) => p.name === 'wren')?.instance;
  // Off the road, a little way on.
  const spots = { wren: beside(20), robin: beside(24), jay: beside(149) } as const;
  for (const [name, spot] of Object.entries(spots)) await teleport(name, spot, ROAD);
  await server.command('inventory:give wren night-mail:bag_up');
  await sleep(32_000);
  // Hartle Bar is opened, so that the coach drives on for a while.
  const [bellX, bellY] = tollBar('hartle_bar').bell;
  await teleport('jay', [bellX - 1, bellY], ROAD);
  const ring = setInterval(() => void bots.get('jay')?.intent('roadworks:action', {}).catch(() => undefined), 3000);

  for (const [{ name, page, wire }, how] of [[wren, 'cut'], [robin, 'frozen']] as const) {
    await shot(page, `drop-${how}-1-before`);
    const where = (await names()).find((p) => p.name === name);
    const watching = watch(page);
    const from = performance.now();
    if (how === 'cut') wire.cut();
    else wire.freeze();
    let gone = false;
    const looking = setInterval(() => void names().then((all) => (gone ||= !all.some((p) => p.name === name))), 250);
    await sleep(6000);
    await shot(page, `drop-${how}-2-away`);
    await sleep(4000);
    wire.mend();
    const back = await until(`${name}'s page answers again`, async () => {
      const now = await reads(page);
      const online = (await names()).find((p) => p.name === name)?.online === true;
      return /Characters/.test(now) || (now === 'playing' && online) ? now : undefined;
    });
    const byItself = back === 'playing';
    const after = seconds(performance.now() - from);
    if (!byItself) {
      await shot(page, `drop-${how}-put-out`);
      await enterGame(page);
    }
    clearInterval(looking);
    await sleep(1500);
    await shot(page, `drop-${how}-3-back`);
    const now = (await names()).find((p) => p.name === name);
    note(`connection ${how} for 10 s`, { 'back after, s': after, 'came back by itself': byItself, 'left the world meanwhile': gone, saw: watching() });
    same(`Where ${name} stands`, [now?.instance, now?.x, now?.y], [where?.instance, where?.x, where?.y]);
    if (!byItself || gone) throw new Error(`${name} was put out of the game by a dropped connection.`);
  }
  same("Wren's road", (await names()).find((p) => p.name === 'wren')?.instance, road);
  same("Wren's character", (await names()).find((p) => p.name === 'wren')?.entity, entity);
  const { slots } = (await server.inspect<{ components: Record<string, { slots: unknown[] }> }>('entity', String(entity))).components['inventory:bag'] ?? { slots: [] };
  same("Wren's mailbag", slots.map((slot) => (slot as { item: string } | null)?.item), ['night-mail:bag_up']);
  const party = bots.get('jay')?.self().get(PartyFrame);
  same("Jay's party", party?.members.map(({ name }) => name).sort(), [...(crews[0] ?? [])].sort());
  // The run goes on to its end, and both read its result and go home with the rest.
  for (const { name, page } of windows) await until(`${name} reads the result`, async () => (await panel(page, 'run:result')) ?? undefined, 180_000);
  clearInterval(ring);
  await shot(wren.page, 'drop-4-result');
  await until('the crew back in the yard', async () => ((await names()).filter((p) => crews[0]?.includes(p.name)).every((p) => p.instance.startsWith(YARD)) ? true : undefined));
  note('drops', 'both browsers were back on the road by themselves, finished the run with their crew and went home');
}

let failed: unknown;
try {
  if (values.only !== 'drops') await restarts();
  if (values.only !== 'restarts') await drops();
} catch (error) {
  failed = error;
}
over = true;
writeFileSync(`${out}report.json`, JSON.stringify(report, null, 1));
await browser.close();
await server.stop('SIGTERM');
if (failed !== undefined) console.error(failed);
console.log(failed === undefined ? 'The restart check passed.' : 'The restart check failed.');
process.exit(failed === undefined ? 0 : 1);
