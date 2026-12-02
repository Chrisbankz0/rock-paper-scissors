// Coins: earned by winning, spent on hints and the extra tube. Undo and Restart are always free.
export const START_COINS = 100;
export const HINT_COST = 10;
export const TUBE_COST = 25;

// Classic: first clear pays 10 + 5 per star; replays pay 5 for each star you improve by.
export function classicReward(prevStars: number, stars: number, firstClear: boolean): number {
  if (firstClear) return 10 + 5 * stars;
  return 5 * Math.max(0, stars - prevStars);
}

// Challenge: first clear pays 20 + 10 per star; replays pay 10 for each star you improve by.
export function challengeReward(prevStars: number, stars: number, firstClear: boolean): number {
  if (firstClear) return 20 + 10 * stars;
  return 10 * Math.max(0, stars - prevStars);
}

// Buying 5 more moves when a move-limit challenge runs out.
export const MOVES_COST = 20;
export const MOVES_PACK = 5;

// Daily: 50 coins, plus 10 for every day of streak after the first (up to +50).
export const dailyReward = (streak: number): number => 50 + 10 * Math.min(5, Math.max(0, streak - 1));

// Endless: 5 coins plus 3 per star.
export const endlessReward = (stars: number): number => 5 + 3 * stars;

export const canAfford = (coins: number, cost: number): boolean => coins >= cost;
