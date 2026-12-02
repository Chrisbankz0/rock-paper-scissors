// The Classic mode difficulty curve.
//   Level 1 is a hand-made guided tutorial (see tutorial.ts).
//   Then colours climb quickly: 4 by level 7, 8 by level 35, 12 by level 63.
//   From level 15, every 5th level is a "tight" level: only ONE spare tube.
//   Every level is the trickiest of several solver-checked deals.
import type { Spec } from './generator.ts';

export const LEVEL_COUNT = 100;
export const HINT_LEVELS = 10;      // hints exist only while you're learning (levels 1-10)
export const UNDO_LIMIT = 5;        // after the learning levels, 5 undos per puzzle

export const isTight = (n: number): boolean => n >= 15 && n % 5 === 0;

export function levelSpec(n: number): Spec {
  if (isTight(n)) return { colors: n < 50 ? 5 : 6, empty: 1, cap: 4 };
  return { colors: Math.min(12, 3 + Math.floor(n / 7)), empty: 2, cap: 4 };
}

export const levelSeed = (n: number): number => (n * 7919 + 104729) >>> 0;

// Fewest moves a level should need, so later levels never come out accidentally easy.
export const levelMinMoves = (n: number): number => (isTight(n) ? 10 : Math.round(5 + n * 0.4));

// How many solvable deals to compare when picking the trickiest one.
export const levelPick = (n: number): number => (n <= 3 ? 1 : n <= 10 ? 4 : 10);

// Stars: 3 for finishing within par + 1 moves, 2 within par + 25%, otherwise 1.
// Using the extra tube caps the level at 2 stars.
export function starsFor(moves: number, par: number, usedExtra = false): number {
  let s = 1;
  if (moves <= par + 1) s = 3;
  else if (moves <= Math.ceil(par * 1.25) + 1) s = 2;
  return usedExtra ? Math.min(s, 2) : s;
}

// Undos allowed on a Classic level (Infinity while learning).
export const undoLimitFor = (n: number): number => (n <= HINT_LEVELS ? Infinity : UNDO_LIMIT);
