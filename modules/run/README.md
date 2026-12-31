# run

The run. So far it holds the one-bag rule, the post office counters,
deliveries, the bags thrown and caught at the coach, lanterns (R7 to R12 and
R28 in `docs/design.md`), the night cards, the start (R3), the score and the
result (R19), and what a character has opened and earned (R20).

```ts
import { run } from '#run';

modules: [[run, {}]] // needs coach, instances, inventory, lighting, parties and roadworks
```

## Night cards

`content/night_cards/<name>.json` describes a night. A copy of the road is set
up from its card when it opens, and keeps that card until it closes: a card
edited during `flagstone dev` counts for copies opened after that.

| Field | Meaning |
|-------|---------|
| `name` | The night's name, as players read it |
| `text` | The two lines under it on the night board: the joke, and what is new |
| `night` | Its place on the night board. Night 1 is open to everyone, and a later one once a run on the night before has opened it (R20). Without it, as for practice, the card is not on the board |
| `paceMs` | The coach's time for a road tile (R1) |
| `features` | What is on the road: `toll_gates`, `branches`, `bags`, `sheep`, `swing_bars`, `bridge_lamps`, `two_bags` (two up bags at every office, for any crew), `crumb` (the dog at Dunmere). Biscuit, the dog at Hobb's End, is not a feature: see "Crew size". What is not listed is not there, and `validate` refuses any other name. An issue that builds a new problem adds its name to `NIGHT_FEATURES` in `night_card.ts` |
| `branchSites` | With `branches`: at least 5 placed branch sites, in the order they are used (R14). A crew of two has a branch on the first 2, a crew of five on the first 5 |
| `forks` | The open branch of each fork (R17): `hobbs` is `high_road` or `low_road`, `gallows` is `old_road` or `new_cut` |
| `swingBars` | With `swing_bars`: the forks that have a swing bar, `hobbs`, `gallows` or both. The branch that is not open is washed out there, and the bar starts set for it. At any other fork nothing stands, and the coach takes the open branch |
| `lampMs` | With `bridge_lamps`: how long a bridge lamp burns (R18). Left out on a night without them |
| `rolled` | `true` on a night that is different each run: see "Rolled nights" |
| `lanternRadius` | The radius of every player's lantern (R28) |

`npx flagstone docs content` has the full schema. A copy of
the road gets the card its crew's leader picked at the night board. Without a
pick it gets `card` in the module's config, `night-mail:night_1` by default.

A player who goes through the gate without a party gets `practiceCard`,
`night-mail:practice` by default, whatever they picked (R29). The card is night
1's road without the branches and with a slower coach. A player alone has a crew
of two's load, so one up bag at each office. A run is practice when its card has
no `night`: that is what keeps it off the board and what saving progress must go
by (issue 23). To try a night alone, use `run:night` (see "Commands").

### Rolled nights

