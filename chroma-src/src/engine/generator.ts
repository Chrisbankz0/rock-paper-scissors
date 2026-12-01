// Makes puzzles that are guaranteed to be solvable: deal the colours at random, then only keep the
// deal if the solver finds a solution. The solution length becomes the level's "par".
import { type Rng, makeRng, shuffle } from './rng.ts';
import { type Puzzle, isComplete, validatePuzzle } from './tubes.ts';
import { solve } from './solver.ts';

export interface Spec { colors: number; empty: number; cap: number }
export interface Generated { puzzle: Puzzle; par: number }

export function deal(spec: Spec, rng: Rng): Puzzle {
  const layers: number[] = [];
  for (let c = 0; c < spec.colors; c++) for (let i = 0; i < spec.cap; i++) layers.push(c);
  shuffle(layers, rng);
  const tubes: number[][] = [];
  for (let i = 0; i < spec.colors; i++) tubes.push(layers.slice(i * spec.cap, (i + 1) * spec.cap));
  for (let i = 0; i < spec.empty; i++) tubes.push([]);
  return { cap: spec.cap, tubes };
}

// Tries deals from `seed` until one is solvable and needs at least `minMoves` moves.
export function generate(spec: Spec, seed: number, minMoves = 0, budget = 150000, tries = 60): Generated {
  const rng = makeRng(seed);
  let fallback: Generated | null = null;
  for (let attempt = 0; attempt < tries; attempt++) {
    const p = deal(spec, rng);
    // a tube that starts already finished makes the level too easy
    if (p.tubes.some(t => isComplete(t, p.cap))) continue;
    // nor should any tube start with 3+ layers of the same colour on top
    if (p.tubes.some(t => t.length && t.slice(-3).every(c => c === t[t.length - 1]) && t.length >= 3)) continue;
    const s = solve(p, budget, 2);
    if (!s) continue;
    const g = { puzzle: p, par: s.moves.length };
    if (s.moves.length >= minMoves) return g;
    if (!fallback || g.par > fallback.par) fallback = g;
  }
  if (fallback) return fallback;
  throw new Error(`could not generate a solvable puzzle for ${JSON.stringify(spec)} (seed ${seed})`);
}

export { validatePuzzle };
