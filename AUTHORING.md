# Making Night Mail

This folder is the game. It lists six engine modules one by one in
`flagstone.config.ts`: inventory, NPCs, parties, instances, lighting and
audio. `docs/engine-notes.md`, "Modules", says why each is on and why the
others are off. It holds the yard, where characters start, the road, and a
small test map with a road that bends twice, for trying modules out.

Run every command in this folder as `npx flagstone <command>`. Every
command takes `--json` (machine-readable output) and `--help`, and exits
non-zero on failure. Everything below is also in the generated reference:
`npx flagstone docs` lists its topics.

## The loop

1. **Edit** files in `content/`, `scripts/`, `map-scripts/` or the config.
2. **Validate**: `npx flagstone validate`. Every problem has a code, a
   file and line, and a fix. `npx flagstone docs errors <code>` explains
   a code.
3. **Test**: `npx flagstone test` type-checks the TypeScript
   (`tsconfig.json`), then plays the scenarios in `tests/` headless
   (`npx flagstone test game` runs files matching `game`).
   `console.log` in tests and scripts shows in its output.
4. **Look**: `npx flagstone map ascii <map>` (collision and entities as
   text), `npx flagstone map render <map> --out map.png`, and
   `npx flagstone screenshot --out shot.png [--at x,y,0,night-mail:test]`
   (the real browser client). `npx flagstone capture <script>` plays a
   script (you in the browser, bots as other players) and saves PNGs and
   GIFs; a failed check exits 1 (`npx flagstone capture --help`).
5. **Play**: `npx flagstone dev` and open the printed URL (two tabs for
   two players). It reloads content, scripts, map tiles and placed
   entities when you save, and rebuilds the world when a map's size,
   floors, layers or tilesets change. The same server has a live visual
   editor at `/editor/` for people (`/editor/?name=ann`): what they paint
   reaches players at once and is written to the same files, so anything
   done there can be done here too. If a person edits while you work, run
   `git diff` before you change a file they may have touched.

## Layout

```
flagstone.config.ts     game id, tile size, start map and position, player sprite, modules
content/
  tilesets/<name>.tileset.json + .png   tiles and their properties (blocksMove, ...)
  sprites/<name>.sprite.json + .png     frame size and named animations
  maps/<name>/map.json                  size, floors, layers, tilesets
  maps/<name>/entities.json             placed things: spawn points, portals, triggers, NPC spawners
  maps/<name>/chunks/                   the tiles (written by the map tools)
  night_cards/                          the nights: pace and problems (modules/run/README.md)
  bark_sets/                            what characters say, by occasion (modules/calls/README.md)
  calls/                                the five calls of keys 1 to 5 (modules/calls/README.md)
  items/ npcs/ loot_tables/             module content (one object per file, or an array with "id"s)
  sounds/                               sound effects and music
scripts/*.ts             game logic called from content (defineScript)
map-scripts/*.ts         scripts that build maps (run with `map script`)
art-scripts/*.mjs        scripts that draw original art (each says how to run it)
sound-scripts/           scripts that synthesize the sounds; `sh sound-scripts/build.sh` makes every .ogg
tests/*.test.ts          scenario tests
tests/load/              the load test (see "Scenario tests")
tests/captures/*.ts      capture scripts (`npx flagstone capture <script>`)
modules/<id>/            game-local modules (`module new`), each with a README and a test
modules/shared/          functions that several modules use (moving a player; a test bot on the test map)
data/                    database and generated files; not part of the game
```

**IDs.** Every object has the ID `night-mail:<name>`. The name is the file
name (`content/npcs/sheep.json` is `night-mail:sheep`,
`content/sprites/character.sprite.json` is `night-mail:character`), or the
`"id"` field inside an array file (`content/items/items.json`). Types have
separate ID spaces: an NPC and a sprite can share a name.

## Content

`npx flagstone docs content` lists every content type and its fields;
`npx flagstone content list` shows what the game has;
`npx flagstone content show sprites character` shows one object with defaults.
Start new objects from existing ones:

```
npx flagstone content new npcs ram --from sheep --set '{"name":"Ram"}'
```

`content new` checks the result and refuses to leave a broken file.

### Art: tilesets and sprites

Tiles are `tileSize` pixels square (the config). Keep art packs as you got
them in `art-source/` (git ignores it), import from there, and add each pack
to `CREDITS.md`:

