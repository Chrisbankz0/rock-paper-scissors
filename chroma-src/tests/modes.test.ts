import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clone, applyMove, isSolved, validatePuzzle, colorsIn } from '../src/engine/tubes.ts';
import { solve } from '../src/engine/solver.ts';
import { dateKey, shiftKey, dailySpec, dailyPuzzle, nextStreak, liveStreak } from '../src/engine/daily.ts';
import { endlessSpec, endlessPuzzle } from '../src/engine/endless.ts';
import { classicReward, challengeReward, dailyReward, endlessReward, canAfford, HINT_COST, TUBE_COST, START_COINS } from '../src/engine/economy.ts';
import { ACHIEVEMENTS, newlyUnlocked, progressOf, type Stats } from '../src/engine/achievements.ts';
import { Game } from '../src/engine/game.ts';

const solvable = (p: { cap: number; tubes: number[][] }) => {
  const s = solve(p);
  if (!s) return false;
  const q = clone(p);
  for (const [f, t] of s.moves) if (!applyMove(q, f, t)) return false;
  return isSolved(q);
};

// ---- Daily ----
test('daily: date keys and day arithmetic', () => {
  assert.equal(dateKey(new Date(2026, 11, 2)), '2026-12-02');
  assert.equal(shiftKey('2026-12-01', -1), '2026-11-30');
  assert.equal(shiftKey('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftKey('2028-03-01', -1), '2028-02-29', 'leap year');
});

test('daily: the same date always gives the same puzzle', () => {
  const a = dailyPuzzle('2026-12-02'), b = dailyPuzzle('2026-12-02');
  assert.deepEqual(a, b);
  assert.notDeepEqual(dailyPuzzle('2026-12-03').puzzle, a.puzzle, 'next day is different');
});

test('daily: a month of puzzles are valid, solvable and follow the weekly curve', () => {
  for (let i = 0; i < 31; i++) {
    const key = shiftKey('2026-12-01', i);
    const g = dailyPuzzle(key);
    assert.equal(validatePuzzle(g.puzzle), null, key);
    assert.equal(colorsIn(g.puzzle), dailySpec(key).colors, key);
    assert.ok(solvable(g.puzzle), `${key} solvable`);
  }
  assert.equal(dailySpec('2026-11-30').colors, 7, 'Monday');
  assert.equal(dailySpec('2026-12-06').colors, 10, 'Sunday');
});

test('daily: streaks', () => {
  assert.equal(nextStreak(null, 0, '2026-12-02'), 1);
  assert.equal(nextStreak('2026-12-01', 4, '2026-12-02'), 5, 'yesterday continues');
  assert.equal(nextStreak('2026-11-29', 4, '2026-12-02'), 1, 'gap resets');
  assert.equal(nextStreak('2026-12-02', 4, '2026-12-02'), 4, 'same day does not double count');
  assert.equal(liveStreak('2026-12-01', 4, '2026-12-02'), 4);
  assert.equal(liveStreak('2026-11-30', 4, '2026-12-02'), 0);
});

// ---- Endless ----
test('endless: difficulty ramps up and caps at 12 colours', () => {
  assert.equal(endlessSpec(0).colors, 4);
  assert.equal(endlessSpec(3).colors, 5);
  assert.equal(endlessSpec(500).colors, 12);
});

test('endless: puzzles are deterministic per seed and solvable', () => {
  for (const solved of [0, 5, 12, 30]) {
    const a = endlessPuzzle(solved, 1000 + solved), b = endlessPuzzle(solved, 1000 + solved);
    assert.deepEqual(a, b);
    assert.equal(colorsIn(a.puzzle), endlessSpec(solved).colors);
    assert.ok(solvable(a.puzzle));
  }
});

// ---- Coins ----
test('coins: rewards and costs', () => {
  assert.equal(START_COINS, 100);
  assert.equal(classicReward(0, 3, true), 25);
  assert.equal(classicReward(1, 3, false), 10, 'replay pays for improvement');
  assert.equal(classicReward(3, 2, false), 0, 'worse replay pays nothing');
  assert.equal(challengeReward(0, 2, true), 40);
  assert.equal(challengeReward(2, 3, false), 10);
  assert.equal(dailyReward(1), 50);
  assert.equal(dailyReward(3), 70);
  assert.equal(dailyReward(40), 100, 'streak bonus capped');
  assert.equal(endlessReward(3), 14);
  assert.ok(canAfford(HINT_COST, HINT_COST));
  assert.ok(!canAfford(TUBE_COST - 1, TUBE_COST));
});

// ---- Achievements ----
const base: Stats = { levelsDone: 0, totalStars: 0, dailyDone: 0, dailyBestStreak: 0, endlessSolved: 0, coins: 0, challengesDone: 0, cleanWin: false, underPar: false, fastWin: false, wizard: false };

test('achievements: ids are unique and unlock at their goal', () => {
  assert.equal(new Set(ACHIEVEMENTS.map(a => a.id)).size, ACHIEVEMENTS.length);
  assert.deepEqual(newlyUnlocked(base, {}), []);
  const s = { ...base, levelsDone: 10, totalStars: 30 };
  assert.deepEqual(newlyUnlocked(s, {}).map(a => a.id), ['first', 'ten']);
  assert.deepEqual(newlyUnlocked(s, { first: 1 }).map(a => a.id), ['ten'], 'already earned ones are skipped');
  assert.deepEqual(newlyUnlocked({ ...base, wizard: true, coins: 1000 }, {}).map(a => a.id), ['wizard', 'rich']);
});

test('achievements: progress is a fraction capped at 1', () => {
  const ten = ACHIEVEMENTS.find(a => a.id === 'ten')!;
  assert.equal(progressOf(ten, { ...base, levelsDone: 5 }), 0.5);
  assert.equal(progressOf(ten, { ...base, levelsDone: 50 }), 1);
});

// ---- Game help tracking ----
test('game: tracks undo and hint use, and resets them on restart', () => {
  const g = new Game({ cap: 4, tubes: [[0, 1, 1], [1, 0, 0], [0, 1], []] }, 5);
  assert.equal(g.unaided, true);
  g.pour(0, 3); g.undo(); g.hints++;
  assert.equal(g.undos, 1);
  assert.equal(g.unaided, false);
  const h = Game.fromSave(JSON.parse(JSON.stringify(g.save())));
  assert.equal(h.undos, 1); assert.equal(h.hints, 1);
  g.restart();
  assert.equal(g.unaided, true);
});
