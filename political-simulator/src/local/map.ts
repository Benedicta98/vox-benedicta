/**
 * Nagyítható, kattintható településtérkép (Canvas 2D). A 3177 település határa a hivatalos határból egyszerűsített;
 * a színezést a hívó adja. A térkép a 3D-nézettől független, ezért kikapcsolt vagy nem elérhető 3D mellett is működik.
 */
import { still } from '../app/motion.ts';
import { ROWS, borders, center, ring, shortName } from './data.ts';

const LON0 = 19.5, LAT0 = 47.2, COS = Math.cos((LAT0 * Math.PI) / 180), BOUNDS = [16.05, 45.7, 22.95, 48.62];
export interface MapView { lon: number; lat: number; /** képpont egy szélességi fokra */ k: number }
export interface MapPalette { bg: string; line: string; county: string; nation: string; text: string; halo: string; sel: string; tipBg: string; tipLine: string; dim: string }
export const DARK: MapPalette = { bg: '#090c11', line: '#090c11', county: '#dfe5ee', nation: '#f2f5f9', text: '#f2f5f9', halo: '#0b0e13', sel: '#ffffff', tipBg: '#161b24f2', tipLine: '#343d4d', dim: '#a5afbf' };
export const LIGHT: MapPalette = { bg: '#dfe4ea', line: '#f7f9fb', county: '#2c3542', nation: '#141a23', text: '#141a23', halo: '#f7f9fb', sel: '#0b0f15', tipBg: '#fffffff5', tipLine: '#c3cad5', dim: '#566172' };
const X = (lon: number): number => (lon - LON0) * COS, Y = (lat: number): number => -(lat - LAT0);