```
npx flagstone art inspect art-source/forest.png      # grid, palette, and a contact sheet
npx flagstone art tileset art-source/forest.png --name forest --blocking 4-7 --opaque 8
npx flagstone art inspect art-source/wolf.png --frame 32x32
npx flagstone art sprite art-source/wolf.png --name wolf --frame 32x32 --anims 'idle=0;walk=0-2@150'
```

Art packs that ship one PNG per animation can be joined into one sprite:
`npx flagstone art sprite Wolf_Idle.png Wolf_Walk.png --name wolf --frame
32x32` makes animations `idle` and `walk` and prints where each sheet's
frames start. `--anchor 0.5,0.6` sets the point of the frame that stands
on the tile, for a small figure drawn mid-frame (default: bottom centre).
When a sheet's rows face other ways than south, west, east, north, say
so: `--directions south+east,west,north,-` (+ joins two directions, -
skips a row) adds `walk_south`, `walk_west`, ... from the right rows;
`--ms 200` sets the frame time. For a big sheet of small tiles,
`art inspect <png> --region 0,0,24,12` draws a block of cells larger.

`art inspect` writes `data/art/<name>.contact.png`: the image enlarged
with every cell numbered. Look at it to pick tile and frame numbers.
Without `--anims`, a sprite sheet with 4 rows becomes south, west, east and
north animations (`walk_south`, `idle_north`, ...), and one row becomes
`idle` (frame 0) and `walk` (the row). A character sprite needs `idle` and
`walk`. Items share a sheet and pick a frame with `"animation"`.

#### Our tiles

Three scripts draw our tilesets and write them straight into
`content/tilesets/`, with each tile's rules (what blocks, what is slow, what
is lit), so `flagstone art tileset` isn't used for them:

| Script in `art-scripts/` | Tileset | What is in it |
|---|---|---|
| `countryside.mjs` | `countryside` | road, verge, fields, water, hedges, woods, bridges |
| `village.mjs` | `village` | cottages, offices, lodges, the quay, the inn and its yard |
| `road_features.mjs` | `road_features` | what `roadworks` puts on the road during a run |

Each also writes `map-scripts/tiles/<tileset>.ts`, which gives the map
scripts the tiles by name. After changing a script, run it, delete
`content/maps/` and rebuild the maps (below): maps store tile numbers, and a
new tile moves the ones after it. If only colours changed, the maps can stay.
`modules/roadworks` takes the `road_features` tiles from that file too. A tile
that lies across the road is a `drawing` of three; `lib/road.mjs` has the road
to draw under it.

A ground made with `edged` has 20 tiles, one for each way it can meet
another ground. `edgeTile` in `map-scripts/edges.ts` picks the right one.

### Maps

A map's cells hold tiles. Name a tile as `<tileset>/<index>` (e.g.
`countryside/0`, the index from the `art inspect` contact sheet) in map
scripts and map commands. Underneath, a map stores global IDs: 0 is
empty, the first tileset in the map's `tilesets` list has IDs `1` to
`count`, the next starts after it (`map info <map>` lists each tileset's
first ID). Two ways to make a map:

- **A map script** (best for a whole map): see `map-scripts/world.ts`. It
  builds the test map, the yard through `map-scripts/yard.ts` and the road
  through `map-scripts/post_road.ts`.
  Change them, delete the maps it made from
  `content/maps/`, and run `npx flagstone map script map-scripts/world.ts`.
  `b.newMap(name, { width, height, tilesets, layers })` (or `b.map(name)`
  for an existing one) gives a map editor with `set(x, y, tile)`,
  `fill(tile)`, `floodFill(x, y, tile)`, `rect(x, y, w, h, tile,
  { outline? })`, `line(x1, y1, x2, y2, tile)`, `room(x, y, w, h, { floor,
  wall, doors? })`, `scatter(tile, { count, seed, onTile?, area? })`,
  `stamp(prefab, x, y)`, `place(entity)`, `removeEntity(id)`, `get(x, y)`
  and `blocked(x, y)`. Each takes an optional `{ floor, layer }` last.
- **Map commands** (best for small edits):

```
npx flagstone map new cave --size 30x20 --tilesets night-mail:countryside --fill countryside/0
npx flagstone map rect cave 0 0 30 20 countryside/150 --outline
npx flagstone map place cave portal 1 10 --id to_test --props '{"to":{"map":"night-mail:test","x":3,"y":5}}'
npx flagstone map check            # unreachable areas, blocked entities, bad portal targets
```

