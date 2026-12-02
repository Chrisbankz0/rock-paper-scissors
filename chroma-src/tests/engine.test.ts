import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { type Puzzle, clone, pourAmount, applyMove, undoMove, isSolved, legalMoves, stateKey, validatePuzzle, topRun } from '../src/engine/tubes.ts';
import { solve, hint } from '../src/engine/solver.ts';
import { generate, deal } from '../src/engine/generator.ts';
import { makeRng, hashSeed } from '../src/engine/rng.ts';
import { levelSpec, starsFor, LEVEL_COUNT, isTight, moveLimit } from '../src/engine/levels.ts';
import { TUTORIAL_PUZZLE, TUTORIAL_PAR, tutorialMoves } from '../src/engine/tutorial.ts';
import { Game } from '../src/engine/game.ts';

const P = (tubes: number[][], cap = 4): Puzzle => ({ cap, tubes });

test('pour onto an empty tube moves the whole top run', () => {
  const p = P([[0, 1, 1], []]);
  assert.equal(topRun(p.tubes[0]), 2);
  assert.equal(pourAmount(p, 0, 1), 2);
  applyMove(p, 0, 1);
  assert.deepEqual(p.tubes, [[0], [1, 1]]);
});

test('pour onto a different colour to dig (only room matters)', () => {
  const p = P([[0, 1], [2], [3, 1, 2, 2]]);
  assert.equal(pourAmount(p, 0, 1), 1, 'a different colour is fine');
  assert.equal(pourAmount(p, 0, 2), 0, 'a full tube is not');
  assert.equal(applyMove(p, 0, 2), null);
  assert.deepEqual(p.tubes, [[0, 1], [2], [3, 1, 2, 2]], 'refused move changes nothing');
  applyMove(p, 0, 1);
  assert.deepEqual(p.tubes, [[0], [2, 1], [3, 1, 2, 2]], 'the 0 underneath is dug out');
});

test('capacity limits how much is poured', () => {
  const p = P([[0, 2, 2, 2], [1, 1, 2]]);
  assert.equal(pourAmount(p, 0, 1), 1);
  applyMove(p, 0, 1);
  assert.deepEqual(p.tubes, [[0, 2, 2], [1, 1, 2, 2]]);
  assert.equal(pourAmount(p, 0, 1), 0, 'full tube takes nothing');
});

test('cannot pour from an empty tube or into itself', () => {
  const p = P([[], [1]]);
  assert.equal(pourAmount(p, 0, 1), 0);
  assert.equal(pourAmount(p, 1, 1), 0);
});

test('undo restores the exact previous state', () => {
  const p = P([[0, 1, 1], [2, 1], []]);
  const before = clone(p);
  const m1 = applyMove(p, 0, 2)!;
  const m2 = applyMove(p, 1, 2)!;
  undoMove(p, m2); undoMove(p, m1);
  assert.deepEqual(p, before);
});

test('win detection', () => {
  assert.equal(isSolved(P([[0, 0, 0, 0], [], [1, 1, 1, 1]])), true);
  assert.equal(isSolved(P([[0, 0, 0], [0], [1, 1, 1, 1]])), false, 'split colour is not solved');
  assert.equal(isSolved(P([[0, 0, 1, 1], [1, 1, 0, 0]])), false);
});

test('state key ignores tube order', () => {
  assert.equal(stateKey(P([[0, 1], [], [1, 0]])), stateKey(P([[1, 0], [0, 1], []])));
});

test('validatePuzzle catches bad decks', () => {
  assert.equal(validatePuzzle(P([[0, 0, 0, 0], []])), null);
  assert.match(validatePuzzle(P([[0, 0, 0], [0, 0]]))!, /appears 5/);
  assert.match(validatePuzzle(P([[0, 0, 0, 0, 0]]))!, /capacity/);
});

test('solver finds a solution that really solves the puzzle', () => {
  const p = P([[0, 1, 0, 1], [1, 0, 1, 0], [], []]);
  const s = solve(p)!;
  assert.ok(s, 'solvable');
  const q = clone(p);
  for (const [f, t] of s.moves) assert.ok(applyMove(q, f, t), 'every move is legal');
  assert.ok(isSolved(q));
});

