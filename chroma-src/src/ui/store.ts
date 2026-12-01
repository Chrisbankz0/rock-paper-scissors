// Progress and settings, saved on this device only (localStorage key "chroma.v1").
import type { GameSave } from '../engine/game.ts';

export interface Data {
  v: 1;
  done: number;                       // highest level finished (level done+1 is unlocked)
  stars: Record<number, number>;
  best: Record<number, number>;       // fewest moves per level
  sound: boolean; music: boolean; vibe: boolean; symbols: boolean;
  seenHelp: boolean;
  current: { level: number; save: GameSave } | null;   // level in progress, for Continue
}

const KEY = 'chroma.v1';
const defaults = (): Data => ({ v: 1, done: 0, stars: {}, best: {}, sound: true, music: true, vibe: true, symbols: false, seenHelp: false, current: null });

export function load(): Data {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (d && d.v === 1) return { ...defaults(), ...d };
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
