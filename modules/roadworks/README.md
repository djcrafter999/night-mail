# roadworks

What the crew acts on along the road: the action key and the toll gates with
their lodge bells (design rule R13), built on blocking and clearing tiles on
one running copy of a map. Branches, swing bars and bridge lamps (R14, R17 and
R18) come later. Needs the `coach` module, which gates watch.

## Rules

- **Action key.** E uses the nearest road feature within 1 tile, diagonals
  included. With none there it does nothing.
- **Toll gates (R13).** Closed at the start of every copy. The bell wakes the
  keeper: the gate opens 8 seconds later and closes after another 45, unless
  the coach's leaders are within 10 road tiles or the coach is on it. Once the
  body has passed, the gate closes at once and its bell is dead. Until then it
  can be rung again whenever the gate is closed.
- A gate reads the coach's `status().tile` as a road tile, so the coach must
  walk the map's `road.path` from its first tile.

## Placed entity `toll_gate`

`{ "name": "Hartle Bar", "roadTile": 150 }`, placed where the bell hangs. The
gate lies across the three tiles of the road at that tile of the map's
`road.path`. Draw the lodge and the bell into the map; the closed gate's tile
is set by the module.

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `blockTile` | `night-mail:placeholder/4` (a wall) | The tile that blocks, as `<tileset ID>/<index>` |
| `layer` | `ground` | The map layer it is set on, in place of the tile there |
| `gateTile` | `night-mail:countryside/7` | The tile of a closed toll gate |
| `gateWakeMs` | 8000 | From the bell until the gate opens |
| `gateOpenMs` | 45000 | How long it stays open |
| `gateHoldTiles` | 10 | An open gate waits for a coach this many road tiles away |

## API (`ctx.use('roadworks')`)

- `block(instance, tiles, tile?)`: blocks tiles on that copy only, with
  `blockTile` or another tile.
- `clear(instance, tiles)`: gives them back what the map has there.
- `gates(instance)`: the toll gates of that copy, each with its name, road
  tile, blocked tiles and state (`closed`, `waking` or `open`).
- `features(list)`: gives the action key more to work on. `list(instance)`
  returns the features now on a copy, each `{ at, use(player) }`; `use`
  returns a reject code when it cannot be used. Call it during setup. The
  `run` module's post office counters use it.

Blocking a tile moves whoever stands on it to the nearest free tile, the
coach included, so check that the coach is clear first (R13).

## Intent and events

- `roadworks:action` `{}`: the action key. Refused with `nothing_here`, or the
  feature's own code; a bell's are `gate_waking`, `gate_open` and
  `coach_has_passed`.
- `roadworks:bellRung` `{ gate, at }` and `roadworks:gateMoved`
  `{ gate, open, at }`: sent to everyone on the copy. Sounds can play on them
  with `"at": "at"` (issue 12).

## Commands

`roadworks:block <player> <x,y> ...` and `roadworks:clear <player> <x,y> ...`
(admin) change the copy that the player is in.
