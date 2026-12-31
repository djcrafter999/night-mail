# Night Mail: design

What the game is. Read this before changing the game, and keep it
current: when a rule, map or system changes, change it here in the same
commit. Plans and bugs are issues in this repository, not notes here.

## Pitch

The Royal Mail coach leaves Hartle Cross every night and has not stopped
in eleven years. Its outriders are on strike, so a crew of two to five
friends, hired out of the tavern, runs the Saltwick Road ahead of it in
the dark. They ring toll keepers out of bed, drag branches off the road,
shoo sheep, set the swing bar at the fork, light the bridge lamps, fetch
each village's mailbag from a post office off the road, and swap bags
with the guard as the coach goes by at a trot. If anything blocks the
coach, it stops, and the run is over. It is for groups of friends who like
to split up, call out and just make it. It is fun because the pressure is
one thing every player can hear coming.

## Pillars

1. **The coach does not wait.** One moving object sets the pace for the
   whole crew. Nothing a player does slows, speeds or pauses it.
2. **The horn is the clock.** Players judge time by how loud the horn is
   and which way it comes from, before they see the lamps.
3. **Nobody can do it alone.** Every stretch has more to do than one
   runner can reach, so the crew must split, call and trust.
4. **Nothing to fight, nothing to level.** Everyone runs at the same pace
   on the same ground. The only thing that gets better is the crew.

## Players and sessions

- **Players per world:** up to 100 on a server. Crews are parties of 2 to
  5. A player alone can take a practice run.
- **How players relate:** co-op inside a crew. Crews never meet on the
  road, because each has its own copy. They meet in the tavern yard and
  compare scores on the best-crews board.
- **First 10 minutes:** a new player appears in the yard of The Stopped
  Clock at Hartle Cross. Mrs Stott hires them on the spot (a bark and a
  one-page "How the mail runs" panel). They read the night board, take the
  practice run alone or join a crew from the party window, and step
  through the yard gate. Thirty seconds later the horn sounds and they are
  running for Hartle Bar with the coach behind them. A line at the top left
  says what to do next, in the yard and all through the practice run, so
  that nobody who is new is left without a next step.
- **A typical session:** two to four runs of about 12 minutes each, with a
  minute in the yard between them to read the result and pick the next
  night.
- **Long-term goals:** unlock the five nights, see the story's six
  notices, earn a gold lamp on every night, then chase the board on
  Dealer's Choice, the mixed night.

## Core loop

**Minute to minute.** Hear the horn. Look at the route strip to see what
is next: a toll bar, a village, a fork. Decide who takes it. Run ahead on
the road (fast) or cut across a field (shorter but slower) to a post
office. Do the job in time, call it done, get back to the road for the
swap, then get ahead of the coach again.

**A run.** Six villages, five toll bars, and that night's special
problems, in 2,400 road tiles and about 12 minutes. The run ends at
Saltwick Quay, or wherever the coach was stopped.

**Across runs.** Finish a night with enough bags and the next night
opens, with one new kind of problem. After the fifth, Dealer's Choice
mixes them all and the board keeps the best crews.

## Rules

Every rule has a number. Scenario tests and backlog issues name the rule
they check. "Road tile" means a tile on the coach's path, numbered 0 (the
yard gate at Hartle Cross) to 2,400 (Saltwick Quay).

**The coach**

- **R1 Pace.** The coach moves one road tile every 300 ms on nights 1 and
  2, every 280 ms on nights 3 and 4, and every 240 ms on night 5 and
  Dealer's Choice. It moves from road tile 0 to 2,400 and never pauses
  while the run is live.
- **R2 Ground.** A player takes 200 ms to cross a normal tile (grass,
  lane, village street). The road costs 0.75 (150 ms). Plough and marsh
  cost 1.5 (300 ms). A ford costs 2.0 (400 ms). Hedges, walls, deep water
  and buildings block.
- **R4 Blocked means stopped.** If the tile the lead horses would enter
  blocks (a closed toll gate, a branch, a closed road past a wrongly set
  swing bar, an unlit bridge, or a sheep), the coach stops and the run
  ends as "Stopped at" that place.
