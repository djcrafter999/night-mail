# Night Mail: milestones

From the scaffolded starter game to launch. Each milestone ends with
something playable and testable, and with a visual report made with
`npx flagstone capture`.

| # | Name | Goal | Size |
|---|------|------|------|
| M1 | The coach will not wait | A first playable on placeholder art: half the road, three villages, gates, branches and bags, with the three undocumented engine calls proven | M |
| M2 | The whole road | The full 12-minute run for a crew in its own copy, from the yard and back, with score, lamps and unlocks | M |
| M3 | Lambing and crews | Sheep, the dog, being bowled over, calls, the route strip, and loads that fit crews of 2 to 5 | M |
| M4 | Five nights | The fork, the bridge lamps, Election Night, Dealer's Choice, the board and the story's notices | L |
| M5 | Dark and loud | Final art, the real horn, sound and lighting | M |
| M6 | To time | Balance, load test, new-player check and launch | S |

## M1: The coach will not wait

**Goal.** Two players in two browser tabs can run the first half of the
road ahead of a coach that never pauses, open three toll bars, clear
branches, swap bags at three villages, and lose when a gate is shut.

**Includes.** Game-local modules `coach` and `roadworks` in their first
form. Road tiles 0 to 1,200 of `night-mail:post_road` with Mossford,
Nettlecombe and Hobb's End (`content.md`, "Places on the road"). Rules
R1, R2, R4, R5, R7 to R14 (solo drag only), R24 (the calls), R27 and R28,
and a simple form of R3 and R19. The forks are fixed on the High Road. The
scaffold's placeholder art and placeholder sounds throughout.

**Done when.**

- [x] `npx flagstone validate` passes with only the six engine modules on
  and none of the starter's rats, quest or firebolt left.
- [x] A scenario test walks the chain from road tile 0 to 1,200 and the
  lead horses arrive 360 seconds after leaving, within one tick per tile.
- [x] A scenario test with a closed Hartle Bar ends the run as "Stopped
  at Hartle Bar"; with the bell rung in time the chain passes.
- [x] A scenario test with two bots completes a clean swap at Mossford
  and delivers the Mossford bag.
- [x] A capture shows the coach's lamps entering a dark screen, a gate
  opening and a bag thrown aboard, as a GIF.
- [x] `docs/engine-notes.md` records what was found for each of the three
  undocumented calls, and which fallback, if any, was used.

**Playtest.** Two tabs. One player takes Hartle Bar and Mossford, the
other runs on to Nettle Bar. Try ringing a bell far too early. Try
standing still and listening: can you tell how far away the coach is?

**Risks.** The chain may judder or drift from its tiles when moved from a
module. Fallback: one entity for the whole coach, with the horses drawn as
part of its sprite. Acting on a moving entity from an adjacent tile may
miss because of timing. Fallback: widen "beside the body" to within 2
tiles and judge it on the server at the moment of the key press. If tile
changes on a party copy do not reach clients at once, the gate becomes a
placed entity that blocks, and flagstone-engine gets a message.

## M2: The whole road

**Goal.** A crew forms in the yard, picks A Fine Night, runs all six
villages to Saltwick Quay in its own copy of the road, reads its score
and lamp, and is back in the yard with the next night open.

**Includes.** Road tiles 1,200 to 2,400 with Crowle, Thrush Hill and
Dunmere. `night-mail:yard`. The `run` module: night cards
`night-mail:night_1` and `night-mail:practice`, the crew list, the score,
the result, saves. The `calls` module's barks. Parties and instances.
Rules R3, R19, R20, R22, R23, R29, R30. Story Act 1. Lights and the run's
sounds from `content.md`.

**Done when.**

- [x] A scenario test with three bots in a party finishes night 1 with 12
  bags and a score of 170, and each bot's character has night 2 open.
- [x] A second party running at the same time has its own coach, and
  neither sees the other.
- [x] A bot that logs out and back in mid-run is on the road again and on
  the result.
- [x] A bot alone gets the practice card and no unlock.
- [x] A map render of the whole road shows every place in the "Places on the road" table.
- [x] A capture shows the yard, the night board and the result panel.

**Playtest.** Three tabs as one crew. Does the Crowle hill short cut feel
like a real choice? Is 30 seconds of head start enough to reach Hartle Bar
without feeling safe?

**Risks.** A 640 by 192 map per crew may cost more memory than expected.
Fallback: narrow the map to 640 by 128 by trimming empty fields. If
closing the copy while players are being moved loses someone, move first
and let the empty copy lapse on its own after 60 seconds.

## M3: Lambing and crews

**Goal.** Lambing Night is playable and funny, a crew can see the whole
road at a glance and call to each other, and a crew of two and a crew of
five each get a night sized for them.

**Includes.** `night-mail:night_2`. Sheep, Biscuit, bowl-over and
trampled bags, the two-player hold, roadside mail posts. The route strip
and the five calls. Rules R6, R14 (shared hold), R15, R16, R21, R24
(strip marker), R25. Story Act 2 and the pickets' tips.

