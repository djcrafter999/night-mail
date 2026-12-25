import { defineClient, type EffectItem } from '@flagstone-engine/client';
import { BagTrampled, coachModule, Dizzy } from './shared.ts';

/**
 * The stars over a dizzy player, in CSS pixels at zoom 1. They turn above the name, for the bag that was dropped hides
 * the head. Issue 57 draws the final ones.
 */
const STARS = { count: 3, turnMs: 900, wide: 14, high: 5, size: 4, above: 26, color: 0xffe38a } as const;

/** The engine's client draws the chain like any other walkers, and its audio module plays the horn. */
export const coach = defineClient(coachModule, (ctx) => {
  ctx.on(BagTrampled, ({ at }) => ctx.floatText(at, 'Trampled!', '#ff9a7a', 2000));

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
        const size = STARS.size * zoom;
        return Array.from({ length: STARS.count }, (_, i) => {
          const angle = 2 * Math.PI * (serverMs / STARS.turnMs + i / STARS.count);
          const [sx, sy] = [x + Math.cos(angle) * STARS.wide * zoom, y + Math.sin(angle) * STARS.high * zoom];
          const line = (dx: number, dy: number): EffectItem => ({
            kind: 'line',
            x1: sx - dx,
            y1: sy - dy,
            x2: sx + dx,
            y2: sy + dy,
            color: STARS.color,
            width: 1.5 * zoom,
          });
          return [line(size, 0), line(0, size)];
        }).flat();
      }),
  });

  return {};
});
