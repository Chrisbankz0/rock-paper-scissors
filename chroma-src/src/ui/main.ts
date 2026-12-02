import './style.css';
import levelsData from '../data/levels.json';
import challengesData from '../data/challenges.json';
import { Game } from '../engine/game.ts';
import { pourAmount, topColor, isComplete, legalMoves, colorsIn, type Puzzle } from '../engine/tubes.ts';
import { hint } from '../engine/solver.ts';
import { starsFor, LEVEL_COUNT, HINT_LEVELS, UNDO_LIMIT, undoLimitFor } from '../engine/levels.ts';
import { TUTORIAL_STEPS, WRONG_LESSON } from '../engine/tutorial.ts';
import { dateKey, dailyPuzzle, nextStreak, liveStreak } from '../engine/daily.ts';
import { endlessPuzzle } from '../engine/endless.ts';
import { TUBE_COST, MOVES_COST, MOVES_PACK, classicReward, challengeReward, dailyReward, endlessReward } from '../engine/economy.ts';
import { CHALLENGE_COUNT, CHALLENGE_UNLOCK, CHALLENGE_BLOCKS, blockOf } from '../engine/challenge.ts';
import { ACHIEVEMENTS, newlyUnlocked, progressOf, type Stats } from '../engine/achievements.ts';
import { Board } from './board.ts';
import { load, persist, wipe, newSeed, type Data } from './store.ts';
import { audio, sfx, unlockAudio, startMusic, stopMusic } from './audio.ts';

interface Level { n: number; cap: number; tubes: number[][]; par: number; tight?: boolean }
const LEVELS = levelsData as Level[];
interface Chal { n: number; puzzle: Puzzle; par: number; limit: number }
const CHALLENGES = challengesData as unknown as Chal[];
type Mode = 'classic' | 'daily' | 'endless' | 'challenge';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const board = new Board($('board'));
let data: Data = load();
let game: Game | null = null;
let mode: Mode = 'classic';
let level = 1;            // Classic level number (or Challenge stage number in Challenge mode)
let dailyKey = '';        // date of the Daily being played
let startedAt = 0;        // for the "under 30 seconds" achievement
let busy = false;
let tut = -1;             // tutorial step on level 1 (-1 = not in the tutorial)

// ---------- screens & overlays ----------
type Screen = 'splash' | 'home' | 'levels' | 'play' | 'achievements' | 'challenges';
function show(s: Screen) {
  document.querySelectorAll<HTMLElement>('.screen').forEach(el => el.classList.toggle('on', el.id === s));
  if (s === 'home') renderHome();
  if (s === 'levels') renderLevels();
  if (s === 'achievements') renderAchievements();
  if (s === 'challenges') renderChallenges();
  if (s === 'play') requestAnimationFrame(() => board.layout());
}
function openSheet(id: string) { $(id).classList.add('on'); }
function closeSheet(id: string) { $(id).classList.remove('on'); }
const anySheetOpen = () => !!document.querySelector('.sheet.on');

let toastTimer = 0;
function toast(msg: string, ms = 2200) {
  const t = $('toast');
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove('on'), ms);
}
const buzz = (p: number | number[]) => { if (data.vibe && navigator.vibrate) try { navigator.vibrate(p); } catch { /* not supported */ } };
const save = () => persist(data);
const today = () => dateKey(new Date());
const totalStars = () => Object.values(data.stars).reduce((a, b) => a + b, 0);
const fmtCoins = (n: number) => n.toLocaleString('en');

// ---------- coins & achievements ----------
function addCoins(n: number) {
  if (n <= 0) return;
  data.coins += n;
  document.querySelectorAll('.coinCount').forEach(el => { el.textContent = fmtCoins(data.coins); el.classList.remove('bump'); void (el as HTMLElement).offsetWidth; el.classList.add('bump'); });
}

function stats(): Stats {
  return {
    levelsDone: data.done, totalStars: totalStars(), dailyDone: data.daily.count, dailyBestStreak: data.daily.best,
    endlessSolved: data.endless.solved, coins: data.coins, challengesDone: data.challenge.done, ...data.flags,
  };
}