- **R5 Alarm.** While a block lies within 12 road tiles ahead of the lead
  horses, the guard blows the alarm call every 2 seconds.
- **R6 Bowled over.** A player standing on the tile the lead horses enter
  is moved to the nearest free verge tile, cannot move for 2 seconds, and
  drops any bag they carry on that verge tile. The coach is not affected.
  A bag lying on a road tile the coach enters is trampled: it is removed
  and counts as lost.
- **R27 The chain.** The coach is three one-tile entities on consecutive
  road tiles: leaders, wheelers and the body. Each follows the one ahead.
  Players cannot stand on a tile one of them occupies.

**Bags**

- **R7 One bag each.** A character carries at most one mailbag. Picking
  up a second is refused with the message "You've only two arms." A bag
  can be dropped; a bag on the ground can be picked up by any crew member
  and disappears after 90 seconds.
- **R8 Up bags.** Each village's post office holds that village's up bags
  from the start of the run: one, or two where rule R21 says so. A player
  takes one by using the counter from an adjacent tile. Where R21 puts a
  village on its roadside mail post, the bag is on the post instead.
- **R9 Throw aboard.** A player who uses an up bag while within 1 tile of
  the coach body puts it aboard, anywhere on the road. It scores 10.
- **R10 Catch and clean swap.** Each village has limits: 60 road tiles
  marked by a sign at each end. While the coach body is inside village
  X's limits and X's down bag is still aboard, a player within 1 tile of
  the body with empty hands who presses the action key catches X's bag. A
  player who throws an up bag aboard there receives X's bag in the same
  action. That is a clean swap and scores 5 more.
- **R11 Flung.** If X's down bag is still aboard when the coach body
  passes the far sign, the guard flings it onto the verge beside that
  sign, where it lies like any dropped bag.
- **R12 Deliver.** A player carrying X's down bag who steps on the
  doorstep of X's post office delivers it. It scores 10. Another village's
  doorstep refuses it with a bark. Where R21 puts a village on its roadside
  mail post, the bag is delivered by using the post, for the same 10.

**The road**

- **R13 Toll gates.** All five are closed when the run starts. Ringing
  the lodge bell from an adjacent tile wakes the keeper: the gate opens 8
  seconds later and stays open 45 seconds, then closes again, unless the
  lead horses are within 10 road tiles or the chain is passing. Once the
  body has passed, the gate closes for good. The bell can be rung again
  after a gate has closed.
- **R14 Branches.** A fallen branch blocks the road across its full
  width. A player adjacent to it who holds the action key drags it clear
  in 4 seconds, or 3 in a crew of two (R21). Two or more players holding
  together clear it in 1.5 seconds. Letting go resets the count. The count
  is each player's own: help that comes part of the way through speeds up
  what is left, and when a helper lets go the other keeps their share and
  goes on at the slow speed.
- **R15 Sheep.** A sheep on the coach's path blocks it. A player within 1
  tile who presses the action key shoos it: it bolts to a free tile at
  least 4 tiles from the road on its home side, and wanders back in time.
  A sheep does not step onto the coach's path while the lead horses are
  within 6 tiles. One that is there already stays until it is shooed or
  wanders off.
- **R16 The dog.** Biscuit guards the lane to Hobb's End post office (and
  a second dog, Crumb, guards Dunmere's on night 5 and Dealer's Choice).
  The dog chases the nearest bag carrier within 8 tiles at 180 ms a tile,
  never more than 14 tiles from its kennel. When it reaches an adjacent
  tile the carrier cannot move for 1.5 seconds and drops the bag, and the
  dog sits for 6 seconds. A player with empty hands who presses the action
  key beside the dog pets it, which holds it for 10 seconds.
- **R17 Swing bars.** At a fork the road splits into two branches that
  rejoin. A swing bar closes one branch and the coach takes the other.
  The choice is made when the lead horses reach the fork tile. The night
  card closes one branch further on with a washout that cannot be
  cleared, and the bar starts set so that the coach would take it. A
  player adjacent to the bar who holds the action key swings it in 3
  seconds; two or more together take 1 second.
