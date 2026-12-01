# Chroma Sort

A colour-sorting puzzle: pour the liquids between glass tubes until every tube holds one colour.
It's played at `/games/chroma/` on the Shoot site, works offline, and saves progress on the device.

## Run and build

Needs Node 22.6 or newer (for built-in TypeScript). Run these from this folder (`chroma-src/`):

```
npm install        # once: installs esbuild
npm test           # engine tests
npm run levels     # regenerate src/data/levels.json (only if the level rules change)
npm run build      # build the game into ../games/chroma/
```

To play locally, serve the `rock-paper-scissors/` folder (for example `npx serve .`) and open
`/games/chroma/`. The built files in `games/chroma/` are committed, because the site is served
as plain static files by Vercel and GitHub Pages. Pushing to `main` deploys it.

## How it's built

- `src/engine/` contains the rules, with no browser code:
  - `tubes.ts` handles pours, undo and win detection.
  - `solver.ts` is a best-first search used for checking levels and for Hint.
  - `generator.ts` deals at random and keeps only deals the solver can finish.
  - `game.ts` handles history, the extra tube, restart, and save/restore.
  - `rng.ts` is a seeded random generator, so every device gets the same levels.
- `scripts/gen-levels.ts` builds the 100 Classic levels ahead of time. Level n has
  `min(12, 3 + floor((n-1)/9))` colours plus 2 empty tubes, 4 layers each. Each level's par is the
  solver's move count.
- `src/ui/` is the game itself:
  - `board.ts` draws the glass tubes and runs the pour animation.
  - `main.ts` holds the screens and game flow.
  - `audio.ts` makes the sounds and music live with Web Audio, so there are no audio files.
  - `store.ts` saves to localStorage under the key `chroma.v1`.
- `tests/engine.test.ts` covers pours, capacity, undo and history, win detection, the solver, hints,
  generator determinism and solvability, all 100 shipped levels, stars, and save/restore.

## Features (Stage 1)

- 100 Classic levels, each one proven solvable. Later levels unlock as you go.
- Stars are based on par. Your best move count is saved for each level.
- Tap a tube to pick it up and tap another to pour. Touching layers of the same colour pour
  together, as many as fit. An invalid move shakes the tube and plays a soft sound.
- Undo (unlimited). Hint (the solver's next move; it tells you if the position can't be won).
  An extra empty tube (once per level). Restart (asks to confirm).
- Pause menu, win screen with confetti, level select, how-to-play screen, and settings: sound,
  music, vibration, colour-blind symbols, and reset progress (asks to confirm).
- Continue resumes a level you left halfway through.
- Works offline after the first visit, through Shoot's service worker.

## Known limitations

- Stars compare your moves to the solver's solution, which is good but not always the
  shortest possible, so beating par is possible.
- Using the extra tube doesn't change your stars yet.
- Hint looks a limited distance ahead. In rare, very tangled positions it may say there's no
  way to win when a long solution still exists. Undo always works.
- Planned for later stages: Daily puzzle, Endless, coins and achievements (Stage 2), Challenge
  mode (Stage 3), and the shop plus Android/iOS apps (Stage 4).
