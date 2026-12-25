import { capture } from '@flagstone-engine/cli';
import { joinParty } from './party.ts';

/**
 * Two players with lanterns beside the dark road at the first bend, one of
 * them walking off, and the coach's lamps coming in from the west:
 *   npx flagstone capture tests/captures/night-lights.ts
 */
export const nightLights = capture(async (c) => {
  const road = 'night-mail:post_road';
  await joinParty(c, await c.bot('bob'));
  await c.admin(`teleport ${c.player.name} 53 27 0 ${road}`);
  await c.admin(`teleport bob 62 22 0 ${road}`);
  await c.wait(1500);
  await c.shot('night-lanterns');
  await c.admin(`coach:road ${c.player.name}`);
  await c.wait(9000);
  c.record({ fps: 12 });
  await c.wait(4000);
  await c.shot('night-coach-near');
  await c.wait(4500);
  await c.stop('night-coach-lamps');
});