// Unlocks anything newly reached (an achievement's coins can unlock "Treasure Chest", so loop).
function checkAchievements() {
  for (let guard = 0; guard < 5; guard++) {
    const fresh = newlyUnlocked(stats(), data.ach);
    if (!fresh.length) break;
    for (const a of fresh) {
      data.ach[a.id] = Date.now();
      addCoins(a.reward);
      achQueue.push(`${a.icon} ${a.name} · +${a.reward} coins`);
    }
  }
  save();
  pumpAchToasts();
}

const achQueue: string[] = [];
let achShowing = false;
function pumpAchToasts() {
  if (achShowing || !achQueue.length) return;
  achShowing = true;
  const el = $('achToast');
  el.querySelector('span')!.textContent = achQueue.shift()!;
  el.classList.add('on');
  sfx('complete');
  setTimeout(() => { el.classList.remove('on'); setTimeout(() => { achShowing = false; pumpAchToasts(); }, 350); }, 2600);
}

// ---------- home ----------
function renderHome() {
  const next = Math.min(LEVEL_COUNT, data.done + 1);
  const resuming = data.current && data.current.level === next;
  $('playLabel').textContent = data.done >= LEVEL_COUNT ? 'All 100 done!' : resuming ? `Continue level ${next}` : `Play level ${next}`;
  $('homeStars').textContent = `★ ${totalStars()} / ${LEVEL_COUNT * 3}`;
  document.querySelectorAll('.coinCount').forEach(el => { el.textContent = fmtCoins(data.coins); });
  // Daily card
  const t = today(), doneToday = data.daily.last === t, streak = liveStreak(data.daily.last, data.daily.streak, t);
  $('dailySub').textContent = doneToday ? `Done! Next in ${untilMidnight()}` : data.daily.save?.key === t ? 'In progress · tap to continue' : `+${dailyReward(streak + 1)} coins`;
  $('dailyStreak').textContent = streak ? `🔥 ${streak}` : '';
  $('btnDaily').classList.toggle('done', doneToday);
  // Endless + achievements
  $('endlessSub').textContent = data.endless.solved ? `${data.endless.solved} solved` : 'Never-ending puzzles';
  $('achSub').textContent = `${Object.keys(data.ach).length} / ${ACHIEVEMENTS.length}`;
  const chalOpen = data.done >= CHALLENGE_UNLOCK;
  $('btnChallenge').classList.toggle('locked', !chalOpen);
  $('chalSub').textContent = !chalOpen ? `🔒 Finish level ${CHALLENGE_UNLOCK}` : `${data.challenge.done} / ${CHALLENGE_COUNT} done`;
  $('levelsSub').textContent = `${data.done} / ${LEVEL_COUNT} done`;
}

function untilMidnight(): string {
  const now = new Date(), mid = new Date(now); mid.setHours(24, 0, 0, 0);
  const m = Math.ceil((mid.getTime() - now.getTime()) / 60000);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}

// ---------- level select ----------
function renderLevels() {
  const grid = $('levelGrid');
  grid.innerHTML = '';
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const locked = n > data.done + 1;
    const b = document.createElement('button');
    b.className = 'lvl' + (locked ? ' locked' : '') + (n === data.done + 1 ? ' next' : '');
    const st = data.stars[n] || 0;
    b.innerHTML = locked ? `<span class="lk">🔒</span><span class="num">${n}</span>`
      : `<span class="num">${n}</span><span class="st">${'★'.repeat(st)}<b>${'★'.repeat(3 - st)}</b></span>`;
    b.setAttribute('aria-label', locked ? `Level ${n}, locked` : `Level ${n}, ${st} stars`);
    b.addEventListener('click', () => {
      if (locked) { sfx('invalid'); toast(`Finish level ${data.done + 1} to unlock more`); return; }
      sfx('tap'); startLevel(n);
    });
    grid.appendChild(b);
  }
  const cur = grid.querySelector('.next') as HTMLElement | null;
  if (cur) requestAnimationFrame(() => cur.scrollIntoView({ block: 'center' }));
}

