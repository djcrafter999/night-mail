import { Bot, type BotTransport, webSocketTransport } from '@flagstone-engine/bots';
import type { TestWorld } from '@flagstone-engine/testkit';
import { YARD_START } from '../../map-scripts/yard.ts';
import { botLamplighter, botRunner, eventsOf } from '../bot_runner.ts';
import { along, cleanSwap, cleanSwapAtPost, OFFICES, type Runner, toOffice } from '../crew_plan.ts';
import { ring } from '../lambing_plan.ts';
import { lateNightForFive } from '../late_nights_plan.ts';
import type { BotSettings, DealtNow, FromBots, ToBots } from './messages.ts';

/** Some of the load test's players, each on a WebSocket of its own. `run.ts` starts a few of these processes. */
const ROAD = 'night-mail:post_road';
const TICK_MS = 50;
const say = (message: FromBots): void => void process.send?.(message);
const dealt = new Map<string, DealtNow>();
let wandering = false;
let settings: BotSettings;

interface Player {
  readonly bot: Bot;
  /** The world as the bots' plans use it: the server's tick, and waiting. */
  readonly world: TestWorld;
  nextTick(): Promise<void>;
}

async function join(name: string): Promise<Player> {
  const ws = new URL('/ws', settings.url);
  ws.protocol = 'ws:';
  const transport: BotTransport = await webSocketTransport(ws.toString());
  let bot: Bot | undefined;
  let waiting: (() => void)[] = [];
  let due: NodeJS.Timeout | undefined;
  /** The last tick heard of, and when: a player with nothing moving in sight hears nothing. */
  let heard = { tick: 0, at: performance.now() };
  const wake = (): void => {
    clearTimeout(due);
    due = undefined;
    for (const done of waiting.splice(0)) done();
  };
  // Once for everything one tick sends, and by the clock when nothing comes.
  const nextTick = (): Promise<void> =>
    new Promise((done) => {
      waiting.push(done);
      due ??= setTimeout(wake, TICK_MS);
    });
  const joining = Bot.join(transport, { name, gameId: 'night-mail', token: settings.tokens[name] ?? '', clock: { nextTick }, history: 100_000, timeoutTicks: 1200 });
  let soon = false;
  transport.onFrame(() => {
    if (bot !== undefined) {
      if (bot.mirror.tick > heard.tick) heard = { tick: bot.mirror.tick, at: performance.now() };
      // The plans read events only, and a run sends each bot some 12,000 other messages.
      if (bot.received.at(-1)?.t !== 'event') bot.received.pop();
    }
    if (soon) return;
    soon = true;
    setTimeout(() => {
      soon = false;
      wake();
    }, 2);
  });
  bot = await joining;
  heard = { tick: bot.mirror.tick, at: performance.now() };
  setInterval(() => bot.ping(), 15_000);
  const world = {
    get tick() {
      return heard.tick + Math.floor((performance.now() - heard.at) / TICK_MS);
    },
    advance: async ({ ticks }: { ticks: number }) => {
      for (let i = 0; i < ticks; i++) await nextTick();
    },
  } as unknown as TestWorld;
  waiting = [];
  return { bot, world, nextTick };
}

/** Walks about the yard as people do who wait for their crew. */
async function wander({ bot, nextTick }: Player, seed: number): Promise<void> {
  for (let i = seed; ; i++) {
    while (!wandering) await nextTick();
    if (bot.mapId() === ROAD) return;
    const [x, y] = [YARD_START[0] - 14 + ((i * 7919) % 26), YARD_START[1] - 3 + ((i * 104_729) % 14)];
    await bot.moveTo(x, y, 0, 0).catch(() => undefined);
    for (let wait = 0; wait < 20 + (i % 40); wait++) await nextTick();
  }
}

