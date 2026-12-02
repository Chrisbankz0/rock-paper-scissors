// The Daily puzzle: one puzzle per calendar day, the same for every player on that date.
// It's built from the date itself, so it needs no server and works offline.
import { hashSeed } from './rng.ts';
import { generate, type Generated, type Spec } from './generator.ts';

const pad = (n: number) => String(n).padStart(2, '0');

// "2026-12-02" for the player's local date.
export const dateKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function parseKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function shiftKey(key: string, days: number): string {
  const d = parseKey(key);
  d.setUTCDate(d.getUTCDate() + days);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

// Gets a little harder through the week: 7 colours on Monday up to 10 on Sunday.
export function dailySpec(key: string): Spec {
  const dow = (parseKey(key).getUTCDay() + 6) % 7;   // Monday = 0
  return { colors: 7 + Math.floor(dow / 2), empty: 2, cap: 4 };
}

export function dailyPuzzle(key: string): Generated {
  return generate(dailySpec(key), hashSeed("chroma-daily-" + key), 22, 150000, 60, 4);
}

// Daily streak after finishing today's puzzle: +1 if yesterday was also done, otherwise back to 1.
export function nextStreak(lastDone: string | null, streak: number, today: string): number {
  if (lastDone === today) return streak;
  if (lastDone && shiftKey(today, -1) === lastDone) return streak + 1;
  return 1;
}

// The streak still counts if today or yesterday was done; older than that, it's broken.
export function liveStreak(lastDone: string | null, streak: number, today: string): number {
  return lastDone === today || lastDone === shiftKey(today, -1) ? streak : 0;
}
