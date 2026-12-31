# Night Mail: engine notes

- **Targets:** Flagstone v1.4.0, checked on 2026-12-27 (release notes,
  source and open issues). Written on v1.2.2
- **Installed:** v1.4.0, every engine package at exactly that version
- **Reviewed:** 2026-12-31 (issue 70), against v1.4.0 and the published packages
  of v1.5.0, the newest release. The game moves to a newer version only in an
  upgrade of its own
- **Packet made:** 2026-12-23, Game Studio round 2026-12-v1.2.2-r10

## What v1.4.0 changed for this game

Upgraded from v1.3.0 on 2026-12-27. The game's code and content did not have
to change, its tests pass as before, and a save made on v1.3.0 loads with
nothing lost. There is no database migration.

What matters here:

- **Walkers in a crowd no longer wait for each other for good.** One that
  stepped aside walks on after 10 steps at most, and one behind others looks
  for another way after 10 seconds, or stops with `core:moveBlocked`. That
  helps the yard's crowd, the sheep and the bots. The coach is not such a
  walker: the module writes its steps.
- **The module guide has a chapter on changing the world from a module**
  (tiles, transfers, moving a module's entities, queued steps). It
  says what "What M1 must prove" found.
- **A guard can name its intent,** and then gets the checked data. A guard that
  throws now refuses the intent and logs the error, instead of the error
  getting out.
- **A sound at a point can be kept in one copy of the map,** with `instance`.
- **`MALLOC_MMAP_THRESHOLD_` is set** in the `Dockerfile` and in
  `deploy/night-mail.service`, as the release asks of games made before it:
  about 70 MB less memory after logins.

Looked at, and of no use here yet: containers, `slots` and `replace` for bags,
`savedStore`, `ctx.character`, `respawn: false`
and levels for NPCs, command aliases,
and what is new in modules the game does not have.

**No gap or problem below is fixed.** The browser client, the renderer and the
`parties`, `lighting` and `instances` modules have no code change since v1.3.0;
the limits of `audio` and `inventory` were read again and stand. So "missing on
v1.3.0" below holds for v1.4.0 too.

## What v1.3.0 changed for this game

This packet was written on v1.2.2 and checked on 2026-12-25 against
v1.3.0 (released 2026-12-24): its release notes, source and open issues.
Nothing was run.

- **No engine module's code changed,** so the module facts here hold.
  The open gaps named below are still open.
- **Saving got cheaper, which changes nothing here.** A save now writes
  only what changed. The road saves no tiles or entities; characters and
  the board's store are saved as before.
- **Long walks no longer stop for good** at the first thing in the way,
  a v1.2.2 bug that players clicking far down a busy road would have
  met, and a bot's walk no longer reports "stopped" while it waits for
  someone, which matters to every bot-crew test. Start on v1.3.0 or
  later.
- A fix for private copies that lost changes when entered again does not
  touch this game, because the road is never saved.

## Engine changes since the packet

For v1.4.0, see above. The packet was checked against v1.3.0 and the game
started on v1.3.0, the newest release on 2026-12-25. The kickoff did not check every gap below
again, and could not read the engine's issues, so whether a gap or issue is
still open rests on the packet's own check. The installed code does correct
the plan in four places, found at the kickoff:

- **The packet's road was no faster than grass (R2).** The engine runs 20 ticks a
  second and rounds every step up to whole ticks of 50 ms. A road cost of
  0.8 means 160 ms, which becomes 200 ms, the same as grass. Timed over 10
  tiles with a bot in a throwaway copy: cost 1 took 41 ticks, 0.8 took 41,
  0.75 took 31, 1.5 took 61 and 2 took 81 (one of those ticks is the
  request). A cost of 0.75 gives a road of 150 ms. The owner chose
  0.75 on 2026-12-25, and `design.md` has it.
- **Paces that are not multiples of 50 ms (R1, R16, R29).** For the same
  reason a plain step at 280, 240, 360 or 180 ms takes 300, 250, 400 or
  200 ms, so nights 3 and 4 would run at night 1's pace and the dog at a
  walking player's. The `coach` and `roadworks` modules must keep the exact
  time a step is due and start it on the next tick, so steps alternate
  between lengths and the average is right. Proven for the coach on
  2026-12-25 (issue 2): see "What M1 must prove". The dog should do the same.
- **A sound's range is at most 100 tiles (R24).** `validate` refuses the
  horn's 160 (TW1001). Range only sets loudness and pan in the browser; the
  server chooses who hears. The stand-in is proven (issue 12): see "A sound
  carries at most 100 tiles".
- **Loudness falls with the square of the distance,** not in a straight line
  as `milestones.md`, M5, assumes. At three quarters of its range a sound
  plays at 1/16 of its volume. The same stand-in makes the horn fade in a
  straight line, so the fallback of three recordings may not be needed. The
  playtest in M5 decides.

Checked and right: a sound played at a point without listeners reaches every
copy of the map; the party window prints refusals only through chat; a map
may be 640 by 192; the six modules need none of the others.

One target conflicted with the design, not the engine: M6 asked for a capture
from first login to the end of a practice run in under 10 minutes, but
practice takes 2,400 tiles at 360 ms, which is 14 minutes 24 seconds. It is now
10 minutes from the login page to the coach setting off (issue 69).

## Modules

The game lists its modules one by one. It does not start from the kit-rpg
preset, which would bring ten modules it has no use for. `flagstone new`
copied a full-kit starter, which issue 1 stripped down to these six. The
settings are in `flagstone.config.ts`.

| Module | On? | Config that matters (in words) | Why |
|--------|-----|--------------------------------|-----|
| inventory | yes | One bag slot, so a character can hold one item. No equipment slots. Ground items disappear after 90 seconds. No owners-only window on dropped items (zero), so any crew member can pick a bag up. Pick-up range 1 tile. No currency shown | Mailbags are items that are carried, dropped, picked up and lost |
| npc | yes | Factions `mail`, `trust`, `pickets`, `villagers`, `livestock`, none hostile to anyone. Think time 500 ms. Every type not attackable | Keepers, postmasters, villagers, pickets and sheep. Each copy of the road gets its own from the spawners |
| parties | yes | Largest party 5. The share and loot settings do nothing here | The crew, and the key to its copy of the road |
| instances | yes | Empty copies kept 60 seconds. At most 100 copies of a map | One copy of the road per crew |
| lighting | yes | Maps without a setting are bright. `night-mail:post_road` has a fixed dark blue ambient (`NIGHT` in `map-scripts/post_road.ts`); `night-mail:yard` a fixed dusk ambient. The day length is not used | It is always night: lamps, lanterns and windows are the only light |
| audio | yes | 16 voices (the default). Music quieter than effects | The horn is the clock |
| stats, combat, skills | no | | Nothing fights or levels |
| flags, quests, dialogue, shops | no | | Progress is saved by the `run` module; speech is barks |
| chat | no | | The owner decided on 2026-12-24 to leave it off at launch; see `design.md`, "Open questions" |
| trade, guilds, pvp, building | no | | Not this game |
| particles, weather | no | | Could add dust and rain later; not needed and particles vanish in the dark |

Game config in words: tile size 32, a player's step 200 ms, view radius
30 tiles (see "View radius" below), the start position in
`night-mail:yard`, one player sprite. `night-mail:test` is a small map for
trying modules out, which no player reaches: tests take a bot there with
`botOnField` in `modules/shared/test_field.ts`.

### View radius

`viewRadius` is how far from a player, in tiles, the server sends entities.
A light belongs to its entity, so it appears all at once when the entity is
sent. For the coach's lamps to slide in, the body must be sent before its
light can touch the screen: half the screen's width, plus the light's 6
tiles, minus 1, because the browser draws a step from the tile it leaves.

The browser zooms in whole steps, so what a window shows depends on its
height. Under 768 pixels high there is no zoom, and a wide window shows most:

| Window | Tiles to each side | Radius needed |
|--------|--------------------|---------------|
| 960 by 540, 1920 by 1080 | 15 | 20 |
| 1280 by 720 | 20 | 25 |
| 1366 by 650 | 21.3 | 27 |
| 1536 by 730 | 24 | 29 |
| 1600 by 760 | 25 | 30 |

At 30 the lamps slide in on all of these (issue 93, 2026-12-25; captured at
960 by 540 and 1280 by 720). A window under 768 pixels high and wider than
1,600 can still show them switch on near its edge. A light of a larger radius
on a moving entity needs a larger view radius too.

## Game-local modules

| Id | What it does | Depends on | Milestone |
|----|--------------|------------|-----------|
| `coach` | The three-entity coach, its path and pace, look-ahead and stopping, bowling players over, the horn | inventory, audio, lighting | M1 |
| `roadworks` | The action key and hold ring; toll gates, branches, swing bars as run-time tile changes; bridge lamps; sheep shooing; the dogs | `coach`; later npc, audio, lighting | M1 |
| `run` | Post office counters and deliveries, the bags thrown, caught and flung at the coach, night cards, crew list and size table, start count, score, result, saves on the character, the board and the log of runs in the module's store, sending the crew home | parties, instances, inventory, `coach`, `roadworks` | M1 (simple), M2 |
| `calls` | The five calls, barks, the route strip, the bag icon over a carrier | `coach`, `roadworks`, `run`, inventory, npc; later parties | M2 (barks), M3 |

## Hooks and scripts

- **Instance policy.** The engine's own per-party policy is enough. The
  `run` module listens for a copy being created and released to start and
  clean up a run. No policy of the game's own.
- **Module-moved entities.** The coach chain and the dogs are entities
  the game spawns with the core position, movement and sprite components
  and steps itself (the chain: `modules/coach`). They are not NPCs, so
  nothing leashes them.
- **Run-time tile changes.** Gates, branches, swing bars and washouts
  are blocking tiles set and cleared on the crew's copy, and an open gate is
  road tiles that show its leaves folded back. An unlit bridge is
  not: runners cross it, and only the coach is refused (`coach.balks`).
  The road map does not save tiles, so every copy starts clean. See
  `modules/roadworks`.
- **Tile properties.** The time multiplier: 0.75 on road tiles, 1.5 on
  plough and marsh, 2.0 on fords, set in
  `content/tilesets/countryside.tileset.json`. A cell takes the highest
  multiplier of all its layers, and a tile that sets none counts as 1. So
  a walkable tile laid over the road (an open gate, say) needs 0.75 too,
  or it slows the road to grass.
- **Map properties.** The coach's path is `road.path` in the road map's
  properties. The server reads it as `instance.map.meta.properties`; the
  engine also sends it to every client that enters the map.
- **Lights.** Lights are not content with IDs, so their settings are
  constants in the module that lights them:
  `COACH_LAMP` in `coach`, `LANTERN` in `run`, `LODGE_LIGHT` in `roadworks`.
  Lights that never change are tile properties or placed `light` entities; see
  `content.md`, "Lights". A light is not saved with the
  character: `run` sets it each time a player arrives on a map.
- **Guards.** One refuses a pick-up that would give a second bag. One
  refuses a player's steps while bowled over or tripped.
  The first names its action (`ctx.guard(PickUpIntent, check)`, new in
  v1.4.0): it is asked only about that one, with details the engine has
  checked. The second covers two actions and needs no details, so it is a
  `ctx.guard(check)` that looks at the name. **No guard may throw:** the
  engine then refuses the action with `guard_failed` and logs the error,
  which holds players up for a fault of ours. The world-level guard
  (`ctx.world.intents.guard`) gets unchecked data; prefer the named one.
- **Saved data.** A component on the character, `run:progress`, holds nights
  opened, and best score and lamp per night (`modules/run/README.md`, "Saved
  progress"). The notices read are a component of their own, `run:noticesRead`,
  so that `run:progress` keeps its shape. The best-crews board is in the `run`
  module's key-value store (the same file, "The best-crews board"). The engine drops saved data that does not match its schema,
  so a change of shape needs a new version and a `migrate`.
- **Key bindings.** E (action), Q (drop the bag), 1 to 5 (calls).
- **Positional sound at a point.** Horn calls are played at the coach's
  coordinates with a long range, so players too far away to be sent the
  coach entity still hear it. **Name the listeners in every such call:**
  the crew members in that copy who are within the sound's range. With no
  listeners named, a sound at a point goes to the players in every copy
  of the map, so each crew would hear all the other coaches. A sound
  played on an entity stays inside its own copy (read in the v1.3.0
  source). Since v1.4.0 a sound at a point can also name the copy
  (`instance: instance.instanceKey`), which is the way for a sound that is the
  same for the whole crew. The horn goes on naming its listeners, because each
  of them hears it from a point of their own (`hornPoint`). It is the only
  sound the game plays at a point from the server: the others are cued by
  events, which stay in their copy.
- **Notices without chat.** The instances and parties modules report "no
  room" and refused invitations only through the chat module, which is
  off. The `run` module refuses the full road at the gate itself (R30)
  and says so on screen. It says nothing of refused invitations: see
  "Known engine problems".
- **Admin commands the game adds** (`modules/run/README.md`): start a given night
  for a party, move the coach to a road tile, end a run. From the engine it relies on
  the instance list and close commands.

## Performance budget

- **Players:** 100 on a server, in up to 20 crews of 5, or more, smaller
  crews.
- **Per copy of the road:** about 70 things on practice and 100 with a crew
  on Election Night, counting every gate, bag and light. Twenty copies hold
  about 2,200, a hundred practice copies about 7,200. They fit: see "What the
  server holds".
- **Map memory:** 3 to 7 MB for each copy that is open, with all in it. The
  higher figure has garbage in it that Node had no need to clear yet.
- **Network:** players receive entities within 30 tiles (16 until issue
  93): 1.5 kB a second for each on the road, and 14 in a yard with 100 people.
  The horn is a sound event, not an entity, so it costs one small message
  per call per crew member.

### What the server holds

Measured on 2026-12-31 (issue 66) with `tests/load/run.ts`: the server as
`flagstone start` runs it, and bots on real WebSockets that play whole runs.
Engine 1.4.0, Node 26.14.0, a view radius of 30 tiles, and a cloud machine with
4 cores at 2.1 GHz, which the bots shared. A tick may take 50 ms. "Slowest
1 percent" is the 99th percentile over all the time that every coach was out.

| Run | Coaches at the quay | Middle tick | Slowest 1 percent | Ticks over 50 ms | Most memory |
|-----|---------------------|-------------|-------------------|------------------|-------------|
| 100 players in 20 crews, Election Night, before issue 66 | 20 of 20 | 14.4 ms | 43.4 ms | 39 of 11,520 | 329 MB |
| **100 players in 20 crews, Election Night** | 20 of 20 | 9.2 ms | **31.4 ms** | 10 of 11,520 | 299 MB |
| 40 players alone, practice | 40 of 40 | 6.4 ms | 14.1 ms | 50 of 17,280 | 461 MB |
| 100 players alone, practice | 100 of 100 | 16.9 ms | 40.4 ms | 105 of 17,280 | 906 MB |
| The same, setting out over two minutes; 3.5 minutes with all out | not run to the end | 19.0 ms | 33.3 ms | 1 of 4,204 | 454 MB |

- **R30 stays at 100 copies.** A hundred is also all the players there may be, so
  the road is full only when each of them is alone. Give the server 2 GB of memory.
- **The view radius stays at 30, and no villager was cut.** Neither the ticks nor
  the traffic asked for it, so no smaller radius was tried.
- **The test is harder than an evening.** All set out on one tick, and the bots of a
  plan ring the same bell on the same tick to the end. That makes most of the
  ticks over 50 ms: the last run, where they set out one after another, had one.
- **Opening a road takes about 40 ms.** One crew at the gate is not felt. Twenty on one
  tick stopped the server for 0.8 seconds, and a hundred for 3.9. A hundred over two
  minutes made 84 ticks late, by 47 ms at most.
- **What made it slow:** `world.instanceOf(entity)` sorts and searches every open
  copy on v1.4.0. The route strip called it for every player, on every copy and
  every tick, which was a third of the work. **In something that runs for each copy,
  ask the copy** (`instance.entities.exists(entity)`), not the world. The dots of all
  crews also moved on the same tick, and now each copy has its own.
- **What is left:** every tenth tick still takes about twice as long, because the `parties`
  module compares every party's window then, with the same slow search. The engine's
  changelog for v1.5.0 has a faster search, so measure again after that upgrade.
- **Not measured:** a slower or busier host, real network delay, and logins, because the
  bots' accounts are made without passwords. The rehearsal in `launch.md` has since tried both a network delay and
  100 logins with passwords at one moment.

### Restarts and dropped players

Checked on 2026-12-31 (issue 67) with `tests/restart/run.ts`: `flagstone start` in
a process of its own, 100 players in 20 crews on the road with their coaches out,
98 of them bots on real WebSockets and two in real browsers. Everybody had nights,
lamps and scores saved, and the best-crews board was full. Engine 1.4.0.

| What happened mid-run | Players | Saved nights, lamps and board | Until the last bot was back |
|-----------------------|---------|-------------------------------|-----------------------------|
| A planned stop (SIGTERM) and a start | all 100 in the yard | the same | 6.9 s |
| A crash (SIGKILL) and a start | all 100 in the yard | the same | 8.0 s |
| One browser's connection refused for 10 s | on the road, same tile, bag and party | | 15.6 s, by itself |
| One browser's connection silent for 10 s | on the road, same tile and party | | 10.2 s, by itself |

- **The server is away for about 1 second.** The rest is the wait between a client's
  tries and the roads below. Runs are lost, as `design.md` says, and so are their
  mailbags. Everybody reads "That run is over."
- **A browser needs a hand after a restart, on v1.4.0.** See "Known engine
  problems", issue 185.
- **A dropped connection keeps its place for 25 seconds** (`server.lingerMs` in
  `flagstone.config.ts`; the engine's default is 10). A browser tries again 0.5, 1.5, 3.5, 7.5,
  15.5 and 23.5 seconds after it lost the connection. With 10 seconds, a player away
  for 10 had left the road and the party by the try that worked, and had to press Play on the character
  page while the coach drove on. It must stay under the 30 seconds before the
  coach leaves, or a coach would leave for a crew that has gone. The price: who closes the
  page stands about for 25 seconds, not 10.
- **Coming back opens the old roads for a moment.** Whoever was on a road when the
  server stopped is put on a new copy of it, and `modules/run/crew.ts` sends them to the
  yard. A hundred at once made ticks of up to 0.5 seconds, once per restart.
- **Not measured:** a restart that also brings a new version of the game, and
  logins with a password. A browser keeps its login, so nobody types one after a restart.

## What M1 must prove

The brief lists three things this game leans on as public but
undocumented. Each has an issue at the top of M1 and a fallback.

| Call | Used for | If it does not work as hoped |
|------|----------|------------------------------|
| Spawning and stepping an entity from a module, with the engine's pathfinder | The coach chain, the dogs | One entity for the whole coach. Dogs become stationary and bark, tripping anyone who passes within 1 tile |
| Setting and clearing tiles on a running copy (documented in v1.4.0) | Gates, branches, bars, washouts | A placed entity that blocks, spawned and removed by the module |
| Moving an entity to a tile from a module (documented in v1.4.0), and queueing a step for it | Bowled-over players, shooed sheep, sending the crew home | Being bowled over only holds the player in place. Shooed sheep are removed and spawn again at home |

### Found: a module can walk the chain (issue 2, 2026-12-25)

It works, and the fallback of one entity for the whole coach is not needed.
The `coach` module spawns three entities and writes each step into the
engine's public `Movement` component itself, in a system that runs after
`core:movement`.

- **On time.** Scenario tests walk the chain 50 tiles round two bends at
  300, 280, 240 and 360 ms a tile. Every tile is reached on the first tick
  at or after its exact time, and 50 tiles take exactly 50 times the pace.
- **Together.** The three are on consecutive tiles on every tick.
- **Smooth.** Drawn positions were read from the browser every frame at 60
  frames a second, at 300 and 280 ms: the pace drawn was within 0.1 ms a
  tile of the
  one asked for, no frame stood still, none moved more than 2.3 pixels, and
  the entities stayed exactly one tile apart. This was on one machine, with
  no network delay. The GIFs are
  `docs/screenshots/issue-2-coach-chain-300.gif` and `-280.gif`.
- **Players cannot enter its tiles** (R27): the engine refuses the step
  with `occupied`, both for the tile an entity stands on and the one it is
  stepping onto.

The Game Studio confirmed the same way in a browser of its own (packet change
of 2026-12-27): a system after `core:movement` writes each follower's step into
the tile the one ahead is leaving. The module guide of v1.4.0 describes it too.

Do not give the chain an engine path (`Movement.path`) or a `core:step`.
Both refuse a tile that another entity is still leaving, so the chain would
come apart, both multiply by the ground's cost, so the road would speed the
coach up, and a path walks round whatever is in the way. Because the module
writes the step, it must check the leaders' next tile itself
(`instance.isFree`).

### Found: tiles change on one copy (issue 3, 2026-12-25)

It works, and the fallback of a placed entity that blocks is not needed. The
`roadworks` module calls `instance.setTile` and `instance.clearTile`. The
tests use `night-mail:test_private`, the test map with a copy per party.

- **Only that copy.** With two parties on the map, the tile is a wall for
  both members of one and open road for the other party.
- **At once.** The crew's clients have the new tile on the next tick, and
  it was drawn in the real browser. Someone who enters the copy later gets
  it too.
- **Paths.** A path planned after the change goes round the tile, and
  through it once it is cleared. With the road blocked right across, the
  engine answers `no_path`.
- **A walk already under way stops** in front of the tile and does not look
  for a way round. The player has to click again. A gate that shuts in a
  runner's face does that.
- **Whoever stands on the tile is moved** by the engine to the nearest free
  tile. It would move the coach too and break the chain, so a gate must not
  close while the coach is on it (R13 already says so).
- **A copy starts clean.** When a copy closes, its changes go with it.

### Found: moving a player, and a queued step (issue 4, 2026-12-25)

Both work, and no fallback is needed. The functions are in
`modules/shared/moves.ts`. What the player sees was read from the real
browser every frame, standing still and with a walking key held, on one
machine with no network delay.

| Way | What happens | What the player sees |
|-----|--------------|----------------------|
| `putOn(..., 0)`: set `Position`, clear `Movement` | On the new tile at once, any distance; the walk ends; the old tile is free | A jump, in one frame |
| `putOn(..., 200)`: the same, with a step from the old tile for show | The same: the new tile counts at once | A smooth slide over 200 ms |
| `queueStep`: a `core:step` intent from the module | One tile, on the next tick, at the player's own pace. **Lost** if the way is taken or the player presses a key | An ordinary step, or nothing |
| `instance.requestTransfer` | To another map, on the nearest free tile, at the end of the tick | The new map |

**The game uses:**

- **Bowled over (R6): `putOn` with a 200 ms slide,** to the tile
  `instance.findFreeTile` or the verge search gives. The coach needs the
  tile that same tick, and a test drives it over one without losing time. A
  queued step is wrong here: it holds the old tile until it ends, and a held
  key cancels it.
- **Shooed sheep (R15): `putOn` with a slide** as well. Built in issue 34: it does not
  fight the npc module's wandering, which picks a new walk from the new tile, so the
  fallback in `milestones.md` is not needed. It must land within the NPC's leash (10).
- **Queued steps** also work for the game's own entities, and guards apply to
  them (module guide, v1.4.0). The packet change of 2026-12-27 calls them not yet
  run on a player; `modules/shared/moves.test.ts` does run them on one.
- **Sending a crew home (R23): `requestTransfer`** for each member, from
  their copy to the yard.

The browser's own step prediction does not fight either move: a held key
carries on from the new tile. **It does fight being held in place.** When a guard
refuses the steps of a player who holds a key down, the browser draws the
start of each step and takes it back, so the player shakes by about 6
pixels all the time (measured). For the 2 seconds of R6 and the 1.5 of R16,
also set the player's `Movement.speedMs` to 10,000: the shaking was then
under a fifth of a pixel. Give the old speed back *before* the guard lets go, or the
first step takes 10 seconds. `knockDown` in the `coach` module does this.

The packet change of 2026-12-27 names another way for the shaking: a part in
the browser that holds the walking keys back. The game keeps the slow speed,
which is built, measured and tested, and needs no listener on the page's keys
beside the engine's own. The other half of that change is what `putOn` does:
position and movement set in one tick, so the player never sees the blank
screen of a change of map.

### Found: a player can act on the moving coach (issue 11, 2026-12-25)

It works from the next tile, and the fallback of a reach of 2 tiles is not
needed. The engine moves an entity to its new tile when a step starts, while
the browser still draws it leaving the old one, so the `run` module counts
the body as on both tiles until the step ends. A player standing still beside
the road then has it in reach for at least 18 ticks (0.9 seconds) at 300 ms a
tile. In the capture, in a real browser on one machine with no network
delay, the key was pressed as the body came level, at 240 ms a tile, and
both the throw and the clean swap worked. Real network
delay has not been tried yet: the load test of issue 66 had none either.

## Where the engine stands on these

Reviewed on 2026-12-31 for v1.4.0, which the game runs, and v1.5.0, the newest
release. Every number here is an issue of this repository. "Reported to the engine" means
the request has been made; "to send" means its text is ready and has not gone yet.
Where an entry further down gives an older answer, these tables are newer.

### Stand-ins in the code

Each is marked `ENGINE-GAP` in the code, with a link to its issue.
`tests/engine_notes.test.ts` fails when a mark has no line here, or a line no mark.
All of them are still needed on v1.5.0.

| Issue | Stand-in | Where | Goes when the engine has | State |
|-------|----------|-------|--------------------------|-------|
| 73 | A currency with an empty name | `flagstone.config.ts` | A way to have no currency | reported to the engine, and accepted |
| 86 | One light for the coach's two lamps | `modules/coach/shared.ts` | Two lights on one entity | reported to the engine |
| 90 | The horn played nearer to each listener | `modules/coach/horn.ts` | A sound that carries 160 tiles and fades evenly | reported to the engine |
| 98 | A two-second hooves sound, replayed | `modules/coach/shared.ts` | A sound loop that follows an entity | reported to the engine |
| 122 | A very low speed for a player who is down | `modules/coach/knock_down.ts` | A way to hold a player in place | reported to the engine |
| 124 | The route strip put beside the docks | `modules/calls/strip_view.ts` | A panel along an edge | reported to the engine |
| 158 | A member who logs back in is invited again | `modules/run/crew.ts` | A party that keeps a member's place | reported to the engine |
| 171 | A style sheet on the engine's class names | `modules/run/theme.ts` | A theme for the windows | to send |
| 181 | Three entities stepped as one coach | `modules/coach/server.ts` | An entity longer than one tile | reported to the engine |
| 182 | Barks in a layer of their own, clear of windows | `modules/calls/client.ts` | A panel over the view, and where the windows are | reported to the engine |

### Problems and gaps without a stand-in

| Issue | What | State |
|-------|------|-------|
| 91 | A far-off sound at full volume | fixed in v1.5.0 |
| 102 | Refused invitations without chat | fixed in v1.5.0 |
| 116 | The login page's title | fixed in v1.5.0 |
| 117 | Levels and health in the crew list | fixed in v1.5.0, but the party window still says "Loot: shared" |
| 118 | The party window keeps the keys | fixed in v1.5.0 |
| 151 | A phone shows the page shrunk | fixed in v1.5.0 |
| 152 | Small names and floating lines | reported to the engine; still missing in v1.5.0 |
| 188 | The game is lost when only Caddy restarts | reported to the engine; the deploy files of 1.6.0 are the same |
| 190 | A held key walks slower far from the server | reported to the engine; the same in the source of 1.6.0 |

"Fixed in v1.5.0" was tried with this game on 2026-12-30, all but issue 91 in a real browser and that
one read in the source. The game still runs v1.4.0, so it has every one
of these problems today, and the issues stay open until it is upgraded.

### Not stand-ins

These entries below ask the engine for something, but nothing in the game waits to be removed:
the `run` module, the route strip, the shooed sheep that jump, and
playtests with a delay in a real browser. They are how the game works. The requests
for a match module, an overview of the map and a delay for bots are reported to the engine.

## Engine gaps

None is a patch to the engine. "Stand-ins in the code" above lists what is to be
removed one day.
Engine bugs and missing features go to the engine project as a
message, with the plugin's engine-bug-report skill, never as an issue or
comment on its repository. All of these are still missing on v1.4.0, except the guide in
"Tile changes, entity moves and queued steps were undocumented".

### No vehicles or multi-tile entities

- **Needed for:** the coach, M1.
- **Stand-in in the game:** a chain of three one-tile entities moved by
  the `coach` module (`modules/coach/server.ts`, marked `ENGINE-GAP`; issue 181).
  This is a stand-in for a missing feature, not a workaround for a bug. It works
  well, so there is no hurry.
- **Engine's answer:** reported to the engine. Missing on v1.4.0 and v1.5.0, read in the source.
- **Message draft:** "core: an entity that occupies more than one
  tile". A game wants a coach, cart or boat that is two or three tiles
  long, blocks all of them and moves as one. Today a module chains
  one-tile entities and keeps them in step itself. A footprint on the
  movement component, honoured by walkability and the pathfinder, would
  replace that.

### Tile changes, entity moves and queued steps were undocumented

- **Needed for:** gates and every road feature, bowl-over, M1.
- **Stand-in in the game:** use the public calls and test them in M1.
- **Tried here:** all three work (issues 3 and 4), with one limit: see
  "Holding a player in place shakes" below.
- **Engine's answer:** documented in v1.4.0, in the module guide's chapter
  "Changing the world from a module".
- **Message draft:** none for these calls; the next entry has one.

### Holding a player in place shakes

- **Needed for:** bowled over (R6) and tripped by the dog (R16), M3.
- **Stand-in in the game:** the player is slowed to a crawl while a guard
  refuses their steps, as "Found: moving a player" describes:
  `HELD_SPEED_MS` in `modules/coach/knock_down.ts`, marked `ENGINE-GAP`.
  Remove it when the engine can hold a player (issue 122).
- **Engine's answer:** reported to the engine, which knew of it before.
- **Message draft:** "core: hold a player in place". A module can refuse a
  player's steps with a guard, but the browser cannot know that, so with a
  key held down it keeps predicting a step and taking it back. A flag on
  the movement component that both the server and the browser's prediction
  honour (rooted, stunned, asleep) would serve any game with such effects.

### No run, round or match module

- **Needed for:** starting a run for a party, a clock, a crew list that
  survives a logout, a result, a best-scores board, M2.
- **In the game:** the game-local `run` module. It is the game's own and stays,
  though a shared module could take over parts of it.
- **Engine's answer:** reported to the engine. No such module on v1.4.0 or v1.5.0.
- **Message draft:** "A match module: a run for a party or a set of
  players, with a start, a clock, a result and a saved best-scores
  list". Several Flagstone games (races, heats, co-op runs) each write
  this. A shared module would give a run its own member list, events for
  start and end, a result panel and a store of best results.

### A party is lost on logout

- **Needed for:** a player whose browser drops for a moment mid-run, M2.
- **Stand-in in the game:** the run keeps its own crew list, and the
  engine already returns a player to a copy that is still running. When a
  crew member logs back in there, the `run` module puts them in the party
  again, with the party module's own `invite` and `answer`
  (`modules/run/crew.ts`, marked `ENGINE-GAP`; issue 158).
- **Tried here** (2026-12-27): done as the character enters the world
  (`onPlayerEnter`), the browser is not on the map yet and opens no
  window for the invitation. Done as they arrive, it would show one for a
  minute whose buttons do nothing. The party has whoever led it meanwhile as its leader.
- **Engine's answer:** reported to the engine. On v1.4.0 and v1.5.0 the module removes a member
  as they log out, and none of its settings changes that.
- **Message draft:** "parties: keep a member's place for a short
  time after a disconnect". A setting for how long a logged-out member
  stays in the party would let co-op games survive a dropped connection
  without each keeping a list of its own.

### No zoomed-out view or minimap

- **Needed for:** seeing 2,400 tiles of road and where the crew is, M3.
- **In the game:** the route strip drawn by `calls` (`modules/calls/README.md`, "The route strip").
  It is the game's own and stays: a map drawn small would not show 2,400 tiles as well.
- **Engine's answer:** reported to the engine. Missing on v1.4.0 and v1.5.0.
- **Message draft:** "client: a minimap or overview widget a module
  can feed". A HUD widget that draws a map's tiles small, with markers a
  module supplies, would serve any game with a long route.

### No panel along an edge of the view

- **Needed for:** the route strip, across the whole top of the screen, M3.
- **Stand-in in the game:** `StripPanel` in `modules/calls/strip_view.ts`,
  marked `ENGINE-GAP`, puts the strip in the panel layer itself and moves the
  two docks at the top down clear of it, with a style rule on the engine's own
  class names (`tw-panels`, `tw-dock-top-left`). Remove it when a module can ask
  for a panel along an edge (issue 124).
- **What it costs:** a release that renames those classes would leave the strip
  lying over the party's names.
- **Engine's answer:** missing on v1.3.0, confirmed 2026-12-25 in the source:
  a panel's position is one of four corners or the middle, and a dock is
  at most 45% of the view wide.
  Reported to the engine.
- **Message draft:** "client: a HUD panel along the top or bottom edge". A
  position `top` or `bottom`, the full width of the view, that pushes the corner
  docks aside, would serve boss bars, tickers and compass strips.

### No sound loop that follows an entity

- **Needed for:** the coach's hooves and wheels, M2.
- **Stand-in in the game:** a two-second positional sound replayed at the
  leaders' tile: `CoachHooves` in `modules/coach/shared.ts`, marked
  `ENGINE-GAP`. Remove it when a positional loop can follow an entity (issue
  98).
- **What it costs:** the sound stays where it began, so by its end the coach is
  up to 7 tiles on. A sound cannot be cut short either, so the hooves
  begin only if no horn call is due within their two seconds: they are silent
  for a second before each plain call as well as during it. The one call they
  can run under is an alarm nobody could foresee, for a block that appears close
  ahead while they play.
- **Engine's answer:** missing on v1.3.0, confirmed 2026-12-25 in the source:
  the browser's `loop(name, id)` takes no place, and the server has no loop
  call.
  Reported to the engine.
- **Message draft:** "audio: a positional loop attached to an
  entity". The browser API has named loops, but they are not positional
  and the server cannot start one on an entity. A loop that follows an
  entity, with a range, would cover vehicles, rivers and machines.

### A sound carries at most 100 tiles

- **Needed for:** the horn, heard up to 160 tiles away and quieter in step
  with the distance (R24), M1.
- **Stand-in in the game:** `hornPoint` in `modules/coach/horn.ts`, marked
  `ENGINE-GAP`. For each listener within 160 tiles the server plays the call
  at a point on the line to the coach, but nearer, chosen so that the
  engine's own curve gives a loudness of 1 - distance / 160. Remove it when a
  sound can carry 160 tiles and fade evenly (issue 90).
- **Tried here** (issue 12, 2026-12-25): it works. In a real browser, with a
  player beside Hartle Bar, the calls came at 0.25 of full volume from 119
  tiles and rose evenly to 0.96 as the coach passed. Just scaling the distance
  by 100/160 also works, but keeps the square: 0.004 of full volume at 150
  tiles, which nobody would hear, against 0.06 now.
- **What it costs:** the engine works out the pan from the same point, so
  the coach's side is less marked when it is near: a coach 20 tiles to the
  left is panned 13 percent left, not 25. The M5 playtest should listen for
  this.
- **Measured for M5** (issue 58): the far horn does not need the fallback of
  three recordings. It is 12 decibels down at 120 tiles, where the four rhythms
  still read (`tests/horn_calls.test.ts`), and changes by 3.5 between 120 tiles
  and 100. It is the near horn that says little: 0.3 decibels between 25 tiles
  and 20, which nobody can hear. There the hooves do the work, from 24 tiles in,
  and at a village the village call. The blindfold playtest still needs a person.
- **Engine's answer:** missing on v1.3.0, confirmed 2026-12-25: `validate`
  refuses a range over 100, and there is no setting for the fading.
  Reported to the engine.
- **Message draft:** "audio: a sound that carries further than 100 tiles,
  with a choice of falloff".

### No module call to walk an NPC past its leash

- **Needed for:** shooed sheep running off, a keeper walking to his gate,
  M3.
- **In the game:** the sheep is moved to its new tile; the
  keeper stays in his window and the gate opens after a wait. Neither is a
  stand-in any more, for the reason below.
- **Engine's answer:** within its leash an NPC can be sent to a tile, with a
  queued `core:moveTo` (module guide, v1.4.0). Tried here on 2026-12-27 on
  v1.4.0: a sheep sent 5 tiles walked there, and wandered on from there after a
  few seconds; one sent 14 tiles turned back once past its leash of 10. So a large
  leash can stand in. The sheep still jump, because a shooed one must be off
  the coach's path at once, and M5 left the keeper in his window.
- **Message draft:** none new; the engine has the request.

### Module panels are hard to theme; default panels cannot be switched off

- **Needed for:** the route strip and result panel matching the game's
  look; hiding the equipment window, which this game never uses, M5.
- **Stand-in in the game:** `modules/run/theme.ts`, marked `ENGINE-GAP`,
  dresses every window with a style sheet on the engine's own class names
  (`tw-window`, `tw-window-title`, `tw-window-body`) and `data-panel`. Remove it
  when a game can give its windows a theme (issue 171).
- **What could not be themed:** the login page; what is inside the engine's own
  windows (party, invitations, bag, equipment), which set their colours on each
  element, so those only get a plain board round them; and the line of help
  along the bottom of the view.
- **What it costs:** a release that renames those classes would show our
  windows in the engine's grey again. Nothing would stop working.
- **Engine's answer:** the engine knows that what is inside its own windows is hard to
  theme. The request for the frame round every window is written and is to send.
  Missing on v1.4.0 and v1.5.0.

### No panel over the view, and no word of where the windows are

- **Needed for:** barks, which are drawn over their speakers anywhere in the view,
  in front of a window but not across one that somebody is reading, M2.
- **Stand-in in the game:** `modules/calls/client.ts`, marked `ENGINE-GAP`, hangs
  a layer of its own in the engine's `tw-panels` element and finds the open
  windows by the class name `tw-window`. Remove it when a module can ask for
  both (issue 182).
- **What it costs:** no document promises those names. A release that renames
  them would leave barks lying over open windows, or cut off in a corner. Check
  the stand-in at each engine update.
- **Engine's answer:** reported to the engine. On v1.4.0 and v1.5.0 a module knows only whether its
  own panel is open, and a panel is docked in a corner or in the middle.
- **Message draft:** "client: a HUD layer over the whole view, and the boxes of
  the open windows". Speech, damage numbers and markers over entities all need
  both.

### The bag window always shows a currency

- **Needed for:** a bag window with no money in it, since the game has no
  currency, M1.
- **Stand-in in the game:** the currency has an empty name in
  `flagstone.config.ts`, so the window shows a bare "0" and not "0 gold".
  Remove it when the engine can switch the currency off (issue 73).
- **Engine's answer:** missing on v1.3.0, confirmed 2026-12-25: `validate`
  refuses `currency: false`, and no other setting hides the amount.
  Reported to the engine, and accepted, but not in v1.5.0.
- **Message draft:** "inventory: a way to have no currency". A setting
  such as `currency: false` that hides the counter in the bag window would
  serve any game without money.

### An entity carries only one light

- **Needed for:** the coach's two lamps, two lights on the body, M1.
- **Stand-in in the game:** one light of radius 6 on the body for both
  lamps, `COACH_LAMP` in `modules/coach/shared.ts`, marked `ENGINE-GAP`.
  Remove it when the engine can give an entity two lights (issue 86).
- **Engine's answer:** missing on v1.3.0, confirmed 2026-12-25 with a
  probe test: `setLight` refuses a list, and a second light replaces the
  first.
  Reported to the engine.
- **Message draft:** "lighting: let an entity carry more than one light".
  `setLight` could take a list, each light with an offset from the entity,
  for a coach with two lamps or a cart with one at each end.

### Scenario bots have no network delay

- **Needed for:** tuning "beside the coach" and the hold times, M6.
- **In the game:** captures and playtests with real browsers, on a dev
  server that adds the delay. There are two ways (module guide, v1.4.0; the
  time is the whole round trip): `npx flagstone dev --lag-ms 200` for everyone, and
  `?lag=200` in the page's address for one browser, at most 2,000.
- **Engine's answer:** reported to the engine. Nothing for the bots of a scenario test on v1.4.0 or v1.5.0.
- **Message draft:** "test: simulated latency for scenario bots". An
  option that delays each bot's intents and updates by a set time would
  let timing rules be tested without a browser.

### The login page does not name the game

- **Needed for:** a new player seeing "Night Mail" first, not "Flagstone", M6.
- **Stand-in in the game:** none (issue 116).
- **Engine's answer:** missing on v1.3.0, checked in the docs and the source on
  2026-12-25: the config's `name` is called "Shown title of the game", but
  the browser tab's title is fixed and the login page repeats it. No other
  setting changes either.
  Reported to the engine; fixed in v1.5.0.

### A phone shows the page shrunk

- **Needed for:** reading the game on a phone. The design leaves touch out, so nothing waits on it.
- **Stand-in in the game:** none (issue 151). The panels fit a narrow window, which helps once the page is
  laid out at the phone's own width.
- **Engine's answer:** missing on v1.3.0, seen on 2026-12-25 in Chromium emulating a phone 390 px wide:
  the client's page has no viewport setting, so it is laid out 980 px wide.
  Never asked, because it was already fixed for v1.5.0.

### Names and floating lines are small, and dark at night

- **Needed for:** short lines such as "You've only two arms.", on a road that is always dark.
- **Stand-in in the game:** none (issue 152).
- **Engine's answer:** missing on v1.3.0, read in the source on 2026-12-25: names are 10 px and
  floating text is 11 px at every zoom, both lie under the light, and there is no setting.
  Reported to the engine.

## Known engine problems

The game started on engine 1.3.0. Read this list before an engine
upgrade, and check each entry against the new version. A bug is written
down here and not worked around; only a missing feature gets a stand-in. An
entry gives the problem, the stand-in and where it is in the code, when to remove it, and
its issue here (label `engine`).

- **A sound at an entity the browser cannot see plays at full volume** (v1.3.0,
  found 2026-12-25). Whatever the sound's range, a player further from the
  entity than the view radius hears it as if it were beside them. It happens with
  `audio.play(id, entity)` and with a sound cued with `"at": "entity"`. The
  game has no stand-in and needs none: all its sounds play at tiles, the
  hooves too. Keep it so until the fix. Issue 91.
- **The party window keeps the keys after an invitation** (v1.3.0, found
  2026-12-25). Once a name is sent with Enter, WASD types into the name box and
  Escape does not leave it; a click on the map does. The docs name no setting
  for it. No workaround. Issue 118.
- **The party window does not say why an invitation was refused** (v1.3.0, found
  2026-12-25). It prints the reason only in the chat window, so with chat off a
  misspelt name does nothing visible. Pressing Join on an invitation that has
  run out does nothing either, and the window still says "Chat: /p text". The
  game showed its own notice until 2026-12-27. It hid the bug, so it is gone, and
  "How the mail runs" says how to spell a name and who can be invited. No
  workaround. Issue 102.
- **The crew list shows "Lv 1" and an empty health bar** (v1.3.0, found
  2026-12-25). The `parties` module draws both for each member even when `stats`
  is off, and none of its five settings hides them. No workaround. Issue 117.
- **Pages do not come back by themselves after a restart** (v1.4.0, found
  2026-12-31). After a planned stop the page says "You were disconnected: shutdown."
  and stays there, also once the server is back; the player must load the page again and
  press Play. After a crash it connects again, and stops at the character page. Nothing is lost. v1.5.0 fixes both: two browsers were back in the yard in about 2 seconds
  (tried 2026-12-31 with `tests/restart/run.ts`). No workaround. Issue 185.
- **The game cannot be reached after Caddy restarts alone** (v1.4.0, found 2026-12-31).
  In the engine's Docker files the game shares Caddy's network. If only Caddy crashes or is restarted, the game
  is left in the old network: every page answers 502, while Docker shows both as up and the game as healthy.
  Restarting both brings it back. The files are the same in 1.6.0. No workaround in
  `deploy/compose.yaml`; `docs/launch.md` says what to do. Issue 188.
- **A held key walks slower far from the server** (v1.4.0, found 2026-12-31). The browser
  sends the next step only once the server has answered the last. On the road, where a tile takes 150 ms, a round
  trip of 100 ms is not felt, 150 makes it 200 ms a tile, and 200 makes it 251, slower than the coach on
  Election Night. A click walks at full speed. No workaround: `docs/launch.md` asks for a server near the players. Issue 190.

v1.4.0 fixes none of the first four (checked 2026-12-27), and v1.5.0 fixes all four (tried 2026-12-30). The limits the plan must work round are under
"Engine changes since the packet" and "Engine gaps".
