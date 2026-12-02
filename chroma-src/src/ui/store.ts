// Progress and settings, saved on this device only (localStorage key "chroma.v1").
// New fields get defaults when an older save is loaded, so nobody loses progress on updates.
import type { GameSave } from '../engine/game.ts';
import { START_COINS } from '../engine/economy.ts';

export interface Data {
  v: 1;
  done: number;                       // highest Classic level finished (done+1 is unlocked)
  stars: Record<number, number>;
  best: Record<number, number>;       // fewest moves per level
  sound: boolean; music: boolean; vibe: boolean; symbols: boolean;
  seenHelp: boolean;
  current: { level: number; save: GameSave } | null;   // Classic level in progress
  coins: number;
  daily: { last: string | null; streak: number; best: number; count: number; save: { key: string; save: GameSave } | null };
  endless: { solved: number; seed: number; save: GameSave | null };
  ach: Record<string, number>;        // achievement id -> time unlocked
  flags: { cleanWin: boolean; underPar: boolean; fastWin: boolean; wizard: boolean };
  challenge: { done: number; stars: Record<number, number>; best: Record<number, number>; seen: Record<number, boolean>; save: { n: number; save: GameSave } | null };
}

const KEY = 'chroma.v1';
const newSeed = () => (Math.random() * 2 ** 32) >>> 0;
const defaults = (): Data => ({
  v: 1, done: 0, stars: {}, best: {}, sound: true, music: true, vibe: true, symbols: false, seenHelp: false, current: null,
  coins: START_COINS,
  daily: { last: null, streak: 0, best: 0, count: 0, save: null },
  endless: { solved: 0, seed: newSeed(), save: null },
  ach: {},
  flags: { cleanWin: false, underPar: false, fastWin: false, wizard: false },
  challenge: { done: 0, stars: {}, best: {}, seen: {}, save: null },
});

export function load(): Data {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (d && d.v === 1) {
      const def = defaults();
      return { ...def, ...d, daily: { ...def.daily, ...d.daily }, endless: { ...def.endless, ...d.endless }, flags: { ...def.flags, ...d.flags }, challenge: { ...def.challenge, ...d.challenge }, ach: d.ach || {} };
    }
  } catch { /* storage blocked or corrupt: start fresh */ }
  return defaults();
}

export function persist(d: Data): void {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* private mode: progress lives for this visit only */ }
}

export function wipe(): Data {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  return defaults();
}

export { newSeed };