A card with `rolled` (Dealer's Choice, `night-mail:night_wild`) is dealt by
`roll.ts` when a copy of the road opens, from the world's random source:

- Which way is washed out at each fork. The card's `forks` counts for nothing.
- The order of `branchSites`. The card lists all eight, and the crew's size
  says how many are used, as on any night.
- Three offices with two up bags, for a crew of any size, in place of the crew-size
  table's. It is always three, so that every run has 15 bags and a best score of
  200, and runs can be compared.

It needs `branches`, `bags` and both swing bars, and not `two_bags`. The result
shows the roll, from `roll` in `run:ended`. The card's `night` is 6, so
finishing night 5 opens it.

### Crew size

`crew_size.ts` has the table under "Crew size" in `docs/design.md` (R21), and
`nightLoad(card, crewSize)` gives a night's load from it. A copy of the road
opens with a crew of two's load. When its first coach leaves and the crew is known,
what a bigger crew has over that is added: up bags, branches, sheep and Biscuit. The
time one player takes to drag a branch is set then too, and the villages that use
their roadside mail post: a smaller crew has more of those, so none is in use before.
`latePostsAt` is the same from night 5 on, where a crew of two has two more. The load then stays as it is,
whoever leaves. A problem the card does not have stays out for every size.

Biscuit is out by the card's `night` and the crew's size: from night 3 for a crew
of two, night 2 for three or four, and night 1 for five. A card
without a `night` never has him.

## The night board and the page

A placed `night_board` (no props) is the left tile of a board two tiles wide.
The action key beside it opens the panel `run:nightBoard`: the cards with a
`night`, open or locked, with the character's best lamp. In a low window the cards scroll. `night_board.ts` is
the server's part and `yard_panels.ts` the browser's.

- The leader picks, within 1 tile of the board (`run:chooseNight`
  `{ card }`). Refused with `no_such_night`, `not_at_board`, `not_leader` or
  `night_locked`. What is open to the leader decides, not what is open to the crew.
- The pick is the leader's own and is kept until the server restarts. A new
  leader brings theirs. It is read when the first of the crew goes through
  the gate, and a later pick counts for the next road.
- A player alone may pick too, for the crew they lead later. The board tells them
  that they get the practice run until then.
- "How the mail runs" (`run:help`, its words in `help_text.ts`) opens once for a
  character with no finished run, on a map with a night board. A server
  restart forgets who has seen it. A button on the board opens it again.
- What a character has finished, opened and earned is saved on the character:
  see "Saved progress".
- The game does not say why a party invitation was refused: the engine's party
  window should, and does not with chat off (issue 102). The page says how to
  spell a name and who can be invited.

## The best-crews board

A placed `crews_board` (no props) is the left tile of a board two tiles wide.
The action key beside it opens the panel `run:crewsBoard`: for each night on the
night board, the ten best runs of crews of 2 or 3 and of crews of 4 or 5, with the
crew's names (R26). `crews_board.ts` is the server's part and
`crews_board_panel.ts` the browser's.

- A run is listed when the coach reaches the quay on a card with a `night`, so
  never practice. Its class goes by the crew list, which is fixed when the coach
  leaves: someone who logs out on the way is still named. A crew of one is not listed.
- Runs are listed, not crews: a crew may stand there more than once. Of two equal
  scores the older stands first.
- The silver horn stands beside a crew whose members all hold a gold lamp on
  each of nights 1 to 5, beside their older runs too.

It is saved in the module's store, at the end of each run:

| Key | Value |
|-----|-------|
| `crews:small:<card ID>`, `crews:large:<card ID>` | `{ "version": 1, "runs": [{ "score": 170, "crew": [{ "character": "char:7", "name": "wren" }] }] }`, at most ten, best first |
| `horn:<character>` | `true` for a character with a gold lamp on each of nights 1 to 5 |

- `character` is the ID in `PlayerControlled`. It is there for the horn and never sent to
  a browser. The name is the one the character had then, and stays when the
  character is deleted.
- To change the shape, raise `version` and read the old one too; it waits for
  the owner. The server does not start on a shape it cannot read, so that nothing is written over it.

## The log of runs

`run_log.ts` counts how runs end, for tuning the nights. The admin command
`run:log` prints the totals by night and crew size:

- runs, how many reached the quay and how many were stopped;
- the bags on the road and what became of them: aboard, delivered, lost (as the score
  counts it), and left, which is all the rest; and the clean swaps;
- what stopped the coach, and on which road tile;
- for each toll gate, the least time it had stood open when the horses came to it.
  A gate that stopped the coach is under what stopped it, and not here.

It counts every run that reached the quay or was stopped on a crew's own road,
practice too, also one an admin started or ended. An abandoned run is not counted, nor is one whose
coach an admin moved (`run:coach`), nor a coach on the map's shared copy. The crew size is the crew list's (R3).

It is saved in the module's store, at the end of each run, under
`log:<crew size>:<card ID>`:

```json
{
  "version": 1, "runs": 5, "atQuay": 2,
  "bags": 60, "aboard": 6, "delivered": 0, "lost": 12, "cleanSwaps": 0,
  "stops": { "Quay Bar, road tile 2320": 3 },
  "gates": { "Hartle Bar": { "roadTile": 150, "tightestMs": 4050 } }
}
```

It holds sums only, and never a character, a name or a single run. To change the shape, raise
`version` and read the old one too: the server does not start on totals it cannot read.

## Saved progress

The component `run:progress` on the character, version 1, in `shared.ts`:

```json
{
  "opened": [2],
  "best": { "night-mail:night_1": { "score": 170, "lamp": "gold" } }
}
```

- `opened`: the numbers of the nights opened, a card's `night`. Night 1 is open
  to everyone and not listed. Numbers and not card IDs, because finishing a night
  can open a night before its card exists.
- `best`: for each card with a finished run, the best score, and the best lamp
  if any run earned one. They may come from different runs, because the best
  possible score depends on the bags.
- It is saved when the coach reaches the quay, for every character on that copy of
  the road then (R20). At least 60 percent of the bags aboard or delivered open
  the next night. Nobody loses anything by a worse run.
- A stopped or abandoned run saves nothing. Neither does a card without a
  `night`, as for practice.
- The engine drops saved data that does not match the schema. To change the
  shape, raise `version` and write a `migrate`; it waits for the owner.
- The rules are in `night_progress.ts`, the lamps in `score.ts` (`lampOf`).

## The notice wall

A placed `notice_wall` (no props) is the left tile of a wall three tiles wide.
The action key beside it opens the panel `run:noticeWall`: the notices the
character has earned, the unread ones marked, each opened by a button.
`notice_wall.ts` is the server's part and `notice_wall_panel.ts` the browser's.

- `content/notices/<name>.json` has the `title`, the `night` that earns it, the
  paragraphs of `text` and who `signed` it. Finishing the night earns it, also
  with too few bags to open the next one.
- What is earned is not saved: `run:progress` says which nights are finished.
- The texts stay on the server until a character has earned them, and
  `run:readNotice` answers `no_such_notice` for one not earned. Away from the wall it
  is refused with `not_at_wall`.
- The component `run:noticesRead`, version 1, is saved on the character:
  `{ "read": ["night-mail:notice_1"] }`, in the order they were read. A
  change of its shape waits for the owner, as for `run:progress`.

## Rules

- The coach leaves road tile 0 exactly 30 seconds after the first player
  arrives on a copy of the road, at the pace on the night card (R3). Everyone who
  arrives before that sees the count. Players standing on the coach's three
  starting tiles slide to the verge. A coach an admin started is left alone.
- When the coach stops or comes to the end of the road, everyone on the copy
  sees the result for 20 seconds: where it stopped, what counted, and the score
  beside the best that night allowed, and the lamp. Scoring ends there (R23): the
  score does not change after it, and a doorstep takes no more bags (`run_over`).
- When the 20 seconds are over, everyone on a crew's own road is moved to the start
  position in the yard, without the mailbag they carried, and the copy closes.
  The `instances` module keeps the copy until all of them are out, and `run`
  asks again on every tick until then. A new coach started by an admin in that
  time calls it off. The map's shared copy, which only tests use, stays open.
- A run that reached the quay earns a lamp: tin at 60 percent of the best score,
  brass at 80 and gold at 95 (`lampOf` in `score.ts`). A practice run earns none:
  `run:ended` has `practice` in place of `lamp`, and the result says so.
- The score (R19) is 10 for each bag aboard or delivered, 5 for each clean swap,
  20 if the coach reached the quay, and 5 off for each bag lost, never below
  zero. A mailbag is lost when it goes from the ground and nobody picked it up:
  its 90 seconds ran out, or the coach ran over it (R6). A flung bag nobody fetches is lost too. A bag
  still in someone's hands or on the ground at the end costs nothing.
- The best score is that of a run with every up bag aboard, every down bag
  delivered, a clean swap in every village and the quay. It counts the bags the
  crew's size put on the road (R21): 170 for 12 bags, 200 for 15, 210 for 16,
  and 230 for the 18 of night 5.
- Each party has its own copy of the road, and a player without a party has one
  alone (`instancePolicy` in the map, the engine's `instances` module). A copy
  starts one run by itself. `coach:road <player>` starts another without putting
  back gates, bags or branches.
- The crew is whoever is on the copy when the coach leaves (R3), and stays the
  same whoever logs out (R22). If nobody is there then, no coach leaves, and the
  next to arrive starts a new count.
- A member who logs back in while the copy runs is back on the road, and in the
  party again, which logging out had taken them from. Whoever left it by choice is not. If the run
  ended while they were away, they are sent its result.
- A copy that has been empty for 60 seconds is closed, and its run has no score.
  That is `emptyLifetimeMs` of the `instances` module in `flagstone.config.ts`. A
  character who logs in after that, or after a server restart, is put back in the
  yard, without the mailbag they carried.
- A party member who goes through the gate after the coach has left is not in the
  crew and is sent back to the yard.
- With 100 copies running (`maxInstances`), the yard gate refuses a new crew (R30)
  and puts whoever tries a step back.
  Members of a crew that has a copy still get in.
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
  `nothing_to_catch` ("No bag to swap here."), or `one_bag` for a player with a
  down bag.
- A down bag nobody took lands on the verge by the far sign once the body is
  past it (R11).
- A player who arrives on a map with a road (`road.path`) carries a lantern,
  a light (`LANTERN` in `shared.ts`) with the radius on the night card (R28).
  It goes out when they arrive on any other map.
- Branches lie on the first of the night card's `branchSites`, as many as the crew's
  size calls for (R14, R21): on night 1, sites 1 and 3, then 7, 5 and 8, and on
  night 2, sites 2 and 7, then 3, 8 and 6, and on night 3, sites 4 and 8, then 1, 5 and 7.

## Placed entity `office_counter`

`{ "village": "mossford" }`. The crew's size decides how many up bags it has.
Every running copy of the map gets its own counter. They are read when a copy
opens, so restart `flagstone dev` after changing one.

A doorstep is an engine `trigger` named `doorstep_<village>` that runs
`night-mail:office_doorstep` (`scripts/office_doorstep.ts`).

## Placed entity `mail_post`

`{ "village": "nettlecombe" }`: the post at a village's roadside, one for each
village (R21). It stands bare until the coach leaves. Where `postsAt` or
`latePostsAt` in `crew_size.ts` names the village, the office is then shut for the run and the bags
it has left move to the post, which gets a lantern (`POST_LANTERN`). The light
within 2 tiles of the counter goes out. `offices.ts` has both.

The action key on a post in use takes an up bag with empty hands and hands in the
village's down bag, for the same 10 points as the doorstep. Refused with `one_bag`,
`none_left`, `wrong_village` or `run_over`. The counter of a shut office is refused
with `office_shut`, and its doorstep takes nothing.

## Placed entity `village_sign`

`{ "village": "mossford", "name": "Mossford", "roadTile": 300 }`: two for
each village, at the ends of its limits. `roadTile` counts along the map's
`road.path`. A village with both signs has a down bag on every coach.

## Events

- `run:noticeWallOpened` `{ at, notices }`: sent to a player who used the notice wall,
  with the notices they have earned.
- `run:crewsBoardOpened` `{ at, nights }`: sent to a player who used the best-crews
  board, with the best runs of each card.
- `run:nightBoardOpened` `{ at }`, `run:helpShown` `{}` and `run:crewNotice`
  `{ text }`: sent to one player, to open the board, to open the page, and to
  show a line about their crew.
- `run:secondBagRefused` `{ text }`: sent to the player who was refused.
- `run:officeNotice` `{ text }`: sent to a player whom a shut office or a mail post
  could not serve, and why. There is no postmaster to say it.
- `run:nightOpened` `{ entity, night }`: for other modules only, just before `run:ended`: the
  run opened a night that has a card to a character.
- `run:noBagsLeft` `{ entity, village }` and `run:wrongBag`
  `{ entity, village, bag }`: a counter with no bags left, and a doorstep that
  refused another village's bag. For other modules only: the postmaster's
  answer is a bark of the `calls` module.
- `run:bagTaken` `{ entity, village }` and `run:bagDelivered`
  `{ entity, village, points }`: seen by everyone near. Both have `atPost: true`
  when it was at a roadside mail post.
- `run:bagAboard` `{ entity, cleanSwap, points }`, `run:bagCaught`
  `{ entity, village, cleanSwap }` and `run:bagFlung` `{ village, at }`: the
  same, at the coach. A clean swap sends both of the first two.
- `run:turnedAway` `{ text }`: sent to a player in the yard whom the road had no
  place for, and why.
- `run:coachLeaves` `{ atMs }`: sent to a player who arrives before the coach
  has left: when it will, in server time (`ctx.clock()` in the browser).
- `run:clockStrikes` `{ at }`: sent to everyone on the copy 4 seconds before the
  coach leaves (`CLOCK_STRIKES_MS`). `night-mail:run_start` plays on it: four
  strokes of the yard clock, and the guard's first call follows. A coach an admin
  starts has no clock.
- `run:ended` `{ aboard, delivered, cleanSwaps, lost, score, best, lamp?, stoppedAt?, roll? }`:
  once a run, to everyone on the copy. `stoppedAt` is the place, and absent if nothing
  stopped the coach. `roll` `{ washedOut, branchesNear, twoBagsAt }` is there on a rolled night only.
- `run:crewGoesHome` `{ atMs }`: sent right after `run:ended` to everyone on a crew's
  own road: when they go back to the yard, in server time.
- `run:bagThump` `{ at }`: sent to everyone on the copy each time a mailbag is
  thrown, caught, dropped, delivered or flung, once for a clean swap. The sound
  `bag_thump` plays on it.
- `run:throwRefused` `{ text }`: sent to a player who used an up bag away
  from the coach.

## Commands

For the admin role only: the engine refuses anybody else. Type them in the server's
console, or run `npx flagstone admin run:night Wren 3`. A player is named by their
character and must be playing. They are in `admin_commands.ts`.

- `run:night <player> <night>` takes the player's whole party, or the player alone, from
  the yard to the road for night 1 to 6 (6 is Dealer's Choice), open to them or not. Any
  member's name will do. It holds for that run only: the leader's pick at the night board
  stays as it is. The run counts like any other. Refused while one of them is on the road.
- `run:coach <player> <roadTile>` moves the coach of that player's run, on or back, and it
  drives on from there. Refused where a gate, a branch or another block stands. Such a run
  ends with a result but without a lamp, saves nothing and is not on the best-crews board or in the log. The
  guard flings the bags of every village it was moved past, and they are not aboard again
  if it is moved back.
- `run:end <player>` ends that player's run. The coach stops where it is, "stopped at the
  roadside", and the result and the way home follow as after any stop. Before the coach
  has left, the crew goes straight back to the yard without a result.
- `run:open <player> <night>` opens that one night to the character for good, not the ones
  before it.

## API (`ctx.use('run')`)

`card(instance)`: the night card that copy of the map was set up from.

`crew(instance)`: the run's crew list, `{ character, name }` for each. `character`
is the ID in the engine's `PlayerControlled`, which outlives a logout; the entity
does not. Empty before a coach starts; a new coach has a new crew.

`villages(instance)`: the villages along the road in order, `{ village, name, near, far }`
each: the short name, the name on the signs, and the road tiles of its limits.

`hasFinished(entity)`: whether the character has ever finished a night on the board.
`hasFinishedNight(entity, night)`: whether it has finished that one, by its number.

`nightsOpen(entity)`: the numbers of the nights on the board that the character may run. A night with no
card yet is not among them.

`carriedBag(entity)`: the item ID of the mailbag a character carries, or
`undefined`.

`stepOnDoorstep(entity, village)`: what a doorstep does with whoever steps on it:
`deliver`, or `shut` where the village uses its mail post.

`deliver(entity, village)`: hands in the bag a character carries.

`deliveries(instance)`: the villages that have had their down bag on that
copy of the map, and the points for them. A new coach starts afresh.

`throwAboard(entity)`: throws the character's up bag aboard if the coach is
beside them.

`score(instance)`: the score so far, its parts, whether the coach has reached
the quay, the best score, the lamp and how many bags there were. Final once `run:ended` is sent. Undefined before a coach starts; a new coach
starts afresh.

`coachBags(instance)`: the villages whose down bag is still aboard, how many
there were, the throws, the clean swaps and their points. Undefined before a coach starts; a
new coach starts afresh.
