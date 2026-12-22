# Lantern Bay Kart Cup

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/aitian1121/makefun-kart-racer-game/rank.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/aitian1121/makefun-kart-racer-game/reward.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)

An original three-lap kart racer on a lantern-lit festival island, built for the
[make.fun "best kart racer game" bounty](https://make.fun/c/best-kart-racer-game-20261222-1600).
Eight karts, a harbour sweep, a lighthouse hairpin, a pine-hollow S-bend and a
gravel cut for the brave. Drift to charge a boost, grab item boxes for comeback
tools (Ember Turbo, Bubble Shield, Ember Orb, Kelp Slick, Comet Crown), hit the
boost pads, and cross the chequered line first.

![Cover](screenshots/1-cover.jpg)

## Play

Static files, no build step, no network requests:

```sh
node serve.ts          # then open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `game/index.html`.

## Controls

| Input | Action |
| --- | --- |
| WASD / Arrow keys | Drive, brake and reverse |
| Space (hold, then release) | Drift — release charged for a boost |
| E / Shift / mouse click | Use held item |
| Touch: hold left / right / middle | Steer / steer / accelerate |
| P or Esc | Pause |
| R | Restart race |
| M | Mute |

## How it is built

Plain Canvas 2D and ES modules under `game/src/`, one job per file:
`track.js` (spline centreline, progress, scenery), `kart.js` (physics, drift,
rival AI), `items.js` (boxes, pads, orbs, slicks), `render.js` (island backdrop,
karts, particles), `hud.js` (standings, minimap, screens), `audio.js`
(WebAudio-synthesized engine and effects), `input.js`, `shots.js`
(deterministic screenshot scenes), `config.js` and `main.js` (race loop).

`main.ts` hands the entry in: it copies `game/` and `screenshots/` to the
output directory and writes `dossier.json` with the kit's `buildDossier`.

## License

MIT — see [LICENSE](LICENSE).