test('solver reports an impossible puzzle as unsolvable', () => {
  // two colours interleaved, no free space at all: no move is possible
  const p = P([[0, 1, 0, 1], [1, 0, 1, 0]]);
  assert.equal(legalMoves(p).length, 0);
  assert.equal(solve(p), null);
});

test('hint gives a legal move that keeps the puzzle solvable', () => {
  const p = P([[0, 1, 2, 0], [1, 2, 0, 1], [2, 0, 1, 2], [], []]);
  const h = hint(p)!;
  assert.ok(h);
  const q = clone(p);
  assert.ok(applyMove(q, h[0], h[1]));
  assert.ok(solve(q));
});

test('rng is deterministic for the same seed', () => {
  const a = makeRng(42), b = makeRng(42);
  for (let i = 0; i < 20; i++) assert.equal(a(), b());
  assert.notEqual(makeRng(1)(), makeRng(2)());
  assert.equal(hashSeed('2026-12-01'), hashSeed('2026-12-01'));
  assert.notEqual(hashSeed('2026-12-01'), hashSeed('2026-12-02'));
});

test('generator is deterministic and its levels are solvable', () => {
  const spec = { colors: 5, empty: 2, cap: 4 };
  const a = generate(spec, 123), b = generate(spec, 123);
  assert.deepEqual(a, b, 'same seed, same level');
  assert.equal(validatePuzzle(a.puzzle), null);
  const s = solve(a.puzzle)!;
  const q = clone(a.puzzle);
  for (const [f, t] of s.moves) applyMove(q, f, t);
  assert.ok(isSolved(q));
});

test('deal uses every colour exactly cap times', () => {
  const p = deal({ colors: 7, empty: 2, cap: 4 }, makeRng(9));
  assert.equal(p.tubes.length, 9);
  assert.equal(validatePuzzle(p), null);
});

test('all 100 shipped levels are valid, match the curve and are solvable', () => {
  const levels = JSON.parse(readFileSync(new URL('../src/data/levels.json', import.meta.url), 'utf8'));
  assert.equal(levels.length, LEVEL_COUNT);
  for (const L of levels) {
    const p = P(L.tubes, L.cap);
    assert.equal(validatePuzzle(p), null, `level ${L.n} valid`);
    const spec = levelSpec(L.n);
    if (L.n > 1) assert.equal(p.tubes.length, spec.colors + spec.empty, `level ${L.n} tube count`);
    assert.equal(isSolved(p), false, `level ${L.n} not already solved`);
    const s = solve(p);
    assert.ok(s, `level ${L.n} solvable`);
    const q = clone(p);
    for (const [f, t] of s!.moves) assert.ok(applyMove(q, f, t));
    assert.ok(isSolved(q), `level ${L.n} solution checks out`);
  }
});

test('stars', () => {
  assert.equal(starsFor(10, 10), 3);
  assert.equal(starsFor(11, 10), 3, 'par + 1 still 3 stars');
  assert.equal(starsFor(12, 10), 2);
  assert.equal(starsFor(14, 10), 2);
  assert.equal(starsFor(15, 10), 1);
  assert.equal(starsFor(40, 10), 1);
  assert.equal(starsFor(10, 10, true), 2, 'extra tube caps at 2 stars');
  assert.equal(starsFor(40, 10, true), 1);
});

// ---- Game session (history, extra tube, save/restore) ----

test('game: move history, undo and move count', () => {
  const g = new Game(P([[0, 1, 1], [1, 0, 0], [0, 1], []]), 5);
  assert.equal(g.pour(0, 3), true);
  assert.equal(g.moves, 1);
  assert.equal(g.pour(0, 0), false, 'invalid move is refused');
  assert.equal(g.moves, 1, 'invalid move is not counted');
  assert.equal(g.undo(), true);
  assert.equal(g.moves, 1, 'undo does not lower the move count');
  assert.deepEqual(g.puzzle.tubes, [[0, 1, 1], [1, 0, 0], [0, 1], []]);
  assert.equal(g.undo(), false, 'nothing left to undo');
});

