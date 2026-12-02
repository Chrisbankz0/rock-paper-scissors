import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { type Puzzle, clone, pourAmount, applyMove, undoMove, isSolved, validatePuzzle, stateKey, legalMoves } from '../src/engine/tubes.ts';
import { solve, hint } from '../src/engine/solver.ts';
import { challengeSpec, CHALLENGE_COUNT, moveLimitFor, blockOf } from '../src/engine/challenge.ts';
import { Game } from '../src/engine/game.ts';

// ---- Mystery layers ----
test('mystery: a hidden layer is revealed when it reaches the top, and stays revealed', () => {
  const p: Puzzle = { cap: 4, tubes: [[0, 1, 2], [2], []], hidden: [[true, true, false], [false], []] };
  applyMove(p, 0, 1);                        // the 2 leaves, so the 1 is now on top
  assert.deepEqual(p.hidden, [[true, false], [false, false], []]);
  const m = applyMove(p, 0, 2)!;             // the 1 moves away, so the 0 is revealed
  assert.deepEqual(p.hidden![0], [false]);
  undoMove(p, m);
  assert.deepEqual(p.tubes[0], [0, 1]);
  assert.deepEqual(p.hidden![0], [false, false], 'undo does not hide things again');
});

// ---- One-colour tubes ----
test('one-colour tube accepts only its colour', () => {
  const p: Puzzle = { cap: 4, tubes: [[0, 1], [1, 0], []], only: [-1, -1, 1] };
  assert.equal(pourAmount(p, 1, 2), 0, 'colour 0 refused');
  assert.equal(pourAmount(p, 0, 2), 1, 'colour 1 accepted');
});

// ---- Frozen tubes ----
test('frozen tube: no pouring in or out until its colour is complete, then it thaws', () => {
  const p: Puzzle = { cap: 2, tubes: [[1, 0], [0, 1], [1, 0], []], frozen: [-1, -1, 0, -1] };
  assert.equal(pourAmount(p, 2, 3), 0, 'cannot pour out of a frozen tube');
  assert.equal(pourAmount(p, 0, 2), 0, 'cannot pour into a frozen tube');
  applyMove(p, 0, 3);                       // tube 3 = [0]
  assert.equal(p.frozen![2], 0, 'still frozen');
  applyMove(p, 1, 0);                       // tube 0 = [1,1]
  applyMove(p, 1, 3);                       // tube 3 = [0,0]: colour 0 complete
  assert.equal(p.frozen![2], -1, 'thawed');
  assert.ok(pourAmount(p, 2, 1) > 0, 'can pour out now');
});

test('state key tells frozen and one-colour tubes apart from plain ones', () => {
  const a: Puzzle = { cap: 4, tubes: [[0], []], frozen: [1, -1] };
  const b: Puzzle = { cap: 4, tubes: [[0], []] };
  const c: Puzzle = { cap: 4, tubes: [[0], []], only: [-1, 0] };
  assert.notEqual(stateKey(a), stateKey(b));
  assert.notEqual(stateKey(b), stateKey(c));
});

test('solver and hint respect the challenge rules', () => {
  const p: Puzzle = { cap: 4, tubes: [[0, 1, 0, 1], [1, 0, 1, 0], [], []], only: [-1, -1, 0, -1] };
  const s = solve(p)!;
  const q = clone(p);
  for (const [f, t] of s.moves) assert.ok(applyMove(q, f, t), 'legal under the rules');
  assert.ok(isSolved(q));
  const h = hint(p)!;
  assert.ok(pourAmount(p, h[0], h[1]) > 0);
});

test('a frozen tube whose colour can never be finished leaves no way to win', () => {
  // colour 0 is entirely inside the tube that waits for colour 0
  const p: Puzzle = { cap: 2, tubes: [[0, 0], [1, 1], []], frozen: [0, -1, -1] };
  assert.equal(isSolved(p), true, 'already sorted counts as solved');
  const q: Puzzle = { cap: 2, tubes: [[1, 0], [0, 1], []], frozen: [0, -1, -1] };
  assert.equal(solve(q), null);
  assert.ok(legalMoves(q).length > 0, 'moves exist, but none lead to a win');
});

// ---- Move limits ----
test('move limit: counts down, runs out, extra moves, restart', () => {
  const g = new Game({ cap: 4, tubes: [[0, 1, 1], [1, 0, 0], [0, 1], []] }, 5, 2);
  assert.equal(g.movesLeft, 2);
  g.pour(0, 3); g.pour(1, 0);
  assert.equal(g.movesLeft, 0);
  assert.equal(g.outOfMoves, true);
  g.addMoves(5);
  assert.equal(g.outOfMoves, false);
  const h = Game.fromSave(JSON.parse(JSON.stringify(g.save())));
  assert.equal(h.limit, 7, 'bought moves survive a save');
  h.restart();
  assert.equal(h.limit, 2, 'restart goes back to the original limit');
  assert.equal(new Game({ cap: 4, tubes: [[0]] }, 1).movesLeft, Infinity, 'no limit by default');
  assert.equal(moveLimitFor(20), 27);
  assert.equal(moveLimitFor(20, true), 23, 'Move limit stages are tighter');
});

test('extra tube keeps the challenge details in step', () => {
  const g = new Game({ cap: 4, tubes: [[0, 1], []], hidden: [[true, false], []], frozen: [-1, -1], only: [-1, -1] }, 3);
  g.addTube();
  assert.match(validatePuzzle(g.puzzle) || '', /appears/, 'only the colour counts are off in this tiny test deck');
  assert.equal(g.puzzle.hidden!.length, 3);
  assert.equal(g.puzzle.frozen!.length, 3);
  assert.equal(g.puzzle.only!.length, 3);
});

// ---- The shipped challenges ----
test('all 30 challenges are valid, follow their twist, and their stored solution wins within the limit', () => {
  const list = JSON.parse(readFileSync(new URL('../src/data/challenges.json', import.meta.url), 'utf8'));
  assert.equal(list.length, CHALLENGE_COUNT);
  for (const c of list) {
    const spec = challengeSpec(c.n), p: Puzzle = c.puzzle;
    assert.equal(validatePuzzle(p), null, `challenge ${c.n} valid`);
    assert.equal(!!p.hidden, spec.hidden, `challenge ${c.n} hidden`);
    assert.equal((p.frozen || []).filter(f => f >= 0).length, spec.frozen, `challenge ${c.n} frozen`);
    assert.equal((p.only || []).filter(f => f >= 0).length, spec.only, `challenge ${c.n} only`);
    assert.equal(c.limit, moveLimitFor(c.par, spec.limit), `challenge ${c.n} limit`);
    assert.ok(blockOf(c.n));
    const g = new Game(p, c.par, c.limit);
    for (const [f, t] of c.solution) assert.ok(g.pour(f, t), `challenge ${c.n} move legal`);
    assert.ok(g.won, `challenge ${c.n} solved`);
    assert.equal(g.outOfMoves, false);
    assert.ok(c.solution.length <= c.limit, `challenge ${c.n} solution fits the limit`);
  }
});
