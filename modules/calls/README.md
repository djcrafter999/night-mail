# calls

What people on the road and in the yard say, what a new player is told to do next, and what a crew sees of itself: the
barks, short lines over a character's head (`docs/story.md`, "Dialogue beats"),
the route strip and the five calls.

```ts
import { calls } from '#calls';

modules: [[calls, {}]] // needs coach, inventory, npc, roadworks and run
```

`tipEveryMs` (default 8000) is the time from one line of the pickets to the next.
`barkMs` (default 4000) is how long a line shows. A line that would lie across an
open window moves up to just above it, if there is room, or else to just beside it.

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
| | `alarm_bridge` | the alarm, for a bridge with a lamp out | the same |
| | `alarm_bar` | the coach is 12 road tiles or fewer from a fork whose bar would send it to the washout. There is no horn alarm for that yet: the block is far beyond | the same |
| | `alarm_washout` | the alarm, for the washout | the same |
| | `quay`, `quay_night_5` | the coach comes to the end of the road; the second in place of the first on night 5 | the same |
| `night-mail:toll_keeper` | `bell`, `second_ring`, `open`, `close` | the bell of his gate, a ring while he is on his way, his gate moving | everyone who can see him |
| `night-mail:postmaster_<village>` | `take`, `none_left` | the counter | the player served |
| | `delivery`, `wrong_bag` | the doorstep. A roadside mail post has no postmaster and no lines | the player served |
| `night-mail:postmaster_hobbs_end` | `take_dog`, `delivery_dog`, `none_left_dog` | in place of the lines without `_dog`, on a road with Biscuit on it | the player served |
| | `delivery_late` | in place of `delivery` and `delivery_dog`, for a player who has finished night 5 | the player served |
| `night-mail:landlady` | `hiring` | a player comes into the yard and has never finished a run | that player |
| | `stopped` | the player comes into the yard after their coach was stopped, once a run | that player |
| | `lamp_tin`, `lamp_brass`, `lamp_gold` | the player comes into the yard after a run that earned that lamp, once a run | that player |
| | `opened_<night>` | the player comes into the yard after a run that opened that night, once; 4 seconds after the line about the lamp, if there is one | that player |
| `night-mail:picket_leader` | `tip_<night>_<problem>` | the player is in sight of the brazier in the yard and has that night open | that player |
| `night-mail:picket` | `jeer` | the same, after every second tip, from the picket nearest the player | that player |
| `night-mail:villager` | `coach_passing` | the coach's leaders come within 10 tiles of them, once a coach | everyone on that copy of the road |
| | `mind_out` | a player stands on the coach's path with the leaders 8 road tiles away or nearer; the villager nearest the player, within 12 tiles, says it | that player |

That a character has finished a run is saved (`ctx.use('run').hasFinished`). What Mrs
Stott has to say of the last run is not: a player who logs out first does not hear it.

## Rules

- A speaker does not say a line for the same occasion, to the same listener,
  while the last one shows. So an alarm every 2 seconds is a shout every 4.
- The newest line over a speaker takes the place of the one before.
- Ned Farthing's tips (`pickets.ts`) are for each player on their own: the newest night's first, one for each
  problem, each once. The first comes 5 seconds after they come into the yard, when Mrs Stott has had her say, or 9 if she also has a new night to speak of. When they
  have heard them all he is quiet until their next visit. To add a tip, add an occasion `tip_<night>_<problem>`:
  nobody without that night open sees it, nor does anybody until the night has a card. What he has told is
  forgotten when a player logs out. Jeers are for everyone, so they name no problem.
- Every other villager is drawn as `night-mail:villager_bonnet`, so that each village has both looks (`villagers.ts`).
- A villager who has warned a player does not cheer that coach, because the cheer would hide the warning.
- The guard's lines show by the coach's body and move with it: under it for a player
  north of the coach, who would be behind the line, and over it for everyone else. He has no name on
  the map, so his lines begin with it: "Mr Pellow: Mossford! ...". His name comes from
  `content/npcs/guard.json`, which is never spawned.

## The route strip

A strip along the top of the screen on any map with a road (`road.path`): the whole road
as a line, road tile 0 at the left.

| Mark | Is |
|------|----|
| a thick black stretch with a house on it and a name over it | a village, from its near sign to its far one |
| a toll bar, its name under it | a toll gate: the red pole lies across while closed, is amber and half-way up once the bell has rung, and is green and on end while open. A night without gates has none |
| a loop under the line, with a signpost where it leaves | the other way at a fork, which the coach's path does not take |
| a red cross on the line | a washout, on nights with a swing bar: the way at the fork the coach must not take |
| a little bridge over water | a bridge |
| a glowing lamp | where the coach's leaders were at the last horn call (R24), on the loop if it went the other way |
| a coloured dot with an initial | a crew member; the player's own has the heavier ring. Mates who share an initial have two letters each, in a wider dot: "Wi" and "Wr" for Wilhelmina and Wren (`crew_labels.ts`) |

- The coach's marker moves on `coach:hornBlown` and at no other time, for the whole crew,
  whether or not they were near enough to hear it. There is none before the first call.
