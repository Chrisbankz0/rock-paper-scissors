// All sound is made live with Web Audio, so there are no audio files to download.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
export const audio = { sound: true, music: true };

function ac(): AudioContext | null {
  if (!ctx) {
    const C = window.AudioContext || (window as any).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Browsers only allow sound after the first tap.
export function unlockAudio(): void { ac(); if (audio.music) startMusic(); }

function tone(freq: number, t0: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, slideTo?: number) {
  const c = ac(); if (!c || !master) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, c.currentTime + t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + t0 + dur);
  g.gain.setValueAtTime(0.0001, c.currentTime + t0);
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t0 + dur);
  o.connect(g).connect(master);
  o.start(c.currentTime + t0);
  o.stop(c.currentTime + t0 + dur + 0.05);
}

export type Sfx = 'select' | 'pour' | 'invalid' | 'complete' | 'win' | 'undo' | 'tap' | 'hint';

export function sfx(name: Sfx, n = 1): void {
  if (!audio.sound || !ac()) return;
  switch (name) {
    case 'tap': tone(660, 0, 0.06, 'triangle', 0.08); break;
    case 'select': tone(520, 0, 0.09, 'triangle', 0.12, 700); break;
    case 'pour':   // a few soft "glugs", one per layer poured
      for (let i = 0; i < Math.min(4, n) * 2; i++) tone(300 + Math.random() * 140, 0.05 + i * 0.07, 0.08, 'sine', 0.09, 180 + Math.random() * 60);
      break;
    case 'invalid': tone(150, 0, 0.16, 'square', 0.05, 110); tone(120, 0.08, 0.14, 'square', 0.04, 90); break;
    case 'undo': tone(600, 0, 0.12, 'triangle', 0.1, 380); break;
    case 'hint': tone(880, 0, 0.12, 'sine', 0.1); tone(1320, 0.1, 0.18, 'sine', 0.08); break;
    case 'complete': [784, 988, 1319].forEach((f, i) => tone(f, i * 0.07, 0.35, 'sine', 0.12)); break;
    case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.11, 0.5, 'triangle', 0.12)); break;
  }
}

// Calm background music: slow soft chords, generated on the fly.
let musicTimer: number | null = null;
const CHORDS = [[220, 261.6, 329.6], [174.6, 220, 261.6], [130.8, 196, 261.6], [196, 246.9, 293.7]];
let chordIx = 0;

function playChord() {
  const c = ac(); if (!c || !master) return;
  const notes = CHORDS[chordIx++ % CHORDS.length];
  const now = c.currentTime;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 900;
  filter.connect(master);
  for (const f of notes) {
    for (const detune of [-6, 6]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle'; o.frequency.value = f; o.detune.value = detune;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.018, now + 1.4);
      g.gain.linearRampToValueAtTime(0.0001, now + 5.2);
      o.connect(g).connect(filter);
      o.start(now); o.stop(now + 5.4);
    }
  }
}

export function startMusic(): void {
  if (musicTimer !== null || !audio.music || !ac()) return;
  playChord();
  musicTimer = window.setInterval(playChord, 4500);
}

export function stopMusic(): void {
  if (musicTimer !== null) { clearInterval(musicTimer); musicTimer = null; }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopMusic(); ctx?.suspend(); }
  else if (ctx) { ctx.resume(); if (audio.music) startMusic(); }
});
