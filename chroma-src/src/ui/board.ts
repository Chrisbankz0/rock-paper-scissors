// Draws the tubes and animates pours. Reads the puzzle from the engine but never changes it.
import type { Puzzle } from '../engine/tubes.ts';
import { isComplete, isFrozen, onlyColor } from '../engine/tubes.ts';
import { COLORS, SYMBOLS } from './palette.ts';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Runs an animation and waits for it, but never longer than its duration plus a small margin:
// a browser can drop or pause an animation (hidden tab, screenshot, etc.) and the game must not freeze.
function play(el: Element, kf: Keyframe[], opts: KeyframeAnimationOptions): Promise<void> {
  const a = el.animate(kf, opts);
  const ms = Number(opts.duration || 0) + Number(opts.delay || 0);
  return Promise.race([
    a.finished.then(() => undefined, () => undefined),
    new Promise<void>(r => setTimeout(r, ms + 120)),
  ]);
}
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

export class Board {
  el: HTMLElement;
  tubes: HTMLElement[] = [];
  selected = -1;
  symbols = false;
  onTap: (i: number) => void = () => {};
  private cap = 4;

  constructor(el: HTMLElement) {
    this.el = el;
    window.addEventListener('resize', () => this.layout());
  }

  render(p: Puzzle): void {
    this.cap = p.cap;
    if (this.tubes.length !== p.tubes.length) {
      this.el.innerHTML = '';
      this.tubes = p.tubes.map((_, i) => {
        const t = document.createElement('button');
        t.className = 'tube';
        t.setAttribute('aria-label', `Tube ${i + 1}`);
        t.innerHTML = '<span class="glass"><span class="liquid"></span><span class="shine"></span><span class="ice"><b></b></span></span><span class="badge"></span>';
        t.addEventListener('pointerdown', e => { e.preventDefault(); this.onTap(i); });
        t.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.onTap(i); } });
        this.el.appendChild(t);
        return t;
      });
      this.layout();
    }
    p.tubes.forEach((tube, i) => {
      const el = this.tubes[i];
      const liq = el.querySelector('.liquid') as HTMLElement;
      liq.innerHTML = tube.map((c, k) => this.layerHtml(c, k, k === tube.length - 1, 100 / this.cap, !!p.hidden?.[i]?.[k])).join('');
      el.classList.toggle('done', isComplete(tube, p.cap));
      el.classList.toggle('sel', i === this.selected);
      const frozen = isFrozen(p, i), only = onlyColor(p, i);
      el.classList.toggle('frozen', frozen);
      el.classList.toggle('only', only >= 0);
      const key = frozen ? p.frozen![i] : -1;
      (el.querySelector('.ice b') as HTMLElement).style.cssText = key >= 0 ? `--k:${COLORS[key]}` : '';
      (el.querySelector('.ice b') as HTMLElement).textContent = key >= 0 && this.symbols ? SYMBOLS[key] : '';
      const badge = el.querySelector('.badge') as HTMLElement;
      if (only >= 0) el.style.setProperty('--k', COLORS[only]); else el.style.removeProperty('--k');
      badge.textContent = only >= 0 && this.symbols ? SYMBOLS[only] : '';
      const mysteries = p.hidden?.[i]?.filter(Boolean).length || 0;
      el.setAttribute('aria-label', `Tube ${i + 1}: ${tube.length ? tube.length + ' layers' : 'empty'}${isComplete(tube, p.cap) ? ', complete' : ''}`
        + (mysteries ? `, ${mysteries} hidden` : '') + (frozen ? ', frozen' : '') + (only >= 0 ? ', one colour only' : ''));
    });
  }

  private layerHtml(c: number, k: number, top: boolean, h = 100 / this.cap, hidden = false): string {
    if (hidden) return `<span class="layer mystery" style="bottom:${(k * 100) / this.cap}%;height:${h}%"><i>?</i></span>`;
    const sym = this.symbols ? `<i>${SYMBOLS[c]}</i>` : '';
    return `<span class="layer${top ? ' top' : ''}" data-c="${c}" style="--c:${COLORS[c]};bottom:${(k * 100) / this.cap}%;height:${h}%">${sym}</span>`;
  }

  // Ice cracking when a frozen tube thaws.
  thaw(i: number): void {
    const t = this.tubes[i]; if (!t) return;
    t.classList.add('thawing');
    setTimeout(() => t.classList.remove('thawing'), 700);
    this.sparkle(i);
  }

  // Sizes the tubes to fit the screen: up to 7 per row on phones, wider rows on big screens.
  layout(): void {
    const n = this.tubes.length;
    if (!n) return;
    const W = this.el.clientWidth - 8, H = this.el.clientHeight - 40;
    const tubeH = (w: number) => w * 0.92 * this.cap + w * 0.6;
    const options: { w: number; gap: number; perRow: number; rows: number }[] = [];
    for (let rows = 1; rows <= 4; rows++) {
      const perRow = Math.ceil(n / rows);
      let w = Math.min(64, W / (perRow * 1.3));
      while (w > 10 && rows * (tubeH(w) + 34) > H) w -= 1;   // 34px: room to lift the selected tube
      const gap = Math.min(w * 0.55, (W - perRow * w) / Math.max(1, perRow - 1));
      options.push({ w, gap, perRow, rows });
    }
    // fewest rows that still gives tubes at least 85% as wide as the biggest option
    const maxW = Math.max(...options.map(o => o.w));
    const best = options.find(o => o.w >= maxW * 0.85) || options[0];
    const w = Math.floor(best.w), gap = Math.floor(best.gap);
    this.el.style.setProperty('--tw', w + 'px');
    this.el.style.setProperty('--th', Math.round(tubeH(w)) + 'px');
    this.el.style.setProperty('--gap', gap + 'px');
    this.el.style.setProperty('--rack', best.perRow * w + (best.perRow - 1) * gap + 'px');
  }

  select(i: number): void {
    this.selected = i;
    this.tubes.forEach((t, k) => t.classList.toggle('sel', k === i));
  }

  shake(i: number): void {
    const t = this.tubes[i]; if (!t) return;
    t.classList.remove('shake'); void t.offsetWidth; t.classList.add('shake');
    setTimeout(() => t.classList.remove('shake'), 400);
  }

  flashHint(from: number, to: number): void {
    const a = this.tubes[from], b = this.tubes[to];
    [a, b].forEach(t => t && t.classList.remove('hintFrom', 'hintTo'));
    void a?.offsetWidth;
    a?.classList.add('hintFrom'); b?.classList.add('hintTo');
    setTimeout(() => { a?.classList.remove('hintFrom'); b?.classList.remove('hintTo'); }, 2400);
  }

  sparkle(i: number): void {
    const t = this.tubes[i]; if (!t || reduced()) return;
    const r = t.getBoundingClientRect();
    for (let k = 0; k < 14; k++) {
      const s = document.createElement('span');
      s.className = 'spark';
      s.style.left = r.left + r.width / 2 + 'px';
      s.style.top = r.top + 6 + 'px';
      document.body.appendChild(s);
      const a = (Math.PI * 2 * k) / 14 + Math.random() * 0.4, d = 26 + Math.random() * 30;
      s.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d - 10}px)) scale(.2)`, opacity: 0 }],
        { duration: 650, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => s.remove();
    }
  }

  // Lifts the source tube over the target, tilts it, streams `n` layers across, and puts it back.
  async animatePour(p: Puzzle, from: number, to: number, n: number, color: number): Promise<void> {
    const src = this.tubes[from], dst = this.tubes[to];
    const fast = reduced();
    const sr = src.getBoundingClientRect(), dr = dst.getBoundingClientRect();
    const dir = dr.left + dr.width / 2 >= sr.left + sr.width / 2 ? 1 : -1;
    const lift = src.classList.contains('sel') ? -14 : 0;
    const mouthX = dr.left + dr.width / 2 - dir * dr.width * 0.42;
    const mouthY = dr.top - dr.width * 0.35;
    const tx = mouthX - (sr.left + sr.width / 2), ty = mouthY - sr.top;
    const tilted = `translate(${tx}px, ${ty}px) rotate(${dir * 100}deg)`;
    src.style.zIndex = '20';
    const t1 = fast ? 1 : 200, t2 = fast ? 1 : 360, t3 = fast ? 1 : 190;

    await play(src, [{ transform: `translate(0, ${lift}px) rotate(0deg)` }, { transform: tilted }],
      { duration: t1, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });

    // liquid leaves the source...
    const srcLayers = Array.from(src.querySelectorAll<HTMLElement>('.layer')).slice(-n);
    srcLayers.forEach(l => l.animate([{ height: l.style.height }, { height: '0%' }], { duration: t2, easing: 'linear', fill: 'forwards' }));
    // ...and fills the target
    const liq = dst.querySelector('.liquid') as HTMLElement;
    const base = p.tubes[to].length;
    dst.querySelectorAll('.layer.top').forEach(l => l.classList.remove('top'));
    const added: HTMLElement[] = [];
    for (let k = 0; k < n; k++) {
      liq.insertAdjacentHTML('beforeend', this.layerHtml(color, base + k, k === n - 1, 0));
      added.push(liq.lastElementChild as HTMLElement);
    }
    added.forEach((l, k) => l.animate([{ height: '0%' }, { height: 100 / this.cap + '%' }],
      { duration: t2 / n, delay: (t2 / n) * k, easing: 'linear', fill: 'forwards' }));
    // the falling stream
    const glass = dst.querySelector('.glass') as HTMLElement;
    const gr = glass.getBoundingClientRect();
    const surface = gr.bottom - (gr.height * (base + n)) / this.cap;
    const stream = document.createElement('span');
    stream.className = 'stream';
    stream.style.cssText = `left:${dr.left + dr.width / 2 - 3}px;top:${mouthY}px;height:${Math.max(8, surface - mouthY)}px;background:${COLORS[color]}`;
    document.body.appendChild(stream);
    stream.animate([{ transform: 'scaleY(0)', transformOrigin: 'top' }, { transform: 'scaleY(1)', transformOrigin: 'top' }], { duration: fast ? 1 : 90, fill: 'forwards' });
    await wait(t2);
    await play(stream, [{ transform: 'scaleY(1)', transformOrigin: 'bottom' }, { transform: 'scaleY(0)', transformOrigin: 'bottom' }], { duration: fast ? 1 : 90, fill: 'forwards' });
    stream.remove();

    await play(src, [{ transform: tilted }, { transform: 'translate(0, 0) rotate(0deg)' }],
      { duration: t3, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    this.settle(src);
  }

  // Clears any leftover animation state from a tube.
  settle(t: HTMLElement): void {
    t.getAnimations({ subtree: true }).forEach(a => a.cancel());
    t.style.zIndex = '';
    document.querySelectorAll('.stream').forEach(s => s.remove());
  }
}
