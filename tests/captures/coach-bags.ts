import { capture } from '@flagstone-engine/cli';
import { Position, Sprite } from '@flagstone-engine/sim';
import { joinParty } from './party.ts';

/**
 * An up bag thrown aboard on the open road, then a clean swap in Mossford,
 * at the fastest night's pace:
 *   npx flagstone capture tests/captures/coach-bags.ts
 */
export const coachBags = capture(async (c) => {
  const me = c.player.name;
  // A second player beside the first, who sees where the coach is: writing a GIF holds the server up, so a clock would not do.
  const mate = await c.bot('mate');
  await joinParty(c, mate);
  const go = async (x: number, y: number) => {
    await c.admin(`teleport ${me} ${x} ${y} 0 night-mail:post_road`);
    await c.admin(`teleport mate ${x + 1} ${y - 4} 0 night-mail:post_road`);
    await c.waitFor(async () => (await c.player.attribute('self')) === `${x},${y}`);
    await c.admin(`inventory:give ${me} night-mail:bag_up`);
  };
  /** Waits until the body, coming from the west, is this near to a column. */
  const bodyWithin = (tiles: number, x: number) =>
    c.waitFor(
      () => {
        const body = mate.entities().find((e) => e.get(Sprite)?.spriteId === 'night-mail:coach_body');
        return x - (body?.get(Position)?.x ?? -Infinity) <= tiles;
      },
      { timeoutMs: 100_000, message: `the coach never came within ${tiles} tiles of ${x}` },
    );
  const holds = async (what: string) => (await c.admin(`inventory:show ${me}`)).includes(what);

  await go(34, 25); // beside road tile 30
  await c.admin(`roadworks:clear ${me} 111,66 112,66 113,66`); // Hartle Bar's gate
  await c.admin(`coach:road ${me} 240`);
  await bodyWithin(8, 34);
  c.record({ fps: 12 });
  await bodyWithin(0, 34);
  await c.player.press('KeyE');
  await c.wait(350);
  await c.shot('coach-bags-aboard');
  c.expect(!(await holds('bag_up')), 'the up bag is aboard');
  await c.wait(1500);
  await c.stop('coach-bags-aboard');

  await go(68, 121); // beside road tile 330, in Mossford
  await bodyWithin(8, 68);
  c.record({ fps: 12 });
  await bodyWithin(0, 68);
  await c.player.press('KeyE');
  await c.wait(350);
  await c.shot('coach-bags-clean-swap');
  c.expect(await holds('bag_mossford'), 'the Mossford bag came back for the up bag');
  await c.wait(1500);
  await c.stop('coach-bags-clean-swap');
});