// ---------- challenge select ----------
function renderChallenges() {
  const box = $('chalList');
  box.innerHTML = '';
  CHALLENGE_BLOCKS.forEach((b, bi) => {
    const sec = document.createElement('section');
    sec.className = 'chalBlock';
    sec.innerHTML = `<h3><span>${b.icon}</span> ${b.name}</h3><p>${b.desc}</p><div class="levelGrid inline"></div>`;
    const grid = sec.querySelector('.levelGrid') as HTMLElement;
    for (let k = 1; k <= 6; k++) {
      const n = bi * 6 + k, locked = n > data.challenge.done + 1, st = data.challenge.stars[n] || 0;
      const el = document.createElement('button');
      el.className = 'lvl' + (locked ? ' locked' : '') + (n === data.challenge.done + 1 ? ' next' : '');
      el.innerHTML = locked ? `<span class="lk">🔒</span><span class="num">${n}</span>`
        : `<span class="num">${n}</span><span class="st">${'★'.repeat(st)}<b>${'★'.repeat(3 - st)}</b></span>`;
      el.setAttribute('aria-label', locked ? `Challenge ${n}, locked` : `Challenge ${n}, ${st} stars`);
      el.addEventListener('click', () => {
        if (locked) { sfx('invalid'); toast(`Finish challenge ${data.challenge.done + 1} to unlock more`); return; }
        sfx('tap'); startChallenge(n, !!data.challenge.save && data.challenge.save.n === n);
      });
      grid.appendChild(el);
    }
    box.appendChild(sec);
  });
  const cur = box.querySelector('.next') as HTMLElement | null;
  if (cur) requestAnimationFrame(() => cur.scrollIntoView({ block: 'center' }));
}

function startChallenge(n: number, resume = false) {
  mode = 'challenge'; level = n; tut = -1;
  const c = CHALLENGES[n - 1];
  const s = data.challenge.save;
  begin(resume && s && s.n === n ? Game.fromSave(s.save) : new Game(c.puzzle, c.par, c.limit));
  // the first time you reach each twist, explain it
  const bi = Math.floor((n - 1) / 6);
  if (!data.challenge.seen[bi]) {
    data.challenge.seen[bi] = true; save();
    const b = CHALLENGE_BLOCKS[bi];
    $('twistIcon').textContent = b.icon;
    $('twistName').textContent = b.name;
    $('twistDesc').textContent = b.desc;
    openSheet('twist');
  }
}

// ---------- achievements screen ----------
function renderAchievements() {
  const s = stats(), list = $('achList');
  $('achCount').textContent = `${Object.keys(data.ach).length} of ${ACHIEVEMENTS.length} unlocked`;
  list.innerHTML = ACHIEVEMENTS.map(a => {
    const got = !!data.ach[a.id], p = progressOf(a, s);
    const showBar = a.goal > 1 && !got;
    return `<div class="ach${got ? ' got' : ''}">
      <span class="aIcon">${a.icon}</span>
      <div class="aTxt"><b>${a.name}</b><small>${a.desc}</small>
        ${showBar ? `<div class="aBar"><i style="width:${Math.round(p * 100)}%"></i></div><small class="aNum">${fmtCoins(Math.min(a.goal, Math.floor(a.value(s))))} / ${fmtCoins(a.goal)}</small>` : ''}
      </div>
      <span class="aReward">${got ? '✓' : `🪙 ${a.reward}`}</span>
    </div>`;
  }).join('');
}

// ---------- starting puzzles ----------
function begin(g: Game) {
  game = g;
  startedAt = Date.now();
  board.selected = -1;
  board.tubes = []; // force a fresh layout (tube count may differ)
  show('play');
  refresh();
  remember();
  coach();
}

// Daily and Endless puzzles are built on the phone; show a moment of feedback while that happens.
function building(make: () => void) {
  if (busy) return;
  busy = true;
  $('building').classList.add('on');
  setTimeout(() => { try { make(); } finally { busy = false; $('building').classList.remove('on'); } }, 40);
}

function startLevel(n: number, resume = false) {
  mode = 'classic'; level = n;
  const L = LEVELS[n - 1];
  tut = n === 1 ? 0 : -1;   // level 1 always runs as the guided lesson
  begin(!tut ? new Game({ cap: L.cap, tubes: L.tubes }, L.par)
    : resume && data.current && data.current.level === n ? Game.fromSave(data.current.save) : new Game({ cap: L.cap, tubes: L.tubes }, L.par));
  if (L.tight && tut < 0) toast('Tight level: only ONE spare tube. Think ahead!', 3200);
}

function startDaily() {
  mode = 'daily'; dailyKey = today(); tut = -1;
  const s = data.daily.save;
  if (s && s.key === dailyKey) return begin(Game.fromSave(s.save));
  building(() => { const g = dailyPuzzle(dailyKey); begin(new Game(g.puzzle, g.par)); });
}

