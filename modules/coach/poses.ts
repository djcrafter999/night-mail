import { Bag } from '@flagstone-engine/inventory/shared';
import type { ServerContext } from '@flagstone-engine/server';
import { defineSystem, PlayerControlled, Sprite } from '@flagstone-engine/sim';
import { type coachModule, Dizzy } from './shared.ts';

/**
 * Draws each player as they are: on their feet, with a bag over the shoulder, or flat on their back.
 *
 * Each pose is a sprite of its own, because the engine draws whatever moves with its sprite's `walk` animation. It is
 * worked out afresh on every tick, so a character saved in one pose comes back in the right one.
 */
export function poses(ctx: ServerContext<typeof coachModule>): void {
  const { config, world } = ctx;
  const [standing, carrying, fallen] = config.playerSprites;
  ctx.system(
    defineSystem({
      id: 'coach:poses',
      after: ['coach:drive'],
      run: (instance) => {
        for (const player of instance.entities.with(PlayerControlled, Sprite)) {
          const sprite = instance.entities.get(player, Sprite);
          const down = (world.tick * 1000) / world.tickRate < (instance.entities.get(player, Dizzy)?.untilMs ?? 0);
          // The only things to carry in this game are mailbags.
          const loaded = instance.entities.get(player, Bag)?.slots.some((stack) => stack !== null) ?? false;
          const spriteId = down ? fallen : loaded ? carrying : standing;
          if (sprite !== undefined && sprite.spriteId !== spriteId) instance.entities.set(player, Sprite, { ...sprite, spriteId });
        }
      },
    }),
  );
}
