// Generates the 100 Classic levels once and saves them to src/data/levels.json, so the game doesn't
// have to search for puzzles on the player's phone. Run with: npm run levels
import { writeFileSync, mkdirSync } from 'node:fs';
import { generate } from '../src/engine/generator.ts';
import { levelSpec, levelSeed, levelMinMoves, levelPick, isTight, LEVEL_COUNT } from '../src/engine/levels.ts';
import { TUTORIAL_PUZZLE, TUTORIAL_PAR } from '../src/engine/tutorial.ts';

const out: { n: number; cap: number; tubes: number[][]; par: number; tight?: boolean }[] = [];
out.push({ n: 1, cap: TUTORIAL_PUZZLE.cap, tubes: TUTORIAL_PUZZLE.tubes, par: TUTORIAL_PAR });
const t0 = Date.now();
for (let n = 2; n <= LEVEL_COUNT; n++) {
  const spec = levelSpec(n);
  const g = generate(spec, levelSeed(n), levelMinMoves(n), 200000, isTight(n) ? 400 : 120, levelPick(n));
  out.push({ n, cap: g.puzzle.cap, tubes: g.puzzle.tubes, par: g.par, ...(isTight(n) ? { tight: true } : {}) });
  if (n % 5 === 0) console.log(`level ${n}: ${spec.colors} colours, ${spec.empty} spare, par ${g.par}, gets stuck ${(g.trap * 100).toFixed(0)}% of the time  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}
mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
writeFileSync(new URL('../src/data/levels.json', import.meta.url), JSON.stringify(out));
console.log(`wrote ${out.length} levels`);