function startEndless() {
  mode = 'endless'; tut = -1;
  if (data.endless.save) return begin(Game.fromSave(data.endless.save));
  building(() => { const g = endlessPuzzle(data.endless.solved, data.endless.seed); begin(new Game(g.puzzle, g.par)); });
}

function remember() {
  if (!game) return;
  const s = game.won ? null : game.save();
  if (mode === 'classic') data.current = s ? { level, save: s } : null;
  if (mode === 'daily') data.daily.save = s ? { key: dailyKey, save: s } : null;
  if (mode === 'endless') data.endless.save = s;
  if (mode === 'challenge') data.challenge.save = s ? { n: level, save: s } : null;
  save();
}

function title(): string {
  if (mode === 'daily') {
    const [y, m, d] = dailyKey.split('-').map(Number);
    return 'Daily · ' + new Date(y, m - 1, d).toLocaleDateString('en', { month: 'short', day: 'numeric' });
  }
  if (mode === 'endless') return `Endless #${data.endless.solved + 1}`;
  if (mode === 'challenge') return `${blockOf(level).icon} Challenge ${level}`;
  return `Level ${level}${LEVELS[level - 1]?.tight ? ' · Tight' : ''}`;
}

// Hints exist only while learning: Classic levels 1-10. They're free there.
const hintsHere = () => mode === 'classic' && level <= HINT_LEVELS;
// Undo is unlimited while learning, then 5 per puzzle everywhere.
const undoLimit = () => (mode === 'classic' ? undoLimitFor(level) : UNDO_LIMIT);
const undosLeft = () => (game ? Math.max(0, undoLimit() - game.undos) : 0);

// ---------- tutorial coach ----------
function coach(msg?: string, wrong = false) {
  const box = $('coach');
  board.tubes.forEach(t => t.classList.remove('coachMe'));
  if (tut < 0 || !game) { box.classList.remove('on'); return; }
  const step = TUTORIAL_STEPS[tut];
  box.classList.add('on');
  box.classList.toggle('wrong', wrong);
  $('coachText').textContent = msg || step.text;
  $('coachStep').textContent = `${tut + 1} / ${TUTORIAL_STEPS.length}`;
  if (!wrong) board.tubes[step.tube]?.classList.add('coachMe');
}

function refresh() {
  if (!game) return;
  board.symbols = data.symbols;
  board.render(game.puzzle);
  $('lvlTitle').textContent = title();
  const limited = !!game.limit;
  $('moveCount').textContent = String(limited ? game.movesLeft : game.moves);
  $('moveLabel').textContent = limited ? 'Left' : 'Moves';
  $('moveBox').classList.toggle('low', limited && game.movesLeft <= 3);
  $('parInfo').textContent = `Par ${game.par}`;
  document.querySelectorAll('.coinCount').forEach(el => { el.textContent = fmtCoins(data.coins); });
  const left = undosLeft();
  ($('btnUndo') as HTMLButtonElement).disabled = !game.history.length || left <= 0 || tut >= 0;
  $('undoLeft').textContent = Number.isFinite(left) ? String(left) : '';
  $('undoLeft').style.display = Number.isFinite(left) ? '' : 'none';
  $('btnHint').style.display = hintsHere() ? '' : 'none';
  ($('btnHint') as HTMLButtonElement).disabled = tut >= 0;
  ($('btnRestart') as HTMLButtonElement).disabled = tut >= 0;
  ($('btnTube') as HTMLButtonElement).disabled = game.extraUsed || tut >= 0;
  $('btnTube').title = game.extraUsed ? 'Extra tube already used here' : `Add an empty tube for ${TUBE_COST} coins (once, max 2 stars)`;
  $('btnHint').title = 'Show a good move (free while you learn)';
  $('pLevels').style.display = mode === 'classic' || mode === 'challenge' ? '' : 'none';
  $('pLevels').textContent = mode === 'challenge' ? 'Challenges' : 'Levels';
}