export class LocalMap {
  readonly cv: HTMLCanvasElement; private c: CanvasRenderingContext2D; W = 2; H = 2; dpr = 1; visible = false; sel = -1; hov = -1; pal: MapPalette = DARK;
  view: MapView = { lon: 19.5, lat: 47.16, k: 150 }; goal: MapView = { ...this.view }; private raf = 0; private last = 0; private fitted = false; private px = 0; private py = 0;
  private paths: Path2D[] = []; private all = new Path2D(); private county = new Path2D(); private nation = new Path2D(); private groups = new Map<string, Path2D>(); private sig = '';
  private box = new Float32Array(ROWS.length * 4); private grid = new Map<number, number[]>(); private rank: number[];
  /** a jobb és az alsó szélen takart sáv (például lebegő panel), a középre igazításhoz */ inset: [number, number] = [0, 0];
  onPick: (i: number) => void = () => {}; tip: (i: number) => string[] = () => []; onView: () => void = () => {};
  constructor(host: HTMLElement, before: Element | null) {
    this.cv = document.createElement('canvas'); this.cv.className = 'lm'; this.cv.tabIndex = 0; this.cv.setAttribute('role', 'img'); this.cv.setAttribute('aria-label', 'Magyarország településtérképe; a települések listája a panelen érhető el'); this.cv.style.display = 'none';
    host.insertBefore(this.cv, before); this.c = this.cv.getContext('2d')!;
    ROWS.forEach((_, i) => {
      const r = ring(i), p = new Path2D(); let x0 = 99, y0 = 99, x1 = -99, y1 = -99; for (let j = 0; j < r.length; j += 2) { const x = r[j], y = r[j + 1]; if (j) p.lineTo(X(x), Y(y)); else p.moveTo(X(x), Y(y)); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      p.closePath(); this.paths.push(p); this.all.addPath(p); this.box.set([x0, y0, x1, y1], i * 4);
      for (let gx = Math.floor(x0 * 10); gx <= Math.floor(x1 * 10); gx++) for (let gy = Math.floor(y0 * 10); gy <= Math.floor(y1 * 10); gy++) { const k = gx * 1000 + gy, l = this.grid.get(k); if (l) l.push(i); else this.grid.set(k, [i]); }
    });
    const B = borders(), line = (P: Path2D, l: number[]): void => { for (let j = 0; j < l.length; j += 2) if (j) P.lineTo(X(l[j]), Y(l[j + 1])); else P.moveTo(X(l[j]), Y(l[j + 1])); }; for (const l of B.county) line(this.county, l); for (const l of B.nation) line(this.nation, l);
    this.rank = ROWS.map((_, i) => i).sort((a, b) => (ROWS[b].k === 2 ? 1e7 : 0) + (ROWS[b].p ?? 0) - ((ROWS[a].k === 2 ? 1e7 : 0) + (ROWS[a].p ?? 0)));
    this.input();
  }
  show(v: boolean): void { if (v === this.visible) return; this.visible = v; this.cv.style.display = v ? '' : 'none'; if (v) { this.resize(); this.invalidate(); } }
  resize(): void {
    const w = Math.max(2, this.cv.clientWidth), h = Math.max(2, this.cv.clientHeight), d = Math.min(2, devicePixelRatio || 1); if (w === this.W && h === this.H && d === this.dpr && this.cv.width === Math.round(w * d)) return;
    this.W = w; this.H = h; this.dpr = d; this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); if (!this.fitted && w > 50) { this.fitted = true; this.home(true); } this.invalidate();
  }
  private get kMin(): number { return this.fitK(BOUNDS[0], BOUNDS[1], BOUNDS[2], BOUNDS[3]) * 0.75; }
  private fitK(x0: number, y0: number, x1: number, y1: number, pad = 0.9): number { return Math.min(((this.W - this.inset[0]) * pad) / Math.max(1e-4, (x1 - x0) * COS), ((this.H - this.inset[1]) * pad) / Math.max(1e-4, y1 - y0)); }
  private clamp(v: MapView): void { v.k = Math.max(this.kMin, Math.min(9000, v.k)); v.lon = Math.max(BOUNDS[0], Math.min(BOUNDS[2], v.lon)); v.lat = Math.max(BOUNDS[1], Math.min(BOUNDS[3], v.lat)); }
  /** A megadott téglalapra illeszt; a takart sávot kihagyja a középre igazításból. */
  fit(x0: number, y0: number, x1: number, y1: number, jump = false, kMax = 9000): void {
    const k = Math.min(kMax, this.fitK(x0, y0, x1, y1, 0.82)); this.goal = { lon: (x0 + x1) / 2 + this.inset[0] / 2 / (k * COS), lat: (y0 + y1) / 2 - this.inset[1] / 2 / k, k }; this.clamp(this.goal); if (jump) this.view = { ...this.goal }; this.invalidate();
  }
  home(jump = false): void { this.fit(BOUNDS[0] + 0.05, BOUNDS[1] + 0.03, BOUNDS[2] - 0.05, BOUNDS[3] - 0.03, jump); }
  focusRow(i: number): void { const b = this.box, s = i * 4, m = Math.max(0.02, (b[s + 2] - b[s]) * 0.9, (b[s + 3] - b[s + 1]) * 0.9); this.fit(b[s] - m, b[s + 1] - m, b[s + 2] + m, b[s + 3] + m, false, 3200); }
  focusRows(l: number[]): void { if (!l.length) return; let x0 = 99, y0 = 99, x1 = -99, y1 = -99; for (const i of l) { const s = i * 4; x0 = Math.min(x0, this.box[s]); y0 = Math.min(y0, this.box[s + 1]); x1 = Math.max(x1, this.box[s + 2]); y1 = Math.max(y1, this.box[s + 3]); } this.fit(x0, y0, x1, y1); }
  zoomBy(f: number, at?: [number, number]): void {
    const g = this.goal, k = Math.max(this.kMin, Math.min(9000, g.k * f)), [px, py] = at ?? [(this.W - this.inset[0]) / 2, (this.H - this.inset[1]) / 2], lon = g.lon + (px - this.W / 2) / (g.k * COS), lat = g.lat - (py - this.H / 2) / g.k;
    this.goal = { lon: lon - (px - this.W / 2) / (k * COS), lat: lat + (py - this.H / 2) / k, k }; this.clamp(this.goal); this.invalidate();
  }
  select(i: number): void { if (i !== this.sel) { this.sel = i; this.invalidate(); } }
  /** Színek településenként; a rajzolás színenként egy útvonalat tölt ki. */
  setColors(col: string[]): void {
    const sig = col.join(''); if (sig === this.sig) return; this.sig = sig; this.groups.clear(); col.forEach((c, i) => { let p = this.groups.get(c); if (!p) { p = new Path2D(); this.groups.set(c, p); } p.addPath(this.paths[i]); }); this.invalidate();
  }
  setTheme(t: 'dark' | 'light'): void { this.setPalette(t === 'light' ? LIGHT : DARK); }
  setPalette(p: MapPalette): void { if (p !== this.pal) { this.pal = p; this.invalidate(); } }
  invalidate(): void { if (!this.visible || this.raf) return; this.raf = requestAnimationFrame((t) => { this.raf = 0; this.frame(t); }); }
  /** A képernyőpont alatti település sorszáma, vagy −1. */
  pick(px: number, py: number): number {
    const v = this.view, lon = v.lon + (px - this.W / 2) / (v.k * COS), lat = v.lat - (py - this.H / 2) / v.k, l = this.grid.get(Math.floor(lon * 10) * 1000 + Math.floor(lat * 10)); if (!l) return -1;
    for (const i of l) { const s = i * 4; if (lon < this.box[s] || lon > this.box[s + 2] || lat < this.box[s + 1] || lat > this.box[s + 3]) continue; const r = ring(i); let inn = false; for (let a = 0, b = r.length - 2; a < r.length; b = a, a += 2) if (r[a + 1] > lat !== r[b + 1] > lat && lon < ((r[b] - r[a]) * (lat - r[a + 1])) / (r[b + 1] - r[a + 1]) + r[a]) inn = !inn; if (inn) return i; }
    return -1;
  }
  private frame(t: number): void {
    const dt = Math.min(100, t - (this.last || t)); this.last = t; const v = this.view, g = this.goal, a = still() ? 1 : 1 - Math.exp(-dt / 110), far = Math.abs(Math.log(g.k / v.k)) > 0.002 || Math.abs(g.lon - v.lon) * v.k > 0.3 || Math.abs(g.lat - v.lat) * v.k > 0.3;
    if (far && dt > 0) { v.k = Math.exp(Math.log(v.k) + (Math.log(g.k) - Math.log(v.k)) * a); v.lon += (g.lon - v.lon) * a; v.lat += (g.lat - v.lat) * a; } else if (far) { /* első képkocka: a következőben lép */ } else this.view = { ...g };
    this.draw(); if (far) { this.onView(); this.invalidate(); } else this.last = 0;
  }
  draw(): void {
    const c = this.c, v = this.view, d = this.dpr, P = this.pal, k = v.k; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = P.bg; c.fillRect(0, 0, this.cv.width, this.cv.height);
    c.setTransform(k * d, 0, 0, k * d, (this.W / 2 - X(v.lon) * k) * d, (this.H / 2 - Y(v.lat) * k) * d); c.lineJoin = 'round';
    for (const [col, p] of this.groups) { c.fillStyle = col; c.fill(p); }
    c.strokeStyle = P.line; c.globalAlpha = Math.max(0.16, Math.min(0.7, (Math.log2(k) - 6.5) * 0.14)); c.lineWidth = Math.min(1.2, Math.max(0.5, k / 900)) / k; c.stroke(this.all); c.globalAlpha = 1;
    c.strokeStyle = P.county; c.globalAlpha = 0.75; c.lineWidth = (k > 600 ? 1.6 : 1.1) / k; c.stroke(this.county); c.globalAlpha = 1; c.strokeStyle = P.nation; c.lineWidth = 1.8 / k; c.stroke(this.nation);
    if (this.hov >= 0 && this.hov !== this.sel) { c.strokeStyle = P.sel; c.globalAlpha = 0.75; c.lineWidth = 1.5 / k; c.stroke(this.paths[this.hov]); c.globalAlpha = 1; }
    if (this.sel >= 0) { c.strokeStyle = P.halo; c.lineWidth = 5 / k; c.stroke(this.paths[this.sel]); c.strokeStyle = P.sel; c.lineWidth = 2.4 / k; c.stroke(this.paths[this.sel]); }
    c.setTransform(d, 0, 0, d, 0, 0); this.labels(); this.scale(); if (this.hov >= 0) this.tooltip();
  }
  private sx(lon: number): number { return this.W / 2 + (lon - this.view.lon) * COS * this.view.k; }
  private sy(lat: number): number { return this.H / 2 - (lat - this.view.lat) * this.view.k; }
  private labels(): void {
    const c = this.c, k = this.view.k, P = this.pal, min = k < 190 ? 62000 : k < 330 ? 30000 : k < 600 ? 11000 : k < 1100 ? 3500 : k < 2000 ? 900 : 0, used: number[][] = []; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const put = (text: string, x: number, y: number, size: number, bold: boolean): void => {
      c.font = `${bold ? 650 : 500} ${size}px Archivo, system-ui, sans-serif`; const w = c.measureText(text).width / 2 + 3, h = size / 2 + 2; if (x < -w || x > this.W + w || y < -h || y > this.H + h) return; for (const u of used) if (x - w < u[2] && x + w > u[0] && y - h < u[3] && y + h > u[1]) return;
      used.push([x - w, y - h, x + w, y + h]); c.strokeStyle = P.halo; c.lineWidth = 3; c.globalAlpha = 0.85; c.strokeText(text, x, y); c.globalAlpha = 1; c.fillStyle = P.text; c.fillText(text, x, y);
    };
    if (k < 900) put('Budapest', this.sx(19.06), this.sy(47.5), k < 330 ? 13 : 15, true);
    let n = 0; for (const i of this.rank) { const r = ROWS[i]; if (r.k === 1 ? k < 900 : r.k !== 2 && (r.p ?? 0) < min) { if (r.k === 1 || r.k === 2) continue; break; } const [lon, lat] = center(i); put(shortName(r), this.sx(lon), this.sy(lat), r.k === 2 ? (k < 330 ? 11.5 : 13) : r.k === 1 ? 12 : (r.p ?? 0) > 10000 ? 12 : 11, r.k === 2 || i === this.sel); if (++n > 900) break; }
  }
  private scale(): void {
    const c = this.c, P = this.pal, kmPx = this.view.k / 111.2, step = [500, 200, 100, 50, 20, 10, 5, 2, 1].find((s) => s * kmPx < 130) ?? 1, w = step * kmPx, x = 16, y = this.H - 46;
    c.strokeStyle = P.text; c.globalAlpha = 0.7; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y - 4); c.stroke(); c.globalAlpha = 1;
    c.font = '500 11px Archivo, system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'bottom'; c.strokeStyle = P.halo; c.lineWidth = 3; c.strokeText(`${step} km`, x + 5, y - 3); c.fillStyle = P.text; c.fillText(`${step} km`, x + 5, y - 3);
  }
  private tooltip(): void {
    const c = this.c, P = this.pal, lines = this.tip(this.hov); if (!lines.length) return; c.textAlign = 'left'; c.textBaseline = 'top'; const f = (b: boolean): string => `${b ? 650 : 450} ${b ? 13 : 12}px Archivo, system-ui, sans-serif`; let w = 0; lines.forEach((l, i) => { c.font = f(!i); w = Math.max(w, c.measureText(l).width); });
    const bw = w + 20, bh = 14 + lines.length * 17, x = Math.max(6, Math.min(this.W - bw - 6, this.px + 14)), y = Math.max(6, Math.min(this.H - bh - 6, this.py + 16)); c.fillStyle = P.tipBg; c.strokeStyle = P.tipLine; c.lineWidth = 1; c.beginPath(); c.roundRect(x, y, bw, bh, 5); c.fill(); c.stroke();
    lines.forEach((l, i) => { c.font = f(!i); c.fillStyle = i ? P.dim : P.text; c.fillText(l, x + 10, y + 8 + i * 17); });
  }
  private input(): void {
    const cv = this.cv, at = (e: PointerEvent | WheelEvent | MouseEvent): [number, number] => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, P = new Map<number, [number, number]>(); let moved = 0, pinch = 0;
    const hover = (i: number): void => { if (i !== this.hov) { this.hov = i; cv.style.cursor = i >= 0 ? 'pointer' : 'grab'; } this.invalidate(); };
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); P.set(e.pointerId, at(e)); moved = 0; pinch = 0; if (P.size === 1) cv.style.cursor = 'grabbing'; });
    cv.addEventListener('pointermove', (e) => {
      const p = at(e), o = P.get(e.pointerId); [this.px, this.py] = p; if (!o) { if (e.pointerType === 'mouse') hover(this.pick(p[0], p[1])); return; }
      if (P.size === 1) { const dx = p[0] - o[0], dy = p[1] - o[1]; moved += Math.abs(dx) + Math.abs(dy); if (moved > 4) { this.view.lon -= dx / (this.view.k * COS); this.view.lat += dy / this.view.k; this.clamp(this.view); this.goal = { ...this.view }; this.hov = -1; this.invalidate(); this.onView(); } P.set(e.pointerId, p); return; }
      P.set(e.pointerId, p); const [a, b] = [...P.values()], dist = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch > 0 && dist > 0) { this.goal = { ...this.view }; this.zoomBy(dist / pinch, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); this.view = { ...this.goal }; this.onView(); } pinch = dist; moved = 99;
    });
    const end = (e: PointerEvent): void => { const had = P.delete(e.pointerId); if (had && P.size === 0 && moved <= 4 && e.type === 'pointerup') { const p = at(e), i = this.pick(p[0], p[1]); if (i >= 0) this.onPick(i); } pinch = 0; cv.style.cursor = this.hov >= 0 ? 'pointer' : 'grab'; };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('pointerleave', () => { if (!P.size) hover(-1); });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomBy(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0028), at(e)); }, { passive: false });
    cv.addEventListener('dblclick', (e) => this.zoomBy(2, at(e)));
    cv.addEventListener('keydown', (e) => { const g = this.goal, s = 70 / g.k; let ok = true; if (e.key === '+' || e.key === '=') this.zoomBy(1.5); else if (e.key === '-') this.zoomBy(1 / 1.5); else if (e.key === 'ArrowLeft') g.lon -= s / COS; else if (e.key === 'ArrowRight') g.lon += s / COS; else if (e.key === 'ArrowUp') g.lat += s; else if (e.key === 'ArrowDown') g.lat -= s; else if (e.key === 'Home') this.home(); else ok = false; if (ok) { e.preventDefault(); e.stopPropagation(); this.clamp(g); this.invalidate(); } });
  }
}
