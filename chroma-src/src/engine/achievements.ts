// Achievements: each one checks the player's stats and pays coins once, when it's first reached.
export interface Stats {
  levelsDone: number; totalStars: number;
  dailyDone: number; dailyBestStreak: number;
  endlessSolved: number; coins: number; challengesDone: number;
  cleanWin: boolean;    // won level 20+ with no undo, hint or extra tube
  underPar: boolean;    // finished in fewer moves than par
  fastWin: boolean;     // finished a level in under 30 seconds
  wizard: boolean;      // 3 stars on a 12-colour puzzle
}

export interface Achievement { id: string; icon: string; name: string; desc: string; reward: number; goal: number; value: (s: Stats) => number }

const flag = (k: 'cleanWin' | 'underPar' | 'fastWin' | 'wizard') => (s: Stats) => (s[k] ? 1 : 0);

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first', icon: '💧', name: 'First Pour', desc: 'Finish level 1', reward: 20, goal: 1, value: s => s.levelsDone },
  { id: 'ten', icon: '🧪', name: 'Getting Started', desc: 'Finish 10 levels', reward: 50, goal: 10, value: s => s.levelsDone },
  { id: 'fifty', icon: '⚗️', name: 'Halfway There', desc: 'Finish 50 levels', reward: 150, goal: 50, value: s => s.levelsDone },
  { id: 'hundred', icon: '👑', name: 'Chroma Master', desc: 'Finish all 100 levels', reward: 500, goal: 100, value: s => s.levelsDone },
  { id: 'stars50', icon: '⭐', name: 'Star Collector', desc: 'Earn 50 stars', reward: 75, goal: 50, value: s => s.totalStars },
  { id: 'stars150', icon: '🌟', name: 'Star Hoarder', desc: 'Earn 150 stars', reward: 200, goal: 150, value: s => s.totalStars },
  { id: 'stars300', icon: '✨', name: 'Perfectionist', desc: 'Earn all 300 stars', reward: 600, goal: 300, value: s => s.totalStars },
  { id: 'daily1', icon: '📅', name: 'Daily Habit', desc: 'Finish a Daily puzzle', reward: 30, goal: 1, value: s => s.dailyDone },
  { id: 'streak7', icon: '🔥', name: 'Week Streak', desc: 'Finish the Daily 7 days in a row', reward: 200, goal: 7, value: s => s.dailyBestStreak },
  { id: 'streak30', icon: '🏆', name: 'Unbreakable', desc: 'Finish the Daily 30 days in a row', reward: 750, goal: 30, value: s => s.dailyBestStreak },
  { id: 'endless10', icon: '♾️', name: 'Endless Explorer', desc: 'Solve 10 Endless puzzles', reward: 75, goal: 10, value: s => s.endlessSolved },
  { id: 'endless100', icon: '🌀', name: 'Endless Legend', desc: 'Solve 100 Endless puzzles', reward: 400, goal: 100, value: s => s.endlessSolved },
  { id: 'chal10', icon: '🧩', name: 'Challenger', desc: 'Finish 10 Challenge stages', reward: 100, goal: 10, value: s => s.challengesDone },
  { id: 'chal30', icon: '🌈', name: 'Twist Master', desc: 'Finish all 30 Challenge stages', reward: 400, goal: 30, value: s => s.challengesDone },
  { id: 'clean', icon: '🎯', name: 'No Help Needed', desc: 'Win level 20 or later with no Undo, Hint or extra tube', reward: 100, goal: 1, value: flag('cleanWin') },
  { id: 'underpar', icon: '🧠', name: 'Beat the Solver', desc: 'Finish a puzzle in fewer moves than par', reward: 100, goal: 1, value: flag('underPar') },
  { id: 'fast', icon: '⚡', name: 'Speed Sorter', desc: 'Finish a puzzle in under 30 seconds', reward: 50, goal: 1, value: flag('fastWin') },
  { id: 'wizard', icon: '🎨', name: 'Colour Wizard', desc: 'Get 3 stars on a 12-colour puzzle', reward: 150, goal: 1, value: flag('wizard') },
  { id: 'rich', icon: '💰', name: 'Treasure Chest', desc: 'Hold 1,000 coins', reward: 100, goal: 1000, value: s => s.coins },
];

export const progressOf = (a: Achievement, s: Stats): number => Math.min(1, a.value(s) / a.goal);

// Achievements these stats reach that aren't in `have` yet.
export function newlyUnlocked(s: Stats, have: Record<string, unknown>): Achievement[] {
  return ACHIEVEMENTS.filter(a => !have[a.id] && a.value(s) >= a.goal);
}
