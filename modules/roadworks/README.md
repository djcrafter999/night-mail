# roadworks

What the crew acts on along the road: the action key, the toll gates with
their lodge bells (design rule R13), fallen branches (R14), built on
blocking and clearing tiles on one running copy of a map, sheep (R15) and the dogs (R16) and the
forks with their swing bars (R17), and the bridge lamps (R18). Needs the `coach`
module, which gates watch, `lighting`, and `npc` for the sheep.

## Rules

- **Action key.** E uses the nearest road feature within 1 tile, diagonals
  included. With none there it does nothing. A feature with a hold time is
  used only once the key has been down that long; letting go, or walking out of
  reach, starts it over. Everyone near sees the hold as a ring filling on the
  feature.
- **Branches (R14).** A branch blocks the three road tiles, not the verges. A
  player beside any of its tiles holds E for 4 seconds to clear it (3 in a crew of two: R21). While two or
  more hold it, on any of its tiles, it goes at the speed of 1.5 seconds for the whole.
- **Holding together.** Each player has a count of their own, which is lost when
  they let go; the first to be full finishes the job. A second player changes the speed of
  both counts, not the share already done: help after 2 of 4 seconds clears a branch
  0.75 seconds later. When the helper leaves, the rest goes at the slow speed
  again. Meanwhile the rings are blue instead of gold and all show the fullest count.
  A bridge lamp goes no faster for two. Its one ring shows the fullest count too, in gold.
- **Toll gates (R13).** Closed at the start of every copy. The bell wakes the
  keeper: the gate opens 8 seconds later and closes after another 45, unless
  the coach's leaders are within 10 road tiles or the coach is on it. Once the
  body has passed, the gate closes at once and its bell is dead. Until then it
  can be rung again whenever the gate is closed.
- **Sheep (R15).** `sheep.ts` and `sheep_shared.ts`. They are NPCs
  (`content/npcs/sheep.json`), and the `npc` module makes them wander, up to 6
  tiles from homes 4 tiles off the road. E beside one shoos it: it is at once on a free
  tile at least 4 tiles from the road on its home side, and players see it run there,
  drawn as `night-mail:sheep_bolt`. It then wanders as before. A sheep on the coach's path stops the coach at "a sheep".
  While the lead horses are within 6 tiles, a sheep one step from the path stands still,
  so none blocks it too late to be shooed.
- **The lodge's light.** `LODGE_LIGHT` in `shared.ts` comes on at the bell, where
  it hangs beside the keeper's window, and goes off when the gate closes.
- A gate reads the coach's `status().tile` as a road tile, so the coach must
  walk the map's `road.path` from its first tile.

- **Dogs (R16).** A dog out of his kennel lies in front of it. He goes after the
  nearest player with a bag within 8 tiles of him, at 180 ms a tile on any
  ground, and barks as he sets off. Beside them he knocks them down
  (`coach.knockDown`): the bag drops and they cannot move for 1.5 seconds. Then he
  sits for 6 seconds. He never goes more than 14 tiles from his place, nor through
  a post office door, and goes home when he can get at nobody. Tiles are counted
  with diagonals, as for the action key. E with empty hands beside him holds him
  for 10 seconds, sitting or not; for a player with a bag he is no feature at
  all, so E still throws the bag aboard. He blocks nobody, and leaps to the
  verge when the horses are within 5 road tiles of him. The code is in `dogs.ts`.

- **Forks (R17).** On a night with a swing bar at a fork, one way is washed out for three
  road tiles and the bar starts across the other, so that the coach would go to the washout. A
  player beside the bar or its post holds E for 3 seconds to swing it over; two or more
  take 1 second. A swing ends the hold of everyone on it, so it is not put back until somebody presses again. The bar blocks the way it lies across, but runners can go round it and round the washout.
  Once the coach's leaders are on the fork's tile the way is settled and nobody can swing it. A
  washout cannot be cleared, and stops the coach at "the washout at Hobb's Fork". The code is in
  `forks.ts` and `forks_shared.ts`.

- **Bridge lamps (R18).** On a night with lamps each bridge has two, unlit at the start: one in the
  verge north of the road just before it, one south of the road just after. A player beside one holds E for 2
  seconds to light it. It burns for the night card's time, gutters for the last 10 seconds of it (a sound,
  and a flicker that grows) and goes out. A lit lamp cannot be topped up. While either is out the
  horses will not step onto the bridge, and the coach is stopped at "Dun Bridge, in the dark"; they mind only its first
  tile, so a lamp that goes out as they cross stops nobody. Players can cross in the dark. Once the leaders are on
  the bridge its lamps cannot be lit. The code is in `bridges.ts` and `bridges_shared.ts`.

