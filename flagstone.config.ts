import { audio } from '@flagstone-engine/audio';
import { instances } from '@flagstone-engine/instances';
import { inventory } from '@flagstone-engine/inventory';
import { lighting } from '@flagstone-engine/lighting';
import { npc } from '@flagstone-engine/npc';
import { parties } from '@flagstone-engine/parties';
import { defineGame } from '@flagstone-engine/schema';

export default defineGame({
  id: 'night-mail',
  name: 'Night Mail',
  version: '0.1.0',
  tileSize: 32,
  startMap: 'night-mail:test',
  startPosition: { x: 3, y: 5 },
  player: { sprite: 'night-mail:character', speedMs: 200 },
  // The reasons for each setting are in docs/engine-notes.md, "Modules".
  modules: [
    [
      inventory,
      {
        bagSlots: 1,
        equipSlots: [],
        ownershipMs: 0,
        decayMs: 90_000,
        pickupRange: 1,
        // Stand-in: the bag window cannot hide the currency, so it has no name (engine-notes.md, "Engine gaps").
        currency: { name: '' },
        groundSprite: 'night-mail:items',
      },
    ],
    [
      npc,
      {
        factions: {
          mail: { hostileTo: [] },
          trust: { hostileTo: [] },
          pickets: { hostileTo: [] },
          villagers: { hostileTo: [] },
          livestock: { hostileTo: [] },
        },
        thinkMs: 500,
      },
    ],
    [parties, { maxSize: 5 }],
    [instances, { emptyLifetimeMs: 60_000, maxInstances: 100 }],
    [lighting, { defaultMap: 'none' }],
    [audio, { maxVoices: 16, musicVolume: 0.5, effectsVolume: 1 }],
  ],
});
