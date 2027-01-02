# Night Mail: art and audio

The engine takes art as PNG sheets, imported with `npx flagstone art`.
Packs as bought go in `art-source/` (git-ignored); every source and
license is listed in `CREDITS.md`; a repository with paid art stays
private. The scaffold's placeholder art and placeholder sounds carry the
game through M4, so no milestone before M5 waits on art.

## Style

- **Look:** a night road in a comic coaching print. The ground is drawn
  in full colour but dark-leaning (deep greens, chalk white road, slate
  roofs), because the lighting module darkens it and lamps bring the
  colour back. Warm light means the coach and safety; pale blue means a
  post office; green means the quay.
- **Tile size and scale:** 32 by 32. People are one tile. The coach is
  three tiles in a row: two pairs of horses and the body.
- **Character style:** chunky, readable silhouettes with big hats.
  Four-direction walk cycles of 3 frames. The coachman is only ever a
  hat, a caped back and a whip.
- **UI feel:** printed handbills and painted signboards. The route strip
  is a strip of milestone-white with black lettering. The result panel is
  a way-bill with stamps for each bag.
  The night board and the best-crews board are painted signboards, in the
  colours of the boards in the yard, with a handbill nailed up for each night
  and each class of crew; the notice wall is bare planks. The page "How the
  mail runs" and the way-bill are paper all over. On the way-bill a bag aboard
  is a red stamp, a delivery a blue one and a lost bag a struck box. Headings
  are in a slab from the player's own machine, and the rest in plain lettering.
  It is all in `modules/run/theme.ts`.

## Sourcing plan

Everything on the list can be drawn and synthesized in the project with
the plugin's pixel-art and sound skills, which is the plan. That keeps
the repository free of third-party assets and able to be public. If the
owner prefers a bought or free pack for the countryside tiles (CC0 or CC-BY
only), adding it needs the owner's yes in the game's chat first. M5 swaps the
placeholder art out.

## Asset list

| Asset | Kind (tileset / sprite / icon / effect) | Frames or tiles | Used by | Milestone | Placeholder ok until |
|-------|-----------------------------------------|-----------------|---------|-----------|----------------------|
| Countryside | tileset | about 96: road (centre and sides, bends), verge, grass, plough, marsh, ford, hedge, wall, water, hill path, plank causeway, bridge deck | `night-mail:post_road` | M5 | M5 |
| Village and yard | tileset | about 64: cottages, office fronts with a letter slot, lit and dark windows, inn front, stable arch, cobbles, signs | both maps | M5 | M5 |
| Road features | tileset | about 32: toll gate open and shut, lodge, bell, branch (3 tiles wide), swing bar in two positions, washout, bridge lamp lit and unlit, mail post, village sign, milestone, kennel | `night-mail:post_road` | M5 | M5 |
| Coach body | sprite | 4 directions, 2 frames of wheel turn, the guard and the coachman's back drawn on | `night-mail:coach_body` | M5 | M5 |
| Horses (leaders, wheelers) | sprite | 4 directions, standing and a 4-frame trot; a sheet for each pair, the same drawing in two colours | `night-mail:coach_leaders`, `night-mail:coach_wheelers` | M5 | M5 |
| Player | sprite | 4 directions, 3-frame run, a carrying pose, a fallen pose | players | M5 | M5 |
| Postmasters | sprite | 6 single-pose sprites | the six postmaster types | M5 | M5 |
| Toll keeper | sprite | nightcap, one pose and a yawn | `night-mail:toll_keeper` | M5 | M5 |
| Yard people | sprite | Mrs Stott, Farthing, a picket | `night-mail:landlady`, `night-mail:picket_leader`, `night-mail:picket` | M5 | M5 |
| Villager | sprite | 4 directions, 3 frames, 2 looks | `night-mail:villager` | M5 | M5 |
| Sheep | sprite | 4 directions, 2 frames, a bolt frame | `night-mail:sheep` | M5 | M5 |
| Dogs | sprite | 4 directions, 3-frame run, a sit | `night-mail:dog`, `night-mail:dog_crumb` | M5 | M5 |
| Bags | icon | 7: the up bag (red seal) and six down bags, each with its village's initial stencilled large and a rope of its own colour. On the ground a bag is half size, low and to the right on its tile (`bag_lying`), so that it and a player there both show | the seven bag items | M5 | M5 |
| HUD marks | icon | hold ring, bag-over-head, dizzy stars, five call icons, tin, brass and gold lamps, silver horn, strip markers for bar, village, fork, bridge | `calls`, `roadworks`, `run` | M5 | M5 |