- **R18 Bridge lamps.** On nights that use them, each of the three
  bridges has two lamps, unlit at the start. A bridge with an unlit lamp
  blocks the coach (the horses will not cross a dark bridge). A player
  adjacent to a lamp who holds the action key for 2 seconds lights it. It
  burns for 60 seconds on night 4 and 40 seconds on night 5 and Dealer's
  Choice, then goes out and can be lit again.

**The run**

- **R3 Start.** The crew leader picks a night at the board in the yard.
  When the crew goes through the yard gate it arrives at road tile 0 in
  its own copy of the road. After a 30-second head start the horn sounds
  and the coach leaves. The crew is the list of characters present at
  that moment and does not change during the run.
- **R19 Score.** 10 for each up bag aboard, 10 for each down bag
  delivered, 5 for each clean swap, 20 if the coach reaches the quay, and
  5 off for each bag trampled or left to disappear. The score never goes
  below zero.
- **R20 Unlock.** A run that reaches the quay with at least 60 percent of
  the night's bags aboard or delivered opens the next night for every
  crew member in the copy at the end. This is saved on the character.
- **R21 Crew size.** The number of characters at the start sets the
  night's load for the whole run, as the table under "Crew size" shows. It is
  counted when the coach leaves, and does not change if someone leaves.
  Until then every office is open and no mail post is in use.
- **R22 Leaving.** A member who logs out or leaves the copy stays on the
  crew list. If they log back in while the copy runs they are back on the
  road and count again. If no crew member is in the copy for 60 seconds,
  the run is abandoned with no score.
- **R23 End.** When the coach stops or reaches the quay, scoring ends. A
  result panel shows for 20 seconds, then every crew member is moved to
  the yard and the copy is closed.
- **R29 Practice.** A player alone gets the practice card: night 1 with
  the two-player load, a coach pace of 360 ms, no unlock and no board
  entry.
- **R30 Room on the road.** At most 100 copies of the road run at once.
  Past that, the yard gate refuses with "The road is full tonight."

**Sound, light and calls**

- **R24 The horn.** The guard blows the plain call every 8 seconds from
  the coach, heard up to 160 tiles away, quieter and panned with distance.
  He blows the gate call 60 road tiles before each toll gate and the
  village call when the lead horses enter a village's limits. The coach's
  marker on the route strip moves only when a horn call sounds.
- **R25 Calls.** Keys 1 to 5 shout one of five fixed calls. A call shows
  over the caller's head for 4 seconds and on every crew member's route
  strip for 6 seconds. A player can call once every 3 seconds.
- **R28 Lanterns.** Every player on the road carries a light of radius 4
  tiles, or 3 on nights 4 and 5 and Dealer's Choice.
- **R26 Best crews.** The board in the yard lists the ten best scores for
  each night in two classes, crews of 2 or 3 and crews of 4 or 5, with the
  crew's names. Only runs that reach the quay are listed, and never practice.
  The class goes by the crew at the start of the run (R3); a crew of one is
  not listed. Of two equal scores the older stands first. A silver horn stands
  beside a crew whose members all hold gold lamps on nights 1 to 5.

## Systems

### The coach (`coach`, game-local)

Spawns the three-entity chain at road tile 0 of a new copy, and walks it
along the stored path at the night's pace (R1, R27). It counts from the
moment it left, so its average pace is exact at any speed. The leaders start on
road tile 0, with the wheelers and the body behind them in the yard gate. Before each step it
reads the next tile: a block ends the run (R4), a player is bowled over
(R6), a bag is trampled (R6). It reads the fork's swing bar when it
reaches a fork (R17). The bags aboard are the `run` module's (see "Bags"). It
carries the coach lamps (two lights on the body) and plays the hoof and
wheel sounds. The unseen coachman is part of the body's sprite: a hat and
a whip, never a face.

### The horn (`coach`, with the audio module)

The horn is how the crew tells the time (R24, R5). There are four calls,
each a different rhythm so that it reads without seeing anything:

