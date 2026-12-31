# Night Mail: how many tries a night takes

Measured on 2026-12-31 with bot crews (issue 64). The targets are in
`design.md`, "Pacing targets": night 1 in two or three tries, each later
night in three to six. **No number in `design.md` was changed.**

## How it is measured

`tests/fumbling_crew.ts` plays whole nights with the action key and feet
only. Every job done with the action key (a bell, a branch, a lamp, a swing
bar, a crossing, a bag taken, thrown, caught or hung up) has a set chance of
a fumble. Half the fumbles are jobs missed: the bot runs on as if it were
done. Half are 5 to 15 seconds late. A run is finished when the coach is at
the quay with 60 percent of the bags (R20). Tries are runs for each one finished.

The bots are not people. They know the whole plan, never talk, never do a
mate's missed job, and do not learn from one try to the next. How often real
crews fumble is a guess until some have played: compare with `run:log` then.

## The nights as they are

60 runs for each number, seeds 1 to 60; night 5 at one in ten has 120.

| Night | Pace | Wanted | Two, 1 job in 10 | Five, 1 job in 10 | Two, 3 in 20 | Five, 3 in 20 |
|-------|------|--------|------------------|-------------------|--------------|---------------|
| 1 A Fine Night | 300 ms | 3 at most | 1.6 | 1.8 | 2.0 | 3.0 |
| 2 Lambing Night | 300 ms | 6 at most | 1.8 | 1.9 | 2.1 | 2.6 |
| 3 The Fork | 280 ms | 6 at most | 1.6 | 2.0 | 2.2 | 2.4 |
| 4 No Moon | 280 ms | 6 at most | 3.3 | 2.2 | 6.7 | 3.8 |
| 5 Election Night | 240 ms | 6 at most | 3.4 | 3.4 | 7.5 | 15.0 |

- With one job in ten fumbled, every night is within its limit.
- With three in twenty, night 1 takes the two to three tries the design
  wants of a new crew. A crew that still fumbles that often on nights 4 and
  5 needs more than six. By then it has played a dozen runs or so.
- Nights 2 and 3 are easier than the design's three tries at both chances.
- 60 runs are a rough measure: 20 finished means anything from 2.2 to 4.4 tries.

## Other numbers that were tried

Three jobs in twenty fumbled, the same 60 seeds, one change at a time.

| Change | Two before | Two after | Five before | Five after |
|--------|------------|-----------|-------------|------------|
| Night 2 at 280 ms | 2.1 | 2.1 | 2.6 | 2.4 |
| Night 3 at 260 ms | 2.2 | 2.3 | 2.4 | 2.5 |
| Night 4 at 300 ms | 6.7 | 5.5 | 3.8 | 5.5 |
| Night 5 at 260 ms | 7.5 | 8.6 | 15.0 | 12.0 |
| Night 5's lamps burn 60 s | 7.5 | 7.5 | 15.0 | 15.0 |
| Night 5 opens the next at 50 percent | 7.5 | 5.0 | 15.0 | 7.5 |

None of the paces or burn times makes a difference that 60 runs can tell from
chance. A night is lost to a job nobody did, not to one done a little late, so
what decides is how many jobs a night has that can stop the coach. For a
crew of five the commonest end is a fallen branch: five of them, all left to
one runner. That is the crew-size table's to settle (issue 65). Night 5 at
280 ms was tried too, but the plan for two rings Half-Way Bar too early at
that pace, so it says nothing about the game.

## Measuring again

```bash
FUMBLE_RUNS=60 FUMBLE_CHANCE=0.15 npx flagstone test tries_
```

prints how the runs of every night ended, for crews of two and of five. It
takes about 20 minutes. Without the variables the same two test files check
the limits on every pull request, with at most 12 runs a night.
