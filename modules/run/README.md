# run

The run. So far it holds the one-bag rule, the post office counters,
deliveries and lanterns (R7, R8, R12 and R28 in `docs/design.md`); night cards, the full score
and the result come with later issues.

```ts
import { run } from '#run';

modules: [[run, {}]] // needs coach, inventory, lighting, npc and roadworks
```

## Rules

- A character who carries a mailbag (an item tagged `mailbag`) is refused
  a second: `inventory:pickUp` is rejected with `one_bag`, and "You've only
  two arms." floats over them, for them alone.
- Q drops the bag on the player's tile. The inventory module removes it
  from the ground after 90 seconds (`decayMs` in `flagstone.config.ts`).
- The action key (E, the `roadworks` module's) takes an up bag from a
  counter within 1 tile, while it has one. It is refused with `one_bag` or
  `none_left`.
- A doorstep takes its own village's down bag, for 10 points. Another
  village's is refused. An up bag is let by.
- A player who arrives on a map with a road (`road.path`) carries a lantern,
  a light of radius 4 (`LANTERN` in `shared.ts`). It goes out when they
  arrive on any other map. The night cards will set the radius (R28).
- Every copy of the road opens with a branch on sites 1 and 3 (R14). The
  night card and the crew's size will choose them (issues 19 and 36).

## Placed entity `office_counter`

`{ "village": "mossford", "bags": 1 }`: `bags` (default 1) is how many up
bags it starts with. Every running copy of the map gets its own counter.
They are read when a copy opens, so restart `flagstone dev` after changing
one. The postmaster who speaks is `night-mail:postmaster_<village>`.

A doorstep is an engine `trigger` named `doorstep_<village>` that runs
`night-mail:office_doorstep` (`scripts/office_doorstep.ts`).

## Events

- `run:secondBagRefused` `{ text }`: sent to the player who was refused.
- `run:postmasterSays` `{ entity, text }`: a line over a postmaster, sent to
  the player spoken to. The `calls` module's barks replace it (issue 27).
- `run:bagTaken` `{ entity, village }` and `run:bagDelivered`
  `{ entity, village, points }`: seen by everyone near.

## API (`ctx.use('run')`)

`carriedBag(entity)`: the item ID of the mailbag a character carries, or
`undefined`.

`deliver(entity, village)`: what a doorstep does with whoever steps on it.

`deliveries(instance)`: the villages that have had their down bag on that
copy of the map, and the points for them.
