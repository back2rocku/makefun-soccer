# Ember League — 6-a-side soccer

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/back2rocku/makefun-soccer/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/back2rocku/makefun-soccer/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A complete browser soccer game: the Solar Foxes (you) against the Midnight Owls over two
halves on a striped, fully marked pitch. Shape a move with passes and through balls, press
and tackle to win it back, mind your stamina when you sprint, and place charged shots past a
diving keeper — too much power lifts the ball over the bar. The crowd bounces when a goal
goes in, and full time brings the scorers and the match stats.

- **Move** WASD / arrows · **Sprint** Shift · **Aim** mouse
- **Pass** click / J · **Through ball** E · **Shoot** hold & release right-click / Space
- **Tackle** K · **Switch player** Q · **Pause** P · **Mute** M
- Touch: left-half joystick plus PASS / SHOOT / SPRINT / SWITCH buttons
- Three difficulties: Amateur, Pro, Legend

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

The game is static files under `game/` with no build step and no network requests.
`main.ts` hands the entry in: it copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json`. Locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are staged from the game itself with `?shot=attack|title|goal|fulltime&seed=3`
(see `shots.json`).

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