// ---------- playing ----------
async function tap(i: number) {
  if (!game || busy || game.won || anySheetOpen()) return;
  unlockAudio();
  if (game.outOfMoves) return outOfMoves();
  const p = game.puzzle, sel = board.selected;
  // tutorial: only the highlighted tube responds
  const step = tut >= 0 ? TUTORIAL_STEPS[tut] : null;
  if (step && i !== step.tube) { board.shake(step.tube); return; }
  if (step && step.kind === 'wrong') {
    board.shake(i); sfx('invalid'); buzz([20, 40, 20]);
    tut++;
    busy = true;
    coach(WRONG_LESSON, true);
    setTimeout(() => { busy = false; coach(); }, 3000);
    return;
  }
  if (sel < 0) {
    if (!p.tubes[i].length) { board.shake(i); sfx('invalid'); return; }
    if (isComplete(p.tubes[i], p.cap)) { board.shake(i); toast('That tube is finished ✓'); return; }
    board.select(i); sfx('select'); buzz(8);
    if (step) { tut++; coach(); }
    return;
  }
  if (sel === i) { board.select(-1); sfx('tap'); return; }
  const n = pourAmount(p, sel, i);
  if (!n) {
    // a wrong pour: shake, put the liquid back, and say why
    board.shake(i); sfx('invalid'); buzz([20, 40, 20]);
    board.select(-1);
    toast(p.frozen && (p.frozen[i] >= 0 || p.frozen[sel] >= 0) ? 'Frozen tubes can\'t be used until they thaw.'
      : p.only && p.only[i] >= 0 && p.tubes[i].length < p.cap ? 'That tube only takes its own colour.'
      : p.tubes[i].length >= p.cap ? 'That tube is full.'
      : 'Only onto the SAME colour, or into an EMPTY tube.', 2200);
    return;
  }
  busy = true;
  const color = topColor(p.tubes[sel]);
  sfx('pour', n); buzz(10);
  const frozenBefore = p.frozen ? p.frozen.slice() : null;
  try { await board.animatePour(p, sel, i, n, color); }
  catch { board.settle(board.tubes[sel]); }
  finally {
    game.pour(sel, i);
    board.selected = -1;
    refresh();
    remember();
    busy = false;
  }
  if (step) { tut++; if (tut >= TUTORIAL_STEPS.length) tut = -1; coach(); }
  if (isComplete(game.puzzle.tubes[i], game.puzzle.cap)) { board.sparkle(i); sfx('complete'); buzz(30); }
  if (frozenBefore) {
    const thawed = frozenBefore.map((f, k) => (f >= 0 && game!.puzzle.frozen![k] < 0 ? k : -1)).filter(k => k >= 0);
    if (thawed.length) { thawed.forEach(k => board.thaw(k)); sfx('hint'); toast(thawed.length > 1 ? 'Tubes thawed!' : 'A tube thawed!'); }
  }
  if (game.won) return win();
  if (game.outOfMoves) return outOfMoves();
  if (isStuck(game.puzzle)) toast(game.extraUsed ? 'No moves left. Try Undo or Restart.' : 'No moves left. Try Undo, Restart or the extra tube.', 3200);
}

function isStuck(p: Puzzle) { return legalMoves(p).length === 0; }

function undo() {
  if (!game || busy || game.won || tut >= 0) return;
  if (undosLeft() <= 0) { sfx('invalid'); toast('No undos left on this puzzle. Restart to try again.'); return; }
  if (!game.undo()) { toast('Nothing to undo'); return; }
  board.selected = -1;
  sfx('undo'); refresh(); remember();
}

function notEnough(cost: number) {
  sfx('invalid');
  toast(`You need ${cost} coins (you have ${data.coins}). Win puzzles or play the Daily to earn more.`, 3400);
}

function doHint() {
  if (!game || busy || game.won || !hintsHere() || tut >= 0) return;
  const h = hint(game.puzzle, 40000);
  if (!h) { sfx('invalid'); toast(isStuck(game.puzzle) ? 'No moves left. Try Undo or Restart.' : 'No way to win from here. Try Undo or Restart.', 3200); return; }
  game.hints++;
  board.select(-1);
  board.flashHint(h[0], h[1]);
  sfx('hint');
  toast(level >= HINT_LEVELS - 2 ? `Pour tube ${h[0] + 1} into tube ${h[1] + 1}. Hints end after level ${HINT_LEVELS}!` : `Pour tube ${h[0] + 1} into tube ${h[1] + 1}`);
  refresh(); remember();
}

