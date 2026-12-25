import { capture } from '@flagstone-engine/cli';
import { PATH, type Point, sheepHome } from '../../map-scripts/post_road.ts';
import { joinParty } from './party.ts';

/**
 * Mossford Common with five sheep: a runner shoos two of them off the road, while a
 * crew mate on the far verge keeps watch:
 *   npx flagstone capture tests/captures/sheep.ts --browser /opt/pw-browsers/chromium
 */
export const sheep = capture(async (c) => {
  const bob = await c.bot('bob');
  await joinParty(c, bob);
  const [homeX] = sheepHome('common');
  const [, roadY] = PATH[440] as Point;
  await c.admin(`teleport ${c.player.name} ${homeX} ${roadY + 1} 0 night-mail:post_road`);
  await c.admin(`teleport bob ${homeX + 7} ${roadY + 2} 0 night-mail:post_road`);
  await c.waitFor(() => bob.mapId() === 'night-mail:post_road');
  await c.wait(1000);
  await c.admin(`roadworks:sheep ${c.player.name} 5`);
  await c.wait(1500);
  await c.shot('issue-34-crossing');
  const shooed = (): number => bob.events().filter((e) => e.name === 'roadworks:sheepShooed').length;
  for (const n of [1, 2]) {
    /** A sheep on the road, near the runner. */
    const stray = () => bob.entities().find((e) => e.name === 'Sheep' && Math.abs(e.y - roadY) <= 1 && Math.abs(e.x - homeX) <= 6);
    await c.waitFor(() => stray() !== undefined, { timeoutMs: 60_000, message: 'no sheep came onto the road' });
    if (n === 1) c.record({ fps: 8 });
    for (let tries = 0; tries < 20 && shooed() < n; tries++) {
      const at = stray();
      if (at !== undefined) await c.player.walkTo(at.x, roadY + 2, { timeoutMs: 4000 });
      await c.player.press('KeyE');
      if (at !== undefined && at.y < roadY + 1 && shooed() < n) {
        await c.player.walkTo(at.x, at.y + 1, { timeoutMs: 4000 }).catch(() => undefined);
        await c.player.press('KeyE');
      }
      await c.wait(150);
    }
  }
  await c.wait(1500);
  await c.stop('issue-34-shoo');
  c.expect(shooed() >= 2, 'the sheep were not shooed');
});