The maps (`yard`, `post_road`, `test`, and `test_private`, the test field with a
copy for each party) come from `map-scripts/world.ts`: running it again
rebuilds them and drops anything placed with map commands. Either keep
changing the script, or stop running it once you edit with commands.

Placed entity types (`npx flagstone docs entities`): `spawn_point`,
`portal` (`to: {map, x, y}`), `stairs`, `trigger` (`onEnter`: a script
ID), and module ones such as `npc_spawner` (`npc`, `count`, `radius`,
`respawnMs`). Put a portal tile under each portal so players see it.

`map.json` settings (set them in a map script with `map.props({...})`):

- `persistence: { entities, tiles }`: what the map keeps across restarts.
  `entities`: ground items and built objects; `tiles`: tiles players
  built (needed by the building module). Off by default: the map is as
  its files say after a restart. `npx flagstone admin instance reset
  <map>` forgets what a map kept.
- `instancePolicy`: `shared` (default, one copy for everyone), `perParty`
  (each party gets its own copy: dungeons) or `perPlayer` (each player:
  houses). Private copies have their own NPCs and close a while after
  the last player leaves (`instances` module config `emptyLifetimeMs`).

### NPCs and items

- `content/npcs/<name>.json`: `name`, `sprite`, `faction`, `attackable`
  (always `false` here), `behaviour` (wander, leash, fightsBack). The
  factions are in the config, and none is hostile. An NPC appears in a map
  through an `npc_spawner`.
- `content/items/*.json`: `name`, `sprite` + `animation`, `stackable`,
  `onUse` (a script ID).

`npx flagstone docs module npc` (or any module ID) shows every field, the server API with exact types, and the
module's rules.

### Light and sound

Both are on in `flagstone.config.ts`. Maps without a `lighting` property are
bright.

- Lighting: day and night (`dayLengthMs`, `startTime`). Map property
  `"lighting": { "ambient": "#181420" }` makes a dark cave, `"none"` an
  always bright map. Lights: `npx flagstone map place <map> light 5 4
  --props '{"radius":4,"color":"#ffd9a0","flicker":0.3}'`, or a tileset
  tile's `"properties": { "light": { "radius": 3 } }`.
- Sound: `content/sounds/<name>.json` with the file next to it (`{
  "file": "hit.wav", "on": [{ "event": "inventory:pickedUp", "at": "entity" }] }`);
  map property `"music": "night-mail:theme"`. Players set volumes with `O`.
  Play a sound at a tile (`"at": "at"`), not at an entity: one that the player
  can't see is heard at full volume (issue 91). To make or change a sound, edit
  `sound-scripts/sounds.mjs` (the horn: `horn.mjs`, the yard's tune: `music.mjs`) and run `sh sound-scripts/build.sh` (needs ffmpeg).

Map properties go in `map.json` under `"properties"` (or the editor's map
settings). Look at them without a browser: `npx flagstone map render
test --effects all --out night.png`;
in the game: `npx flagstone screenshot`. `docs module lighting` (and the others) has the rest.

## Scripts

Game logic lives in `scripts/*.ts`. A script is declared with
`defineScript(id, (ctx, args) => ...)` and exported; content names it by
ID. A trigger's `onEnter` passes `{ entity, trigger }`: the entity that
stepped on it (an `EntityId`) and the trigger's `id` from `entities.json`
(a string). An item's `onUse` passes `{ user, item, slot }`: the user's
`EntityId`, the item ID and the bag slot. Declare them as the type
argument of `defineScript`.

```ts
import type {} from '@flagstone-engine/inventory/shared'; // makes ctx.use('inventory') typed
import type { EntityId } from '@flagstone-engine/schema';
import { defineScript, PlayerControlled } from '@flagstone-engine/sim';

export const counter = defineScript<{ entity: EntityId; trigger: string }>('night-mail:counter', (ctx, { entity: id }) => {
  if (ctx.instance.entities.get(id, PlayerControlled) === undefined) return; // NPCs walk on triggers too
  ctx.use('inventory').give(id, 'night-mail:bag_up', 1);
});
```

- `ctx.use('<module>')` is a module's server API; `ctx.has('<module>')`
  says whether it is enabled. `npx flagstone docs module <id>` prints
  the API's TypeScript interface (inventory: `give`, `take`, `count`,
  ...). Add `import type {} from
  '@flagstone-engine/<module>/shared'` to a file so `ctx.use` is typed there.
- `ctx.instance` is the map instance the script runs in (its
  `entities`), `ctx.rng` is the random source and `ctx.tick` the time.
  Scripts must be deterministic: no `Math.random`, no `Date`.
