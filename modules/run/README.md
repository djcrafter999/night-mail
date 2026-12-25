# run

The run. So far it holds the one-bag rule, the post office counters,
deliveries, the bags thrown and caught at the coach, lanterns (R7 to R12 and
R28 in `docs/design.md`), and a first form of the start and the result (R3 and
R19). Night cards, the full score and the way home come with later issues
(19 to 23).

```ts
import { run } from '#run';

modules: [[run, {}]] // needs coach, inventory, lighting, npc and roadworks
```

## Rules

- The coach leaves road tile 0 exactly 30 seconds after the first player
  arrives on a copy of the road, at the pace of `NIGHT_1` (R3). Everyone who
  arrives before that sees the count. Players standing on the coach's three
  starting tiles slide to the verge. A coach an admin started is left alone.
- When the coach stops or comes to the end of the road, everyone on the copy
  sees the result for 20 seconds: where it stopped, the bags aboard and
  delivered, and 10 for each (R19, first form; clean swaps are not counted
  until issue 21). Nobody is sent home yet (issue 22).
- A copy of the road starts one run by itself. Until each crew has its own
  copy (issue 20), restart `flagstone dev` to play again, or use
  `coach:road <player>`, which starts a new run without putting back gates,
  bags or branches.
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
- `run:coachLeaves` `{ atMs }`: sent to a player who arrives before the coach
  has left: when it will, in server time (`ctx.clock()` in the browser).
- `run:clockStrikes` `{ at }`: sent to everyone on the copy 4 seconds before the
  coach leaves (`CLOCK_STRIKES_MS`). `night-mail:run_start` plays on it: four
  strokes of the yard clock, and the guard's first call follows. A coach an admin
  starts has no clock.
- `run:ended` `{ aboard, delivered, score, stoppedAt? }`: once a run, to
  everyone on the copy. `stoppedAt` is the place, and absent if nothing
  stopped the coach.
- `run:bagThump` `{ at }`: sent to everyone on the copy each time a mailbag is
  thrown, caught, dropped, delivered or flung, once for a clean swap. The sound
  `bag_thump` plays on it.
- `run:throwRefused` `{ text }`: sent to a player who used an up bag away
  from the coach.

## API (`ctx.use('run')`)

`carriedBag(entity)`: the item ID of the mailbag a character carries, or
`undefined`.

`deliver(entity, village)`: what a doorstep does with whoever steps on it.

`deliveries(instance)`: the villages that have had their down bag on that
copy of the map, and the points for them. A new coach starts afresh.

`throwAboard(entity)`: throws the character's up bag aboard if the coach is
beside them.

`coachBags(instance)`: the villages whose down bag is still aboard, the
throws, the clean swaps and their points. Undefined before a coach starts; a
new coach starts afresh.
