# run

The run. So far it holds the one-bag rule, the post office counters,
deliveries, the bags thrown and caught at the coach, and lanterns (R7 to R12
and R28 in `docs/design.md`); night cards, the full score and the result come
with later issues.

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
- The action key beside the coach's body (within 1 tile) throws an up bag
  aboard, for 10 points, anywhere on the road (R9). So does using the bag from
  the bag window (`scripts/throw_up_bag.ts`). Inside a village's limits, while
  its down bag is aboard, empty hands catch that bag, and a throw gets it in
  the same action: a clean swap, 5 points more (R10). Refused with
  `nothing_to_catch`, or `one_bag` for a player with a down bag.
- A down bag nobody took lands on the verge by the far sign once the body is
  past it (R11).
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

## Placed entity `village_sign`

`{ "village": "mossford", "name": "Mossford", "roadTile": 300 }`: two for
each village, at the ends of its limits. `roadTile` counts along the map's
`road.path`. A village with both signs has a down bag on every coach.

## Events

- `run:secondBagRefused` `{ text }`: sent to the player who was refused.
- `run:postmasterSays` `{ entity, text }`: a line over a postmaster, sent to
  the player spoken to. The `calls` module's barks replace it (issue 27).
- `run:bagTaken` `{ entity, village }` and `run:bagDelivered`
  `{ entity, village, points }`: seen by everyone near.
- `run:bagAboard` `{ entity, cleanSwap, points }`, `run:bagCaught`
  `{ entity, village, cleanSwap }` and `run:bagFlung` `{ village, at }`: the
  same, at the coach. A clean swap sends both of the first two.
- `run:throwRefused` `{ text }`: sent to a player who used an up bag away
  from the coach.

## API (`ctx.use('run')`)

`carriedBag(entity)`: the item ID of the mailbag a character carries, or
`undefined`.

`deliver(entity, village)`: what a doorstep does with whoever steps on it.

`deliveries(instance)`: the villages that have had their down bag on that
copy of the map, and the points for them.

`throwAboard(entity)`: throws the character's up bag aboard if the coach is
beside them.

`coachBags(instance)`: the villages whose down bag is still aboard, the
throws, the clean swaps and their points. Undefined before a coach starts; a
new coach starts afresh.
