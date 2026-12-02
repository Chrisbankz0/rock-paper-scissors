// Finds a solution with a weighted best-first search. Used to (1) prove generated levels can be
// solved, (2) rate how hard they are, and (3) power the in-game Hint button.
import { type Puzzle, clone, applyMove, isSolved, legalMoves, stateKey, isUniform } from './tubes.ts';

export interface Solution { moves: [number, number][]; explored: number }

// Rough distance to solved: colour changes inside tubes, plus colours spread over several tubes.
export function heuristic(p: Puzzle): number {
  let h = 0;
  const homes = new Map<number, number>();
  for (const t of p.tubes) {
    for (let i = 1; i < t.length; i++) if (t[i] !== t[i - 1]) h++;
    for (const c of new Set(t)) homes.set(c, (homes.get(c) || 0) + 1);
  }
  for (const n of homes.values()) h += n - 1;
  return h;
}

interface Node { p: Puzzle; g: number; f: number; parent: Node | null; move: [number, number] | null }

class Heap {
  items: Node[] = [];
  get size() { return this.items.length; }
  push(n: Node) {
    const a = this.items; a.push(n);
    let i = a.length - 1;
    while (i > 0) { const j = (i - 1) >> 1; if (a[j].f <= a[i].f) break; [a[i], a[j]] = [a[j], a[i]]; i = j; }
  }
  pop(): Node {
    const a = this.items, top = a[0], last = a.pop() as Node;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]]; i = m;
      }
    }
    return top;
  }
}

// Returns the moves that solve the puzzle (in the puzzle's own tube numbers), or null if none was
// found within `budget` states. `weight` trades solution length for speed (1 = shortest, higher = faster).
// The budget caps states STORED, not just expanded: with free pouring each position has ~100 moves,
// so counting only expanded states could pile up millions in memory (and freeze a phone).
export function solve(start: Puzzle, budget = 150000, weight = 2): Solution | null {
  if (isSolved(start)) return { moves: [], explored: 0 };
  const seen = new Map<string, number>();
  const open = new Heap();
  open.push({ p: clone(start), g: 0, f: weight * heuristic(start), parent: null, move: null });
  seen.set(stateKey(start), 0);
  let explored = 0;
  while (open.size && seen.size < budget) {
    const node = open.pop();
    explored++;
    for (const [from, to] of legalMoves(node.p, true)) {
      const q = clone(node.p);
      applyMove(q, from, to);
      const k = stateKey(q), g = node.g + 1;
      const prev = seen.get(k);
      if (prev !== undefined && prev <= g) continue;
      seen.set(k, g);
      const child: Node = { p: q, g, f: g + weight * heuristic(q), parent: node, move: [from, to] };
      if (isSolved(q)) {
        const moves: [number, number][] = [];
        for (let n: Node | null = child; n && n.move; n = n.parent) moves.unshift(n.move);
        return { moves, explored };
      }
      open.push(child);
    }
  }
  return null;
}

// The next move towards a solution from the current position, or null if the position is stuck.
export function hint(p: Puzzle, budget = 60000): [number, number] | null {
  const s = solve(p, budget, 3);
  return s && s.moves.length ? s.moves[0] : null;
}

// True when no move at all is possible (a dead end without undo or an extra tube).
export function isStuck(p: Puzzle): boolean {
  return !isSolved(p) && legalMoves(p).filter(([f]) => !isUniform(p.tubes[f]) || p.tubes[f].length < p.cap).length === 0;
}