**Done when.**

- [x] Scenario tests cover R6, R15, R16 and the shared hold of R14.
- [x] A scenario test starts night 2 with 2, 3, 4 and 5 bots and counts
  the bags, branches, sheep and mail posts against the crew-size table.
- [x] Bot crews of two and of five both finish night 2.
- [x] A capture shows the route strip with a call on it, a sheep bolting
  and a player bowled over.

**Playtest.** Four tabs. Play night 2 without speaking, using only the
calls. Was anything impossible to say? Does the dog make the Hobb's End
bag a two-person job?

**Risks.** Moving an NPC sheep from a module may fight the npc module's
own wandering. Fallback: sheep become module-moved entities with a simple
wander written in `roadworks`. Sheep that wander at random may block the
road unfairly late. Fallback: sheep keep off the road while the lead
horses are within 6 tiles unless they were already on it.

## M4: Five nights

**Goal.** All five nights, Dealer's Choice, the best-crews board and the
six notices are in, and a crew can play from hiring to the end of the
story.

**Includes.** Forks and swing bars, washouts, bridge lamps, double bags,
Crumb. Cards `night-mail:night_3`, `night-mail:night_4`,
`night-mail:night_5`, `night-mail:night_wild`. Rules R17, R18, R26 and
the late-night part of R28. Notices `night-mail:notice_1` to
`night-mail:notice_6`. Story Acts 3 and 4.

**Done when.**

- [x] Scenario tests cover R17 and R18, including a lamp that goes out
  before the coach arrives.
- [x] Bot crews finish every card, and a crew that leaves the swing bar
  alone on night 3 is stopped at the washout.
- [x] Twenty Dealer's Choice runs with different seeds each produce a
  road a bot crew can finish.
- [x] The board shows ten rows per night and class after eleven runs, and
  survives a restart.
- [x] Each notice appears on the wall only for a character that earned
  it.

**Playtest.** Five tabs on Election Night. It should be nearly too much.
Read all six notices in order: does the last one land?

**Risks.** Night 5 may be impossible for a crew of two at 240 ms.
Fallback: the card's pace becomes 260 ms for crews of two and three.
Dealer's Choice may roll a road that cannot be finished. The twenty-seed
test is the guard, and the roll is limited to choices the fixed cards
already use.

## M5: Dark and loud

**Goal.** The game looks like a night road and sounds like a mail coach.
The horn tells a blindfolded player how far away the coach is.

**Includes.** Everything in `art-and-audio.md`: tilesets, sprites, icons,
the four horn calls, the other sounds, yard music, the lighting pass, the
panel theme, `CREDITS.md`.

**Done when.**

- [x] `npx flagstone validate` reports no missing sprite or sound file
  and no placeholder asset is still named in content.
- [x] A test counts the most sounds that can play in one second on the
  busiest stretch and finds 12 or fewer, under the limit of 16.
- [x] Captures of each village, each toll bar and the quay are in the
  visual report, with the coach passing through one of them as a GIF.
- [x] `CREDITS.md` lists the source and license of every asset.

**Playtest.** One player closes their eyes at Mossford and calls out when
they think the coach is 20 tiles away. Within 5 tiles is a pass.

**Risks.** Linear falloff over 160 tiles may make the far horn too quiet
to place. Fallback: three recordings of each call (far, middle, near),
chosen by the server for each listener by distance, each played louder.
Third-party art or sound needs the owner's yes; everything on the list can be
made with the plugin's pixel-art and sound skills instead.

## M6: To time

**Goal.** New crews finish night 1 by their third try, the server holds
100 players in crews, and the game is ready for the owner to launch.

**Includes.** Pace and load tuning against the targets in `design.md`,
"Progression and economy". Load and restart tests. Admin commands. The
new-player check. Deploy files and a launch checklist. A last review of
`docs/engine-notes.md`.

**Done when.**

- [ ] Bot crews of each size, playing with a set error rate, finish each
  night within the target number of tries.
- [x] A load run with 100 bot players in 20 crews keeps the slowest 1
  percent of ticks under 50 ms for a full run.
- [x] A restart mid-run returns every player to the yard with unlocks and
  best nights intact.
- [ ] A capture follows a brand-new character from the login page to the end
  of a practice run, and the coach sets off within 10 minutes of the login
  page. (The target was the whole run in under 10 minutes, but practice
  alone takes 14 minutes 24 seconds.)
- [ ] The launch checklist is in `docs/` and a decision card asks for
  the owner's yes to deploy.

**Playtest.** A crew that has never seen the game, with no one
explaining. Watch where they stall.

**Risks.** Twenty or more copies of a large map may not fit the memory
budget. Fallback: lower the number of copies in rule R30 and show the
"road is full" message sooner. Deploying needs the owner's yes in the game's
own chat.