## Placed entity `bridge`

`{ "name": "Dun Bridge", "roadTile": 2150, "otherWay": false, "lamps": [[x, y], [x, y]] }`, placed on the first of
its tiles that the coach comes to. `otherWay` is true for a bridge on the way at a fork that `road.path` does
not take. Nothing is there until `putLamps`, and the coach crosses.

## Placed entity `fork`

`{ "name": "Hobb's Fork", "roadTile": 860, "ways": ["high_road", "low_road"], "washoutTile": 1000 }`,
placed where the bar's post stands: in the corner between the two ways, two tiles along each. `ways` are the
names night cards use, first the way of `road.path`. The other way's tiles are in the map's
`forks` property. Nothing is there until `setFork`, and the coach goes by `road.path`.

## Placed entity `toll_gate`

`{ "name": "Hartle Bar", "roadTile": 150 }`, placed where the bell hangs. The
gate lies across the three tiles of the road at that tile of the map's
`road.path`. Draw the lodge and the bell into the map; the closed gate's tile
is set by the module.

## Placed entity `branch_site`

`{ "roadTile": 480 }`, placed on that road tile. Nothing lies there until
`dropBranches` names the site. The `run` module drops as many of those on the night
card as the crew's size calls for (R21).

## Placed entity `sheep_crossing`

`{ "name": "Lamb Lane", "roadTile": 1350 }`, placed on the field straight across
from that road tile, at the middle of the sheep's homes: that is their home side. The
road must be straight there for as far as they wander. Nothing is there until `putSheep`.

## Placed entity `kennel`

`{ "name": "Biscuit" }`, the dog's name, and his `sprite` if it is not `night-mail:dog`, placed where the kennel stands. His own
place is the tile south of it. Nothing is there until `letDogsOut` names the
kennel. The `run` module lets out `kennel_hobbs_end` when the crew's size and the
night call for it (R21), and `kennel_dunmere` on a night with `crumb`.

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `blockTile` | a stone block | The tile that blocks, as `<tileset ID>/<index>`. This and the others below are in the `road_features` tileset |
| `layer` | `ground` | The map layer it is set on, in place of the tile there |
| `gateTiles`, `gateOpenTiles` | | The three tiles across the road of a toll gate shut, which block, and open, which cost what the road does |
| `branchTiles` | | A fallen branch lying west to east, and north to south, three tiles each |
| `branchHoldMs` | 4000 | How long one player holds E to clear a branch, unless `setBranchHold` gave the copy another time |
| `branchTogetherMs` | 1500 | How long two or more take together |
| `barTiles` | | A swing bar lying west to east, and north to south, three tiles each |
| `barPostTile`, `washoutTiles` | | The bar's post, and a washed-out road, three tiles by three |
| `barHoldMs`, `barTogetherMs` | 3000, 1000 | How long one player holds E to swing a bar, and two or more together |
| `lampHoldMs` | 2000 | How long one player holds E to light a bridge lamp |
| `lampGutterMs` | 10000 | How long before it goes out a lamp gutters |
| `gateWakeMs` | 8000 | From the bell until the gate opens |
| `gateOpenMs` | 45000 | How long it stays open |
| `gateHoldTiles` | 10 | An open gate waits for a coach this many road tiles away |
| `dogPaceMs` | 180 | A dog's time for a tile. Need not be a multiple of 50 |
| `dogSightTiles`, `dogLeashTiles` | 8, 14 | How near a carrier must be, and how far he goes from his place |
| `dogTripMs`, `dogSitMs`, `dogPetMs` | 1500, 6000, 10000 | How long he holds a carrier, sits after it, and stays when petted |

## API (`ctx.use('roadworks')`)

- `block(instance, tiles, look?)`: blocks tiles on that copy only, with
  `blockTile`, another tile, or a list with one for each of `tiles`.
- `clear(instance, tiles)`: gives them back what the map has there.
- `gates(instance)`: the toll gates of that copy, each with its name, road
  tile, blocked tiles and state (`closed`, `waking` or `open`).
  `removeGate(instance, entity)` takes one away with its bell and leaves the
  road open, for a night card without toll gates.
- `dropBranches(instance, sites?)`: drops a branch on each of those placed
  sites (`['branch_site_1']`), or on every one. `branches(instance)` lists them, each
  `{ entity, roadTile, tiles }`, and `clearBranch(instance, entity)` clears one.
  A test that needs an open road clears them all:
  `for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity)`.
