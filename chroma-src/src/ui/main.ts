import './style.css';
import levelsData from '../data/levels.json';
import { Game } from '../engine/game.ts';
import { pourAmount, topColor, isComplete, legalMoves, type Puzzle } from '../engine/tubes.ts';
import { hint } from '../engine/solver.ts';
import { starsFor, LEVEL_COUNT } from '../engine/levels.ts';
import { Board } from './board.ts';
import { load, persist, wipe, type Data } from './store.ts';
import { audio, sfx, unlockAudio, startMusic, stopMusic } from './audio.ts';

interface Level { n: number; cap: number; tubes: number[][]; par: number }
const LEVELS = levelsData as Level[];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const board = new Board($('board'));
let data: Data = load();
let game: Game | null = null;
let level = 1;
let busy = false;

// ---------- screens & overlays ----------
type Screen = 'splash' | 'home' | 'levels' | 'play';
function show(s: Screen) {
  document.querySelectorAll<HTMLElement>('.screen').forEach(el => el.classList.toggle('on', el.id === s));
  if (s === 'home') renderHome();
  if (s === 'levels') renderLevels();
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

// ---------- home ----------
function renderHome() {
  const next = Math.min(LEVEL_COUNT, data.done + 1);
  const resuming = data.current && data.current.level === next;
  $('playLabel').textContent = data.done >= LEVEL_COUNT ? 'All 100 done!' : resuming ? `Continue level ${next}` : `Play level ${next}`;
  const totalStars = Object.values(data.stars).reduce((a, b) => a + b, 0);
  $('homeStars').textContent = `★ ${totalStars} / ${LEVEL_COUNT * 3}`;
  $('homeDone').textContent = `${data.done} / ${LEVEL_COUNT} levels`;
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

// ---------- playing ----------
function startLevel(n: number, resume = false) {
  level = n;
  const L = LEVELS[n - 1];
  if (resume && data.current && data.current.level === n) game = Game.fromSave(data.current.save);
  else game = new Game({ cap: L.cap, tubes: L.tubes }, L.par);
  board.selected = -1;
  board.tubes = []; // force a fresh layout (tube count may differ)
  show('play');
  refresh();
  remember();
  if (!data.seenHelp) { data.seenHelp = true; save(); openSheet('help'); }
}

function remember() {
  if (!game) return;
  data.current = game.won ? null : { level, save: game.save() };
  save();
}

function refresh() {
  if (!game) return;
  board.symbols = data.symbols;
  board.render(game.puzzle);
  $('lvlTitle').textContent = `Level ${level}`;
  $('moveCount').textContent = String(game.moves);
  $('parInfo').textContent = `Par ${game.par}`;
  ($('btnUndo') as HTMLButtonElement).disabled = !game.history.length;
  ($('btnTube') as HTMLButtonElement).disabled = game.extraUsed;
  $('btnTube').title = game.extraUsed ? 'Extra tube already used this level' : 'Add an empty tube (once per level, max 2 stars)';
}

async function tap(i: number) {
  if (!game || busy || game.won || anySheetOpen()) return;
  unlockAudio();
  const p = game.puzzle, sel = board.selected;
  if (sel < 0) {
    if (!p.tubes[i].length) { board.shake(i); sfx('invalid'); return; }
    board.select(i); sfx('select'); buzz(8);
    return;
  }
  if (sel === i) { board.select(-1); sfx('tap'); return; }
  const n = pourAmount(p, sel, i);
  if (!n) {
    board.shake(i); sfx('invalid'); buzz([20, 40, 20]);
    // tapping another tube with liquid picks that one up instead
    if (p.tubes[i].length && !isComplete(p.tubes[i], p.cap)) board.select(i); else board.select(-1);
    return;
  }
  busy = true;
  const color = topColor(p.tubes[sel]);
  sfx('pour', n); buzz(10);
  try { await board.animatePour(p, sel, i, n, color); }
  catch { board.settle(board.tubes[sel]); }
  finally {
    game.pour(sel, i);
    board.selected = -1;
    refresh();
    remember();
    busy = false;
  }
  if (isComplete(game.puzzle.tubes[i], game.puzzle.cap)) { board.sparkle(i); sfx('complete'); buzz(30); }
  if (game.won) return win();
  if (isStuck(game.puzzle)) toast(game.extraUsed ? 'No moves left. Try Undo or Restart.' : 'No moves left. Try Undo, Restart or the extra tube.', 3200);
}

function isStuck(p: Puzzle) { return legalMoves(p).length === 0; }

function undo() {
  if (!game || busy || game.won) return;
  unlockAudio();
  if (!game.undo()) { toast('Nothing to undo'); return; }
  board.selected = -1;
  sfx('undo'); refresh(); remember();
}

function doHint() {
  if (!game || busy || game.won) return;
  unlockAudio();
  const h = hint(game.puzzle, 40000);
  if (!h) { sfx('invalid'); toast(isStuck(game.puzzle) ? 'No moves left. Try Undo or Restart.' : 'No way to win from here. Try Undo or Restart.', 3200); return; }
  board.select(-1);
  board.flashHint(h[0], h[1]);
  sfx('hint');
  toast(`Pour tube ${h[0] + 1} into tube ${h[1] + 1}`);
}

function addTube() {
  if (!game || busy || game.won) return;
  unlockAudio();
  if (game.extraUsed) { toast('You already used the extra tube on this level'); return; }
  openSheet('confirmTube');
}

function confirmAddTube() {
  closeSheet('confirmTube');
  if (!game || !game.addTube()) return;
  board.selected = -1;
  board.tubes = [];
  sfx('select'); refresh(); remember();
  toast('Extra tube added · this level now gives up to 2 stars', 2800);
}

function restart() {
  if (!game) return;
  game.restart();
  board.selected = -1; board.tubes = [];
  sfx('undo'); refresh(); remember();
}

function win() {
  if (!game) return;
  const stars = starsFor(game.moves, game.par, game.extraUsed);
  const firstTime = level > data.done;
  data.done = Math.max(data.done, level);
  data.stars[level] = Math.max(data.stars[level] || 0, stars);
  const prevBest = data.best[level];
  data.best[level] = Math.min(prevBest ?? Infinity, game.moves);
  data.current = null;
  save();
  setTimeout(() => {
    sfx('win'); buzz([40, 60, 40]);
    confetti();
    $('winTitle').textContent = level === LEVEL_COUNT ? 'You finished all 100!' : 'Level complete!';
    $('winStars').innerHTML = [1, 2, 3].map(k => `<span class="${k <= stars ? 'on' : ''}" style="animation-delay:${0.15 + k * 0.18}s">★</span>`).join('');
    $('winMoves').textContent = String(game!.moves);
    $('winBest').textContent = String(data.best[level]);
    $('winPar').textContent = String(game!.par);
    $('winNote').textContent = game!.extraUsed && stars === 2 && game!.moves <= game!.par + 2 ? 'Extra tube used: 2 stars max' : prevBest !== undefined && game!.moves < prevBest ? 'New best!' : firstTime && level < LEVEL_COUNT ? `Level ${level + 1} unlocked` : '';
    $('btnNext').style.display = level < LEVEL_COUNT ? '' : 'none';
    $('toast').classList.remove('on');
    openSheet('winSheet');
  }, 450);
}

// ---------- confetti ----------
function confetti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = $('fx') as HTMLCanvasElement, c = cv.getContext('2d');
  if (!c) return;
  const dpr = window.devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; c.scale(dpr, dpr);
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
  (['sound', 'music', 'vibe', 'symbols'] as const).forEach(k => {
    const b = $('set_' + k);
    b.setAttribute('aria-checked', String(data[k]));
  });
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

board.onTap = i => { void tap(i); };
on('btnPlay', () => {
  sfx('tap');
  if (data.done >= LEVEL_COUNT) { show('levels'); return; }
  const next = data.done + 1;
  startLevel(next, !!data.current && data.current.level === next);
});
on('btnLevels', () => { sfx('tap'); show('levels'); });
on('btnHomeSettings', () => { sfx('tap'); renderSettings(); openSheet('settings'); });
on('btnHelp', () => { sfx('tap'); openSheet('help'); });
on('levelsBack', () => { sfx('tap'); show('home'); });

on('btnPause', () => { sfx('tap'); board.select(-1); openSheet('pause'); });
on('btnUndo', undo);
on('btnHint', doHint);
on('btnTube', addTube);
on('btnRestart', () => { if (game && game.moves > 0) openSheet('confirmRestart'); else restart(); });
on('restartYes', () => { closeSheet('confirmRestart'); closeSheet('pause'); restart(); });
on('restartNo', () => { sfx('tap'); closeSheet('confirmRestart'); });

on('pResume', () => { sfx('tap'); closeSheet('pause'); });
on('pRestart', () => { closeSheet('pause'); if (game && game.moves > 0) openSheet('confirmRestart'); else restart(); });
on('pLevels', () => { sfx('tap'); closeSheet('pause'); show('levels'); });
on('pSettings', () => { sfx('tap'); renderSettings(); openSheet('settings'); });
on('pHelp', () => { sfx('tap'); openSheet('help'); });
on('pHome', () => { sfx('tap'); closeSheet('pause'); show('home'); });

on('btnNext', () => { sfx('tap'); closeSheet('winSheet'); startLevel(level + 1); });
on('btnReplay', () => { sfx('tap'); closeSheet('winSheet'); startLevel(level); });
on('btnWinLevels', () => { sfx('tap'); closeSheet('winSheet'); show('levels'); });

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

// ---------- start ----------
audio.sound = data.sound; audio.music = data.music;
show('splash');
setTimeout(() => show('home'), 1300);
