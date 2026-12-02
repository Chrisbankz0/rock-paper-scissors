// Core rules of Chroma Sort. No drawing or browser code here, so it can be tested on its own.
//
// A puzzle is a list of tubes. Each tube is a list of colour ids from bottom to top, and every
// tube holds at most `cap` layers. You pour the top colour of one tube onto ANY other tube that has
// room, even onto a different colour; that's how you dig out the colours underneath. All touching
// layers of the top colour move together, as many as fit. The puzzle is solved when every tube is
// either empty or full of one colour. Every level has a move limit, so digging has to be planned.
//
// Challenge puzzles can also have:
//   hidden[t][i]  the layer is a mystery until it reaches the top of its tube (it then stays shown)
//   frozen[t]     the tube is frozen until a full tube of that colour exists (-1 = not frozen)
//   only[t]       the tube accepts only that colour (-1 = any colour)

export type Tube = number[];
export interface Puzzle { cap: number; tubes: Tube[]; hidden?: boolean[][]; frozen?: number[]; only?: number[] }
export interface Move { from: number; to: number; n: number; color: number }

export const clone = (p: Puzzle): Puzzle => {
  const q: Puzzle = { cap: p.cap, tubes: p.tubes.map(t => t.slice()) };
  if (p.hidden) q.hidden = p.hidden.map(h => h.slice());
  if (p.frozen) q.frozen = p.frozen.slice();
  if (p.only) q.only = p.only.slice();
  return q;
};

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
export const isFrozen = (p: Puzzle, i: number): boolean => !!p.frozen && p.frozen[i] >= 0;
export const onlyColor = (p: Puzzle, i: number): number => (p.only ? p.only[i] : -1);

// How many layers a pour from `from` to `to` would move (0 means the move isn't allowed).
export function pourAmount(p: Puzzle, from: number, to: number): number {
  if (from === to) return 0;
  const a = p.tubes[from], b = p.tubes[to];
  if (!a || !b || !a.length) return 0;
  if (isFrozen(p, from) || isFrozen(p, to)) return 0;
  const only = onlyColor(p, to);
  if (only >= 0 && topColor(a) !== only) return 0;
  const space = p.cap - b.length;
  if (space <= 0) return 0;
  return Math.min(topRun(a), space);
}

export const canPour = (p: Puzzle, from: number, to: number): boolean => pourAmount(p, from, to) > 0;

// After a pour: reveal mystery layers that reached the top, and thaw tubes whose colour is done.
// Returns the tubes that thawed (so the game can celebrate it).
export function settle(p: Puzzle): number[] {
  if (p.hidden) p.tubes.forEach((t, i) => { if (t.length) p.hidden![i][t.length - 1] = false; });
  const thawed: number[] = [];
  if (p.frozen) {
    const done = new Set(p.tubes.filter(t => isComplete(t, p.cap)).map(t => t[0]));
    p.frozen.forEach((c, i) => { if (c >= 0 && done.has(c)) { p.frozen![i] = -1; thawed.push(i); } });
    if (thawed.length && p.hidden) settle(p);
  }
  return thawed;
}

// Pours in place. Returns the move (for undo), or null if it isn't allowed.
export function applyMove(p: Puzzle, from: number, to: number): Move | null {
  const n = pourAmount(p, from, to);
  if (!n) return null;
  const color = topColor(p.tubes[from]);
  for (let i = 0; i < n; i++) {
    p.tubes[to].push(p.tubes[from].pop() as number);
    if (p.hidden) p.hidden[to].push(p.hidden[from].pop() as boolean);
  }
  settle(p);
  return { from, to, n, color };
}

// Reverses a move made with applyMove. Layers already revealed and tubes already thawed stay that way.
export function undoMove(p: Puzzle, m: Move): void {
  for (let i = 0; i < m.n; i++) {
    p.tubes[m.from].push(p.tubes[m.to].pop() as number);
    if (p.hidden) p.hidden[m.from].push(p.hidden[m.to].pop() as boolean);
  }
}

export function isSolved(p: Puzzle): boolean {
  return p.tubes.every(t => t.length === 0 || isComplete(t, p.cap));
}

const plainEmpty = (p: Puzzle, i: number) => !p.tubes[i].length && !isFrozen(p, i) && onlyColor(p, i) < 0;

// Every allowed move. With `useful` set, skips moves that can never help:
// pouring out of a finished tube, or moving a single-colour tube into a plain empty one.
export function legalMoves(p: Puzzle, useful = false): [number, number][] {
  const out: [number, number][] = [];
  let firstEmpty = -1;
  for (let i = 0; i < p.tubes.length; i++) if (plainEmpty(p, i)) { firstEmpty = i; break; }
  for (let from = 0; from < p.tubes.length; from++) {
    const a = p.tubes[from];
    if (!a.length) continue;
    if (useful && isComplete(a, p.cap)) continue;
    for (let to = 0; to < p.tubes.length; to++) {
      if (!canPour(p, from, to)) continue;
      if (useful && plainEmpty(p, to)) {
        if (isUniform(a) && onlyColor(p, from) < 0) continue;   // just moves a one-colour stack around
        if (to !== firstEmpty) continue;                          // all plain empty tubes are the same
      }
      out.push([from, to]);
    }
  }
  return out;
}

// A string that is the same for any two puzzles that only differ in tube order.
export function stateKey(p: Puzzle): string {
  return p.tubes.map((t, i) => (p.frozen && p.frozen[i] >= 0 ? `f${p.frozen[i]}` : '') + (p.only && p.only[i] >= 0 ? `o${p.only[i]}` : '') + ':' + t.join(',')).sort().join('|');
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
  if (p.hidden && (p.hidden.length !== p.tubes.length || p.hidden.some((h, i) => h.length !== p.tubes[i].length))) return 'hidden map does not match';
  if (p.frozen && p.frozen.length !== p.tubes.length) return 'frozen list does not match';
  if (p.only && p.only.length !== p.tubes.length) return 'only list does not match';
  return null;
}

export const colorsIn = (p: Puzzle): number => new Set(p.tubes.flat()).size;
export const completedTubes = (p: Puzzle): number => p.tubes.filter(t => isComplete(t, p.cap)).length;