function addTube() {
  if (!game || busy || game.won) return;
  if (game.extraUsed) { toast('You already used the extra tube here'); return; }
  if (data.coins < TUBE_COST) return notEnough(TUBE_COST);
  openSheet('confirmTube');
}

function confirmAddTube() {
  closeSheet('confirmTube');
  if (!game || data.coins < TUBE_COST || !game.addTube()) return;
  data.coins -= TUBE_COST;
  board.selected = -1;
  board.tubes = [];
  sfx('select'); refresh(); remember();
  toast(`Extra tube added (−${TUBE_COST} coins) · now 2 stars max`, 2800);
}

function outOfMoves() {
  sfx('invalid'); buzz([40, 60, 40]);
  $('buyMoves').innerHTML = `+${MOVES_PACK} moves · <i class="coin" aria-hidden="true"></i>${MOVES_COST}`;
  ($('buyMoves') as HTMLButtonElement).disabled = data.coins < MOVES_COST;
  $('outNote').textContent = data.coins < MOVES_COST ? `You need ${MOVES_COST} coins for more moves (you have ${data.coins}).` : 'Buy a few more moves, or try again.';
  openSheet('outSheet');
}

function buyMoves() {
  if (!game || data.coins < MOVES_COST) return;
  data.coins -= MOVES_COST;
  game.addMoves(MOVES_PACK);
  closeSheet('outSheet');
  sfx('select'); refresh(); remember();
  toast(`+${MOVES_PACK} moves`);
}

function restart() {
  if (!game) return;
  game.restart();
  if (mode === 'classic' && level === 1) tut = 0;
  startedAt = Date.now();
  board.selected = -1; board.tubes = [];
  sfx('undo'); refresh(); remember(); coach();
}

function win() {
  if (!game) return;
  const g = game;
  const stars = starsFor(g.moves, g.par, g.extraUsed);
  let reward = 0, note = '', titleText = 'Solved!', bestText = '–';

  // achievement flags from this win
  if (g.moves < g.par) data.flags.underPar = true;
  if (Date.now() - startedAt < 30000) data.flags.fastWin = true;
  if (stars === 3 && colorsIn(g.start) >= 12) data.flags.wizard = true;
  if (mode === 'classic' && level >= 20 && g.unaided) data.flags.cleanWin = true;

  if (mode === 'classic') {
    const firstTime = level > data.done, prevStars = data.stars[level] || 0, prevBest = data.best[level];
    reward = classicReward(prevStars, stars, firstTime);
    data.done = Math.max(data.done, level);
    data.stars[level] = Math.max(prevStars, stars);
    data.best[level] = Math.min(prevBest ?? Infinity, g.moves);
    data.current = null;
    titleText = level === LEVEL_COUNT ? 'You finished all 100!' : 'Level complete!';
    bestText = String(data.best[level]);
    note = g.extraUsed && stars === 2 && g.moves <= g.par + 2 ? 'Extra tube used: 2 stars max'
      : prevBest !== undefined && g.moves < prevBest ? 'New best!' : firstTime && level < LEVEL_COUNT ? `Level ${level + 1} unlocked` : '';
  } else if (mode === 'challenge') {
    const C = data.challenge, firstTime = level > C.done, prevStars = C.stars[level] || 0, prevBest = C.best[level];
    reward = challengeReward(prevStars, stars, firstTime);
    C.done = Math.max(C.done, level);
    C.stars[level] = Math.max(prevStars, stars);
    C.best[level] = Math.min(prevBest ?? Infinity, g.moves);
    C.save = null;
    titleText = level === CHALLENGE_COUNT ? 'All challenges beaten!' : 'Challenge complete!';
    bestText = String(C.best[level]);
    note = g.extraUsed && stars === 2 && g.moves <= g.par + 2 ? 'Extra tube used: 2 stars max'
      : prevBest !== undefined && g.moves < prevBest ? 'New best!' : firstTime && level < CHALLENGE_COUNT ? `Challenge ${level + 1} unlocked` : '';
  } else if (mode === 'daily') {
    const first = data.daily.last !== dailyKey && dailyKey === today();
    if (first) {
      data.daily.streak = nextStreak(data.daily.last, data.daily.streak, dailyKey);
      data.daily.best = Math.max(data.daily.best, data.daily.streak);
      data.daily.last = dailyKey;
      data.daily.count++;
      reward = dailyReward(data.daily.streak);
      note = `🔥 ${data.daily.streak}-day streak`;
    } else note = 'Already done today. Come back tomorrow for a new one!';
    data.daily.save = null;
    titleText = 'Daily complete!';
  } else {
    data.endless.solved++;
    data.endless.seed = newSeed();
    data.endless.save = null;
    reward = endlessReward(stars);
    titleText = 'Solved!';
    note = `${data.endless.solved} Endless puzzles solved`;
  }
  addCoins(reward);
  save();

  setTimeout(() => {
    sfx('win'); buzz([40, 60, 40]);
    confetti();
    $('winTitle').textContent = titleText;
    $('winStars').innerHTML = [1, 2, 3].map(k => `<span class="${k <= stars ? 'on' : ''}" style="animation-delay:${0.15 + k * 0.18}s">★</span>`).join('');
    $('winMoves').textContent = String(g.moves);
    $('winBest').textContent = bestText;
    $('winBestBox').style.display = mode === 'classic' || mode === 'challenge' ? '' : 'none';
    $('winPar').textContent = String(g.par);
    $('winNote').textContent = note;
    $('winCoins').innerHTML = reward ? `+${reward} <span>coins</span>` : '';
    $('winCoins').style.display = reward ? '' : 'none';
    const next = $('btnNext'), replay = $('btnReplay'), back = $('btnWinLevels');
    next.style.display = (mode === 'classic' && level >= LEVEL_COUNT) || (mode === 'challenge' && level >= CHALLENGE_COUNT) || mode === 'daily' ? 'none' : '';
    next.textContent = mode === 'endless' ? 'Next puzzle' : mode === 'challenge' ? 'Next challenge' : 'Next level';
    replay.style.display = mode === 'endless' ? 'none' : '';
    back.textContent = mode === 'classic' ? 'Levels' : mode === 'challenge' ? 'Challenges' : 'Home';
    $('toast').classList.remove('on');
    openSheet('winSheet');
    checkAchievements();
  }, 450);
}

