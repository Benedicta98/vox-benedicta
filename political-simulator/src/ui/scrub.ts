/**
 * Idősáv: évek között léptethető, húzható, lejátszható csúszka jelölőkkel. Önálló elem, a saját DOM-ját maga frissíti: lejátszás közben sem rajzolja újra a
 * felületet, csak az évet jelzi vissza (`onYear`). Az adatforrást nem ismeri: a hívó adja az éveket, a jelölőket és a feliratokat.
 * Közös jelrendszer: a dokumentált szakasz folytonos, a szimulált szaggatott vonal; a jelölők fajtánként eltérő alakúak, nem csak színűek.
 */
import { esc, hideTip, showTip } from './charts.ts';
import { many } from '../i18n/plural.ts';
import { L } from '../i18n/ui.ts';
import { textScale } from './layout.ts';

export type Shape = 'tri' | 'sq' | 'dia' | 'bar';
export interface ScrubMark { y: number; lane: number; text: string; color?: string }
export interface ScrubLane { name: string; shape: Shape }
export interface ScrubModel { first: number; last: number; /** a szimuláció első éve */ start: number; /** a lejátszás innen indul, ha a csúszka a végén áll (például a térképréteg első éve) */ from?: number; marks: ScrubMark[]; lanes: ScrubLane[]; /** évenkénti oszlopok az alapvonalon (például váltások száma), a felirattal */ bars?: Map<number, number>; barName?: string; /** az adott év felirata (jelvény) és a sáv neve képernyőolvasónak */ badge: (y: number) => { text: string; doc: boolean }; label: string }
export interface ScrubO { onYear: (y: number, o: { playing: boolean; ms: number }) => void; onPlay?: (on: boolean) => void }
/** év/másodperc fokozatok */
export const PACES = [1, 2, 4, 8];

/** A következő jelölt év a megadott irányban; null, ha nincs több. */
export function nextMarked(marks: { y: number }[], y: number, dir: 1 | -1): number | null { let b: number | null = null; for (const m of marks) if (dir > 0 ? m.y > y && (b === null || m.y < b) : m.y < y && (b === null || m.y > b)) b = m.y; return b; }
/** Évszám-feliratok lépésköze, hogy a feliratok ne érjenek össze. */
export function tickStep(years: number, width: number, label = 38): number { const need = (years * label) / Math.max(1, width); return [1, 2, 5, 10, 20, 25, 50, 100].find((s) => s >= need) ?? 200; }

