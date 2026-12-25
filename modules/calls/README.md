# calls

What people on the road and in the yard say. So far it holds the barks: short
lines over a character's head (`docs/story.md`, "Dialogue beats"). The five
calls and the route strip join it later (issues 30 and 31).

```ts
import { calls } from '#calls';

modules: [[calls, {}]] // needs coach, inventory, npc, roadworks and run
```

`barkMs` (default 4000) is how long a line shows. A line that would lie across an
open window moves up to just above it, if there is room.

## Bark sets

`content/bark_sets/<name>.json` lists `voices`: for each speaker (an NPC ID),
the lines for each occasion. An occasion needs at least two lines of at most 60
characters; one is picked at random. `{bag}` stands for the name of the bag spoken of.
To change what somebody says, edit the file. A new occasion also needs something that
sets it off, in `server.ts` or through `bark()`.

| Speaker | Occasions | Set off by | Seen by |
|---------|-----------|------------|---------|
| `night-mail:guard` | `village_<village>` | the horn's village call | everyone on that copy of the road who can see the coach |
| | `swap`, `fling` | a clean swap; a bag nobody caught | the same |
| | `alarm_gate`, `alarm_branch` | the alarm, for a closed gate or a branch | the same |
| | `quay` | the coach comes to the end of the road | the same |
| `night-mail:toll_keeper` | `bell`, `second_ring`, `open`, `close` | the bell of his gate, a ring while he is on his way, his gate moving | everyone who can see him |
| `night-mail:postmaster_<village>` | `take`, `none_left` | the counter | the player served |
| | `delivery`, `wrong_bag` | the doorstep | the player served |
| `night-mail:postmaster_hobbs_end` | `take_dog`, `delivery_dog`, `none_left_dog` | in place of the lines without `_dog`, on a road with Biscuit on it | the player served |
| `night-mail:landlady` | `hiring` | a player comes into the yard and has never finished a run | that player |
| | `stopped` | the player comes into the yard after their coach was stopped, once a run | that player |
| | `lamp_tin`, `lamp_brass`, `lamp_gold` | the player comes into the yard after a run that earned that lamp, once a run | that player |

Written, but nothing sets them off yet:

| Speaker | Occasions | Waits for |
|---------|-----------|-----------|
| `night-mail:guard` | `alarm_sheep` | sheep (issue 34) |
| | `alarm_bar` | the swing bar (issue 42) |
| | `quay_night_5` | night 5 (issue 50) |

That a character has finished a run is saved (`ctx.use('run').hasFinished`). What Mrs
Stott has to say of the last run is not: a player who logs out first does not hear it.

## Rules

- A speaker does not say a line for the same occasion, to the same listener,
  while the last one shows. So an alarm every 2 seconds is a shout every 4.
- The newest line over a speaker takes the place of the one before.
- The guard's lines show by the coach's body and move with it: under it for a player
  north of the coach, who would be behind the line, and over it for everyone else. He has no name on
  the map, so his lines begin with it: "Mr Pellow: Mossford! ...". His name comes from
  `content/npcs/guard.json`, which is never spawned.

## Event

`calls:barked` `{ entity, speaker, name, occasion, text, ms }`: `entity` is what the
line shows over, `speaker` the NPC ID.

## API (`ctx.use('calls')`)

`bark(instance, { over, speaker, occasion, to?, bag? })`: a character says a line.
`to` is the one player who sees it; without it everyone on the copy does. False if
there is no such line, or one is still showing.
