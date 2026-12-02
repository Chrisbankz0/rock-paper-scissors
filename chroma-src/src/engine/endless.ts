// Endless mode: a never-ending run of fresh puzzles that slowly get harder.
import { generate, type Generated, type Spec } from './generator.ts';

// 4 colours to start, one more every 3 puzzles solved, up to 12.
export function endlessSpec(solved: number): Spec {
  return { colors: Math.min(12, 4 + Math.floor(solved / 3)), empty: 2, cap: 4 };
}

export function endlessPuzzle(solved: number, seed: number): Generated {
  const spec = endlessSpec(solved);
  return generate(spec, seed, Math.round(spec.colors * 2.4), 150000, 60, 3);
}
