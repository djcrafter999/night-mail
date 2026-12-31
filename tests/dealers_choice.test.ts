import { fileURLToPath } from 'node:url';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { resultLines } from '../modules/run/result_panel.ts';
import { copyOf } from '../modules/shared/test_road.ts';
import { eventsOf } from './bot_runner.ts';
import { dealtOn } from './dealt.ts';
import { CREW, crewFinishes, DEALERS_CHOICE } from './late_nights_crew.ts';
import { setOutOn } from './play_night.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
type Bot = Awaited<ReturnType<TestWorld['bot']>>;
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

// `WILD_SEEDS=21,22 npx flagstone test dealers_choice.test` tries others. Seeds 11 to 20 are in dealers_choice_more.test.ts.
crewFinishes(DEALERS_CHOICE, 5, process.env.WILD_SEEDS?.split(',').map(Number) ?? upTo(10));

/** A crew on Dealer's Choice just after the coach has left. */
async function coachLeft(world: TestWorld, size: number): Promise<Bot> {
  const [alice] = (await setOutOn(world, DEALERS_CHOICE, CREW.slice(0, size))) as [Bot];
  const road = copyOf(world, alice);
  await alice.waitFor(() => world.server.modules.use('coach').status(road) !== undefined, { timeoutTicks: 20 * 60, what: 'the coach to leave' });
  return alice;
}

scenario("the twenty seeds deal at least five different roads, with either way out at both forks", async (t) => {
  const roads: { open: { hobbs: string; gallows: string }; all: string }[] = [];
  for (const seed of upTo(20)) {
    const world = await t.startGame(game, { seed });
    const { open, branches, twoBagsAt } = dealtOn(world, await coachLeft(world, 5));
    expect(branches()).toHaveLength(5);
    expect(twoBagsAt()).toHaveLength(3);
    roads.push({ open, all: JSON.stringify([open, branches().sort(), twoBagsAt()]) });
  }
  expect(new Set(roads.map(({ all }) => all)).size).toBeGreaterThanOrEqual(5);
  expect(new Set(roads.map(({ open }) => open.hobbs)).size).toBe(2);
  expect(new Set(roads.map(({ open }) => open.gallows)).size).toBe(2);
}, 120_000);

for (const size of [2, 3, 4, 5])
  scenario(`R19, R21: a rolled road has 15 bags and a best score of 200 for a crew of ${size}`, async (t) => {
    const world = await t.startGame(game);
    const alice = await coachLeft(world, size);
    expect(world.server.modules.use('run').score(copyOf(world, alice))).toMatchObject({ bags: 15, best: 200 });
    expect(world.server.modules.use('roadworks').branches(copyOf(world, alice))).toHaveLength(size);
  });

scenario('two crews out at once get a road each, and the result says what the road had', async (t) => {
  const world = await t.startGame(game);
  const alice = await coachLeft(world, 2);
  const [frank] = (await setOutOn(world, DEALERS_CHOICE, ['frank', 'grace'])) as [Bot];
  const [hers, his] = [dealtOn(world, alice), dealtOn(world, frank)];
  expect(JSON.stringify([his.open, his.twoBagsAt()])).not.toBe(JSON.stringify([hers.open, hers.twoBagsAt()]));
  // Hartle Bar stays shut. The branches are read off the road before that, as the result has them.
  const branches = hers.branches().sort((a, b) => a - b);
  await alice.waitFor(() => eventsOf(alice, 'run:ended').length > 0, { timeoutTicks: 20 * 60, what: 'the end of the run' });
  const [ended] = eventsOf(alice, 'run:ended') as [Parameters<typeof resultLines>[0]];
  const nearest: Record<number, string> = { 480: 'Mossford', 620: 'Nettlecombe', 1070: "Hobb's End", 1260: "Hobb's End", 1400: 'Crowle', 1650: 'Crowle', 1900: 'Thrush Hill', 2290: 'Dunmere' };
  expect(ended.stoppedAt).toBe('Hartle Bar');
  expect(ended.roll?.washedOut).toEqual([hers.open.hobbs === 'high_road' ? 'low_road' : 'high_road', hers.open.gallows === 'old_road' ? 'new_cut' : 'old_road']);
  expect(ended.roll?.branchesNear).toEqual(branches.map((tile) => nearest[tile]));
  expect(ended.roll?.twoBagsAt).toHaveLength(3);
});

test('the result reads the roll out under the lamp, and says nothing of it on another night', () => {
  const run = { aboard: 9, delivered: 6, cleanSwaps: 6, lost: 0, score: 200, best: 200, lamp: 'gold' } as const;
  const roll = { washedOut: ['low_road', 'old_road'], branchesNear: ['Mossford', 'Crowle'], twoBagsAt: ['Mossford', "Hobb's End", 'Dunmere'] };
  expect(resultLines({ ...run, roll }).slice(-4)).toEqual([
    ['Lamp', 'gold'],
    ['Washed out', 'Low Road, Old Road'],
    ['Branches near', 'Mossford, Crowle'],
    ['Two bags at', "Mossford, Hobb's End, Dunmere"],
  ]);
  expect(resultLines(run).at(-1)).toEqual(['Lamp', 'gold']);
});
