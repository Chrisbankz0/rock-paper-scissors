// Level 1 is a guided lesson. The player can only tap the highlighted tube. It teaches the key trick:
// you may pour onto a DIFFERENT colour to dig out what's underneath. In this puzzle every shortest
// solution starts with exactly that kind of pour.
import type { Puzzle } from './tubes.ts';

export const TUTORIAL_PUZZLE: Puzzle = { cap: 4, tubes: [[0, 0, 1], [0, 1, 1, 1], [0]] };
export const TUTORIAL_PAR = 5;

export type StepKind = 'select' | 'pour';
export interface Step { tube: number; kind: StepKind; text: string }

export const TUTORIAL_STEPS: Step[] = [
  { tube: 2, kind: 'select', text: 'Tap this tube to pick up its colour.' },
  { tube: 0, kind: 'pour', text: 'Pour it here, on top of a DIFFERENT colour. That\'s allowed, and it empties a tube!' },
  { tube: 1, kind: 'select', text: 'Now pick up these three. Same colours touching move together.' },
  { tube: 2, kind: 'pour', text: 'Pour them into the empty tube.' },
  { tube: 0, kind: 'select', text: 'You uncovered more! Pick this one up again…' },
  { tube: 1, kind: 'pour', text: '…and pour it onto its own colour.' },
  { tube: 0, kind: 'select', text: 'Pick up the colour you dug out.' },
  { tube: 2, kind: 'pour', text: 'Finish this tube.' },
  { tube: 0, kind: 'select', text: 'Last one. Watch the counter: every level has a move limit!' },
  { tube: 1, kind: 'pour', text: 'Pour it to finish!' },
];

// Plays the steps on the engine to check the lesson really works (used by the tests).
export function tutorialMoves(): [number, number][] {
  const out: [number, number][] = [];
  let from = -1;
  for (const s of TUTORIAL_STEPS) {
    if (s.kind === 'select') from = s.tube;
    if (s.kind === 'pour') { out.push([from, s.tube]); from = -1; }
  }
  return out;
}
