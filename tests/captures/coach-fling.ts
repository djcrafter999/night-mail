import { capture } from '@flagstone-engine/cli';

/**
 * Nobody takes Mossford's bag, so the guard flings it onto the verge at the
 * far sign:
 *   npx flagstone capture tests/captures/coach-fling.ts
 */
export const coachFling = capture(async (c) => {
  const me = c.player.name;
  await c.admin(`teleport ${me} 96 118 0 night-mail:post_road`);
  await c.wait(1200);
  await c.admin(`roadworks:clear ${me} 111,66 112,66 113,66`); // Hartle Bar's gate
  await c.admin(`coach:road ${me} 200`);
  // The body follows two tiles behind the leaders: it is past the far sign, road tile 360, after 363 tiles of 200 ms.
  await c.wait(70_500);
  c.record({ fps: 12 });
  await c.wait(2700);
  await c.shot('coach-bags-flung');
  await c.wait(1500);
  await c.stop('coach-bags-flung');
});
