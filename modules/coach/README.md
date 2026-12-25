# coach

Walks the mail coach along a path: three one-tile entities (leaders,
wheelers, body) on consecutive tiles, all stepping at once at one pace
(design rules R1 and R27). So far it only walks. When the tile ahead of the
leaders is not free it stops for good; the alarm, bowling over, bags and the
horn are still to come (issues 6, 7, 11, 12 and 32).

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `sprites` | three times `night-mail:character` | Sprites of the leaders, the wheelers and the body |

## API (`ctx.use('coach')`)

- `start(instance, { path, paceMs })`: puts a coach on a running map, its
  body on the path's first tile and its leaders on the third, and sets it
  off on the next tick. It replaces a coach already there.
- `status(instance)`: the three entities, the path index of the leaders'
  tile, and `moving`, `stopped` or `arrived`.

`path.ts` has `tilesThrough(corners)`, every tile along straight lines.

## Commands

For looking at things (admin):

- `coach:put <player> <x,y> [slideMs]` puts a player on a tile, as when
  bowled over; `coach:step <player> <direction>` queues one step. Both try
  out `modules/shared/moves.ts`.
- `coach:start <map> <paceMs> <x,y> <x,y> ...` runs a coach on the
  shared copy of a map:
  `coach:start night-mail:test 280 2,5 28,5 28,18 2,18`.

## How it keeps time

The engine's tick is 50 ms and a step takes whole ticks. The module works
out when step *n* is due from the moment the coach left, rounded up to a
tick, and never adds up rounded steps. At 280 ms a tile the steps take 6, 6,
5, 6 and 5 ticks: five tiles in exactly 1.4 seconds, however far it goes.
The ground's cost does not touch the coach, only players.
