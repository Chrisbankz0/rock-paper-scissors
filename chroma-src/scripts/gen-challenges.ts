// Generates the 30 Challenge stages to src/data/challenges.json. Run with: npm run challenges
import { writeFileSync } from 'node:fs';
import { generateChallenge, CHALLENGE_COUNT } from '../src/engine/challenge.ts';

const out = [];
const t0 = Date.now();
for (let n = 1; n <= CHALLENGE_COUNT; n++) {
  const c = generateChallenge(n);
  out.push({ n, puzzle: c.puzzle, par: c.par, limit: c.limit, solution: c.solution });
  console.log(`challenge ${n}: ${c.spec.colors} colours, par ${c.par}${c.limit ? `, limit ${c.limit}` : ''}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}
writeFileSync(new URL('../src/data/challenges.json', import.meta.url), JSON.stringify(out));
console.log(`wrote ${out.length} challenges`);