| Call | Rhythm | When | Means |
|------|--------|------|-------|
| Plain | one long note | every 8 seconds | "This is where I am" |
| Gate | long, short, long | 60 road tiles before a toll gate (18 seconds at night 1's pace) | "Is the bar open?" |
| Village | two short, one long | the lead horses enter a village's limits | "Bags ready" |
| Alarm | fast repeated short notes | a block within 12 road tiles, every 2 seconds | "Something is in the road" |

Each call is a positional sound played at the coach, to its own crew
only, with a range of 160 tiles, so it is heard across the whole length of a stretch, louder as the
coach closes and panned to the side it comes from. The plain call is
skipped when another call falls within a second of it, so calls never
overlap. The route strip moves the coach's marker only on a call, so a
player who stops listening is working from old news.

### Roadworks (`roadworks`, game-local)

Owns everything on the road that the crew acts on: toll gates and bells
(R13), branches (R14), sheep shooing (R15), the dogs (R16), swing bars
(R17), bridge lamps (R18). Each is a kind of placed entity that the
module turns into blocking or open tiles on the running copy. It also
owns the action key: one key (E) that does whatever the nearest feature
within 1 tile allows, with a ring that fills while it is held, and a
second ring colour when a second player joins the hold: gold for one
player, blue for two or more.

### Bags (inventory module, with `run`)

Bags are items: one kind of up bag and six kinds of down bag, one per
village. The inventory module carries, drops and picks them up, and
removes them from the ground after 90 seconds (R7). A guard in the `run`
module refuses a pick-up that would give a character a second bag, and
shows the refusal over that player's head, to them alone. The
bag window is the engine's own; a small bag icon over the head of anyone
carrying shows the crew who has what. Post office counters and doorsteps
(R8, R12) are a placed entity and a trigger. A counter shows a bag while
it has one and a bell when it has none. The postmaster behind it speaks up
when the office has no bags left or the bag on the doorstep is another
village's, to that player alone. The action key works on a roadside mail post
like on a counter, and hangs the village's down bag there too; a shut office and a
post have no postmaster to speak, so a line over the player says what is wrong. Each copy of the road has its own bags and
its own count of deliveries.

The `run` module also keeps the manifest of the coach: which down bags are
still aboard, and the throws and clean swaps so far. The coach's body is a
thing the action key works on, like a bell (R9, R10); using the up bag from
the bag window throws it too. While the body steps from one tile to the
next, a player within 1 tile of either has it in reach, because that is
where they see it. The body is inside a village's limits from the near
sign's road tile to the far sign's, both included. The signs stand just off
the verge on the post office's side, and a flung bag lands on the verge tile
between the far sign and the road (R11). A coach that has stopped or arrived
takes and gives no bags.

### The run (`run`, game-local)

Holds the night cards and the crew-size table (R21), starts the run when
the crew arrives (R3), counts the score (R19), shows the result, saves
unlocks and best nights on the character (R20), keeps the board in its
own store (R26), and sends the crew home and closes the copy (R23). It
also handles practice (R29), leavers (R22) and the full road (R30). For
tuning, it counts how runs end by night and crew size, without saying who
ran, and an admin command prints the totals.

### Calls and the route strip (`calls`, game-local)

There is no chat module in this game. Crews coordinate with five shouts
on keys 1 to 5 (R25): "Mine!", "Help here!", "Clear!", "Bag's coming!"
and "Coach!". "Mine!" and "Clear!" attach to the nearest road feature or
village, so the strip shows "Mossford: Wren" or a tick on Hartle Bar.

The route strip is a thin panel along the top of the screen: the whole
road as a line, with a mark for each toll bar, village, fork and bridge,
a dot for each crew member, a bag icon on anyone carrying, and the coach's
lamp where it was at the last horn call. It stands in for the zoomed-out
view the engine does not have. The module also draws barks: short lines
over the heads of NPCs and the guard. In the yard Ned Farthing gives each
player one tip for each problem of the nights they have open, and none for a
later night. On the road the villagers cheer the coach by and shout at a
player it is about to bowl over.

### Nights

| Night | Card | Pace | New problem | Also in play |
|-------|------|------|-------------|--------------|
| Practice | `night-mail:practice` | 360 ms | none | toll gates, bags |
| 1 | A Fine Night (`night-mail:night_1`) | 300 ms | toll gates, branches, bags | |
| 2 | Lambing Night (`night-mail:night_2`) | 300 ms | sheep at the three crossings; Biscuit at Hobb's End | all of night 1 |
| 3 | The Fork (`night-mail:night_3`) | 280 ms | the swing bar at Hobb's Fork; the washout is on the Low Road | nights 1 and 2 |
| 4 | No Moon (`night-mail:night_4`) | 280 ms | bridge lamps that burn 60 seconds; smaller lanterns; the washout moves to the High Road | nights 1 to 3 |
| 5 | Election Night (`night-mail:night_5`) | 240 ms | two up bags at every office; the second fork at Gallows Corner; Crumb at Dunmere; lamps burn 40 seconds | nights 1 to 4 |
| After | Dealer's Choice (`night-mail:night_wild`) | 240 ms | each run rolls which branch of each fork is washed out, which branch sites are used and which offices have two bags | everything |

### Crew size

| Crew | Up bags per office | Offices that leave their bag at the roadside mail post | Branches a night | Sheep per crossing | Biscuit from night | One player drags a branch in |
|------|--------------------|--------------------------------------------------------|------------------|--------------------|--------------------|------------------------------|
| 2 | 1 | 3 (Nettlecombe, Crowle, Dunmere); from night 5 also Mossford and Hobb's End | 2 | 2 | 3 | 3 s |
| 3 | 1 | 1 (Dunmere) | 3 | 3 | 2 | 4 s |
| 4 | 2 at Mossford, Crowle and Thrush Hill, 1 elsewhere | 0 | 4 | 4 | 2 | 4 s |
| 5 | 2 at Mossford, Nettlecombe, Crowle and Thrush Hill, 1 elsewhere | 0 | 5 | 5 | 1 | 4 s |

At a roadside mail post the up bag waits on a post at the road's edge and
the down bag is delivered by hanging it on the same post, so no one leaves
the road for that village. Every village has a post, beside the end of the
lane to its office. A post in use has a pale blue lantern and the bag on its hook;
its office is shut for the run, with the light over the door out, a card on the
counter and a doorstep that takes nothing. A crew of two therefore plays a relay along the
road, with three real detours a night, and each player must cover gates
and swaps alone. From night 5, Dealer's Choice included, only Thrush Hill's
office is left to them: at 240 ms and with two bags to fetch, two runners
have no time for the other lanes, and could not earn a gold lamp
(`balance.md`). A crew of five has four offices to visit twice over, the
dog from the first night and more on the road than three runners can
clear, so two players work the villages while three leapfrog ahead. On
night 5, the "two up bags at every office" rule applies to every crew
size.

## Progression and economy

There is no XP, level, currency or gear. A character's saved progress is
the nights it has opened, its best score and lamp for each night, and
which notices it has read.

- **Lamps.** A finished run earns a tin lamp at 60 percent of the night's
  best possible score, a brass lamp at 80 percent and a gold lamp at 95
  percent. The best possible score is 10 for every bag, 5 for every
  village, plus 20. A run that is stopped or abandoned saves nothing: no
  score, no lamp and no unlock.
- **Pacing targets.** A new crew finishes night 1 on its second or third
  try. Each later night takes three to six tries. All five nights open in
  about four hours of play. A gold lamp on night 5 is the hard goal.
- **Bags a night.** With one up bag per office: 6 up and 6 down, 12 bags,
  best score 170. A crew of four has three more: 15 bags, best score 200. A crew
  of five has four more: 16 bags, best score 210. On night 5, with two per
  office for every crew: 18 bags, best score 230.

## Multiplayer

- **Parties** are the crews. The party window invites by name. Party
  size is capped at 5.
- **Instances.** The road uses the engine's per-party policy: each crew
  has its own copy with its own coach, sheep and gates. A player without a
  party gets a copy alone, which is the practice run.
- **No guilds, trade, PvP or chat.** Crews talk with the five calls, or
  by voice outside the game. Chat stays off at launch (see "Open questions").
- **Griefing.** A crew member can stand in the road (they are bowled
  over, which costs only them) or drop a bag on the road (it is trampled,
  5 off). Neither can stop the coach. Only crew members are in the copy.
- **Logging out mid-run.** See R22. Because a party is lost on logout,
  the run keeps its own crew list from the start, and puts a member who
  logs back in during the run into the party again.
- **Dropped connection.** A player who loses their connection stands where
  they were for 25 seconds, with their bag and their place in the crew, and
  goes on from there when it is back. After that they have logged out.
- **Server restart mid-run.** Party copies are not saved, so the run is
  lost and the crew starts again from the yard. Unlocks and best scores
  are on the character and survive.

## Maps

| Map | Floors | What it is | Instance policy | Connects to |
|-----|--------|------------|-----------------|-------------|
| `night-mail:yard` | 1 | The yard of The Stopped Clock at Hartle Cross: the night board, the best-crews board, Mrs Stott, the pickets, the yard gate | shared | yard gate to `night-mail:post_road` at road tile 0 |
| `night-mail:post_road` | 1 | The Saltwick Road: 2,400 road tiles from Hartle Cross to Saltwick Quay through six villages, with fields, lanes, a hill, a river and a mere | per party | the run module moves the crew back to `night-mail:yard` |

The road is folded into long loops to fit its map. Hedges, woods and the
river lie midway between one loop and the next, so a runner can cut a
corner across a field but cannot skip a loop, except by a path put there
for it (the Crowle hill path).

Until the yard is built (M2), characters start in `night-mail:test`, a small
map with a road that bends twice, used to try modules out. It is not part
of the game.

## Modules

Engine modules on: inventory, npc, parties, instances, lighting, audio.
Game-local modules: `coach`, `roadworks`, `run`, `calls`. See
`docs/engine-notes.md` for the settings of each. The game does not start
from the kit-rpg preset: it lists its six modules one by one.

## UI and controls

- **Move:** WASD, arrows or click, as the engine gives them.
- **Action key (E):** ring a bell, drag a branch, shoo a sheep, pet a dog,
  swing a bar, light a lamp, take a bag from a counter, catch a bag from
  the coach. With an up bag in hand beside the coach, E throws it aboard.
- **Calls:** keys 1 to 5.
- **Drop the bag:** Q.
- **What to do next:** one line at the top left, with an arrow that points
  the way. It shows in the yard until the character has finished a night, and
  on the practice run: which bell to ring and when, which bag to fetch, where
  to wait for the coach. It knows the coach only from the horn, as the route
  strip does (R24). On a night with a crew there is none.
- **Panels:** the route strip (always on, on the road), the night board
  and best-crews board (in the yard), the result panel, the "How the mail
  runs" page, the engine's party window (P), bag window (I) and sound
  window (O).
- **What the default UI lacks:** the route strip, the hold ring, the bag
  icon over a carrier and barks are all drawn by `calls` and `roadworks`.

## Out of scope

- Fighting, health, levels, gear, currency, shops, quests and dialogue
  trees.
- Riding on or steering the coach. Players never board it.
- Crews meeting on the road, races between crews in one copy, and any
  PvP.
- A second route, weather, seasons and a day and night cycle. It is
  always night on the road.
- Text chat, touch and gamepad.

## Open questions

- Decided by the owner on 2026-12-24: the chat module stays off at launch.
  Crews use the five calls, and friends form crews from the party window
  by name. If playtests in M6 show strangers cannot find a crew, turning
  chat on for the yard is the first thing to propose, and it needs
  the owner's yes because it makes seven modules.
- Decided from M1's capture: a view radius of 16 tiles is too small for the
  lamps to "come round the bend", and so is 20 on a laptop's screen. The
  game sets 30 (see `engine-notes.md`, "View radius").
- If a queued step for a player glides well (see `engine-notes.md`),
  should being bowled over become a two-tile shove? Not needed for launch.
