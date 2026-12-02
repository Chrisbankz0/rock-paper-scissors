// Makes puzzles that are guaranteed to be solvable: deal the colours at random, then only keep the
// deal if the solver finds a solution. The solution length becomes the level's "par".
// To make levels hard rather than easy, it collects several solvable deals and keeps the trickiest:
// the one where casual play most often walks into a dead end.
import { type Rng, makeRng, shuffle } from './rng.ts';
import { type Puzzle, clone, isComplete, isSolved, legalMoves, applyMove, validatePuzzle } from './tubes.ts';
import { solve } from './solver.ts';

export interface Spec { colors: number; empty: number; cap: number }
export interface Generated { puzzle: Puzzle; par: number; trap: number }

export function deal(spec: Spec, rng: Rng): Puzzle {
  const layers: number[] = [];
  for (let c = 0; c < spec.colors; c++) for (let i = 0; i < spec.cap; i++) layers.push(c);
  shuffle(layers, rng);
  const tubes: number[][] = [];
  for (let i = 0; i < spec.colors; i++) tubes.push(layers.slice(i * spec.cap, (i + 1) * spec.cap));
  for (let i = 0; i < spec.empty; i++) tubes.push([]);
  return { cap: spec.cap, tubes };
}

// How often a player making sensible-looking random moves gets stuck (0 = never, 1 = always).
// "Sensible": never pours a finished tube, prefers pours onto a matching colour over empty tubes.
export function trapRate(p: Puzzle, rng: Rng, runs = 24, maxMoves = 160): number {
  let stuck = 0;
  for (let r = 0; r < runs; r++) {
    const q = clone(p);
    const seen = new Set<string>();
    let moves = 0;
    while (!isSolved(q) && moves < maxMoves) {
      const all = legalMoves(q, true);
      if (!all.length) break;
      const onto = all.filter(([, t]) => q.tubes[t].length > 0);
      const pool = onto.length && rng() < 0.8 ? onto : all;
      const [f, t] = pool[Math.floor(rng() * pool.length)];
      applyMove(q, f, t);
      moves++;
      const k = q.tubes.map(x => x.join(',')).sort().join('|');
      if (seen.has(k) && rng() < 0.3) break;   // going round in circles counts as stuck too
      seen.add(k);
    }
    if (!isSolved(q)) stuck++;
  }
  return stuck / runs;
}

// Tries deals from `seed`. Gathers up to `pick` solvable ones that need at least `minMoves` moves and
// returns the hardest (more dead ends first, then longer solutions).
export function generate(spec: Spec, seed: number, minMoves = 0, budget = 150000, tries = 60, pick = 1): Generated {
  const rng = makeRng(seed);
  const found: Generated[] = [];
  let fallback: Generated | null = null;
  for (let attempt = 0; attempt < tries && found.length < pick; attempt++) {
    const p = deal(spec, rng);
    // a tube that starts already finished makes the level too easy
    if (p.tubes.some(t => isComplete(t, p.cap))) continue;
    // nor should any tube start with 3+ layers of the same colour on top
    if (p.tubes.some(t => t.length >= 3 && t.slice(-3).every(c => c === t[t.length - 1]))) continue;
    const s = solve(p, budget, 2);
    if (!s) continue;
    const g: Generated = { puzzle: p, par: s.moves.length, trap: pick > 1 ? trapRate(p, rng) : 0 };
    if (s.moves.length >= minMoves) found.push(g);
    else if (!fallback || g.par > fallback.par) fallback = g;
  }
  if (found.length) {
    const score = (g: Generated) => g.trap * 30 + g.par;
    return found.reduce((a, b) => (score(b) > score(a) ? b : a));
  }
  if (fallback) return fallback;
  throw new Error(`could not generate a solvable puzzle for ${JSON.stringify(spec)} (seed ${seed})`);
}

export { validatePuzzle };
