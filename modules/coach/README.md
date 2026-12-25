# coach

Walks the mail coach along a path: three one-tile entities (leaders,
wheelers, body) on consecutive tiles, all stepping at once at one pace
(design rules R1 and R27). Before each step it reads the tile ahead of the
leaders. If that is not free, the coach stops for good, at the place that
blocks it (R4). While a block lies within 12 tiles ahead, the guard calls the
alarm every 2 seconds (R5). A player on the road sets off no alarm, but still
stops the coach until bowling over is built (issue 32). The guard blows the
horn (R24). The bags aboard are the `run` module's. The `run` module
starts it, 30 seconds after the first player arrives.

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `sprites` | `night-mail:coach_leaders`, `night-mail:coach_wheelers`, `night-mail:coach_body` | Sprites of the leaders, the wheelers and the body |
| `alarmTiles` | 12 | How far ahead of the leaders the guard sees a block |
| `alarmEveryMs` | 2000 | Time between two alarm calls |
| `hornEveryMs` | 8000 | Time between two plain horn calls |
| `hornGapMs` | 1000 | Least time from the start of one horn call to the start of the next |
| `hornRange` | 160 | Tiles from the body within which a player hears the horn |
| `gateCallTiles` | 60 | How far before a toll gate the gate call sounds |

## API (`ctx.use('coach')`)

- `startOnRoad(instance, paceMs)`: puts the coach on the map's own road and
  sets it off on the next tick. The leaders start on road tile 0, with the
  wheelers and the body straight behind them, so they reach road tile *n*
  exactly *n* times the pace after leaving. The road is the map's `road.path`
  property. It replaces a coach already there.
- `start(instance, { path, paceMs, behind? })`: the same along any path. The
  body starts on the path's first tile and the leaders on the third, unless
  `behind` gives two tiles for the body and the wheelers to start on.
- `status(instance)`: the three entities, the path index of the leaders'
  tile (on the road: the road tile), and `moving`, `stopped` or `arrived`.
  Once stopped, `stoppedAt` is the name of the place.
- `places(nameOf)`: names what can block a road tile. `nameOf(instance,
  roadTile)` returns a name or undefined; the first one given wins, and a tile
  nobody names is "road tile 100". `roadworks` names the toll bars and
  fallen branches. Call it during setup.
- `landmarks(list)`: adds what the guard blows for. `list(instance)` returns
  `{ kind: 'gate' | 'village', roadTile, place? }` for each toll gate and each
  near sign on a copy; `place` is the village's short name. `roadworks` gives the gates and `run` the villages. Call it
  during setup.

`path.ts` has `tilesThrough(corners)`, every tile along straight lines, and
`roadOf(properties)`, the road of a map.

`COACH_LAMP` in `shared.ts` is the light on the body, and moves with it. It stands
for both lamps until the engine can give an entity two lights (issue 86).

## The horn

The sounds are `night-mail:horn_plain`, `horn_gate`, `horn_village` and
`horn_alarm`. Each call is sent as `audio:play` to the players on the coach's
copy of the map who are within 160 tiles of its body, and to nobody else.

- The plain call sounds on the tick the coach leaves, and every 8 seconds from
  then on.
- The gate call sounds as the leaders reach the road tile 60 before a toll
  gate, open or not, and the village call as they reach a near sign.
- The alarm sounds with each `coach:alarm`.
- No call starts within a second of the one before. A plain call is left out
  if another call falls within a second of it, before or after. A gate or
  village call waits, and so does an alarm nobody could foresee (a block that
  appears right in front of the horses). If two wait, the order is alarm, gate,
  village.
- A coach that has stopped or arrived is silent.

The place in the event is not the coach's place: `hornPoint` in `horn.ts`
moves it nearer to each listener, because of the engine's limits (issue 90).
Anything that must show where the coach is, such as the route strip, has to
send that itself.

## Events

Both are sent to everyone on the copy. `body` is the coach's body and `at` the
tile it is on, where the guard sits.

- `coach:alarm` `{ body, at, blockedTile }`: one alarm call. The first comes as
  soon as a block is in range, the next every 2 seconds until the road is
  clear or the coach stops. The horn's alarm call sounds with it.
- `coach:stopped` `{ body, at, tile, place }`: once, when a block stops the
  coach. `tile` is the leaders' road tile. The `run` module then shows the result.

For other modules only, never sent to a browser:

- `coach:hornBlown` `{ call, place? }`: the guard blows a call, whether or not
  anybody is near enough to hear it. `place` is the landmark's.

## Commands

For looking at things (admin):

- `coach:put <player> <x,y> [slideMs]` puts a player on a tile, as when
  bowled over; `coach:step <player> <direction>` queues one step. Both try
  out `modules/shared/moves.ts`.
- `coach:road <player> [paceMs]` runs the coach along the road from road tile
  0, on the player's copy of the map. A closed toll gate or a
  fallen branch stops it (`roadworks:branches <player> clear`).
- `coach:start <map> <paceMs> <x,y> <x,y> ...` runs a coach on the
  shared copy of a map:
  `coach:start night-mail:test 280 2,5 28,5 28,18 2,18`.

## How it keeps time

The engine's tick is 50 ms and a step takes whole ticks. The module works
out when step *n* is due from the moment the coach left, rounded up to a
tick, and never adds up rounded steps. At 280 ms a tile the steps take 6, 6,
5, 6 and 5 ticks: five tiles in exactly 1.4 seconds, however far it goes.
The ground's cost does not touch the coach, only players.
