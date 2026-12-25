# Night Mail: development packet

A complete plan for building **Night Mail** with the Flagstone engine.
It was made in the Game Studio project, round 2026-12-v1.2.2-r10, and
targets Flagstone **v1.3.0**. (It was written on v1.2.2 and checked
against v1.3.0 on 2026-12-25.)

> The mail coach never stops, so you and your friends run ahead of it
> through the dark, opening gates, clearing the road and swapping the
> mailbags as it thunders past.

## How to use this packet

1. Create a GitHub repository for the game and a new Claude Code project
   with that repository attached. The plan uses no paid art: everything
   is drawn and synthesized in the project. If that ever changes, the
   repository must be private first. Use an environment whose network
   allows `registry.npmjs.org`. The project needs the flagstone-studio
   plugin.
2. Drag this packet into the project: the `night-mail.zip`, or the single
   file `night-mail-packet.md` if zips are awkward. Both hold the same
   thing.
3. Send the first message: **"Start from KICKOFF.md in the packet."** It
   runs the plugin's new-game skill, which sets the game up and has the
   text for the project's instructions. This packet carries none.

## What's inside

| File | What it is | Where it ends up in the game repo |
|------|------------|-----------------------------------|
| `README.md` | This page | `docs/packet/README.md` |
| `KICKOFF.md` | Runs the new-game skill, and says what is special to this game | `docs/packet/KICKOFF.md` |
| `design.md` | What the game is: pitch, the 30 numbered rules, systems, maps, modules | `docs/design.md` (replaces the scaffold's) |
| `story.md` | The Saltwick Road, its people, the five nights and the notices that tell the plot | `docs/story.md` |
| `content.md` | Every map, road feature, NPC, bag, night card, bark, sound and light, with ids | `docs/content.md` |
| `milestones.md` | Six milestones from first playable to launch | `docs/milestones.md` |
| `backlog.md` | 71 issues to open, grouped by milestone | GitHub issues |
| `art-and-audio.md` | Style guide and asset list with licensing | `docs/art-and-audio.md` |
| `engine-notes.md` | Engine version, modules, config, gaps | `docs/engine-notes.md` |

## At a glance

- **Genre and tone:** co-op time-pressure action, breathless and comic. A
  run is 12 minutes of small plans made at a sprint.
- **Players per world:** up to 100 on one server, in crews of 2 to 5, each
  crew in its own copy of the road. One player alone can take a practice
  run.
- **Modules:** inventory, npc, parties, instances, lighting, audio (6 of
  20), plus four game-local modules: `coach`, `roadworks`, `run` and
  `calls`. No stats, combat or skills: nobody fights and nothing levels.
  No text chat at launch, by Jacob's decision of 2026-12-24: crews use
  five shout keys.
- **Milestones:** 6, from a three-village first playable on placeholder
  art to launch.
- **Scope:** small.

## What the selection asked this packet to do

| Selection note | Where the packet answers it |
|----------------|-----------------------------|
| Prove the module-moved coach, the gate tile changes and the swap beside a moving entity in the first milestone | `milestones.md` M1 and its first five issues in `backlog.md`; fallbacks in `engine-notes.md` |
| Make the horn the clock, inside the 16-sound limit | `design.md` "The horn" and rule R24; the voice budget in `art-and-audio.md` |
| Give later nights new problems, not only a faster coach | `design.md` "Nights": sheep and a dog, a fork whose swing bar must be set, bridge lamps that burn out, double bags |
| Say what a party of two does differently from a party of five | `design.md` rule R21 and "Crew size" |
| Cut anything to fight or level | No stats, combat, skills or quests. Progress is five unlocked nights and a best-crews board |
