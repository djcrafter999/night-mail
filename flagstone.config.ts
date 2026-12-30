import { audio } from '@flagstone-engine/audio';
import { instances } from '@flagstone-engine/instances';
import { inventory } from '@flagstone-engine/inventory';
import { lighting } from '@flagstone-engine/lighting';
import { npc } from '@flagstone-engine/npc';
import { parties } from '@flagstone-engine/parties';
import { defineGame } from '@flagstone-engine/schema';
import { coach } from '#coach';
import { run } from '#run';
import { roadworks } from '#roadworks';
import { calls } from '#calls';

export default defineGame({
  id: 'night-mail',
  name: 'Night Mail',
  version: '0.1.0',
  tileSize: 32,
  startMap: 'night-mail:yard',
  startPosition: { x: 28, y: 16 },
  // Far enough that a light of radius 6 comes in from the edge of the screen: docs/engine-notes.md, "View radius".
  viewRadius: 30,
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
        // ENGINE-GAP: https://github.com/djcrafter999/night-mail/issues/73. The bag window always shows the currency,
        // so it has no name. Remove when the engine can switch the currency off.
        currency: { name: '' },
        groundSprite: 'night-mail:bag_lying',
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
    // Each crew has its own road. An empty one closes after 60 seconds (R22), and there is room for 100 (R30).
    [instances, { emptyLifetimeMs: 60_000, maxInstances: 100 }],
    [lighting, { defaultMap: 'none' }],
    [audio, { maxVoices: 16, musicVolume: 0.5, effectsVolume: 1 }],
    [coach, {}],
    [run, {}],
    [roadworks, {}],
    [calls, {}],
  ],
});
