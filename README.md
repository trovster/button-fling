![Button Fling: A Flingin' Good Yarn. Small buttons, big trouble.](public/assets/img/og-image.jpg)

# Button Fling: A Flingin' Good Yarn

> **Small buttons, big trouble.**

[![Play Button Fling: A Flingin' Good Yarn](play-the-game.svg)](https://button-fling.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/sewniverse/button-fling/)

A game of knocking things down, built with three.js and the [Rapier](https://rapier.rs) physics engine. Moths have moved into buildings made of rulers, cotton reels and matchboxes. Spool, a cotton reel robot with one big eye and a tin cannon, would like them to leave. No moth is hurt: a good jolt and it flies off in a huff.

**Every button is on yarn, so you can tug it back.** Once a button has touched something, **Tug!** appears and arrows run back along the yarn: press anywhere. It comes back with a jerk and drags whatever is in its way. Some levels can't be done without it.

There are 24 levels in four places: the garden, the sewing table, the washing line, where things hang and swing, and the Moon, where everything takes its time.

## Controls

| | Touch or mouse | Keyboard |
| --- | --- | --- |
| Aim | Pull back anywhere: further is faster | ↑ ↓ for the angle, ← → for the strength |
| Fling | Let go | Space |
| Change your mind | Push back to where you started | |
| Tug the yarn | Tap, once the button has touched something | Space |
| Start the level again | Button, top right | R |
| Pause / mute | Buttons, top right | P or Escape / M |

- **You win when every moth has left.** You get two more buttons than Spool needs.
- **Three stars** are for doing it in as few buttons as Spool, two are for one more, and one is for getting there at all.
- **The last shot stays marked in red stitches**, so you can aim a little higher or lower than before.
- **Matchboxes crumple** if you hit them hard. **Button tins** hardly move, so go over them and tug.
- **Coat buttons** are brown, bigger and heavier.

## Development

Use Node 24 (`.nvmrc`). Run `npm ci`, then `npm run dev`. `npm run build` type-checks and builds `dist/`.

The levels are lists of pieces in `src/levels.ts`: `['ruler', 24, 2.25]` is a ruler with its middle 24 m along and 2.25 m up. After changing one, run:

```sh
npm run solve            # every level, in about a minute
npm run solve -- 2-4     # or just some
```

The computer plays each level, and saves how it won to `src/solutions.json`. That sets the level's par. It also says how lucky the shot was, whether the level can be won without a tug, and how often a player with an unsteady hand wins.

`npm test` checks the rules, and that every level stands still by itself, is won by the saved shots, and ends the same way every time, to the last digit. The rules run at a fixed 60 steps a second and leave out any sums that browsers do differently, so a shot goes the same way on every device.

Add these to the URL to jump to a view:

- `?level=2-3` starts that level.
- `?solve` plays the shots that the computer found. Use it with `level`.
- `?unlock` opens every level.
- `?touch` shows the touch hints.
- `?stats` shows the frame rate, draw calls and the aim.

The rules are in `src/sim/`, which knows nothing about the picture. A push to `main` publishes the game to GitHub Pages.

See [docs/artwork.md](docs/artwork.md) for the fabrics and the images.