// ---------- confetti ----------
function confetti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = $('fx') as HTMLCanvasElement, c = cv.getContext('2d');
  if (!c) return;
  const dpr = window.devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cols = ['#ff3b5c', '#ffd60a', '#22d3ee', '#8b5cf6', '#9ef01a', '#ff8c1a', '#ee3fd0'];
  const parts = Array.from({ length: 140 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 80, y: innerHeight * 0.35,
    vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 13 - 4, r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3, s: 5 + Math.random() * 6, col: cols[(Math.random() * cols.length) | 0],
  }));
  const t0 = performance.now();
  const step = (t: number) => {
    c.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.fillStyle = p.col; c.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); c.restore();
    }
    if (t - t0 < 2600) requestAnimationFrame(step); else c.clearRect(0, 0, innerWidth, innerHeight);
  };
  requestAnimationFrame(step);
}

// ---------- settings ----------
function renderSettings() {
  (['sound', 'music', 'vibe', 'symbols'] as const).forEach(k => $('set_' + k).setAttribute('aria-checked', String(data[k])));
}
function toggleSetting(k: 'sound' | 'music' | 'vibe' | 'symbols') {
  data[k] = !data[k];
  audio.sound = data.sound; audio.music = data.music;
  if (k === 'music') { if (data.music) { unlockAudio(); startMusic(); } else stopMusic(); }
  if (k === 'symbols' && game) { board.symbols = data.symbols; board.render(game.puzzle); }
  if (k === 'vibe' && data.vibe) buzz(20);
  save(); renderSettings(); sfx('tap');
}

// ---------- wiring (every button on screen is hooked up here) ----------
function on(id: string, fn: () => void) { $(id).addEventListener('click', () => { unlockAudio(); fn(); }); }
const backToList = () => { if (mode === 'classic') show('levels'); else if (mode === 'challenge') show('challenges'); else show('home'); };