test('game: extra tube can be added once', () => {
  const g = new Game(P([[0, 1, 0, 1], [1, 0, 1, 0]]), 0);
  assert.equal(g.addTube(), true);
  assert.equal(g.puzzle.tubes.length, 3);
  assert.equal(g.addTube(), false);
  assert.ok(solve(g.puzzle), 'now solvable');
});

test('game: restart goes back to the start', () => {
  const start = P([[0, 1, 1], [1, 0, 0], [0, 1], []]);
  const g = new Game(start, 5);
  g.pour(0, 3); g.addTube();
  g.restart();
  assert.deepEqual(g.puzzle, start);
  assert.equal(g.moves, 0);
  assert.equal(g.extraUsed, false);
});

test('game: save and restore round-trips exactly', () => {
  const g = new Game(P([[0, 1, 1], [1, 0, 0], [0, 1], []]), 5);
  g.pour(0, 3); g.pour(1, 0);
  const h = Game.fromSave(JSON.parse(JSON.stringify(g.save())));
  assert.deepEqual(h.puzzle, g.puzzle);
  assert.equal(h.moves, g.moves);
  assert.equal(h.undo(), true, 'history survives');
  g.undo();
  assert.deepEqual(h.puzzle, g.puzzle);
});

test('game: win is detected after the last pour', () => {
  const g = new Game(P([[0, 0, 0, 1], [1, 1, 1, 0], []]), 3);
  for (const [f, t] of solve(g.puzzle)!.moves) g.pour(f, t);
  assert.equal(g.won, true);
});

// ---- Difficulty & tutorial ----
test('tutorial: the guided steps solve level 1 in par, starting with a dig', () => {
  const p = clone(TUTORIAL_PUZZLE);
  const moves = tutorialMoves();
  const [f0, t0] = moves[0];
  assert.notEqual(p.tubes[f0].at(-1), p.tubes[t0].at(-1), 'first pour lands on a different colour');
  assert.ok(p.tubes[t0].length > 0);
  for (const [f, t] of moves) assert.ok(applyMove(p, f, t), `step ${f}->${t} legal`);
  assert.ok(isSolved(p));
  assert.equal(moves.length, TUTORIAL_PAR);
  assert.ok(moves.length <= moveLimit(TUTORIAL_PAR));
  const levels = JSON.parse(readFileSync(new URL('../src/data/levels.json', import.meta.url), 'utf8'));
  assert.deepEqual(levels[0].tubes, TUTORIAL_PUZZLE.tubes, 'level 1 is the tutorial');
});

test('difficulty: tight levels have one spare tube, colours climb, every level has a move limit', () => {
  const levels = JSON.parse(readFileSync(new URL('../src/data/levels.json', import.meta.url), 'utf8'));
  for (const L of levels.slice(1)) {
    const empties = L.tubes.filter((t: number[]) => !t.length).length;
    assert.equal(empties, isTight(L.n) ? 1 : 2, `level ${L.n} spare tubes`);
  }
  assert.equal(levelSpec(63).colors, 12);
  assert.equal(moveLimit(10), 14);
  assert.equal(moveLimit(30), 40);
  // the solver's own solution always fits in the limit, so every level can be won
  for (const L of levels) assert.ok(L.par <= moveLimit(L.par));
});

test('fuzz: pours never overflow a tube and never lose or invent a layer', () => {
  const rng = makeRng(5);
  for (let g = 0; g < 300; g++) {
    const p = deal({ colors: 3 + (g % 10), empty: 2, cap: 4 }, rng);
    for (let s = 0; s < 60; s++) {
      const a = Math.floor(rng() * p.tubes.length), b = Math.floor(rng() * p.tubes.length);
      const ta = p.tubes[a].length ? p.tubes[a][p.tubes[a].length - 1] : -1;
      const room = p.cap - p.tubes[b].length;
      const m = applyMove(p, a, b);
      if (m) assert.ok(m.n >= 1 && m.n <= room && m.color === ta, 'pour moved the top colour into free room');
      else assert.ok(a === b || ta === -1 || room === 0, 'a pour with room was refused');
      assert.equal(validatePuzzle(p), null);
    }
  }
});