- `setBranchHold(instance, ms)`: how long one player holds to clear a branch on that
  copy. The `run` module sets it as the coach leaves.
- `crossings(instance)`: the crossings that have sheep, each `{ name, roadTile }`.
- `putSheep(instance, perCrossing)`: puts that many sheep at every crossing, in
  place of any there; 0 takes them away. `sheep(instance)` lists them, each
  `{ entity, roadTile }` with the road tile of its crossing, and `sheepOn(instance,
  roadTile)` says whether one is on that tile of the coach's path. A test that needs a
  sheep to stand still puts it back with `putOn` on every tick.
- `letDogsOut(instance, kennels?)`: puts out those placed kennels, or every one,
  with their dogs. `dogs(instance)` lists them, each `{ entity, kennel, name, state,
  home }`; `state` is `home`, `chasing`, `sitting` or `petted`.
- `setFork(instance, fork, { open, bar })`: sets up a placed fork from a night card. `open` is one of its `ways`.
  With `bar` the other way is washed out and the bar stands wrong; without, the coach takes the open way and nothing is there.
- `bars(instance)`: the swing bars, each `{ entity, fork, name, roadTile, post, tiles, otherWay, washout }`. `otherWay` is
  whether the coach would leave `road.path` there, and `washout.otherWay` whether the washout is on that way: when they are
  the same, the bar is set wrong. `swingBar(instance, entity)` swings one.
- `putLamps(instance, burnMs)`: puts two unlit lamps at every bridge; a lit one burns for `burnMs`. The `run` module does
  it on a night with `bridge_lamps`.
- `bridges(instance)`: the bridges that have lamps, each `{ bridge, name, roadTile, otherWay, at, lamps }`, each lamp
  `{ entity, at, until }`, with `until` the tick it goes out, or null while it is out. `lightLamp(instance, entity)` lights one.
- `features(list)`: gives the action key more to work on. `list(instance)`
  returns the features now on a copy, each `{ at, holdMs?, togetherMs?, entity?, use(player) }`; `use`
  returns a reject code when it cannot be used. A hold is
  shared by everyone on features of the same `entity`, if they have a `togetherMs`.
  Call it during setup. The
  `run` module's post office counters use it.

Blocking a tile moves whoever stands on it to the nearest free tile, the
coach included, so check that the coach is clear first (R13).

## Intent and events

- `roadworks:action` `{}`: the action key. Refused with `nothing_here`, or the
  feature's own code; a bell's are `gate_waking`, `gate_open` and
  `coach_has_passed`. On a feature with a hold time it starts the hold.
- `roadworks:release` `{}`: the key comes up. An unfinished hold is lost.
- `roadworks:rungAgain` `{ gate }`: someone rang while the keeper is on his way. For
  other modules only: his answer is a bark of the `calls` module.
- `roadworks:branchDragged` `{ at }`: a player dragged a branch clear, sent to
  everyone on the copy. `clearBranch` does not send it. `branch_drag` plays on it.
- `roadworks:barSwung` `{ bar, at }`: a swing bar was swung, sent to everyone on the copy. `swing_bar` plays at its post.
- `roadworks:lampLit` and `roadworks:lampGuttered` `{ lamp, at }`: a lamp was lit, or has 10 seconds left. Sent to everyone on the copy; `lamp_lit` and `lamp_gutter` play at it.
- `roadworks:bellRung` `{ gate, at }` and `roadworks:gateMoved`
  `{ gate, open, at }`: sent to everyone on the copy. `gate_bell` and
  `gate_creak` in `content/sounds/` play on them.
- `roadworks:sheepShooed` `{ sheep, at }`: sent to everyone on the copy, with the tile the
  sheep stood on. `sheep_bleat` plays there.

- `roadworks:dogBarked` `{ dog, at }`: a dog sets off after someone, with
  `dog_bark`. `roadworks:dogPetted` `{ dog }`: someone petted him. Both go to
  everyone on the copy.

## Commands

`roadworks:block <player> <x,y> ...` and `roadworks:clear <player> <x,y> ...`
(admin) change the copy that the player is in. `roadworks:branches <player>
<drop|clear>` drops a branch on every site of that copy, or clears them all. `roadworks:dogs
<player>` lets the dogs out of every kennel there. `roadworks:sheep
<player> <number>` puts that many sheep at each crossing there, 0 to 5. `roadworks:fork <player>
<fork> <open way>` puts up the bar and the washout at a fork there: `roadworks:fork Wren fork_hobbs high_road`. `roadworks:lamps <player>
<burn seconds>` puts unlit lamps at every bridge there.
