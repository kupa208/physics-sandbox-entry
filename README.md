# ToppleWorks

[![Bounty](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Repo rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/kupa208/physics-sandbox-entry/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/kupa208/physics-sandbox-entry/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A physics sandbox game for the make.fun bounty
[Make the best physics sandbox game](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300).

Build something tall. Then press Bomb. **ToppleWorks** is a complete
physics sandbox that runs offline in a desktop browser from its own
static files — no libraries, no build step, no network. Its physics
engine is hand-rolled for this game: circles and oriented boxes,
impulse collisions with friction and bounce, two-point contact
patches so stacks stand, corner impulses from the floor so dominoes
tip, and bodies that fall asleep when they settle.

## What's in the lab

- **Tools** (left bar): Grab (drag anything, let go to fling it),
  Ball, Crate, Plank and Ramp (drag to draw them, any length, any
  angle), Bomb (a proper radial blast with particles, screen shake
  and a synthesized boom), and Eraser.
- **Ready-made scenes**: a seven-layer Tower that begs for a bomb, a
  twelve-piece Domino run with a ramp starter and a ball-on-a-crate
  finale, a Crate Pyramid, and a Car Jump — a little motorised car
  that climbs a launch ramp, flies the gap and lands in a crate stack.
- **Gravity modes**: Earth, Moon, Zero-G and Upside-down.
- A live object counter and a CHAOS meter fed by the world's total
  kinetic energy.
- Synthesized WebAudio sound: pops, thuds and booms. No audio files.

## Layout

- `main.ts` — the hand-in program (Node 22): copies the game into the
  output directory and writes the dossier via the kit's
  `vendor/makefun-game.ts`, which is byte-for-byte the kit's own file.
- `game/` — the playable game: `index.html` plus `src/engine.js`
  (the physics), `src/scenes.js` (the builds), `src/audio.js` and
  `src/main.js` (tools, input, rendering, the loop).
- `screenshots/` — four renders of the game's own deterministic
  `?shot=` scenes: the lab with its tower, the tower mid-collapse
  after a bomb, the car mid-flight, and the domino wave mid-run.
- `serve.ts` — a tiny local server for playing the game.

## Play it locally

```sh
node serve.ts        # then open http://localhost:8080
```

## License

MIT — see `LICENSE`.
