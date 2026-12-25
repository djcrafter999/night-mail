# coach

Walks the mail coach along a path: three one-tile entities (leaders,
wheelers, body) on consecutive tiles, all stepping at once at one pace
(design rules R1 and R27). So far it only walks. When the tile ahead of the
leaders is not free it stops for good; the alarm, bowling over and the
horn are still to come (issues 7, 12 and 32). Bags are the `run` module's. Nothing starts it by itself
yet: the run will, 30 seconds after the crew arrives (issue 14).

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `sprites` | `night-mail:coach_leaders`, `night-mail:coach_wheelers`, `night-mail:coach_body` | Sprites of the leaders, the wheelers and the body |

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

`path.ts` has `tilesThrough(corners)`, every tile along straight lines, and
`roadOf(properties)`, the road of a map.

`COACH_LAMP` in `shared.ts` is the light on the body, and moves with it. It stands
for both lamps until the engine can give an entity two lights (issue 86).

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
