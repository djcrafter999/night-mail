import { fileURLToPath } from 'node:url';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { PATH } from '../map-scripts/post_road.ts';
import { copyOf } from '../modules/shared/test_road.ts';
import type {} from '../modules/coach/shared.ts';
import { botLamplighter } from './bot_runner.ts';
import { dealtOn } from './dealt.ts';
import { CREW, ELECTION_NIGHT } from './late_nights_crew.ts';
import { lateNightForFive } from './late_nights_plan.ts';
import { busiestSecond, heardAt, type Heard, listenerOf, soundsOf } from './listener.ts';
import { playNight } from './play_night.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
/** The most sounds that may be heard in one second. The engine plays 16 at once and drops the rest. */
const MOST = 12;

test('a second holds the sounds that begin in it and those that still ring', () => {
  const sound = (from: number, to: number): Heard => ({ sound: `${from}`, from, to, gain: 1 });
  const heard = [sound(0, 5), sound(1, 1.5), sound(2.4, 3), sound(2.6, 3), sound(9, 10)];
  expect(busiestSecond(heard).map((h) => h.from)).toEqual([0, 1, 2.4]);
  expect(busiestSecond([])).toEqual([]);
});

/** The fullest night there is: the most bags, both dogs, all the sheep, two forks and six lamps, at the quickest pace. */
scenario(`a crew of five that shouts all it can on Election Night never hears more than ${MOST} sounds in one second`, async (t) => {
  const world = await t.startGame(game, { seed: 1 });
  const { paceMs, ...night } = ELECTION_NIGHT;
  let plans: ReturnType<typeof lateNightForFive> | undefined;
  const ears: ReturnType<typeof listenerOf>[] = [];
  let road: ReturnType<typeof soundsOf> | undefined;
  await playNight(world, night, CREW, async (bot, i) => {
    const ear = listenerOf(world, bot);
    ears[i] = ear;
    if (i === 0) road = soundsOf(world, bot);
    plans ??= lateNightForFive(dealtOn(world, bot));
    const coach = world.server.modules.use('coach');
    const copy = copyOf(world, bot);
    let shoutAt = Math.ceil(world.tick / 60) * 60;
    const over = bot.waitFor(
      () => {
        ear.catchUp();
        if (i === 0) road?.catchUp();
        // All five on the same tick, as often as a player may call (R25).
        if (world.tick >= shoutAt) {
          shoutAt += 60;
          void bot.intent('calls:call', { call: 'night-mail:call_help' });
        }
        return !['moving', undefined].includes(coach.status(copy)?.state);
      },
      { timeoutTicks: 20_000, what: 'the end of the run' },
    );
    await plans[i]?.(botLamplighter(world, bot, paceMs));
    await over;
  });
  await world.advance({ ticks: 1 });
  road?.catchUp();
  for (const ear of ears) ear.catchUp();
  const told = (second: Heard[]) => `${second.length} in a second: ${second.map((h) => h.sound).join(', ')}`;
  const each = ears.map(({ heard }, i) => {
    const second = busiestSecond(heard);
    console.log(`${CREW[i]} heard ${heard.length} sounds, at most ${told(second)}`);
    return second.length;
  });
  // The whole night was listened to.
  const kinds = new Set(ears.flatMap(({ heard }) => heard.map((h) => h.sound)));
  for (const kind of ['run_start', 'horn_plain', 'horn_gate', 'horn_village', 'hooves', 'gate_bell', 'gate_creak', 'bag_thump', 'call_shout', 'sheep_bleat', 'swing_bar', 'lamp_lit', 'run_finish'])
    expect(kinds, kind).toContain(kind);
  expect(Math.max(...each)).toBeLessThanOrEqual(MOST);

  // The same night for a player at any place on the road, with every horn call in earshot and the whole crew shouting beside them.
  const horn = new Map(ears.flatMap(({ heard }) => heard.filter((h) => h.sound.startsWith('horn_')).map((h) => [h.from, h] as const)));
  const sent = (road?.sent ?? []).map(({ at, ...sound }) => (sound.sound === 'call_shout' || at === undefined ? sound : { ...sound, at }));
  const places = PATH.map(([x, y], tile) => ({ tile, second: busiestSecond([...horn.values(), ...heardAt({ x, y, floor: 0 }, sent)]) }));
  const worst = places.reduce((a, b) => (b.second.length > a.second.length ? b : a));
  console.log(`At road tile ${worst.tile}, at most ${told(worst.second)}`);
  expect(worst.second.length).toBeLessThanOrEqual(MOST);
}, 180_000);
