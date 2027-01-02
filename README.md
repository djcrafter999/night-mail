# Night Mail

> The mail coach never stops, so you and your friends run ahead of it
> through the dark, opening gates, clearing the road and swapping the
> mailbags as it thunders past.

A co-op game for crews of two to five, in the browser, made with
[Flagstone](https://github.com/djcrafter999/flagstone-engine). A run is
12 minutes of small plans made at a sprint. Nobody fights and nothing
levels: the only thing that gets better is the crew.

All five nights and Dealer's Choice can be played, with practice for a player alone. It is not
online yet: the [launch checklist](docs/launch.md) says what is left.

- [Design](docs/design.md): what the game is, with its numbered rules
- [Story](docs/story.md) and [content](docs/content.md)
- [Milestones](docs/milestones.md); the backlog is this repository's issues
- [Balance](docs/balance.md): how many tries a night takes, measured with bots
- [Launch checklist](docs/launch.md): putting it online, backups, updates
- [Art and audio](docs/art-and-audio.md) and [credits](CREDITS.md)
- [Engine notes](docs/engine-notes.md): how the game sits on the engine
- [The packet it started from](docs/packet/README.md)

Needs Node 24.11 or newer. Commands, run in this folder after `npm install`:

```
npx flagstone validate         check everything
npx flagstone test             run the scenario tests
npx flagstone dev              play it: open the printed URL
npx flagstone build            build the browser client
npx flagstone docs             reference for config, content and modules
npx flagstone map ascii test   look at a map as text
```
