import { capture } from '@flagstone-engine/cli';
import { joinParty } from './party.ts';

/**
 * Two players in one party go through the yard gate and meet on their own
 * copy of the road. A stranger who went ahead of them is not on it:
 *   npx flagstone capture tests/captures/crew-road.ts
 * With `maxInstances: 1` in flagstone.config.ts the stranger's copy fills the
 * road, and the player is refused at the gate instead (R30).
 */
export const crewRoad = capture(async (c) => {
  const stranger = await c.bot('stranger');
  await stranger.moveTo(42, 18);
  await stranger.waitFor(() => stranger.mapId() === 'night-mail:post_road');
  const mate = await c.bot('mate');
  await joinParty(c, mate);
  await c.player.walkTo(38, 19);
  c.record({ fps: 8 });
  const walk = mate.moveTo(42, 20);
  await c.player.hold('KeyD', 1200);
  await walk;
  await c.wait(1200);
  const out = ((await c.player.panel('run:start')) ?? '') !== '';
  await c.shot(out ? 'crew-road-arrived' : 'road-full');
  await c.stop(out ? 'crew-road' : 'road-full');
  if (out) c.expect(stranger.entities().every((e) => e.id === stranger.self().id || e.name !== 'mate'), 'the stranger has the road alone');
});
