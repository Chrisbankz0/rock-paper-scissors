// Level 1 is a guided lesson. The player can only tap the highlighted tube, and one step makes them
// try a wrong pour on purpose so the main rule is learned by doing, not by reading.
import type { Puzzle } from './tubes.ts';

// blue = 0, pink = 1 in the colour list... any two colours work; these are the first two.
export const TUTORIAL_PUZZLE: Puzzle = { cap: 4, tubes: [[0, 0, 0, 1], [1, 1, 1, 0], []] };
export const TUTORIAL_PAR = 3;

export type StepKind = 'select' | 'pour' | 'wrong';
export interface Step { tube: number; kind: StepKind; text: string }

export const TUTORIAL_STEPS: Step[] = [
  { tube: 0, kind: 'select', text: 'Tap this tube to pick up its top colour.' },
  { tube: 2, kind: 'pour', text: 'Now tap the empty tube to pour it in.' },
  { tube: 1, kind: 'select', text: 'Pick up this one.' },
  { tube: 2, kind: 'wrong', text: 'Try pouring it here…' },
  { tube: 0, kind: 'pour', text: 'Pour it onto the matching colour instead.' },
  { tube: 2, kind: 'select', text: 'Pick this one up…' },
  { tube: 1, kind: 'pour', text: '…and pour it onto its colour to finish.' },
];

export const WRONG_LESSON = "You can't do that! You can only pour onto the SAME colour, or into an EMPTY tube.";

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