board.onTap = i => { void tap(i); };
on('btnPlay', () => {
  sfx('tap');
  if (data.done >= LEVEL_COUNT) { show('levels'); return; }
  const next = data.done + 1;
  startLevel(next, !!data.current && data.current.level === next);
});
on('btnDaily', () => { sfx('tap'); startDaily(); });
on('btnEndless', () => { sfx('tap'); startEndless(); });
on('btnAch', () => { sfx('tap'); show('achievements'); });
on('btnChallenge', () => {
  if (data.done < CHALLENGE_UNLOCK) { sfx('invalid'); toast(`Finish Classic level ${CHALLENGE_UNLOCK} to unlock Challenges`); return; }
  sfx('tap'); show('challenges');
});
on('chalBack', () => { sfx('tap'); show('home'); });
on('twistGo', () => { sfx('tap'); closeSheet('twist'); });
on('buyMoves', buyMoves);
on('outRetry', () => { closeSheet('outSheet'); restart(); });
on('outBack', () => { sfx('tap'); closeSheet('outSheet'); show('challenges'); });
on('btnLevels', () => { sfx('tap'); show('levels'); });
on('btnHomeSettings', () => { sfx('tap'); renderSettings(); openSheet('settings'); });
on('btnHelp', () => { sfx('tap'); openSheet('help'); });
on('levelsBack', () => { sfx('tap'); show('home'); });
on('achBack', () => { sfx('tap'); show('home'); });

on('btnPause', () => { sfx('tap'); board.select(-1); openSheet('pause'); });
on('btnUndo', undo);
on('btnHint', doHint);
on('btnTube', addTube);
on('btnRestart', () => { if (game && game.moves > 0) openSheet('confirmRestart'); else restart(); });
on('restartYes', () => { closeSheet('confirmRestart'); closeSheet('pause'); restart(); });
on('restartNo', () => { sfx('tap'); closeSheet('confirmRestart'); });

on('pResume', () => { sfx('tap'); closeSheet('pause'); });
on('pRestart', () => { closeSheet('pause'); if (game && game.moves > 0) openSheet('confirmRestart'); else restart(); });
on('pLevels', () => { sfx('tap'); closeSheet('pause'); backToList(); });
on('pSettings', () => { sfx('tap'); renderSettings(); openSheet('settings'); });
on('pHelp', () => { sfx('tap'); openSheet('help'); });
on('pHome', () => { sfx('tap'); closeSheet('pause'); show('home'); });

on('btnNext', () => {
  sfx('tap'); closeSheet('winSheet');
  if (mode === 'endless') startEndless(); else if (mode === 'challenge') startChallenge(level + 1); else startLevel(level + 1);
});
on('btnReplay', () => {
  sfx('tap'); closeSheet('winSheet');
  if (mode === 'daily') { const g = dailyPuzzle(dailyKey); begin(new Game(g.puzzle, g.par)); } else if (mode === 'challenge') startChallenge(level); else startLevel(level);
});
on('btnWinLevels', () => { sfx('tap'); closeSheet('winSheet'); backToList(); });

(['sound', 'music', 'vibe', 'symbols'] as const).forEach(k => on('set_' + k, () => toggleSetting(k)));
on('setClose', () => { sfx('tap'); closeSheet('settings'); });
on('setReset', () => { sfx('tap'); openSheet('confirmReset'); });
on('resetYes', () => {
  const keep = { sound: data.sound, music: data.music, vibe: data.vibe, symbols: data.symbols };
  data = { ...wipe(), ...keep, seenHelp: true };
  save();
  closeSheet('confirmReset'); closeSheet('settings'); closeSheet('pause');
  game = null; show('home'); toast('Progress reset');
});
on('resetNo', () => { sfx('tap'); closeSheet('confirmReset'); });
on('tubeYes', confirmAddTube);
on('tubeNo', () => { sfx('tap'); closeSheet('confirmTube'); });
on('helpClose', () => { sfx('tap'); closeSheet('help'); });

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const open = Array.from(document.querySelectorAll<HTMLElement>('.sheet.on')).pop();
  if (open && open.id !== 'winSheet') closeSheet(open.id);
  else if (!open && $('play').classList.contains('on')) openSheet('pause');
});
document.addEventListener('pointerdown', () => unlockAudio(), { once: true });
// keep the Daily card's countdown fresh, and roll over at midnight
setInterval(() => { if ($('home').classList.contains('on')) renderHome(); }, 30000);

// ---------- start ----------
audio.sound = data.sound; audio.music = data.music;
checkAchievements();   // players with earlier progress get the achievements they've already earned
show('splash');
setTimeout(() => show('home'), 1300);
