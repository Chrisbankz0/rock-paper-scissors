// Core rules of Chroma Sort. No drawing or browser code here, so it can be tested on its own.
//
// A puzzle is a list of tubes. Each tube is a list of colour ids from bottom to top, and every
// tube holds at most `cap` layers. You pour the top colour of one tube onto another tube whose
// top is the same colour (or that is empty). All touching layers of that colour move together,
// as many as fit. The puzzle is solved when every tube is either empty or full of one colour.

export type Tube = number[];
export interface Puzzle { cap: number; tubes: Tube[] }
export interface Move { from: number; to: number; n: number; color: number }

export const clone = (p: Puzzle): Puzzle => ({ cap: p.cap, tubes: p.tubes.map(t => t.slice()) });

export const topColor = (t: Tube): number => (t.length ? t[t.length - 1] : -1);

// How many layers of the top colour sit together at the top of a tube.
export function topRun(t: Tube): number {
  if (!t.length) return 0;
  const c = t[t.length - 1];
  let n = 0;
  for (let i = t.length - 1; i >= 0 && t[i] === c; i--) n++;
  return n;
}

export const isUniform = (t: Tube): boolean => t.length > 0 && t.every(c => c === t[0]);
export const isComplete = (t: Tube, cap: number): boolean => t.length === cap && isUniform(t);

// How many layers a pour from `from` to `to` would move (0 means the move isn't allowed).
export function pourAmount(p: Puzzle, from: number, to: number): number {
  if (from === to) return 0;
  const a = p.tubes[from], b = p.tubes[to];
  if (!a || !b || !a.length) return 0;
  const space = p.cap - b.length;
  if (space <= 0) return 0;
  if (b.length && topColor(b) !== topColor(a)) return 0;
  return Math.min(topRun(a), space);
}

export const canPour = (p: Puzzle, from: number, to: number): boolean => pourAmount(p, from, to) > 0;

// Pours in place. Returns the move (for undo), or null if it isn't allowed.
export function applyMove(p: Puzzle, from: number, to: number): Move | null {
  const n = pourAmount(p, from, to);
  if (!n) return null;
  const color = topColor(p.tubes[from]);
  for (let i = 0; i < n; i++) p.tubes[to].push(p.tubes[from].pop() as number);
  return { from, to, n, color };
}

// Reverses a move made with applyMove.
export function undoMove(p: Puzzle, m: Move): void {
  for (let i = 0; i < m.n; i++) p.tubes[m.from].push(p.tubes[m.to].pop() as number);
}

export function isSolved(p: Puzzle): boolean {
  return p.tubes.every(t => t.length === 0 || isComplete(t, p.cap));
}

// Every allowed move. With `useful` set, skips moves that can never help:
// pouring out of a finished tube, or moving a single-colour tube into an empty one.
export function legalMoves(p: Puzzle, useful = false): [number, number][] {
  const out: [number, number][] = [];
  let firstEmpty = -1;
  p.tubes.forEach((t, i) => { if (!t.length && firstEmpty < 0) firstEmpty = i; });
  for (let from = 0; from < p.tubes.length; from++) {
    const a = p.tubes[from];
    if (!a.length) continue;
    if (useful && isComplete(a, p.cap)) continue;
    for (let to = 0; to < p.tubes.length; to++) {
      if (!canPour(p, from, to)) continue;
      const b = p.tubes[to];
      if (useful && !b.length) {
        if (isUniform(a)) continue;            // just moves a finished-looking stack around
        if (to !== firstEmpty) continue;       // all empty tubes are the same
      }
      out.push([from, to]);
    }
  }
  return out;
}

// A string that is the same for any two puzzles that only differ in tube order.
export function stateKey(p: Puzzle): string {
  return p.tubes.map(t => t.join(',')).sort().join('|');
}

// Checks a puzzle is well formed: every colour appears exactly `cap` times and no tube overflows.
export function validatePuzzle(p: Puzzle): string | null {
  if (!Number.isInteger(p.cap) || p.cap < 1) return 'bad capacity';
  const counts = new Map<number, number>();
  for (const t of p.tubes) {
    if (t.length > p.cap) return 'a tube is over capacity';
    for (const c of t) counts.set(c, (counts.get(c) || 0) + 1);
  }
  for (const [c, n] of counts) if (n !== p.cap) return `colour ${c} appears ${n} times`;
  return null;
}

export const colorsIn = (p: Puzzle): number => new Set(p.tubes.flat()).size;
export const completedTubes = (p: Puzzle): number => p.tubes.filter(t => isComplete(t, p.cap)).length;