/** The practice run for one: the five bars and five villages' bags. Hobb's End leaves no time for Half-Way Bar. */
async function practice(r: Runner): Promise<void> {
  await ring(r, 'hartle_bar', 0, 150, 0);
  await r.walk(along(151, OFFICES.mossford.at, -1));
  await cleanSwap(r, 'mossford');
  await r.walk(toOffice('mossford', -1).back);
  await ring(r, 'nettle_bar', 330, 650, 550, -1);
  await cleanSwapAtPost(r, 'nettlecombe', 651);
  await ring(r, 'half_way_bar', 732, 1200, 1100);
  await cleanSwapAtPost(r, 'crowle', 1201);
  await ring(r, 'crowle_bar', 1540, 1700, 1600);
  await r.walk(along(1701, OFFICES.thrush_hill.at, 1));
  await cleanSwap(r, 'thrush_hill');
  await r.walk(toOffice('thrush_hill', 1).back);
  await cleanSwapAtPost(r, 'dunmere', 1830);
  await ring(r, 'quay_bar', 2240, 2320, 2245);
}

/** One crew, or one player alone, from the gate to the result. */
async function play(crew: readonly Player[]): Promise<void> {
  const [leader] = crew as [Player];
  const trouble: string[] = [];
  const over = (): { stoppedAt?: string; score?: number } | undefined => eventsOf(leader.bot as never, 'run:ended')[0] as never;
  const name = leader.bot.name;
  await Promise.all(
    crew.map(async (player, i) => {
      const { bot, world, nextTick } = player;
      while (bot.mapId() !== ROAD || eventsOf(bot as never, 'run:coachLeaves').length === 0) await nextTick();
      let shouting = true;
      const shouts = (async () => {
        while (shouting && over() === undefined) {
          await bot.intent('calls:call', { call: 'night-mail:call_help' }).catch(() => undefined);
          for (let wait = 0; wait < 200 + i * 10; wait++) await nextTick();
        }
      })();
      try {
        if (settings.kind === 'solo') await practice(botRunner(world, bot as never, 360));
        else {
          while (!dealt.has(name)) await nextTick();
          const now = (): DealtNow => dealt.get(name) as DealtNow;
          const plan = lateNightForFive({ ...now(), branches: () => now().branches, twoBagsAt: () => now().twoBagsAt })[i];
          const runner = botLamplighter(world, bot as never, 240);
          await plan?.({
            ...runner,
            // Held until the branch is seen to go, and not for a count of ticks: an answer takes a moment to come back here.
            dragBranch: async () => {
              const dragged = (): number => eventsOf(bot as never, 'roadworks:branchDragged').length;
              const before = dragged();
              await runner.act();
              await bot.waitFor(() => dragged() > before, { timeoutTicks: 200, what: 'the branch to go' });
              await bot.intent('roadworks:release', {});
            },
          });
        }
      } catch (error) {
        trouble.push(`tick ${world.tick}: ${error instanceof Error ? error.message : String(error)}`);
      }
      while (over() === undefined && bot.closedReason === null) await nextTick();
      shouting = false;
      await shouts;
    }),
  );
  const result = over();
  say({ t: 'result', result: { crew: name, stoppedAt: result === undefined ? 'nowhere: no result came' : result.stoppedAt, score: result?.score, trouble: trouble[0] } });
}

/** How late this process's own timers are. A slow one would give the server less to do than real players. */
const late: number[] = [];
let last = performance.now();
setInterval(() => {
  const now = performance.now();
  late.push(Math.max(0, now - last - 20));
  last = now;
}, 20);

process.on('disconnect', () => process.exit(0));
process.on('message', async (message: ToBots) => {
  if (message.t === 'wander') wandering = message.on;
  if (message.t === 'dealt') dealt.set(message.leader, message.dealt);
  if (message.t === 'end') {
    const sorted = late.sort((a, b) => a - b);
    say({ t: 'lag', p99: Math.round(sorted[Math.floor(sorted.length * 0.99)] ?? 0), max: Math.round(sorted.at(-1) ?? 0) });
  }
  if (message.t !== 'start') return;
  settings = message.settings;
  const crews: Player[][] = [];
  for (const names of settings.crews) {
    const crew: Player[] = [];
    for (const name of names) crew.push(await join(name));
    crews.push(crew);
  }
  say({ t: 'joined' });
  crews.flat().forEach((player, i) => void wander(player, i * 31 + process.pid));
  await Promise.all(crews.map(play));
});
