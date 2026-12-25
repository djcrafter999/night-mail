# roadworks

Blocks and clears tiles on one running copy of a map. Toll gates, branches,
swing bars and unlit bridges will be built on it (design rules R13, R14, R17
and R18). So far it does only that.

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `blockTile` | `night-mail:placeholder/4` (a wall) | The tile that blocks, as `<tileset ID>/<index>` |
| `layer` | `ground` | The map layer it is set on, in place of the tile there |

## API (`ctx.use('roadworks')`)

- `block(instance, tiles)`: blocks tiles on that copy only.
- `clear(instance, tiles)`: gives them back what the map has there.

Blocking a tile moves whoever stands on it to the nearest free tile, the
coach included, so check that the coach is clear first (R13).

## Commands

`roadworks:block <player> <x,y> ...` and `roadworks:clear <player> <x,y> ...`
(admin) change the copy that the player is in.
