import { defineClient, type EffectItem } from '@flagstone-engine/client';
import { BagTrampled, coachModule, Dizzy } from './shared.ts';

/**
 * The stars over a dizzy player, in CSS pixels at zoom 1. They turn above the name, for the bag that was dropped hides
 * the head, and each twinkles in its turn: `frames` are those of `star` in `night-mail:marks`.
 */
const STARS = { count: 3, turnMs: 900, wide: 15, high: 5, above: 26, frames: [0, 1], twinkleMs: 150 } as const;

/** The engine's client draws the chain like any other walkers, and its audio module plays the horn. */
export const coach = defineClient(coachModule, (ctx) => {
  ctx.on(BagTrampled, ({ at }) => ctx.floatText(at, 'Trampled!', '#ff9a7a', 2000));

  // R6, R16: who is down asks for no step, or each one would be drawn and then taken back when the server refuses it.
  ctx.canStep(() => {
    const self = ctx.self();
    return self === null || ctx.clock() >= (ctx.entity(self)?.get(Dizzy)?.untilMs ?? 0);
  });

  // In the screen slot, so that the night does not darken them.
  ctx.effect({
    id: 'coach:dizzy',
    slot: 'screen',
    draw: ({ serverMs, tileSize, zoom, originX, originY, floor }) =>
      ctx.entities().flatMap((entity): EffectItem[] => {
        const at = serverMs < (entity.get(Dizzy)?.untilMs ?? 0) ? ctx.where(entity.id) : undefined;
        if (at === undefined || at.floor !== floor) return [];
        const x = ((at.x + 0.5) * tileSize - originX) * zoom;
        const y = (at.y * tileSize - originY - STARS.above) * zoom;
        return Array.from({ length: STARS.count }, (_, i): EffectItem => {
          const angle = 2 * Math.PI * (serverMs / STARS.turnMs + i / STARS.count);
          return {
            kind: 'sprite',
            sprite: 'night-mail:marks',
            frame: STARS.frames[(Math.floor(serverMs / STARS.twinkleMs) + i) % STARS.frames.length] as number,
            x: x + Math.cos(angle) * STARS.wide * zoom,
            y: y + Math.sin(angle) * STARS.high * zoom,
          };
        });
      }),
  });

  return {};
});
