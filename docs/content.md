# Night Mail: content list

Every piece of content the game ships, with its id. Ids are
`night-mail:<name>`. Positions on the road are given as road tiles, 0 to
2,400 (see `design.md`, "Rules"). "M" is the milestone that adds the row.

## Maps

| Id | Name | Size (tiles) | Floors | Contents | Milestone |
|----|------|--------------|--------|----------|-----------|
| `night-mail:post_road` | The Saltwick Road | 640 x 192 | 1 | The road (3 tiles wide: the coach's path in the middle and a road tile each side), 2,400 path tiles long, winding from the west edge to the east. Six villages with offices, five toll bars, two forks, three bridges, three sheep crossings, eight branch sites, fields, plough, a hill, a river, a mere. Fixed dark ambient. Built by the scaffold's map-building script from a table of road segments. M1 built road tiles 0 to 1,200; M2 the rest | M1, M2 |
| `night-mail:yard` | The Stopped Clock, Hartle Cross | 48 x 40 | 1 | Inn front, stable arch, brazier and pickets, night board, best-crews board, notice wall, yard gate (portal to the road). Fixed dusk ambient, lit windows. Music | M2 |

### Places on the road

| Road tile | Place | What is there |
|-----------|-------|---------------|
| 0 | Hartle Cross yard gate | Start. Crew arrival point on the verge |
| 150 | Hartle Bar | Toll gate `night-mail:gate_hartle_bar`, lodge and bell |
| 300 to 360 | Mossford | Limits signs. Office 14 tiles north by a street. Roadside mail post at 332 |
| 440 | Mossford Common | Sheep crossing `night-mail:crossing_common` |
| 480 | | Branch site 1 |
| 560 | Mossford Water | Bridge `night-mail:bridge_mossford`, 6 tiles long, two lamps. A ford 12 tiles wide against its north side |
| 620 | | Branch site 2 |
| 650 | Nettle Bar | Toll gate `night-mail:gate_nettle_bar` |
| 700 to 760 | Nettlecombe | Office 22 tiles south across plough (slow), or 34 tiles by the lane, which leaves the road at 742. Mail post at 732 |
| 860 | Hobb's Fork | Fork `night-mail:fork_hobbs`, swing bar, the scratched milestone. High Road and Low Road, each 180 road tiles, rejoin at 1,040 |
| 860 to 1,040 (Low Road) | | Bridge `night-mail:bridge_low_road` at Low Road tile 960; washout site at Low Road tile 1,000 |
| 860 to 1,040 (High Road) | | Washout site at High Road tile 1,000 |
| 1,070 | | Branch site 3 |
| 1,100 to 1,160 | Hobb's End | Office 10 tiles north, down a lane past Biscuit's kennel. Mail post at 1,132 |
| 1,200 | Half-Way Bar | Toll gate `night-mail:gate_half_way_bar` |
| 1,260 | | Branch site 4 |
| 1,350 | Lamb Lane | Sheep crossing `night-mail:crossing_lamb_lane` |
| 1,400 | | Branch site 5 |
| 1,440 to 1,600 | Crowle loop | The road loops round the hill (160 road tiles). A footpath over the hill, past the office, is 70 tiles of normal ground |
| 1,500 to 1,560 | Crowle | Office 26 tiles up the hill path. Mail post at 1,532 |
| 1,650 | | Branch site 6 |
| 1,700 | Crowle Bar | Toll gate `night-mail:gate_crowle_bar` |
| 1,760 | Crowle Down | Sheep crossing `night-mail:crossing_down` |
| 1,800 to 1,860 | Thrush Hill | Office 18 tiles south, across a green. Mail post at 1,832 |
| 1,900 | | Branch site 7 |
| 1,950 | Gallows Corner | Fork `night-mail:fork_gallows`, swing bar. Old Road and New Cut, each 150 road tiles, rejoin at 2,100. A washout site at tile 2,050 of each |
| 2,150 | Dun Bridge | Bridge `night-mail:bridge_dun`, two lamps |
| 2,200 to 2,260 | Dunmere | Office 30 tiles north along a plank causeway (normal ground) with marsh either side (slow). Crumb's kennel at the causeway head, where the planks leave the shore, 19 tiles from the road. Mail post at 2,232 |
| 2,290 | | Branch site 8 |
| 2,320 | Quay Bar | Toll gate `night-mail:gate_quay_bar` |
| 2,400 | Saltwick Quay | Finish. The packet boat's lamp |

A fork is `fork_<name>` (type `fork`), placed at the post of its swing bar, in the corner between the
two ways (`barPost()` in `map-scripts/post_road.ts`). The bar lies across a way two tiles beyond the fork, and a washout
covers three road tiles from its site on.

A bridge is `bridge_<name>` (type `bridge`), placed on the first of its tiles that the coach comes to. On a night with
lamps one stands in the verge north of the road just before the bridge and one south of the road just after
(`bridgeLamps()` in the same file), so there is light at both ends of the deck.

A sheep crossing is `crossing_<name>` (type `sheep_crossing`), placed in the
field at the middle of its sheep's homes, 4 tiles off the road: north of it at Mossford Common and
Lamb Lane, west of it at Crowle Down. `CROSSINGS` in `map-scripts/post_road.ts` has them,
and the ground the sheep wander is kept clear grass.

Where these are on the map comes from the segment table in
`map-scripts/post_road.ts`. Scripts find road tile *n* as `road.path[n]`,
an `[x, y]`, in the map's properties. An office is a room 7 by 5: the door
is its doorstep, the counter is used from the tile just inside the door,
and the postmaster stands behind it. `office()` in the same file gives the
three positions. The placed entities are `counter_<village>` (type
`office_counter`), `doorstep_<village>` (a trigger; its script reads the
village from the id) and `postmaster_<village>` (a spawner). 
`road.path` takes the High Road and the Old Road, which is the way the coach
goes unless the night card or the swing bar sends it the other way. `BRANCHES` in the same file has the Low
Road and the New Cut, each with the road tile it leaves from. The map's properties have
them as `forks`, beside its `bridges`. They are drawn on
the map and runners can use them. The three bridges are `BRIDGES`, and the
footpath over Crowle hill is `HILL_PATH`: it goes by the office door, which is
26 tiles from road tile 1,530 and from road tile 1,440.

A village's limits are marked by `sign_<village>_near` and `sign_<village>_far`
(type `village_sign`, with the village and the road tile). `signs()` gives
their positions, 3 tiles from the coach's path on the office's side.

A toll bar is a lodge of 3 by 3 on the east side of the road. The bell hangs
on its front wall and is rung from the verge; the keeper stands behind the
window beside it. `tollBar()` gives the positions. In the map the gate is
`gate_<bar>` (type `toll_gate`, placed at the bell) and the keeper's spawner
is `keeper_<bar>`. A closed gate blocks the three road tiles and leaves the
verges open, so runners can go round it and the coach cannot.

Branch site *n* is `branch_site_<n>` (type `branch_site`), placed on its road
tile from `BRANCH_SITES` in the same file. A branch blocks the same three tiles
as a gate would. All eight sites are placed, and the night card's `branchSites`
say which have a branch, in order: on night 1, sites 1 and 3 for a crew of two, then
7, 5 and 8 as the crew grows, and on night 2, sites 2 and 7, then 3, 8 and 6, on night 3, sites 4 and 8, then 1, 5 and 7, on night 4, sites 2 and 6, then 8, 3 and 5, and on night 5, sites 3 and 5, then 8, 2 and 6. Two players can reach every
one of them from both ends.

The villagers' spawners are `villager_<village>_<n>`, from `VILLAGER_HOMES` in
the same file: 4 each in Mossford and Crowle, 2 in Dunmere, 3 in the others. Their
homes also keep them off the lanes, the streets and the office doors, which
one of them could block.

### Places in the yard

The yard comes from `map-scripts/yard.ts`. A new character stands at
(28, 16). The inn is along the north side, and what hangs on its front is
used from the row below, y 11. `YARD_PLACES` in the same file gives the
positions, and `YARD_PEOPLE` those of the people:

| Place | Tiles | Until its issue it is |
|-------|-------|-----------------------|
| Inn door | (20, 10) | scenery; Mrs Stott stands beside it, at (21, 11) |
| Night board | (24, 10) and (25, 10) | working: the action key opens it. The placed `night_board` stands on the left tile |
| Best-crews board | (28, 10) and (29, 10) | working: the action key opens it. The placed `crews_board` stands on the left tile |
| Notice wall | (13, 10) to (15, 10) | working: the action key opens it. The placed `notice_wall` stands on the left tile |
| Brazier | (18, 21), with open ground round it for the pickets | lit. Ned Farthing and four pickets stand round it |
| Yard gate | (42, 18) to (42, 20), portals `yard_gate_1` to `yard_gate_3` | working: each leads to the verge beside road tile 0 |

## NPCs and monsters

Nothing fights and the stats module is off, so the stats sketch is "none"
for every row. All are marked not attackable.

| Id | Name | Faction | Behaviour | Stats sketch | Loot | Where | Milestone |
|----|------|---------|-----------|--------------|------|-------|-----------|
| `night-mail:toll_keeper` | Mr Slow | trust | Stands still in the lodge window | none | none | Each of the five lodges | M1 |
| `night-mail:postmaster_mossford` | Miss Agnew | mail | Stands at the counter | none | none | Mossford office | M1 |
| `night-mail:postmaster_nettlecombe` | Old Josiah Crabb | mail | Stands (asleep pose) | none | none | Nettlecombe office | M1 |
| `night-mail:postmaster_hobbs_end` | The Widow Yeo | mail | Stands | none | none | Hobb's End office | M1 |
| `night-mail:postmaster_crowle` | Mr Wren | mail | Stands | none | none | Crowle office | M2 |
| `night-mail:postmaster_thrush_hill` | Dot and Dash Pargeter | mail | Stands (two figures in one sprite) | none | none | Thrush Hill office | M2 |
| `night-mail:postmaster_dunmere` | Captain Loveday | mail | Stands | none | none | Dunmere office | M2 |
| `night-mail:villager` | Villager | villagers | Two looks, every other one. Wanders 3 tiles from home, 600 ms a tile; their homes are 4 tiles or more from the nearest road tile, so they come to the verge and never onto the road | none | none | 2 to 4 in each village | M2 |
| `night-mail:sheep` | Sheep | livestock | Wanders 6 tiles from a home 4 tiles off the road, 500 ms a tile, so it strays onto the road | none | none | The three crossings, 2 to 5 each by crew size | M3 |
| `night-mail:landlady` | Mrs Stott | mail | Stands at the inn door | none | none | Yard | M2 |
| `night-mail:picket_leader` | Ned Farthing | pickets | Stands by the brazier | none | none | Yard | M2 |
| `night-mail:picket` | Picket | pickets | Wanders 1 tile | none | none | Yard, 4 of them | M2 |

### Module-moved entities

These are not NPCs. The game's modules spawn and move them.

| Id | Name | Moved by | Behaviour | Milestone |
|----|------|----------|-----------|-----------|
| `night-mail:coach_leaders` | The leaders | `coach` | Front of the chain; follows the path at the night's pace | M1 |
| `night-mail:coach_wheelers` | The wheelers | `coach` | Follows the leaders one tile behind | M1 |
| `night-mail:coach_body` | The coach | `coach` | Follows the wheelers; carries the lamps, the horn and the guard | M1 |
| `night-mail:guard` | Mr Pellow | `coach` | Not a separate entity on the grid: drawn on the body's sprite. His id is used for barks: `content/npcs/guard.json` gives his name and is never spawned | M1 |
| `night-mail:dog` | Biscuit | `roadworks` | Chases bag carriers near Hobb's End's lane (rule R16) | M3 |
| `night-mail:dog_crumb` | Crumb | `roadworks` | The same at Dunmere's causeway, on night 5 and Dealer's Choice | M4 |

## Items

No item has a value: there is no currency. All bags do not stack.

| Id | Name | Kind | Slot / use | Effect or stats | Source | Value | Milestone |
|----|------|------|------------|-----------------|--------|-------|-----------|
| `night-mail:bag_up` | Up bag | mailbag | Use beside the coach to throw aboard | Scores 10 aboard | Any office counter or roadside mail post | none | M1 |
| `night-mail:bag_mossford` | Mossford bag | mailbag | Carry to Mossford's doorstep | Scores 10 delivered | Caught from the coach in Mossford's limits | none | M1 |
| `night-mail:bag_nettlecombe` | Nettlecombe bag | mailbag | Carry to Nettlecombe's doorstep | Scores 10 | Caught in Nettlecombe's limits | none | M1 |
| `night-mail:bag_hobbs_end` | Hobb's End bag | mailbag | Carry to Hobb's End's doorstep | Scores 10 | Caught in Hobb's End's limits | none | M1 |
| `night-mail:bag_crowle` | Crowle bag | mailbag | Carry to Crowle's doorstep | Scores 10 | Caught in Crowle's limits | none | M2 |
| `night-mail:bag_thrush_hill` | Thrush Hill bag | mailbag | Carry to Thrush Hill's doorstep | Scores 10 | Caught in Thrush Hill's limits | none | M2 |
| `night-mail:bag_dunmere` | Dunmere bag | mailbag | Carry to Dunmere's doorstep | Scores 10 | Caught in Dunmere's limits | none | M2 |

## Loot tables

None. Nothing drops loot.

## Skills and status effects

None. The skills and stats modules are off. "Cannot move for 2 seconds"
(bowled over, tripped by the dog) is a guard in the game's own modules
that refuses the player's move steps for that time, with a dizzy-stars
draw over the head.

## Quests

None, by design. See `story.md`, "Quests". The night cards below do that
job.

## Dialogues

None. The dialogue module is off. Speech is barks: see "Bark sets" below.

## Shops

None.

## Other content types

### Night cards (`run` module)

These are `content/night_cards/`; the fields are in `modules/run/README.md`.
`validate` refuses a feature that is not built yet, so each night's card comes
with the milestone in its row.

| Id | Name | Pace | Features switched on | Forks | Lamps burn | Lantern radius | Milestone |
|----|------|------|----------------------|-------|------------|----------------|-----------|
| `night-mail:practice` | Practice Run | 360 ms | toll gates, bags; two-player load | both fixed open on the High Road and Old Road | not used | 4 | M2 |
| `night-mail:night_1` | A Fine Night | 300 ms | toll gates, branches, bags | both fixed | not used | 4 | M1 (three villages), M2 (full) |
| `night-mail:night_2` | Lambing Night | 300 ms | adds sheep; Biscuit comes by crew size | both fixed | not used | 4 | M3 |
| `night-mail:night_3` | The Fork | 280 ms | adds the swing bar at Hobb's Fork | Hobb's Fork: washout on the Low Road. Gallows Corner fixed | not used | 4 | M4 |
| `night-mail:night_4` | No Moon | 280 ms | adds bridge lamps | Hobb's Fork: washout on the High Road (so the coach must cross the Low Road bridge). Gallows Corner fixed | 60 s | 3 | M4 |
| `night-mail:night_5` | Election Night | 240 ms | two up bags at every office; Crumb | Hobb's Fork: washout on the High Road. Gallows Corner: washout on the Old Road | 40 s | 3 | M4 |
| `night-mail:night_wild` | Dealer's Choice | 240 ms | everything; branch sites, three double-bag offices (for any crew) and both washouts rolled per run | both rolled | 40 s | 3 | M4 |

### Road features (kinds of placed entity, `roadworks` and `coach` modules)

| Id | Kind | Count on the road | Rule | Milestone |
|----|------|-------------------|------|-----------|
| `night-mail:gate_hartle_bar`, `night-mail:gate_nettle_bar`, `night-mail:gate_half_way_bar`, `night-mail:gate_crowle_bar`, `night-mail:gate_quay_bar` | toll gate with lodge bell | 5 | R13 | M1 (first three), M2 |
| `night-mail:branch_site` | place where a branch can lie | 8 | R14 | M1 (sites 1 to 4), M3 (party hold, all sites) |
| `night-mail:crossing_common`, `night-mail:crossing_lamb_lane`, `night-mail:crossing_down` | sheep crossing: a sheep spawn area beside the road | 3 | R15 | M3 |
| `night-mail:kennel` | a dog's home point | 2 | R16 | M3, M4 |
| `night-mail:fork_hobbs`, `night-mail:fork_gallows` | fork with a swing bar and two washout sites | 2 | R17 | M4 |
| `night-mail:bridge_mossford`, `night-mail:bridge_low_road`, `night-mail:bridge_dun` | bridge with two lamps | 3 | R18 | M4 |
| `night-mail:office_counter` | counter that gives up bags | 6 | R8 | M1 |
| `night-mail:office_doorstep` | trigger that takes a village's down bag | 6 | R12 | M1 |
| `night-mail:mail_post` | roadside post that gives the up bag and takes the down bag, when the crew-size table says so | 6 (used: 0 to 3) | R21 | M3 |
| `night-mail:village_sign` | start and end of a village's limits | 12 | R10, R11 | M1 |
| `night-mail:night_board` | opens the night panel | 1, yard | R3 | M2 |
| `night-mail:crews_board` | opens the best-crews panel | 1, yard | R26 | M4 |
| `night-mail:notice_wall` | opens the notices a character has earned | 1, yard | story | M4 |

### Notices (`run` module, text pages)

These are `content/notices/`.

| Id | Title | Earned by finishing | Milestone |
|----|-------|---------------------|-----------|
| `night-mail:notice_1` | From the Surveyor of Mails, declining a shilling | night 1 | M4 |
| `night-mail:notice_2` | The Outriders' Strike Book: duties of a lambing night | night 2 | M4 |
| `night-mail:notice_3` | Turnpike Trust: washout at Hobb's Fork | night 3 | M4 |
| `night-mail:notice_4` | Guard's log, eleven years since | night 4 | M4 |
| `night-mail:notice_5` | Dead Letter Office: mails carried late | night 5 | M4 |
| `night-mail:notice_6` | Settled at ninepence | Dealer's Choice | M4 |

### Bark sets (`calls` module)

| Id | Speaker | Occasions | Lines to write | Milestone |
|----|---------|-----------|----------------|-----------|
| `night-mail:barks_guard` | Mr Pellow | village call (6 names), clean swap, fling, alarm (gate, branch, sheep, swing bar, washout, dark bridge), quay, night 5 quay | 34 | M2 |
| `night-mail:barks_landlady` | Mrs Stott | hiring, each lamp, stopped run, each night opened | 21 | M2 |
| `night-mail:barks_pickets` | Farthing and pickets | Farthing: one tip per problem, opened night by night. Pickets: jeers | 32 | M3 |
| `night-mail:barks_toll_keeper` | The Slows | bell, opening, second ring, closing | 10 | M2 |
| `night-mail:barks_postmasters` | The six postmasters | take a bag, delivery, wrong bag, no bags left, each in voice; the Widow Yeo has lines of her own for nights with the dog, and for a delivery once night 5 is finished | 56 | M2 |
| `night-mail:barks_villagers` | Villagers | coach passing, player about to be bowled over | 10 | M3 |

The sets are `content/bark_sets/`. `modules/calls/README.md` says what sets each
occasion off, and which wait for a later issue.

### Calls (`calls` module)

The files are `content/calls/`.

| Id | Key | Text | Attaches to |
|----|-----|------|-------------|
| `night-mail:call_mine` | 1 | "Mine!" | nearest feature or village within 20 tiles |
| `night-mail:call_help` | 2 | "Help here!" | the caller's place on the strip |
| `night-mail:call_clear` | 3 | "Clear!" | nearest feature |
| `night-mail:call_bag` | 4 | "Bag's coming!" | the caller |
| `night-mail:call_coach` | 5 | "Coach!" | the caller |

### Lights (lighting module)

| Id | On | Radius, colour | Milestone |
|----|----|----------------|-----------|
| `night-mail:light_coach_lamp` | the coach body, two lamps | 6, warm yellow, slight flicker, brighter than a lantern | M1 |
| `night-mail:light_lantern` | every player on the road | 4 (3 on late nights), pale yellow | M1 |
| `night-mail:light_window` | lit window tiles in villages and the yard | 2, orange | M2 |
| `night-mail:light_lodge` | each toll lodge, lit while the keeper is awake | 3, orange | M2 |
| `night-mail:light_office` | each post office door | 4, pale blue, the only blue light, so offices read from a distance | M2 |
| `night-mail:light_mail_post` | a roadside mail post in use; the office door's light is out then | 3, pale blue | M3 |
| `night-mail:light_bridge_lamp` | a lit bridge lamp | 4, white, flicker rising in its last 10 seconds | M4 |
| `night-mail:light_quay` | the packet boat | 7, green | M2 |
| `night-mail:light_brazier` | the pickets' brazier in the yard | 5, orange, strong flicker | M2 |

Where each is set: windows and the brazier are the `light` property of their
tiles (`cottageWindow`, `innWindow`, `innGroundWindow` and `brazier` of `art-scripts/village.mjs`), so a window painted anywhere is lit. The
offices and the quay are placed `light` entities, from `OFFICE_LIGHT` and
`QUAY_LIGHT` in `map-scripts/post_road.ts`. The quay's hangs over the water
where the packet boat will lie. `COACH_LAMP`, `LANTERN`, `POST_LANTERN`, `LODGE_LIGHT` and `BRIDGE_LAMP` are in
the `coach`, `run` and `roadworks` modules.

The colour of the night is `NIGHT` in `map-scripts/post_road.ts`, and of the
yard's dusk `DUSK` in `map-scripts/yard.ts`. Under `NIGHT` alone the road has a
contrast of 1.17 with its verge, so it can be followed past the lantern, and
grass is close to black. `tests/lights.test.ts` holds both, and that the coach
outshines a lantern. `tests/captures/lighting.ts` pictures every village, toll
bar and bridge.

### Sounds (audio module)

| Id | What | Positional, range | Milestone |
|----|------|-------------------|-----------|
| `night-mail:horn_plain` | one long note | at the coach, 160 tiles | M1 |
| `night-mail:horn_gate` | long, short, long | at the coach, 160 | M1 |
| `night-mail:horn_village` | two short, one long | at the coach, 160 | M1 |
| `night-mail:horn_alarm` | fast short notes | at the coach, 160 | M1 |
| `night-mail:hooves` | two seconds of hooves and wheels, repeated | at the coach, 24 | M2 |
| `night-mail:gate_bell` | lodge bell | at the lodge, 30 | M1 |
| `night-mail:gate_creak` | gate opening or closing | at the gate, 20 | M1 |
| `night-mail:bag_thump` | a bag thrown, caught, dropped, delivered or flung | at the player, or where a flung bag lands, 12 | M1 |
| `night-mail:branch_drag` | scraping wood, as a branch comes clear | at the branch, 12 | M3 |
| `night-mail:sheep_bleat` | a shooed sheep | at the sheep, 16 | M3 |
| `night-mail:dog_bark` | Biscuit or Crumb starting a chase | at the dog, 20 | M3 |
| `night-mail:bowled` | a thud and a yelp | at the player, 16 | M3 |
| `night-mail:swing_bar` | a heavy bar swinging | at the fork, 20 | M4 |
| `night-mail:lamp_lit` | a lamp catching | at the lamp, 12 | M4 |
| `night-mail:lamp_gutter` | a lamp about to go out | at the lamp, 16 | M4 |
| `night-mail:run_start` | the yard clock striking, then the first horn | everyone on the copy | M2 |
| `night-mail:run_finish` | the packet's bell and a cheer | everyone on the copy | M2 |
| `night-mail:coach_stopped` | hooves halting, then one slow clock tick | everyone on the copy | M2 |
| `night-mail:call_shout` | a short "hoy" when a crew member calls | at the caller, 40 | M3 |
| `night-mail:yard_music` | fiddle and squeezebox loop | music of `night-mail:yard` | M5 |

The yard clock strikes for the four seconds before the coach leaves, so that the
guard's own first call comes as the fifth stroke would; `run_start` holds no
horn note itself. The hooves sound from the leaders' tile.

## Scripts the game needs

| Script / module | Trigger | Does | Rule |
|-----------------|---------|------|------|
| `coach` module: chain mover | every tick of a live run | Steps the three chain entities along the copy's path at the card's pace; picks the branch at a fork from the bar | R1, R17, R27 |
| `coach` module: look-ahead | before each step, and every tick | Stops the run on a block, with the name of the place; sounds the alarm every 2 seconds for a block within 12 tiles | R4, R5 |
| `coach` module: bowl-over | a player or a ground bag on the next tile | Moves and holds the player, drops their bag, or tramples the bag | R6 |
| `run` module: manifest | action key or up-bag use beside the body; body passing a far sign | Throw aboard, catch, clean swap, fling | R9, R10, R11 |
| `coach` module: horn | timer and road positions | Plays the four calls at the coach, to that crew only, and tells `calls` to move the strip marker | R24 |
| `roadworks` module: action key | E pressed or held near a feature | Picks the nearest feature within 1 tile and runs its action, with a hold ring and a count of players holding | R13 to R18 |
| `roadworks` module: toll gates | bell rung; timers; coach near | Sets and clears the gate's blocking tiles; wakes and dims the lodge light | R13 |
| `roadworks` module: branches, swing bars, lamps | hold completed; lamp timer | Clears branch tiles; swaps which branch the bar blocks; lights a lamp and puts it out when it has burned | R14, R17, R18 |
| `roadworks` module: sheep and dogs | shoo and pet actions; each half second for dogs | Moves a shooed sheep; walks the dog toward the nearest carrier and trips them | R15, R16 |
| Bag guard (in `run`) | a pick-up request | Refuses a second mailbag | R7 |
| Office counter and doorstep scripts | action key at a counter; stepping on a doorstep | Gives an up bag while the office has one; takes the right down bag and scores it | R8, R12 |
| Mail posts (in `run`) | the coach leaves; action key at a post | Shuts the offices the crew-size table names and puts their posts in use; gives the up bag, takes the down bag and scores it | R21 |
| `run` module: start | a crew's copy is created | Reads the card and crew size, places branches, sheep, washouts and bags, starts the 30-second count | R3, R21, R29 |
| `run` module: score and end | bag events; coach stopped or at the quay | Keeps the score, shows the result, saves unlocks and best nights, writes the board, moves the crew to the yard, closes the copy | R19, R20, R23, R26 |
| `run` module: crew list and room | logouts, logins, an empty copy, the yard gate | Keeps the crew list from the start, abandons an empty run after 60 seconds, refuses the gate when 100 copies run | R22, R30 |
| `calls` module | keys 1 to 5; bark events | Shows calls and barks; draws the route strip and the carrier's bag icon | R25 |
| Lantern rule (in `run`) | a player arrives on any map | Lights the player's lantern on a map with a road and puts it out on any other | R28 |
| Ground table (map-building script) | building the map | Gives road tiles a cost of 0.75, plough and marsh 1.5, fords 2.0 | R2 |
