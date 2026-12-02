# Chroma Sort

A colour-sorting puzzle: pour the liquids between glass tubes until every tube holds one colour.
It's played at `/games/chroma/` on the Shoot site, works offline, and saves progress on the device.

## Run and build

Needs Node 22.6 or newer (for built-in TypeScript). Run these from this folder (`chroma-src/`):

```
npm install        # once: installs esbuild
npm test           # engine tests
npm run levels     # regenerate src/data/levels.json (only if the level rules change)
npm run challenges # regenerate src/data/challenges.json (takes about a minute)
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
  - `game.ts` handles history, the extra tube, restart, save/restore, and tracking undo and hint use.
  - `daily.ts` builds the Daily puzzle from the date, sets its weekly difficulty, and tracks streaks.
  - `endless.ts` builds Endless puzzles that get harder as you solve more.
  - `economy.ts` sets coin rewards and costs.
  - `achievements.ts` lists the 19 awards and checks when one is reached.
  - `challenge.ts` defines the 30 Challenge stages and their twists, and generates them.
  - `rng.ts` is a seeded random generator, so every device gets the same levels.
- `scripts/gen-levels.ts` builds the 100 Classic levels ahead of time (see `levels.ts`):
  - Level 1 is a guided tutorial (`tutorial.ts`).
  - After that, colours climb to 12 by level 63.
  - From level 15, every 5th level is "Tight", with only one spare tube.
  - Each level is the longest of up to 10 solvable deals.
  - Each level's par is the solver's move count, and its move limit is `ceil(par × 1.3) + 1`.
- `src/ui/` is the game itself:
  - `board.ts` draws the glass tubes and runs the pour animation.
  - `main.ts` holds the screens and game flow.
  - `audio.ts` makes the sounds and music live with Web Audio, so there are no audio files.
  - `store.ts` saves to localStorage under the key `chroma.v1`.
- `tests/challenge.test.ts` covers mystery layers, one-colour tubes, frozen tubes and thawing,
  the solver obeying those rules, move limits (including bought moves and restart), and replays
  each of the 30 shipped challenges' stored solutions within its move limit.
- `tests/modes.test.ts` covers Daily consistency (same date, same puzzle), a month of dailies
  being solvable, streaks, Endless difficulty and solvability, coins, awards, and help tracking.
- `tests/engine.test.ts` covers pours (including digging onto other colours), capacity, undo and history, win detection, the solver, hints,
  generator determinism and solvability, all 100 shipped levels, stars, and save/restore.

## Features (Stage 1)

- 100 Classic levels, each one proven solvable. Later levels unlock as you go.
- Stars are based on par. Your best move count is saved for each level.
- Tap a tube to pick it up and tap another to pour. Touching layers of the same colour pour
  together, as many as fit. An invalid move shakes the tube and plays a soft sound.
- Undo (unlimited). Hint (the solver's next move; it tells you if the position can't be won).
  An extra empty tube (once per level; that level then gives 2 stars at most). Restart (asks to confirm).
- Pause menu, win screen with confetti, level select, how-to-play screen, and settings: sound,
  music, vibration, colour-blind symbols, and reset progress (asks to confirm).
- Continue resumes a level you left halfway through.

## Features (Stage 2)

- **Daily puzzle**: one puzzle a day, the same for everyone on that date. It runs from 7 colours
  on Monday up to 10 on Sunday. It pays 50 coins, plus 10 for each day of streak (up to +50), and
  shows a countdown to the next one.
- **Endless**: fresh puzzles forever. It starts at 4 colours and adds one every 3 solves, up to 12.
  Each solve pays 5 coins plus 3 per star.
- **Coins**: you start with 100. A first clear pays 10 + 5 per star, and a replay pays 5 for each
  star you improve. A Hint costs 10 coins and the extra tube 25. Undo and Restart are free. A hint is
  never charged when there's no way forward.
- **Awards**: 17 achievements with progress bars and coin rewards, and a banner when one unlocks.
  Awards you'd already earned are given to you on your first visit after the update.
- All progress resumes separately: your Classic level, today's Daily, and the current Endless puzzle.
- Works offline after the first visit, through Shoot's service worker.

## Features (Stage 3)

- **Challenge mode** unlocks after Classic level 10. It has 30 stages in five groups of six. The
  first stage of each group explains its twist:
  - **Mystery**: layers under the top show as **?** until they reach the top. After that they stay
    shown, even if you undo.
  - **One colour**: dashed tubes with a coloured ring take only that colour.
  - **Frozen**: an iced tube can't be poured into or out of until you fill a whole tube of the
    colour on its ice. Then it thaws.
  - **Move limit**: the counter shows moves left and turns red at 3. When it hits zero you can
    buy 5 more moves for 20 coins, try again, or go back.
  - **Mixed**: all of the twists together.
- Challenges pay 20 coins + 10 per star on a first clear. There are two new awards, for 10 and 30
  stages.
- Every challenge is dealt at random, then checked by the solver under the same twist rules. The
  solver's solution is stored, and the tests replay it.

## Gameplay update (harder, with a tutorial)

- **Level 1 is a guided lesson.**
  - Only the highlighted tube responds, with a pointing hand.
- **Wrong pours are clearer.**
  - The target shakes, the liquid goes back, and a message says why: tube full, one-colour tube or frozen.
  - It no longer silently picks up the other tube.
- **Finished tubes are locked.** You can't pick them up.
- **Hints are only for learning.** They're free, but only on Classic levels 1 to 10. After that
  the Hint button is gone, including in Daily, Endless and Challenge.
- **Undo is limited.**
  - Unlimited on levels 1 to 10.
  - Then 5 per puzzle, with a counter on the button. Restart resets it.
- **Harder puzzles.**
  - Colours climb faster.
  - Tight levels have one spare tube.
  - Daily and Endless pick the trickier of several deals.
  - Challenge move limits are tighter (par + 15% + 2).
- **Stricter stars.** 3 stars within par + 1; 2 stars within par + 25% + 1.
- Pours are slightly quicker, and building a Daily or Endless puzzle shows "Mixing colours…".

## Dig update (free pouring + move limits)

- **Pour onto any colour.** If the target has room, you can pour onto a different colour. That's
  how you dig out the colour underneath, and it's the heart of the puzzle now.
- **Every puzzle has a move limit**: about 30% more moves than the solver's solution
  (`ceil(par × 1.3) + 1`). The counter shows moves left and turns red at 3. Out of moves: try
  again, buy 5 more moves for 20 coins, or go back. Undo takes a pour back but the move still counts.
- Challenge **Move limit** stages are much tighter: `ceil(par × 1.1) + 1`.
- **Undo is unlimited** again, since moves already cost you.
- **The tutorial teaches digging.** Its first pour goes onto a different colour to empty a tube,
  and every shortest solution of that puzzle starts that way.
- Levels and challenges were regenerated under the new rule. Saved games from before the update
  start fresh.

## Known limitations

- Stars compare your moves to the solver's solution, which is good but not always the
  shortest possible, so beating par is possible.
- Hint looks a limited distance ahead. In rare, very tangled positions it may say there's no
  way to win when a long solution still exists. Undo always works.
- The Daily follows the phone's own date and clock, so changing the clock changes the puzzle.
  Everything is stored on the device, so there's no cheat protection and no sync between devices.
- Planned for later stages: the shop plus Android/iOS apps (Stage 4).
  Coins will have more to spend on once the shop arrives.
