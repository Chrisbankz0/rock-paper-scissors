// Challenge mode: 30 hand-tuned stages that add one twist at a time, then mix them.
// Every challenge is dealt at random and only kept if the solver can finish it under the same rules.
import { moveLimit } from './levels.ts';
import { type Rng, makeRng, shuffle } from './rng.ts';
import { type Puzzle, isComplete, isUniform } from './tubes.ts';
import { deal } from './generator.ts';
import { solve } from './solver.ts';

export interface ChallengeSpec {
  colors: number; empty: number; cap: number;
  hidden: boolean;     // layers under the top start as mysteries
  frozen: number;      // how many tubes start frozen
  only: number;        // how many extra one-colour tubes
  limit: boolean;      // has a move limit
}
export interface ChallengeLevel { n: number; puzzle: Puzzle; par: number; limit: number; spec: ChallengeSpec; solution: [number, number][] }

export const CHALLENGE_COUNT = 30;
export const CHALLENGE_UNLOCK = 10;          // finish this many Classic levels first

// The twist each block of 6 stages teaches. Colours grow inside each block.
export const CHALLENGE_BLOCKS = [
  { name: 'Mystery', icon: '❓', desc: 'Hidden layers show their colour when they reach the top.' },
  { name: 'One colour', icon: '🎯', desc: 'Marked tubes only accept their own colour.' },
  { name: 'Frozen', icon: '❄️', desc: 'Frozen tubes thaw when you fill a whole tube of their colour.' },
  { name: 'Move limit', icon: '⏱️', desc: 'Far fewer spare moves than usual. Plan every pour.' },
  { name: 'Mixed', icon: '🌈', desc: 'All the twists together.' },
];
export const blockOf = (n: number) => CHALLENGE_BLOCKS[Math.floor((n - 1) / 6)];

export function challengeSpec(n: number): ChallengeSpec {
  const block = Math.floor((n - 1) / 6), step = (n - 1) % 6;
  const colors = 5 + step + (block >= 3 ? 1 : 0);
  const base: ChallengeSpec = { colors, empty: 2, cap: 4, hidden: false, frozen: 0, only: 0, limit: false };
  if (block === 0) return { ...base, hidden: true };
  if (block === 1) return { ...base, empty: 1, only: step < 3 ? 1 : 2 };
  if (block === 2) return { ...base, frozen: step < 3 ? 1 : 2 };
  if (block === 3) return { ...base, limit: true };
  return { ...base, colors: 6 + step, hidden: true, frozen: 1, only: step >= 2 ? 1 : 0, limit: true };
}

export const challengeSeed = (n: number): number => (n * 104723 + 7) >>> 0;

// Every challenge has the normal move limit; the "Move limit" stages are much tighter.
export const moveLimitFor = (par: number, tight = false): number => (tight ? Math.ceil(par * 1.1) + 1 : moveLimit(par));

function decorate(p: Puzzle, spec: ChallengeSpec, rng: Rng): Puzzle | null {
  const n = p.tubes.length;
  if (spec.only) {
    const colors = shuffle([...Array(spec.colors).keys()], rng).slice(0, spec.only);
    for (const c of colors) p.tubes.push([]);
    p.only = [...Array(n).fill(-1), ...colors];
  }
  if (spec.frozen) {
    const total = p.tubes.length;
    p.frozen = Array(total).fill(-1);
    const candidates = shuffle(p.tubes.map((t, i) => i).filter(i => p.tubes[i].length === p.cap && !isUniform(p.tubes[i])), rng);
    const used = new Set<number>();
    for (const i of candidates.slice(0, spec.frozen)) {
      // the key colour must have at least 3 of its 4 layers outside this tube, so it can be finished
      const own = p.tubes[i];
      const keys = shuffle([...Array(spec.colors).keys()].filter(c => own.filter(x => x === c).length <= 1 && !used.has(c)), rng);
      if (!keys.length) return null;
      p.frozen[i] = keys[0];
      used.add(keys[0]);
    }
    if (p.frozen.filter(f => f >= 0).length < spec.frozen) return null;
  }
  if (spec.hidden) p.hidden = p.tubes.map(t => t.map((_, k) => k < t.length - 1));
  return p;
}

export function generateChallenge(n: number, budget = 200000, tries = 80): ChallengeLevel {
  const spec = challengeSpec(n), rng = makeRng(challengeSeed(n));
  let best: ChallengeLevel | null = null;
  for (let attempt = 0; attempt < tries; attempt++) {
    const p0 = deal({ colors: spec.colors, empty: spec.empty, cap: spec.cap }, rng);
    if (p0.tubes.some(t => isComplete(t, p0.cap))) continue;
    const p = decorate(p0, spec, rng);
    if (!p) continue;
    const s = solve(p, budget, 2);
    if (!s) continue;
    const lvl = { n, puzzle: p, par: s.moves.length, limit: moveLimitFor(s.moves.length, spec.limit), spec, solution: s.moves };
    if (s.moves.length >= spec.colors * 2) return lvl;
    if (!best || lvl.par > best.par) best = lvl;
  }
  if (best) return best;
  throw new Error(`could not generate challenge ${n}`);
}