- State a script keeps in module-level variables lasts until the server
  restarts and is shared by every instance of a map. To remember
  something per character, save a component on it from a game-local module.

## Scenario tests

Tests play the real game headless with bots. See `tests/game.test.ts`.

```ts
import { fileURLToPath } from 'node:url';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';

const game = fileURLToPath(new URL('..', import.meta.url));

scenario('a player can walk across the yard', async (t) => {
  const world = await t.startGame(game);           // { seed } makes random things repeatable
  const alice = await world.bot('alice');          // logs in at the start position
  expect(await alice.moveTo(20, 16)).toEqual({ ok: true });
});
```

- **World**: `world.advance({ ticks | ms | seconds })`,
  `world.ascii(floor?, map?)` (a map as text), `world.instance(map?)` (a
  running map instance and its `entities`),
  `world.server.modules.use('<module>')` (the same API as in scripts, to
  set up or check state), `world.command(line)` (an admin command, run at once, not awaited, e.g.
  `teleport alice 5 5` or a module's `inventory:give alice night-mail:bag_up`; it
  returns `{ ok, output }`), `world.restart()` (persistence). To put an
  NPC somewhere: `world.command('npc:spawn night-mail:sheep 5 5 0 night-mail:test')`
  or `npc.spawn(world.instance('night-mail:test'), 'night-mail:sheep', { x: 5, y: 5,
  floor: 0 })` with `npc = world.server.modules.use('npc')`.
- **Bot**: `moveTo(x, y)` (walks a path, retrying when someone blocks
  the way; `{ok: true}` on arrival, `{ok: false, code: 'stopped'}` if it
  ended elsewhere, e.g. through a portal), `step(dir)`, `intent(name, data)` (any intent, e.g.
  `inventory:drop`, `inventory:pickUp`), `self()`, `entities()`,
  `find(name)`, `see(id)`, `mapId()`,
  `events()`, `waitFor(predicate)`, `command(line)` (an admin command as
  this bot's account, which needs the admin role).
- **Road**: each party has its own copy of `post_road`, so
  `world.instance('night-mail:post_road')` is not the copy a player is on.
  `modules/shared/test_road.ts` has `crewOf(world, 'alice', 'bob')` (bots in
  one party), `copyOf(world, bot)`, and `sharedRoad(t.startGame(game))` for a
  test of what is on the road, where one copy for everybody is simpler. Two
  players in a capture form a party with `tests/captures/party.ts`, and play
  a plan from `tests/crew_plan.ts` with `tests/captures/runners.ts`.
- **Load**: `node tests/load/run.ts` fills a server it starts itself with 100 bots
  on real connections, and takes as long as a real run; its head says what else it
  can do. It is no part of `npx flagstone test`. Run it after a change that every
  copy of the road pays for on every tick (`--for 60 --yard 5` compares two versions
  in about a minute), and keep `docs/engine-notes.md`, "What the server holds", true.
- **Restarts**: `node tests/restart/run.ts` (after `npx flagstone build`) stops and
  kills a server of its own with 100 players on the road, drops a real browser's
  connection for 10 seconds, and fails if a player or a save is not where it should
  be. It takes about 6 minutes and is no part of `npx flagstone test`. Run it after an
  engine upgrade, or a change to what is saved or to `modules/run/crew.ts`. Results:
  `docs/engine-notes.md`, "Restarts and dropped players".
- **Editor**: `world.editor('ann')` joins like the live editor:
  `edit(ops)` (the same operations as `map` commands), `undo()`,
  `others()`, `query('players')`. Use it to test that a change made while
  people play reaches them.
- A failed scenario prints the tick, every map a bot is on, and each
  bot's last messages.
- Module intents and events: `npx flagstone docs module <id>`. Typed
  module APIs in tests: `world.server.modules.use('<module>')`.

## Modules

The config lists each module as `[module, { ...config }]`; what the config
leaves out keeps its default. A new engine module needs its package in
`package.json`, at the same exact version as the rest. Each module adds
content types, placed entity types, intents and client UI. `npx
flagstone docs modules` lists the enabled and available ones. For logic that does
not fit a script, `npx flagstone module new <id>` scaffolds a game-local
module with an example intent, event and test.

## When something fails

- Read the code, location and fix in the message; `npx flagstone docs
  errors <code>` explains it.
- `npx flagstone validate --json` for every problem at once.
- A failing scenario prints what the bot was waiting for; `world.ascii()`
  and `world.describe()` show the world in a test.