const P: Record<string, string> = { prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', play: 'M7 5v14l12-7z', pause: 'M8 5v14M16 5v14', pm: 'M6 5v14M18 5l-8 7 8 7z', nm: 'M18 5v14M6 5l8 7-8 7z' };
const ic = (n: string): string => `<svg viewBox="0 0 24 24" width="20" height="20" class="ico" aria-hidden="true"><path d="${P[n]}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const PAD = 18;

export class Scrub {
  readonly el: HTMLElement; private m: ScrubModel; private o: ScrubO; year: number; playing = false; pace = 2; private timer = 0; private track: HTMLElement; private svg: HTMLElement; private thumb: HTMLElement; private big: HTMLElement; private badge: HTMLElement; private bt: Record<string, HTMLButtonElement> = {}; private paceEl: HTMLElement; private W = 0; private H = 0; private ro: ResizeObserver; private by = new Map<number, ScrubMark[]>();
  constructor(m: ScrubModel, year: number, o: ScrubO) {
    this.m = m; this.o = o; this.year = this.clip(year); const el = (this.el = document.createElement('div')); el.className = 'scr'; el.setAttribute('role', 'group');
    const mk = (c: string, p: HTMLElement, t = 'div'): HTMLElement => { const d = document.createElement(t); d.className = c; p.append(d); return d; }, top = mk('scr-t', el), b = (k: string, f: () => void, c = 'ib'): void => { const x = document.createElement('button'); x.type = 'button'; x.className = c; x.onclick = f; x.innerHTML = ic(k); top.append(x); this.bt[k] = x; };
    b('pm', () => this.jump(-1)); b('prev', () => this.to(this.year - 1)); b('play', () => this.toggle(), 'ib scr-p'); b('next', () => this.to(this.year + 1)); b('nm', () => this.jump(1));
    const now = mk('scr-y', top); this.big = mk('', now, 'b'); this.badge = mk('scr-b', now, 'span'); this.paceEl = mk('seg scr-s', top); this.paceEl.setAttribute('role', 'group');
    for (const p of PACES) { const x = document.createElement('button'); x.type = 'button'; x.textContent = `${p}×`; x.onclick = () => { /* keskeny képernyőn csak az érvényes fokozat látszik: koppintásra a következőre vált */ const solo = [...this.paceEl.children].filter((q) => (q as HTMLElement).offsetWidth > 0).length === 1; this.pace = solo ? PACES[(PACES.indexOf(p) + 1) % PACES.length] : p; this.chrome(); if (this.playing) this.plan(); }; this.paceEl.append(x); }
    const t = (this.track = mk('scr-k', el)); t.tabIndex = 0; t.setAttribute('role', 'slider'); this.svg = mk('scr-v', t); this.thumb = mk('scr-h', t);
    const at = (e: PointerEvent): number => { const r = t.getBoundingClientRect(); return this.clip(Math.round(this.m.first + ((e.clientX - r.left - PAD) / Math.max(1, r.width - 2 * PAD)) * (this.m.last - this.m.first))); }; let drag = false;
    t.onpointerdown = (e) => { if (e.button) return; drag = true; t.setPointerCapture(e.pointerId); this.pause(); this.to(at(e)); };
    t.onpointermove = (e) => { const y = at(e); if (drag) this.to(y); this.hint(y, e); }; t.onpointerup = t.onpointercancel = () => { drag = false; hideTip(); }; t.onpointerleave = () => hideTip();
    t.onkeydown = (e) => { const s: Record<string, () => void> = { ArrowRight: () => this.to(this.year + 1), ArrowUp: () => this.to(this.year + 1), ArrowLeft: () => this.to(this.year - 1), ArrowDown: () => this.to(this.year - 1), PageUp: () => this.to(this.year + 10), PageDown: () => this.to(this.year - 10), Home: () => this.to(this.m.first), End: () => this.to(this.m.last), ' ': () => this.toggle(), Enter: () => this.toggle() }; const f = s[e.key]; if (!f || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); e.stopPropagation(); if (e.key !== ' ' && e.key !== 'Enter') this.pause(); f(); };
    this.ro = new ResizeObserver(() => { if (Math.abs(t.clientWidth - this.W) > 1 || t.clientHeight !== this.H) this.draw(); }); this.ro.observe(t); this.index(); this.draw(); this.chrome();
  }
  private clip(y: number): number { return Math.max(this.m.first, Math.min(this.m.last, y)); }
  private X(y: number): number { return PAD + ((this.W - 2 * PAD) * (y - this.m.first)) / Math.max(1, this.m.last - this.m.first); }
  private index(): void { this.by.clear(); for (const k of this.m.marks) { const l = this.by.get(k.y); if (l) l.push(k); else this.by.set(k.y, [k]); } }
  /** új adatok (a világ tovább futott, nyelv vagy szűrés változott) */
  update(m: ScrubModel): void { const end = this.year === this.m.last; this.m = m; this.year = this.clip(end && !this.playing ? m.last : this.year); this.index(); this.draw(); this.chrome(); }
  /** honnan induljon a lejátszás a sáv végéről */
  setFrom(y: number | undefined): void { this.m.from = y; }
  /** az év beállítása; `quiet` esetén a hívó nem kap visszajelzést */
  to(y: number, quiet = false): void { y = this.clip(y); if (y === this.year) return; this.year = y; this.move(); if (!quiet) this.o.onYear(y, { playing: this.playing, ms: this.playing ? 1000 / this.pace : 420 }); }
  jump(d: 1 | -1): void { this.pause(); const y = nextMarked(this.m.marks, this.year, d); if (y !== null) this.to(y); }
  toggle(): void { if (this.playing) this.pause(); else this.play(); }
  play(): void { if (this.playing) return; this.playing = true; if (this.year >= this.m.last) { this.year = this.clip(this.m.from ?? this.m.first); this.move(); this.o.onYear(this.year, { playing: true, ms: 1000 / this.pace }); } this.chrome(); this.o.onPlay?.(true); this.plan(); }
  pause(): void { if (!this.playing) return; this.playing = false; clearTimeout(this.timer); this.chrome(); this.o.onPlay?.(false); }
  private plan(): void { clearTimeout(this.timer); this.timer = window.setTimeout(() => { if (!this.playing) return; if (!this.el.isConnected) { this.pause(); return; } if (this.year >= this.m.last) { this.pause(); return; } this.to(this.year + 1); this.plan(); }, 1000 / this.pace); }
  destroy(): void { this.pause(); this.ro.disconnect(); hideTip(); }
  private hint(y: number, e: PointerEvent): void { const l = this.by.get(y) ?? [], n = this.m.bars?.get(y); showTip(e.clientX, e.clientY, `<b>${y} · ${esc(this.m.badge(y).text)}</b>` + l.slice(0, 8).map((k) => `<div>${esc(k.text)}</div>`).join('') + (l.length > 8 ? `<div>+${l.length - 8}</div>` : '') + (n ? `<div>${esc(this.m.barName ?? '')}<b>${n}</b></div>` : '')); }
  private chrome(): void {
    const T: Record<string, string> = { pm: L('Előző jelölt év', 'Previous marked year'), prev: L('Egy évvel vissza', 'One year back'), play: this.playing ? L('Szünet', 'Pause') : L('Lejátszás', 'Play'), next: L('Egy évvel előre', 'One year on'), nm: L('Következő jelölt év', 'Next marked year') };
    for (const k in T) { this.bt[k].title = T[k]; this.bt[k].setAttribute('aria-label', T[k]); } const pl = ic(this.playing ? 'pause' : 'play'); if (this.bt.play.dataset.k !== String(this.playing)) { this.bt.play.dataset.k = String(this.playing); this.bt.play.innerHTML = pl; }
    this.el.setAttribute('aria-label', this.m.label); this.paceEl.setAttribute('aria-label', L('Sebesség, év másodpercenként', 'Speed, years per second')); [...this.paceEl.children].forEach((x, i) => { const on = PACES[i] === this.pace; x.className = on ? 'on' : ''; x.setAttribute('aria-pressed', String(on)); (x as HTMLElement).title = L(`${PACES[i]} év másodpercenként`, `${PACES[i]} ${many(PACES[i], 'year')} per second`); }); this.move();
  }
  private move(): void {
    const y = this.year, b = this.m.badge(y), t = this.track; this.big.textContent = String(y); this.badge.textContent = b.text; this.badge.className = `scr-b${b.doc ? ' doc' : ''}`; this.thumb.style.transform = `translateX(${this.X(y).toFixed(1)}px)`;
    t.setAttribute('aria-label', this.m.label); t.setAttribute('aria-valuemin', String(this.m.first)); t.setAttribute('aria-valuemax', String(this.m.last)); t.setAttribute('aria-valuenow', String(y)); t.setAttribute('aria-valuetext', `${y}, ${b.text}${(this.by.get(y) ?? []).map((k) => '; ' + k.text).join('')}`);
    this.bt.prev.disabled = y <= this.m.first; this.bt.next.disabled = y >= this.m.last; this.bt.pm.disabled = nextMarked(this.m.marks, y, -1) === null; this.bt.nm.disabled = nextMarked(this.m.marks, y, 1) === null;
  }
  private draw(): void {
    const W = (this.W = this.track.clientWidth), m = this.m, H = (this.H = this.track.clientHeight) || 64; if (W < 40) return; const n = m.last - m.first + 1, z = textScale(), base = H - 17 * z, step = tickStep(n, W - 2 * PAD, 38 * z), yw = (W - 2 * PAD) / Math.max(1, n - 1), lh = Math.min(13, (base - 4) / Math.max(1, m.lanes.length + (m.bars ? 1 : 0))), o: string[] = [];
    for (let y = Math.ceil(m.first / step) * step; y <= m.last; y += step) { const x = this.X(y); o.push(`<line class="g" x1="${x}" x2="${x}" y1="2" y2="${base + 3}"/><text class="tk" x="${Math.max(13 * z, Math.min(W - 13 * z, x))}" y="${H - 3}" text-anchor="middle">${y}</text>`); }
    const xs = this.X(m.start) - Math.min(yw / 2, 6); if (m.start > m.first) o.push(`<line class="doc" x1="${PAD}" x2="${xs}" y1="${base}" y2="${base}"/><line class="st" x1="${xs}" x2="${xs}" y1="2" y2="${base + 4}"/>`); o.push(`<line class="sim" x1="${m.start > m.first ? xs : PAD}" x2="${W - PAD}" y1="${base}" y2="${base}"/>`);
    if (m.bars?.size) { const mx = Math.max(...m.bars.values()), bw = Math.max(1, Math.min(7, yw * 0.7)), bh = lh * 1.5; for (const [y, k] of m.bars) o.push(`<rect class="bar" x="${(this.X(y) - bw / 2).toFixed(1)}" y="${(base - 2 - (k / mx) * bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${((k / mx) * bh).toFixed(1)}"/>`); }
    const seen = new Set<string>(); for (const k of m.marks) { const id = k.lane + '|' + k.y; if (seen.has(id)) continue; seen.add(id); const x = this.X(k.y), y = 2 + lh * (k.lane + 0.5), r = Math.min(4.2, Math.max(2.4, yw * 0.62)), f = k.color ? ` style="fill:${k.color}"` : '', s = m.lanes[k.lane]?.shape; o.push(s === 'tri' ? `<path class="mk" d="M${x} ${y - r}l${r} ${r * 1.8}h${-2 * r}z"${f}/>` : s === 'dia' ? `<path class="mk" d="M${x} ${y - r * 1.25}l${r * 1.25} ${r * 1.25}l${-r * 1.25} ${r * 1.25}l${-r * 1.25} ${-r * 1.25}z"${f}/>` : s === 'bar' ? `<rect class="mk" x="${x - 1}" y="${y - r}" width="2" height="${2 * r}"${f}/>` : `<rect class="mk" x="${x - r * 0.85}" y="${y - r * 0.85}" width="${r * 1.7}" height="${r * 1.7}"${f}/>`); }
    this.svg.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${o.join('')}</svg>`; this.move();
  }
}
