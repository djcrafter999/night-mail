import { kitRpg } from '@flagstone-engine/kit-rpg';
import { defineGame } from '@flagstone-engine/schema';

export default defineGame({
  id: 'night-mail',
  name: 'Night Mail',
  version: '0.1.0',
  tileSize: 32,
  startMap: 'night-mail:town',
  startPosition: { x: 6, y: 9 },
  player: { sprite: 'night-mail:character', speedMs: 200 },
  modules: [
    // Every RPG module (`npx flagstone docs modules`); override a module's config by its ID, `false` drops one.
    ...kitRpg({
      inventory: { currency: { name: 'gold', sprite: 'night-mail:items' }, groundSprite: 'night-mail:items' },
      skills: { startingSkills: ['night-mail:firebolt'] },
    }),
  ],
});
