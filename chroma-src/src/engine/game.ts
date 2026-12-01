// One play session of a level: the current tubes, the move history (for undo), the move count,
// whether the extra tube was used, and save/restore. Still no drawing code.
import { type Puzzle, type Move, clone, applyMove, undoMove, isSolved, pourAmount } from './tubes.ts';

export interface GameSave { start: Puzzle; puzzle: Puzzle; history: Move[]; moves: number; extraUsed: boolean; par: number }

export class Game {
  start: Puzzle;
  puzzle: Puzzle;
  history: Move[] = [];
  moves = 0;            // every pour counts, even ones you undo later
  extraUsed = false;
  par: number;

  constructor(start: Puzzle, par: number) {
    this.start = clone(start);
    this.puzzle = clone(start);
    this.par = par;
  }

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
    return true;
  }

  // Adds one empty tube, once per level.
  addTube(): boolean {
    if (this.extraUsed) return false;
    this.extraUsed = true;
    this.puzzle.tubes.push([]);
    return true;
  }

  restart(): void {
    this.puzzle = clone(this.start);
    this.history = [];
    this.moves = 0;
    this.extraUsed = false;
  }

  save(): GameSave {
    return { start: clone(this.start), puzzle: clone(this.puzzle), history: this.history.map(m => ({ ...m })), moves: this.moves, extraUsed: this.extraUsed, par: this.par };
  }

  static fromSave(s: GameSave): Game {
    const g = new Game(s.start, s.par);
    g.puzzle = clone(s.puzzle);
    g.history = s.history.map(m => ({ ...m }));
    g.moves = s.moves;
    g.extraUsed = s.extraUsed;
    return g;
  }
}