No per-entity tint exists (open issue 15), so the two pairs of horses
and the two villager looks are drawn apart. The engine draws whatever moves with
its sprite's `walk` animation, so a pose that shows on the move is a sprite of its
own: the player with a bag and knocked down (`character_carrying`,
`character_fallen`), and a bolting sheep (`sheep_bolt`). The player's sprite keeps
the id `character`, because it is saved with every character.

The coach and horses are drawn in frames of two tiles by two, around the tile
they stand on, so that each piece reaches over the next. The pole hangs behind a
pair, never in front: behind is always the tile the next piece is coming to, so
the coach holds together round a bend.

## Lighting, particles and weather

Lighting only; particles and weather are off.

- **Ambient:** `night-mail:post_road` is a fixed deep blue, dark enough
  that the ground five tiles from any light is hard to read. The yard is
  a fixed dusk, lighter, so faces and boards read.
- **Lights:** the eight in `content.md`, "Lights". The coach's two lamps
  are the brightest moving thing in the game. Office doors are the only
  blue light, so a runner cutting across a field can aim for one.
- **Lanterns:** radius 4, or 3 on nights 4 to 5 and Dealer's Choice.
- **Bridge lamps:** flicker rises in the last 10 seconds of the burn, so
  a lamp about to go out can be seen as well as heard.
- **M5 check:** a player with no lantern-lit neighbours can still follow
  the pale road for at least 3 tiles ahead.

## Audio

The horn calls are the most important assets in the game. Each is a post
horn on one pitch, told apart by rhythm alone, so they read at any
volume. They are positional with a range of 160 tiles.

**Voice budget.** The engine plays at most 16 sounds at once. The
busiest second is a village swap with a toll bar near: one horn call,
hooves, a bell, a gate, two bag thumps, a bleat, a bark, a call shout and
a villager cheer is 10. The horn is never skipped: the `coach` module
holds back the hooves for the length of a call.

`tests/busiest_second.test.ts` measures it: a crew of five plays Election
Night, all shouting together every 3 seconds. Nobody hears more than 7
sounds in one second, and a player at the worst place on the road, with the
whole crew beside them, would hear 8. The test fails above 12.

| Sound / music | Use | Map or event | Milestone |
|---------------|-----|--------------|-----------|
| `night-mail:horn_plain` | one long note, every 8 seconds | the coach | M1 placeholder, M5 final |
| `night-mail:horn_gate` | long, short, long | 60 road tiles before a toll gate | M1, M5 |
| `night-mail:horn_village` | two short, one long | entering a village's limits | M1, M5 |
| `night-mail:horn_alarm` | fast short notes | a block within 12 road tiles | M1, M5 |
| `night-mail:hooves` | hooves and wheels, two seconds, replayed | the coach, heard within 24 tiles | M2, M5 |
| `night-mail:gate_bell` | lodge bell | ringing a toll bar | M1, M5 |
| `night-mail:gate_creak` | gate opening or closing | toll gates | M1, M5 |
| `night-mail:bag_thump` | a bag thrown, caught, dropped or delivered | bag events | M1, M5 |
| `night-mail:branch_drag` | scraping wood | dragging a branch | M3, M5 |
| `night-mail:sheep_bleat` | a shooed sheep | sheep | M3, M5 |
| `night-mail:dog_bark` | a dog starting its chase | dogs | M3, M5 |
| `night-mail:bowled` | a thud and a yelp | a player bowled over or tripped | M3, M5 |
| `night-mail:call_shout` | a short "hoy" | a crew member's call | M3, M5 |
| `night-mail:swing_bar` | a heavy bar swinging | forks | M4, M5 |
| `night-mail:lamp_lit` | a lamp catching | bridge lamps | M4, M5 |
| `night-mail:lamp_gutter` | a lamp about to go out, 10 seconds before | bridge lamps | M4, M5 |
| `night-mail:run_start` | the yard clock striking, then the first horn | start of a run | M2, M5 |
| `night-mail:run_finish` | the packet's bell and a cheer | the quay | M2, M5 |
| `night-mail:coach_stopped` | hooves halting, then one slow clock tick | a stopped run | M2, M5 |
| `night-mail:yard_music` | fiddle and squeezebox loop | `night-mail:yard` | M5 |

The shout, the bleat and the bark have two or three recordings each, picked
from at random, so that a crew does not shout with one voice. The yard's tune
is a jig of three parts written for this game, 83 seconds round.

There is no music on the road. The horn, the hooves and the quiet between
them are the score.
