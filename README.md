# space-exploration-game

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/omelet25/space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/omelet25/space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Farlight Survey** — a 2D space exploration game in plain JavaScript and Canvas, no libraries, no build step, no network. You fly the survey ship Kestrel around the star Farlight with honest Newtonian drift: thrust, coast, brake, and pay for every burn out of a finite tank while the mission clock runs.

Seven bodies are worth visiting — an ice moon whose geysers weep fuel, a derelict relay still dreaming of ships, a crystal world that sings, a spore world that grows filters, a dead fuel depot with a locked vault, a comet carrying a seed ark, and a fold in space shaped like a lock. Scan them, land your surveys, and write each discovery into the survey log: every find changes what you can do next, and two resonance shards plus the Umbriel Key open the Farlight Gate that ends the voyage. Strand the ship dry or break her hull and the voyage ends early instead.

Play it by serving the `game/` folder with any static file server and opening `game/index.html` in a desktop browser. Fly by hand with W A S D or the arrow keys (S brakes), pulse the sensors with Q, survey with E, open the codex with Tab — or click any body and let the autopilot fly you there.

## Run it

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080 in a desktop browser

# to hand the entry in (copies game/ and screenshots/ out and writes dossier.json):
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=plucky-fox-59-3524&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
