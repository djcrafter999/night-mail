import { capture } from '@flagstone-engine/cli';
import { Position, Sprite } from '@flagstone-engine/sim';
import { type Point, tollBar } from '../../map-scripts/post_road.ts';
import { joinParty } from './party.ts';

/**
 * Mrs Stott hiring, Mr Slow at the bell, Miss Agnew at her counter, and the
 * guard calling Mossford from the moving coach:
 *   npx flagstone capture tests/captures/barks.ts
 */
export const barks = capture(async (c) => {
  const me = c.player.name;
  // A second player who sees where the coach is: writing a GIF holds the server up, so a clock would not do.
  const mate = await c.bot('mate');
  await joinParty(c, mate);
  const goTo = async ([x, y]: Point, map = 'post_road'): Promise<void> => {
    await c.admin(`teleport ${me} ${x} ${y} 0 night-mail:${map}`);
    await c.wait(800);
  };
  // Another map and back: she speaks to whoever arrives in the yard.
  await goTo([5, 8], 'test');
  await c.wait(4000);
  await goTo([23, 13], 'yard');
  await c.shot('issue-27-hiring');

  const [x, y] = tollBar('hartle_bar').bell;
  await goTo([x - 1, y]);
  await c.player.press('KeyE');
  await c.wait(500);
  await c.shot('issue-27-bell');
  await c.player.press('KeyE');
  await c.wait(500);
  await c.shot('issue-27-second-ring');

  await goTo([68, 107]);
  await c.player.press('KeyE');
  await c.wait(500);
  await c.shot('issue-27-take');

  // Beside road tile 306, just inside Mossford's near sign.
  await goTo([44, 121]);
  await c.admin(`teleport mate 45 117 0 night-mail:post_road`);
  await c.admin(`roadworks:clear ${me} 111,66 112,66 113,66`); // Hartle Bar's gate
  await c.admin(`coach:road ${me} 200`);
  await c.waitFor(
    () => (mate.entities().find((e) => e.get(Sprite)?.spriteId === 'night-mail:coach_leaders')?.get(Position)?.x ?? 0) >= 34,
    { timeoutMs: 100_000, message: 'the coach never came to Mossford' },
  );
  c.record({ fps: 8 });
  await c.wait(1900);
  await c.shot('issue-27-mossford');
  await c.wait(2200);
  await c.stop('issue-27-mossford');
});
