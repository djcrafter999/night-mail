import { defineClient, type EffectItem } from '@flagstone-engine/client';
import { ActionIntent, BellRung, Hold, ReleaseIntent, roadworksModule } from './shared.ts';

/** Why the action key did nothing, for the player who pressed it. Other codes stay silent. */
const REFUSED: Readonly<Record<string, string>> = {
  gate_waking: 'The keeper is on his way.',
  gate_open: 'The gate is open.',
  coach_has_passed: 'The coach has gone by.',
};

/** The hold ring, in CSS pixels at zoom 1. */
const RING = { radius: 13, width: 5, parts: 32, back: 0x1c1a16, fill: 0xffd24a };

/** An arc of the hold ring from the top clockwise, `share` of the way round. */
function arc(x: number, y: number, zoom: number, share: number, width: number, color: number): EffectItem[] {
  const point = (part: number): [number, number] => {
    const angle = (2 * Math.PI * part) / RING.parts;
    return [x + Math.sin(angle) * RING.radius * zoom, y - Math.cos(angle) * RING.radius * zoom];
  };
  const end = Math.min(1, Math.max(0, share)) * RING.parts;
  const items: EffectItem[] = [];
  for (let part = 0; part < end; part++) {
    const [x1, y1] = point(part);
    const [x2, y2] = point(Math.min(end, part + 1));
    items.push({ kind: 'line', x1, y1, x2, y2, color, width: width * zoom });
  }
  return items;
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
      const self = ctx.self();
      const text = result.ok ? undefined : REFUSED[result.code];
      if (self !== null && text !== undefined) ctx.floatText(self, text, '#ffd9a0', 2000);
    });
  };
  ctx.bind('KeyE', 'Use what is beside you (hold it to drag a branch)', use, letGo);

  // R14: a ring fills on the feature each player is holding. In the screen slot, so that the night does not darken it.
  ctx.effect({
    id: 'roadworks:holds',
    slot: 'screen',
    draw: ({ serverMs, tileSize, zoom, originX, originY, floor }) =>
      ctx.entities().flatMap((entity) => {
        const hold = entity.get(Hold)?.now;
        if (!hold || hold.at.floor !== floor) return [];
        const x = ((hold.at.x + 0.5) * tileSize - originX) * zoom;
        const y = ((hold.at.y + 0.5) * tileSize - originY) * zoom;
        return [
          ...arc(x, y, zoom, 1, RING.width + 2, RING.back),
          ...arc(x, y, zoom, (serverMs - hold.startMs) / hold.ms, RING.width, RING.fill),
        ];
      }),
  });

  // Seen until it can be heard: the bell's sound comes with issue 12.
  ctx.on(BellRung, ({ at }) => ctx.floatText(at, 'Ding! Ding!', '#ffe38a', 1500));

  return {};
});
