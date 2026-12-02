// The Classic mode difficulty curve. Level n gets more colours as you go (3 colours at level 1,
// up to 12 by level 82), always with 2 empty tubes and 4 layers per tube.
import type { Spec } from './generator.ts';

export const LEVEL_COUNT = 100;

export function levelSpec(n: number): Spec {
  return { colors: Math.min(12, 3 + Math.floor((n - 1) / 9)), empty: 2, cap: 4 };
}

export const levelSeed = (n: number): number => (n * 7919 + 104729) >>> 0;

// Fewest moves a level should need, so later levels never come out accidentally easy.
export const levelMinMoves = (n: number): number => Math.round(4 + n * 0.35);

// Stars: 3 for finishing within par + 2 moves, 2 within par + 40%, otherwise 1.
// Using the extra tube caps the level at 2 stars.
export function starsFor(moves: number, par: number, usedExtra = false): number {
  let s = 1;
  if (moves <= par + 2) s = 3;
  else if (moves <= Math.ceil(par * 1.4) + 2) s = 2;
  return usedExtra ? Math.min(s, 2) : s;
}
