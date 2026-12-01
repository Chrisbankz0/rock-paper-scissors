// Generates the 100 Classic levels once and saves them to src/data/levels.json, so the game doesn't
// have to search for puzzles on the player's phone. Run with: npm run levels
import { writeFileSync, mkdirSync } from 'node:fs';
import { generate } from '../src/engine/generator.ts';
import { levelSpec, levelSeed, levelMinMoves, LEVEL_COUNT } from '../src/engine/levels.ts';

const out: { n: number; cap: number; tubes: number[][]; par: number }[] = [];
const t0 = Date.now();
for (let n = 1; n <= LEVEL_COUNT; n++) {
  const g = generate(levelSpec(n), levelSeed(n), levelMinMoves(n));
  out.push({ n, cap: g.puzzle.cap, tubes: g.puzzle.tubes, par: g.par });
  if (n % 10 === 0) console.log(`level ${n}: ${levelSpec(n).colors} colours, par ${g.par}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}
mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
writeFileSync(new URL('../src/data/levels.json', import.meta.url), JSON.stringify(out));
console.log(`wrote ${out.length} levels`);
