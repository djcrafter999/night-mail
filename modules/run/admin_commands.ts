import type { EntityId, MapId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import type { MapInstance } from '@flagstone-engine/sim';
import type {} from '@flagstone-engine/instances/shared';
import type {} from '@flagstone-engine/parties/shared';
import { roadOf } from '../coach/path.ts';
import type { Crew } from './crew.ts';
import type { NightProgress } from './night_progress.ts';
import type { runModule } from './shared.ts';

/** Where a run an admin ends has stopped, as its crew reads it. */
const ENDED_AT = 'the roadside';

type Result = { readonly ok: boolean; readonly output: string };
const refuse = (output: string): Result => ({ ok: false, output });
const done = (output: string): Result => ({ ok: true, output });

/** The commands that try a run out. The engine refuses them to anybody without the admin role. */
export function adminCommands(
  ctx: ServerContext<typeof runModule>,
  progress: NightProgress,
): {
  /** The card ID of the night an admin has started for whoever a copy of the road belongs to. */
  readonly nightFor: (road: MapInstance) => string | undefined;
  /** Adds the commands. Separate, because the way home is set up after the cards. */
  readonly addRunCommands: (home: Pick<Crew, 'canGoHome' | 'sendHome'>) => void;
} {
  const { world } = ctx;
  const coach = ctx.use('coach');
  const instances = ctx.use('instances');
  const parties = ctx.use('parties');
  const cards = ctx.content('night_cards');
  /** The nights started, by the owner of the copy as the instances module writes it, until that copy opens. */
  const started = new Map<string, string>();

  const isRoad = (instance: MapInstance): boolean => roadOf(instance.map.meta.properties) !== undefined;
  const nights = () =>
    [...cards].flatMap(([id, { night, name }]) => (night === undefined ? [] : [{ id, night, name }])).sort((a, b) => a.night - b.night);
  const nightOf = (text: string | undefined) => nights().find(({ night }) => String(night) === text);
  const noSuchNight = (): Result => refuse(`Name a night: ${nights().map(({ night, name }) => `${night} (${name})`).join(', ')}.`);
  const playing = (name: string) => {
    const player = ctx.findPlayer(name);
    const instance = player && world.instanceOf(player.entity);
    return player === undefined || instance === undefined ? undefined : { ...player, instance };
  };

  /** Where the yard gate leads: the crews' road. */
  const beyondGate = () => {
    for (const { type, props } of world.project.maps.get(world.config.startMap as MapId)?.entities ?? []) {
      const to = type === 'portal' ? (props?.to as { map: MapId; x: number; y: number; floor?: number } | undefined) : undefined;
      if (to !== undefined && roadOf(world.project.maps.get(to.map)?.meta.properties) !== undefined) return { ...to, floor: to.floor ?? 0 };
    }
    return undefined;
  };

  const addRunCommands = (home: Pick<Crew, 'canGoHome' | 'sendHome'>): void => {
    ctx.command({
      name: 'run:night',
      role: 'admin',
      usage: '<player> <night>',
      description: "Takes a player's whole party from the yard to the road for a night, whether or not it is open to them.",
      run: ([name = '', number]) => {
        const player = playing(name);
        if (player === undefined) return refuse(`'${name}' is not playing.`);
        const night = nightOf(number);
        if (night === undefined) return noSuchNight();
        const to = beyondGate();
        if (to === undefined) return refuse('The yard has no gate to a road.');
        const crew = parties.members(player.entity).flatMap((entity: EntityId) => {
          const instance = world.instanceOf(entity);
          return instance === undefined ? [] : [{ entity, instance }];
        });
        if (crew.some(({ instance }) => isRoad(instance))) return refuse(`${player.name}'s crew is on the road. End that run first: run:end ${player.name}`);
        const party = parties.partyOf(player.entity);
        const owner = party === undefined ? `player:char:${player.characterId}` : `party:${party}`;
        const open = instances.list();
        if (open.some((copy) => copy.owner === owner && copy.map === to.map)) return refuse('The road of their last run is still closing. Try again in a minute.');
        if (open.filter((copy) => copy.map === to.map).length >= instances.config.maxInstances) return refuse('The road is full.');
        started.set(owner, night.id);
        for (const { entity, instance } of crew) instance.requestTransfer(entity, to);
        return done(`${night.name} (night ${night.night}) starts for ${crew.length === 1 ? player.name : `${player.name}'s crew of ${crew.length}`}.`);
      },
    });

    ctx.command({
      name: 'run:coach',
      role: 'admin',
      usage: '<player> <roadTile>',
      description: "Moves the coach of a player's run to a road tile. The run then saves nothing and is not on the best-crews board.",
      run: ([name = '', tile = '']) => {
        const player = playing(name);
        if (player === undefined) return refuse(`'${name}' is not playing.`);
        if (!/^\d+$/.test(tile)) return refuse('Write the road tile as a whole number.');
        try {
          coach.moveTo(player.instance, Number(tile));
        } catch (error) {
          return refuse(error instanceof Error ? error.message : String(error));
        }
        return done(`The coach drives on from road tile ${tile}. This run saves nothing.`);
      },
    });

    ctx.command({
      name: 'run:end',
      role: 'admin',
      usage: '<player>',
      description: "Ends a player's run: the coach stops where it is. Before the coach has left, the crew goes straight back to the yard.",
      run: ([name = '']) => {
        const player = playing(name);
        if (player === undefined) return refuse(`'${name}' is not playing.`);
        const { instance } = player;
        if (!isRoad(instance)) return refuse(`${player.name} is not on the road.`);
        if (coach.halt(instance, ENDED_AT)) return done(`${player.name}'s run is over.`);
        if (coach.status(instance) !== undefined) return refuse(`${player.name}'s run is already over.`);
        if (!home.canGoHome(instance)) return refuse('No run has started there.');
        home.sendHome(instance);
        return done(`${player.name}'s run is called off.`);
      },
    });

    ctx.command({
      name: 'run:open',
      role: 'admin',
      usage: '<player> <night>',
      description: 'Opens a night on the board to a character who is playing, for good.',
      run: ([name = '', number]) => {
        const player = playing(name);
        if (player === undefined) return refuse(`'${name}' is not playing.`);
        const night = nightOf(number);
        if (night === undefined) return noSuchNight();
        return progress.open(player.entity, night.night)
          ? done(`${night.name} (night ${night.night}) is open to ${player.name}.`)
          : refuse(`${night.name} (night ${night.night}) is already open to ${player.name}.`);
      },
    });
  };

  return {
    nightFor: (road) => {
      const owner = instances.ownerOf(road);
      const card = owner === undefined ? undefined : started.get(owner);
      if (owner !== undefined) started.delete(owner);
      return card;
    },
    addRunCommands,
  };
}
