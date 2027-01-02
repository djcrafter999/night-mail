import { defineClient, type EffectItem } from '@flagstone-engine/client';
import { floatOverhead } from '../shared/overhead.ts';
import { ActionIntent, DogPetted, Hold, ReleaseIntent, roadworksModule } from './shared.ts';

/** Why the action key did nothing, for the player who pressed it. Other codes stay silent; the keeper himself answers a second ring. */
const REFUSED: Readonly<Record<string, string>> = {
  gate_open: 'The gate is open.',
  coach_has_passed: 'The coach has gone by.',
  nothing_to_catch: 'No bag to swap here.',
};

/** The hold ring, `night-mail:hold_ring`: frame 0 lies behind it, and frame n is n steps of it. Gold for one player, blue while two or more hold together. */
const RING = { sprite: 'night-mail:hold_ring', steps: 24, alone: 0xffd24a, together: 0x6fd3ff } as const;

/** The hold ring about a point of the view, filled for `share` of the way round from the top clockwise. */
function ring(x: number, y: number, share: number, tint: number): EffectItem[] {
  const step = Math.ceil(Math.min(1, Math.max(0, share)) * RING.steps);
  const back: EffectItem = { kind: 'sprite', sprite: RING.sprite, frame: 0, x, y };
  return step === 0 ? [back] : [back, { ...back, frame: step, tint }];
}

export const roadworks = defineClient(roadworksModule, (ctx) => {
  let held = false;
  const letGo = (): void => {
    if (held) void ctx.send(ReleaseIntent, {});
    held = false;
  };
  // The key can come up while another window has the focus, and then the page is not told.
  globalThis.window?.addEventListener('blur', letGo);

  const use = (): void => {
    held = true;
    void ctx.send(ActionIntent, {}).then((result) => {
      const text = result.ok ? undefined : REFUSED[result.code];
      if (text !== undefined) floatOverhead(ctx, ctx.self(), text, '#ffd9a0', 2000);
    });
  };
  ctx.bind('KeyE', 'Use what is beside you (hold it to drag a branch)', use, letGo);

  // R14: a ring fills on the feature each player is holding. In the screen slot, so that the night does not darken it.
  ctx.effect({
    id: 'roadworks:holds',
    slot: 'screen',
    draw: ({ serverMs, tileSize, zoom, originX, originY, floor }) => {
      const holds = ctx.entities().flatMap((entity) => entity.get(Hold)?.now ?? []);
      const share = (hold: (typeof holds)[number]): number => (serverMs - hold.startMs) / hold.ms;
      return holds.flatMap((hold, i) => {
        if (hold.at.floor !== floor) return [];
        const sameTile = (h: (typeof holds)[number]): boolean => h.at.x === hold.at.x && h.at.y === hold.at.y && h.at.floor === hold.at.floor;
        // One ring on a tile, or the ring of whoever came last would hide the others.
        if (holds.findIndex(sameTile) !== i) return [];
        // It shows the hold that is furthest on, because that one finishes it. Held together, so does every ring on the feature.
        const done = Math.max(...holds.filter((h) => sameTile(h) || (hold.together && h.entity === hold.entity)).map(share));
        const x = ((hold.at.x + 0.5) * tileSize - originX) * zoom;
        const y = ((hold.at.y + 0.5) * tileSize - originY) * zoom;
        return ring(x, y, done, hold.together ? RING.together : RING.alone);
      });
    },
  });

  ctx.on(DogPetted, ({ dog }) => floatOverhead(ctx, dog, 'Good dog!', '#9fe870', 2000));

  return {};
});
