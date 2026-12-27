# Kickoff: start Night Mail from this packet

**Run the plugin's new-game skill** (`flagstone-studio:new-game`) with
this packet. It sets up the repository, the project's instructions, the
backlog and the first pull request. If this session doesn't have the
skill, stop and ask Jacob to add the flagstone-studio plugin.

## What the skill needs from this packet

| | |
|---|---|
| **Title** | Night Mail |
| **Game id** (for `flagstone new`) | `night-mail`; content ids are `night-mail:<name>` |
| **Written for engine** | v1.3.0 (first written on v1.2.2, checked against v1.3.0 on 2026-12-25). The skill picks the version to install. |
| **Backlog** | Open it: 6 milestones from `milestones.md` and 71 issues from `backlog.md` |

## Check early

- **Three calls the whole game leans on (M1).** Walking a chain of
  entities from a module, changing tiles on one crew's copy of the road,
  and moving a player from a module. They are public but not in the
  engine's guide. M1 opens with a proving issue for each, and
  `engine-notes.md`, "What M1 must prove", has the fallbacks.
- **The horn must reach one crew only (M1, M2).** A sound played at a
  point goes to every copy of the map unless the call names who hears
  it. Every road sound played at a point has to name the crew's members,
  or crews hear each other's coaches.
- **Party messages without chat (M2).** Chat is off at launch, by
  Jacob's decision of 2026-12-24. The party window reports a refused
  invitation, such as a misspelt name, only in the chat window. That is
  an engine bug: write it in `engine-notes.md` and don't work around it.
  "How the mail runs" says how to spell a name and who can be invited.
- **Memory and ticks with many copies of the road (M6).** Unmeasured:
  each crew has its own 640 by 192 map. Twenty crews come to about 1,000
  moving or standing things, as many as the engine has measured. M6's
  load test sets the limit in rule R30. If M2's map already looks heavy,
  measure sooner.
- **The engine was read, not run, for this packet.** Where a test
  disagrees with `engine-notes.md`, the test is right.
