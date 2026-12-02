// One play session of a level: the current tubes, the move history (for undo), the move count,
// whether the extra tube was used, and save/restore. Still no drawing code.
import { type Puzzle, type Move, clone, applyMove, undoMove, isSolved, pourAmount } from './tubes.ts';

export interface GameSave { start: Puzzle; puzzle: Puzzle; history: Move[]; moves: number; extraUsed: boolean; par: number; hints?: number; undos?: number; limit?: number; baseLimit?: number }

export class Game {
  start: Puzzle;
  puzzle: Puzzle;
  history: Move[] = [];
  moves = 0;            // every pour counts, even ones you undo later
  extraUsed = false;
  hints = 0;            // hints shown this attempt
  undos = 0;            // undos used this attempt
  limit = 0;            // move limit (0 = none); bought moves raise it
  par: number;

  baseLimit = 0;

  constructor(start: Puzzle, par: number, limit = 0) {
    this.start = clone(start);
    this.puzzle = clone(start);
    this.par = par;
    this.limit = this.baseLimit = limit;
  }

  // Moves left before the limit, or Infinity when there's no limit.
  get movesLeft(): number { return this.limit ? Math.max(0, this.limit - this.moves) : Infinity; }
  // Out of moves without having won.
  get outOfMoves(): boolean { return !!this.limit && this.moves >= this.limit && !this.won; }
  addMoves(n: number): void { if (this.limit) this.limit += n; }

  // True when the level was won with no undo, hint or extra tube.
  get unaided(): boolean { return !this.undos && !this.hints && !this.extraUsed; }

  get won(): boolean { return isSolved(this.puzzle); }
  canPour(from: number, to: number): boolean { return pourAmount(this.puzzle, from, to) > 0; }

  pour(from: number, to: number): boolean {
    const m = applyMove(this.puzzle, from, to);
    if (!m) return false;
    this.history.push(m);
    this.moves++;
    return true;
  }

  lastMove(): Move | null { return this.history[this.history.length - 1] || null; }

  undo(): boolean {
    const m = this.history.pop();
    if (!m) return false;
    undoMove(this.puzzle, m);
    this.undos++;
    return true;
  }

  // Adds one empty tube, once per level.
  addTube(): boolean {
    if (this.extraUsed) return false;
    this.extraUsed = true;
    const p = this.puzzle;
    p.tubes.push([]);
    if (p.hidden) p.hidden.push([]);
    if (p.frozen) p.frozen.push(-1);
    if (p.only) p.only.push(-1);
    return true;
  }

  restart(): void {
    this.puzzle = clone(this.start);
    this.history = [];
    this.moves = 0;
    this.extraUsed = false;
    this.hints = 0;
    this.undos = 0;
    this.limit = this.baseLimit;
  }

  save(): GameSave {
    return { start: clone(this.start), puzzle: clone(this.puzzle), history: this.history.map(m => ({ ...m })), moves: this.moves, extraUsed: this.extraUsed, par: this.par, hints: this.hints, undos: this.undos, limit: this.limit, baseLimit: this.baseLimit };
  }

  static fromSave(s: GameSave): Game {
    const g = new Game(s.start, s.par, s.baseLimit ?? s.limit ?? 0);
    g.limit = s.limit ?? g.limit;
    g.puzzle = clone(s.puzzle);
    g.history = s.history.map(m => ({ ...m }));
    g.moves = s.moves;
    g.extraUsed = s.extraUsed;
    g.hints = s.hints ?? 0;
    g.undos = s.undos ?? 0;
    return g;
  }
}