- A dot is at the road tile nearest to that player as the crow flies, also in a
  field or an office: at Crowle's office, on the hill, that is where the hill
  path leaves the road. It moves twice a second. Whoever logs out has none until they are back.
- Whoever carries a mailbag has it on their dot, a little sack with the initial of its village, or
  with a red seal for an up bag. The bag itself, from `night-mail:bags`, is over their head for
  every crew member who can see them. Both come and go on the tick the bag does (`bag` in `StripCrew`).
- The marks and the call icons are frames of `night-mail:marks`, drawn by `art-scripts/marks.mjs` and shown
  at half size, one drawn pixel to a pixel of the page. None of the road's own is wider than 11 px, because on a
  phone some stand 12 px apart. The colours of the ropes on the bags only help: the initial tells them apart.
- Dots that would hide each other are spread a little to the sides, and stay on the strip.
- `strip_server.ts` keeps two components on each player on the road, sent to
  that player only: `StripRoad` (the marks and the coach) and `StripCrew` (the
  dots). `strip_view.ts` draws them. The forks and bridges come from the map's
  properties `forks` and `bridges`, which `map-scripts/post_road.ts` writes;
  the gates and villages from `roadworks` and `run`.
  The dots move twice a second, and each copy of the road has a tick of its own for it: on one tick for
  all, 20 crews' dots made every tenth tick the slowest.

In the browser, `ctx.use('calls').strip()` is what the strip shows now, `carriers()` who has
a bag over their head, and `said()` the lines over people's heads.
`browserOf` in `modules/shared/test_client.ts` runs the game's browser code for a bot,
so that a test can read it.

## What to do next

One line at the top left for a new player, with an arrow (`calls:guide`): in the yard until the
character has finished a night, and on a practice run (a card without a `night`, R29) from the start to
the quay. `guide_steps.ts` has the rules and the words, `guide.ts` gathers what they go by twice a second, and
`guide_panel.ts` draws the line. It hides while "How the mail runs" is open.

- In the yard: out by the gate for practice, or P to make a crew. After a practice run: how to make a crew. In a
  crew: the board, then the gate. That a character has practised is forgotten when the server restarts.
- On the road, the first of these that holds: a shut gate with the coach within 45 road tiles; the down bag in
  hand to its office or post; a flung bag within 40 tiles; the next gate or village along the road. At a village:
  its up bag, then the wait for the coach. A gate within 100 road tiles after a village (Half-Way Bar, Quay Bar) comes
  before that wait, because afterwards there is no time.
- A bell is to be rung once the coach was heard within 150 road tiles (`RING_FROM`): sooner, and the gate shuts again too
  early. The line goes by the last horn call and never gives away where the coach is (R24).
- The arrow points along the road to a place more than 25 road tiles off, and else straight at it.
- `tests/newcomer.ts` is a player who does only what the line says. `tests/guide.test.ts` has a bot do that for a whole
  practice run, for all 170 points, and `tests/captures/first-login.ts` a real browser from the login page. A change of
  the words must keep both able to follow them.

## The five calls (R25)

`content/calls/<name>.json`: the number `key`, the `text`, and `at`, where the call
shows on the strip.

| `at` | The call shows at | Calls |
|------|-------------------|-------|
| `feature_or_village` | the nearest road feature or village: "Hartle Bar: Wren" | `call_mine` |
| `feature` | the nearest road feature, with a tick: "✓ Hartle Bar: Wren" | `call_clear` |
| `here` | where the caller stood: "Wren: Help here!" | `call_help` |
| `caller` | the caller's dot, and it moves with them | `call_bag`, `call_coach` |

- A feature is a toll gate (or its bell), a sheep crossing that has sheep, a swing bar (named as its fork), or a branch, also one that the crew has
  dragged clear, because "Clear!" comes after the work. A bridge
  counts from its lamps, on nights that have them. A village is its
  stretch of road or its post office counter.
- The nearest is within 20 tiles (`callReach`), as the crow flies. With nothing that near,
  the call shows where the caller stands.
- Each call has an icon beside its words, the animation of `night-mail:marks` with the name of the call's file.
  A new call needs one, or it shows a star.
- It shows over the caller for 4 seconds (`callOverMs`), on black, and on the strip of
  everyone on that copy of the road for 6 (`callStripMs`). A caller's new call takes the
  place of the one before.
- A player can call again after 3 seconds (`callEveryMs`). `calls:call` `{ call }` is
  refused with `too_soon`, `not_on_road` (there are no calls in the yard) or `no_such_call`.
- `night-mail:call_shout` plays at the caller, on `calls:called`.

## Events

`calls:barked` `{ entity, speaker, name, occasion, text, ms }`: `entity` is what the
line shows over, `speaker` the NPC ID.

`calls:called` `{ entity, name, call, text, at, place?, roadTile, otherWay, follows, overMs, stripMs }`:
a player's call, sent to everyone on the copy. `place` is the name of what it is about.

## API (`ctx.use('calls')`)

`bark(instance, { over, speaker, occasion, to?, bag? })`: a character says a line.
`to` is the one player who sees it; without it everyone on the copy does. False if
there is no such line, or one is still showing.
