# run

The run. So far it holds only the one-bag rule (R7 in `docs/design.md`);
night cards, the score and the result come with later issues.

```ts
import { run } from '#run';

modules: [[run, {}]] // needs inventory
```

## Rules

- A character who carries a mailbag (an item tagged `mailbag`) is refused
  a second: `inventory:pickUp` is rejected with `one_bag`, and "You've only
  two arms." floats over them, for them alone.
- Q drops the bag on the player's tile. The inventory module removes it
  from the ground after 90 seconds (`decayMs` in `flagstone.config.ts`).

## Events

- `run:secondBagRefused` `{ text }`: sent to the player who was refused.

## API (`ctx.use('run')`)

`carriedBag(entity)`: the item ID of the mailbag a character carries, or
`undefined`.
