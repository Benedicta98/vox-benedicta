/**
 * Az amerikai többszintű térkép vászna (Canvas 2D), a LocalMap mintájára: saját vászon a 3D-nézet fölött, ezért kikapcsolt 3D mellett is működik; csak változáskor rajzol; a színezést, a feliratokat és
 * a műveletek jelentését a hívó adja (usmap-hud.ts). Két réteg van: az alap (kitöltések, határok, feliratok) és a jelölés (rámutatás, kijelölés), így az egérmozgás nem rajzolja újra a sokszögeket.
 * Az útvonalak alakzatonként és részletességenként egyszer épülnek fel; színenként egyetlen kitöltés készül. Mozgatás közben, ha a réteg sok pontból áll, a legutóbbi kép mozog, és megálláskor készül új.
 * Koordináták: vászon-km (pack-geo.ts), `k` = képpont egy kilométerre.
 */
import { geoBounds, insets, labelPoint, pieceAt, pieceBoxes, pieceUnits, stateFips, stateLabel } from '../usa/data.ts';
import type { MapShapes, PlacePoints } from '../usa/view.ts';
import { BUDGET, closes, COLORS, detail, geometry, national, nearest, neighbour, tolFor, unitAtPiece, type Fill, type Geometry, type Theme } from './usmap-core.ts';

export interface UsView { x: number; y: number; k: number }
/** Amit a vászon mutat. `S`: a kirajzolt egységek, `fills`: egységenként a kitöltés; `area`: a megnyitott egység sorszáma `S`-ben (a többi halványul), −1: nincs. `P`: településpontok a `pts` sorszámokkal, `pf`: soronként a pont kitöltése; `pickPts`: a pontok választhatók-e. */
export interface Scene { S: MapShapes; states: MapShapes; parent: number; fills: readonly Fill[]; area: number; P: PlacePoints | null; pts: readonly number[]; pf: readonly Fill[] | null; pickPts: boolean; sel: string; narrow: boolean; th: Theme; aria: string }
/** Amire a mutató vagy a koppintás esett: egység vagy település kulcsa; `piece`: az alatta lévő térképi darab (−1: nincs). */
export interface Hit { key: string; piece: number }
interface Paths { unit: Path2D[]; lines: Path2D }
const PATHS = new WeakMap<Geometry, Paths>(), ANCHOR = new WeakMap<MapShapes, Float64Array>(), KMAX = 90, /** ennyi rajzolt gyűrűpont fölött mozgás közben a legutóbbi kép mozog (szoftveres raszterezésnél a teljes rajz tízezres pontszámnál 10–60 ms) */ HEAVY = 12000;
function pathsOf(g: Geometry): Paths {
  let p = PATHS.get(g); if (p) return p; const lines = new Path2D();
  const unit = g.rings.map((rs) => { const q = new Path2D(); for (const r of rs) { q.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) q.lineTo(r[i], r[i + 1]); q.closePath(); } return q; });
  for (const a of g.lines) { lines.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) lines.lineTo(a[i], a[i + 1]); } PATHS.set(g, (p = { unit, lines })); return p;
}
/** A tagállam betétkerete (Alaszka, Hawaii, a területek); üres az összefüggő tagállamoknál. */
let FRAMES: string[] | null = null;
const frameOf = (st: number): string => (FRAMES ??= stateFips().map((f) => insets().find((q) => q.fips.includes(f))?.id ?? ''))[st];
/** Az egységek feliratpontja: a befoglaló téglalap közepe, ha az a környezetével együtt az egységen belül van; különben a téglalap 14×14-es rácsán az a belső pont, amely a legmesszebb van a határtól; végső esetben a legnagyobb darab címkepontja. */
export function anchors(S: MapShapes): Float64Array {
  let a = ANCHOR.get(S); if (a) return a; const B = geometry(S, 0).box, pb = pieceBoxes(); a = new Float64Array(S.keys.length * 2).fill(NaN);
  for (let u = 0; u < S.keys.length; u++) {
    if (S.lv === 'st') { const [x, y] = stateLabel(S.st[u]); a[2 * u] = x; a[2 * u + 1] = y; continue; }
    if (!(B[4 * u] === B[4 * u])) continue; const x = (B[4 * u] + B[4 * u + 2]) / 2, y = (B[4 * u + 1] + B[4 * u + 3]) / 2; const mx = (B[4 * u + 2] - B[4 * u]) * 0.1, my = (B[4 * u + 3] - B[4 * u + 1]) * 0.1; if ([[0, 0], [mx, 0], [-mx, 0], [0, my], [0, -my]].every(([p, q]) => unitAtPiece(S, pieceAt(x + p, y + q)) === u)) { a[2 * u] = x; a[2 * u + 1] = y; continue; }
    const N = 14, w = (B[4 * u + 2] - B[4 * u]) / N, h = (B[4 * u + 3] - B[4 * u + 1]) / N, inn = new Uint8Array((N + 2) * (N + 2)); let best = 0, at = -1; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (unitAtPiece(S, pieceAt(B[4 * u] + (i + 0.5) * w, B[4 * u + 1] + (j + 0.5) * h)) === u) inn[(j + 1) * (N + 2) + i + 1] = 1;
    for (let j = 1; j <= N; j++) for (let i = 1; i <= N; i++) if (inn[j * (N + 2) + i]) { let d = 1e9; for (let q = 0; q <= N + 1; q++) for (let p = 0; p <= N + 1; p++) if (!inn[q * (N + 2) + p]) d = Math.min(d, ((p - i) * w) ** 2 + ((q - j) * h) ** 2); if (d > best) { best = d; at = j * (N + 2) + i; } }
    if (at >= 0) { a[2 * u] = B[4 * u] + ((at % (N + 2)) - 0.5) * w; a[2 * u + 1] = B[4 * u + 1] + (Math.floor(at / (N + 2)) - 0.5) * h; continue; }
    let b = -1, q = -1; for (const p of S.pieces[u]) { const s = (pb[4 * p + 2] - pb[4 * p]) * (pb[4 * p + 3] - pb[4 * p + 1]); if (s > b) { b = s; q = p; } } if (q >= 0) { const [lx, ly] = labelPoint(q); a[2 * u] = lx; a[2 * u + 1] = ly; }
  } ANCHOR.set(S, a); return a;
}
const FONT = 'px Archivo, system-ui, sans-serif';
/** A tagállamok rajzolt területe vászon-km²-ben (a gyűrűk előjeles területének összege): ebből dől el, látszik-e a színük egy nagyításnál. */
const AREAS = new WeakMap<MapShapes, Float64Array>();
function areas(S: MapShapes): Float64Array { let a = AREAS.get(S); if (!a) AREAS.set(S, (a = Float64Array.from(geometry(S, 0).rings, (rs) => rs.reduce((t, r) => { let q = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) q += r[j] * r[i + 1] - r[i] * r[j + 1]; return t + Math.abs(q) / 2; }, 0)))); return a; }
/** A határvonalak a `km`-nél kisebb szigetek (egyetlen zárt ívű gyűrűk) nélkül: a pár képpontos szigeteken a vonal eltakarná a kitöltést. */
const BIG = new WeakMap<Geometry, Map<number, Path2D>>();
function linesFrom(g: Geometry, km: number): Path2D {
  let m = BIG.get(g); if (!m) BIG.set(g, (m = new Map())); let q = m.get(km); if (q) return q; q = new Path2D();
  for (const a of g.lines) { const shut = a[0] === a[a.length - 2] && a[1] === a[a.length - 1]; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < a.length; i += 2) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]); } if (shut && Math.max(x1 - x0, y1 - y0) < km) continue; q.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) q.lineTo(a[i], a[i + 1]); }
  m.set(km, q); return q;
}
/** Az északkeleti part kis egységei: ahol a feliratuk nem fér el rajtuk, az óceánon álló oszlopba kerül, vonallal a helyükhöz kötve. */
const COAST: ReadonlySet<string> = new Set(['VT', 'NH', 'MA', 'RI', 'CT', 'NJ', 'DE', 'MD', 'DC']);
/** Ennyi négyzetképpont alatt egy egység színe nem látszik: rögzített méretű jel áll helyette. */
const SMALL = 110;
/** Egy kiemelt felirat: `x`, `y` a jel közepe vagy a felirat bal széle, `mark`: színes jellel, `to`: a vonal vége (az egység helye), `w`: a teljes szélesség. */
interface Tag { u: number; x: number; y: number; mark: boolean; to?: [number, number]; w: number }

export class UsMap {
  readonly cv: HTMLCanvasElement; readonly top: HTMLCanvasElement; private c: CanvasRenderingContext2D; private o: CanvasRenderingContext2D;
  W = 2; H = 2; dpr = 1; visible = false; scene: Scene | null = null; view: UsView = { x: 0, y: 0, k: 0.1 }; goal: UsView = { ...this.view }; hov: Hit | null = null;
  /** a lebegő vezérlők és a hírsáv által takart margók: fent, jobbra, lent, balra */ inset: [number, number, number, number] = [0, 0, 0, 0];
  /** a legutóbbi teljes rajzolás parancsainak ideje (ms; a raszterezés nélkül), a rajzolt egységek és pontok száma, a legutóbbi útvonalépítés ideje */ stats = { draw: 0, polys: 0, points: 0, build: 0, frames: 0, tol: 0 };
  onPick: (h: Hit, touch: boolean) => void = () => {}; onHover: (h: Hit | null, x: number, y: number) => void = () => {}; onUp: () => void = () => {}; onEnter: () => void = () => {}; onMove: (key: string) => void = () => {}; onEscape: () => void = () => {}; onView: () => void = () => {};
  private raf = 0; private last = 0; private box: [number, number, number, number] = geoBounds(); private kMaxFit = KMAX; private fitK0 = 0.1; private auto = true; private geo: Geometry | null = null; private stGeo: Geometry | null = null; private geoOf: MapShapes | null = null; private groups: { f: Fill; p: Path2D }[] = []; private painted: readonly Fill[] | null = null; private pgeo: Geometry | null = null;
  private pats = new Map<string, CanvasPattern>(); private snap: HTMLCanvasElement | null = null; private snapAt: UsView | null = null; private moving = false; private drawn: UsView | null = null; private settle = 0;
  /** a megnyitott egység szülőjének téglalapja (usmap-hud.ts állítja): a kicsinyítés akkor zárja be az egységet, amikor a szülő illesztett nézete már majdnem elért */ parentBox: readonly number[] | null = null; private held = false; private spin = 0; private tags: Tag[] = [];
  constructor(host: HTMLElement, before: Element | null) {
    const mk = (cls: string): HTMLCanvasElement => { const c = document.createElement('canvas'); c.className = cls; c.style.display = 'none'; host.insertBefore(c, before); return c; };
    this.cv = mk('lm'); this.cv.tabIndex = 0; this.cv.setAttribute('role', 'application'); this.cv.setAttribute('aria-roledescription', 'térkép'); this.cv.setAttribute('aria-describedby', 'usm-keys'); this.top = mk('ov'); this.top.style.zIndex = '1'; this.top.setAttribute('aria-hidden', 'true'); this.c = this.cv.getContext('2d')!; this.o = this.top.getContext('2d')!; this.input();
  }
  show(v: boolean): void { if (v === this.visible) return; this.visible = v; this.cv.style.display = this.top.style.display = v ? '' : 'none'; if (v) { this.resize(); this.invalidate(); } else this.hover(null, 0, 0); }
  resize(): void {
    const w = Math.max(2, this.cv.clientWidth), h = Math.max(2, this.cv.clientHeight), d = Math.min(2, devicePixelRatio || 1); if (!this.visible || (w === this.W && h === this.H && d === this.dpr)) return;
    this.W = w; this.H = h; this.dpr = d; for (const c of [this.cv, this.top]) { c.width = Math.round(w * d); c.height = Math.round(h * d); } this.pats.clear(); this.snapAt = null; this.drawn = null; if (this.auto) this.fit(this.box, true, this.kMaxFit); this.invalidate();
  }
  setInset(t: number, r: number, b: number, l: number): void { const o = this.inset; if (Math.abs(o[0] - t) + Math.abs(o[1] - r) + Math.abs(o[2] - b) + Math.abs(o[3] - l) < 3) return; this.inset = [t, r, b, l]; if (this.auto) this.fit(this.box, !this.drawn, this.kMaxFit); }
  setScene(s: Scene): void {
    const o = this.scene; if (o && o.S === s.S && o.fills === s.fills && o.area === s.area && o.P === s.P && o.pts === s.pts && o.pf === s.pf && o.th === s.th && o.narrow === s.narrow) { if (o.sel !== s.sel || o.aria !== s.aria || o.pickPts !== s.pickPts) { this.scene = s; this.cv.setAttribute('aria-label', s.aria); this.drawTop(); } return; }
    if (o?.th !== s.th) this.pats.clear(); if (o?.S !== s.S) { this.geo = null; this.hov = null; } if (o?.narrow !== s.narrow) this.geo = null; this.scene = s; this.snapAt = null; this.drawn = null; this.cv.setAttribute('aria-label', s.aria); this.invalidate();
  }
  // ------------------------------------------------------------ nézet
  private fitK(b: readonly number[], pad: number): number { const [t, r, bt, l] = this.inset; return Math.min((Math.max(40, this.W - l - r) * pad) / Math.max(1, b[2] - b[0]), (Math.max(40, this.H - t - bt) * pad) / Math.max(1, b[3] - b[1])); }
  private get kMin(): number { return this.fitK(geoBounds(), 0.94) * 0.8; }
  private clamp(v: UsView): void { const B = geoBounds(); v.k = Math.max(this.kMin, Math.min(KMAX, v.k)); v.x = Math.max(B[0], Math.min(B[2], v.x)); v.y = Math.max(B[1], Math.min(B[3], v.y)); }
  /** Egy téglalapra illeszt (vászon-km); a takart margókat kihagyja a középre igazításból. Amíg a felhasználó nem mozdítja a nézetet, átméretezéskor is ehhez igazodik. */
  fit(b: readonly number[], jump = false, kMax = KMAX): void {
    const [t, r, bt, l] = this.inset, k = Math.min(kMax, this.fitK(b, 0.94)); this.box = [b[0], b[1], b[2], b[3]]; this.kMaxFit = kMax; this.fitK0 = k; this.auto = true;
    this.goal = { x: (b[0] + b[2]) / 2 + (r - l) / 2 / k, y: (b[1] + b[3]) / 2 + (bt - t) / 2 / k, k }; if (jump) { this.view = { ...this.goal }; this.drawn = null; } this.invalidate();
  }
  home(jump = false): void { this.fit(geoBounds(), jump); }
  /** Legalább ekkora nagyításra közelít, a nézet közepét megtartva. */
  atLeast(k: number): void { if (this.goal.k < k) { this.auto = false; this.goal.k = k; this.invalidate(); } }
  /** `cont`: egy folyamatos mozdulat (görgetés, csippentés) része; egy mozdulat legfeljebb egy szintet zár be. */
  zoomBy(f: number, p?: [number, number], cont = false): void {
    if (!cont) this.held = false;
    const g = this.goal, k = Math.max(this.kMin, Math.min(KMAX, g.k * f)), [t, r, b, l] = this.inset, [px, py] = p ?? [(this.W + l - r) / 2, (this.H + t - b) / 2], x = g.x + (px - this.W / 2) / g.k, y = g.y + (py - this.H / 2) / g.k;
    this.auto = false; this.goal = { x: x - (px - this.W / 2) / k, y: y - (py - this.H / 2) / k, k }; this.clamp(this.goal); const B = this.parentBox;
    if (f < 1 && B && !this.held) { const up = this.fitK(B, 0.94); if (closes(this.goal.k, this.fitK0, up)) { this.held = true; this.parentBox = null; this.box = [B[0], B[1], B[2], B[3]]; this.kMaxFit = KMAX; this.fitK0 = up; this.onUp(); } } this.invalidate();
  }
  invalidate(): void { if (!this.visible || this.raf) return; this.raf = requestAnimationFrame((t) => { this.raf = 0; this.frame(t); }); }
  private frame(t: number): void {
    if (!this.scene || this.W < 20 || this.H < 20) return; const dt = Math.min(100, t - (this.last || t)); this.last = t; const v = this.view, g = this.goal, still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, a = still ? 1 : 1 - Math.exp(-Math.max(dt, 8) / 90), far = Math.abs(Math.log(g.k / v.k)) > 0.003 || Math.abs(g.x - v.x) * v.k > 0.4 || Math.abs(g.y - v.y) * v.k > 0.4;
    if (far) { v.k = Math.exp(Math.log(v.k) + (Math.log(g.k) - Math.log(v.k)) * a); v.x += (g.x - v.x) * a; v.y += (g.y - v.y) * a; } else this.view = { ...g };
    const move = far || this.moving; if (move && this.drawn && this.stats.points > HEAVY && this.gap() < 0.3) this.blit(); else this.draw(!move);
    if (far) this.invalidate(); else { this.last = 0; this.onView(); if (this.moving) { clearTimeout(this.settle); this.settle = window.setTimeout(() => { this.moving = false; this.invalidate(); }, 140); } }
  }
  /** Mekkora a mozgatott kép mellett üresen maradó legszélesebb sáv a vászon méretéhez képest: egy határ fölött új teljes rajz készül. */
  private gap(): number { const a = this.snapAt ?? this.drawn; if (!a) return 1; const v = this.view, f = v.k / a.k, x = this.W / 2 - (v.x - a.x) * v.k - (this.W / 2) * f, y = this.H / 2 - (v.y - a.y) * v.k - (this.H / 2) * f; return Math.max(0, x / this.W, 1 - (x + this.W * f) / this.W, y / this.H, 1 - (y + this.H * f) / this.H); }
  /** A legutóbbi teljes kép eltolva és nagyítva: mozgás közben ez áll a pontos rajz helyén; a szabadon maradó sávban a tagállamok körvonala látszik. */
  private blit(): void {
    if (!this.snapAt) { const s = (this.snap ??= document.createElement('canvas')); s.width = this.cv.width; s.height = this.cv.height; s.getContext('2d')!.drawImage(this.cv, 0, 0); this.snapAt = { ...this.drawn! }; }
    const c = this.c, d = this.dpr, a = this.snapAt, v = this.view, f = v.k / a.k; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = COLORS[this.scene!.th].stage; c.fillRect(0, 0, this.cv.width, this.cv.height);
    if (this.stGeo && this.gap() > 0.004) { const s = this.scene!, P = COLORS[s.th], st = pathsOf(this.stGeo), own = s.parent >= 0 ? frameOf(s.parent) : ''; this.world(c); c.fillStyle = P.land; c.strokeStyle = P.border; c.lineWidth = 0.9 / v.k; c.globalAlpha = 1; st.unit.forEach((q, u) => { if (s.parent < 0 || frameOf(u) === own) c.fill(q); }); c.globalAlpha = 0.5; if (s.parent < 0) c.stroke(st.lines); c.globalAlpha = 1; }
    c.setTransform(f, 0, 0, f, (this.W / 2 - (v.x - a.x) * v.k - (this.W / 2) * f) * d, (this.H / 2 - (v.y - a.y) * v.k - (this.H / 2) * f) * d); c.drawImage(this.snap!, 0, 0); this.drawTop();
  }
  /** A nagyításhoz illő részletesség; mozgás közben nem vált, hogy ne épüljenek útvonalak. */
  private prepare(settled: boolean): void {
    const s = this.scene!, t0 = performance.now(), lim = s.narrow ? BUDGET.narrow : BUDGET.wide, t = tolFor(this.goal.k); if (this.geo && this.stGeo && !settled && this.geoOf === s.S) { /* mozgás közben a részletesség marad */ }
    else if (s.S === s.states) this.geo = this.stGeo = geometry(s.states, t);
    else if (s.S.parent === undefined) { const q = national(s.S, s.states, lim, t); this.stGeo = q?.st ?? geometry(s.states, 3); this.geo = q?.g ?? geometry(s.S, 3); }
    else { this.stGeo = geometry(s.states, t); this.geo = detail(s.S, { polys: lim.polys, points: lim.points - this.stGeo.points }, 0) ?? geometry(s.S, 3); }
    this.geoOf = s.S;
    if (this.pgeo !== this.geo || this.painted !== s.fills) {
      const U = pathsOf(this.geo).unit, m = new Map<string, { f: Fill; p: Path2D }>(); s.fills.forEach((f, i) => { if (!U[i]) return; const id = f.c + f.pat; let g = m.get(id); if (!g) m.set(id, (g = { f, p: new Path2D() })); g.p.addPath(U[i]); }); this.groups = [...m.values()]; this.pgeo = this.geo; this.painted = s.fills; this.stats.build = performance.now() - t0;
    }
  }
  private pattern(f: Fill): CanvasPattern {
    const s = this.scene!, P = COLORS[s.th], id = f.c + f.pat, hit = this.pats.get(id); if (hit) return hit; const n = Math.round(8 * this.dpr), q = document.createElement('canvas'); q.width = q.height = n; const c = q.getContext('2d')!; c.fillStyle = P.land; c.fillRect(0, 0, n, n); c.fillStyle = c.strokeStyle = f.c;
    if (f.pat === 'dots') { c.beginPath(); c.arc(n / 4, n / 4, n / 7, 0, 7); c.arc((3 * n) / 4, (3 * n) / 4, n / 7, 0, 7); c.fill(); }
    else if (f.pat === 'void') { c.lineWidth = Math.max(1, n * 0.12); c.beginPath(); for (const o of [-n, 0, n]) { c.moveTo(o - 1, n + 1); c.lineTo(o + n + 1, -1); } c.stroke(); }
    else { c.lineWidth = n * 0.42; c.beginPath(); for (const o of [-n, 0, n]) if (f.pat === 'stripe') { c.moveTo(o - 1, n + 1); c.lineTo(o + n + 1, -1); } else { c.moveTo(o - 1, -1); c.lineTo(o + n + 1, n + 1); } c.stroke(); }
    const p = c.createPattern(q, 'repeat')!; this.pats.set(id, p); return p;
  }
  private fill(c: CanvasRenderingContext2D, f: Fill, p: Path2D): void { if (f.pat === 'flat') { c.fillStyle = f.c; c.fill(p); return; } const q = this.pattern(f), m = c.getTransform(); q.setTransform(m.inverse()); c.fillStyle = q; c.fill(p); }
  private world(c: CanvasRenderingContext2D): void { const v = this.view, d = this.dpr; c.setTransform(v.k * d, 0, 0, v.k * d, (this.W / 2 - v.x * v.k) * d, (this.H / 2 - v.y * v.k) * d); }
  private sx(x: number): number { return this.W / 2 + (x - this.view.x) * this.view.k; }
  private sy(y: number): number { return this.H / 2 + (y - this.view.y) * this.view.k; }
  // ------------------------------------------------------------ rajz
  draw(settled = true): void {
    const s = this.scene; if (!s) return; this.prepare(settled); const t0 = performance.now(), parent = s.parent, own = parent >= 0 ? frameOf(parent) : '', near = (u: number): boolean => parent < 0 || frameOf(u) === own, c = this.c, k = this.view.k, P = COLORS[s.th], g = this.geo!, G = pathsOf(g), st = pathsOf(this.stGeo!);
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = P.stage; c.fillRect(0, 0, this.cv.width, this.cv.height); this.world(c); c.lineJoin = 'round'; c.lineCap = 'round';
    c.strokeStyle = P.frame; c.lineWidth = 1 / k; for (const f of insets()) { if (parent >= 0 && f.id !== own) continue; c.beginPath(); f.poly.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.stroke(); }
    if (s.S !== s.states) { c.fillStyle = P.land; st.unit.forEach((q, u) => { if (near(u)) c.fill(q); }); }
    for (const q of this.groups) this.fill(c, q.f, q.p);
    if (s.S !== s.states) { c.strokeStyle = P.line; const thin = parent >= 0 && k < 0.8 && g.polys > 60; c.globalAlpha = thin ? 0.6 : parent >= 0 ? 0.85 : Math.max(0.25, Math.min(0.8, 0.25 + (Math.log2(k) + 3.3) * 0.18)); c.lineWidth = (thin ? 0.55 : parent >= 0 ? 1 : Math.min(1, Math.max(0.5, k * 2))) / k; c.stroke(G.lines); }
    if (s.area >= 0 && G.unit[s.area]) { const q = new Path2D(), B = geoBounds(); q.rect(B[0] - 4000, B[1] - 4000, B[2] - B[0] + 8000, B[3] - B[1] + 8000); q.addPath(G.unit[s.area]); c.globalAlpha = 0.76; c.fillStyle = P.stage; c.fill(q, 'evenodd'); c.globalAlpha = 1; c.strokeStyle = P.border; c.lineWidth = 1.6 / k; c.stroke(G.unit[s.area]); }
    c.globalAlpha = 1; c.strokeStyle = s.S === s.states ? P.line : P.border; c.lineWidth = (s.S === s.states ? 1 : parent >= 0 ? 0.8 : 0.9) / k; c.globalAlpha = s.S === s.states ? 1 : parent >= 0 ? 0.35 : 0.8; if (parent >= 0) st.unit.forEach((q, u) => { if (near(u)) c.stroke(q); }); else c.stroke(linesFrom(this.stGeo!, 2 ** Math.floor(Math.log2(4 / k)))); c.globalAlpha = 1;
    if (parent >= 0) { c.lineWidth = 1.7 / k; c.strokeStyle = P.border; c.stroke(st.unit[parent]); }
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); this.points(c); this.labels(c); this.drawn = { ...this.view }; this.snapAt = null; this.stats = { draw: performance.now() - t0, polys: g.polys + (s.S === s.states ? 0 : this.stGeo!.polys), points: g.points + (s.S === s.states ? 0 : this.stGeo!.points), build: this.stats.build, frames: this.stats.frames + 1, tol: g.tol }; this.drawTop();
  }
  /** A településpont sugara képpontban a népességből. */
  private pr(i: number): number { const p = this.scene!.P!.pop[i]; return p > 1e6 ? 8 : p > 3e5 ? 6.5 : p > 1e5 ? 5.5 : p > 25000 ? 4.5 : 3.5; }
  private points(c: CanvasRenderingContext2D): void {
    const s = this.scene!, P = COLORS[s.th], q = s.P; if (!q) return; for (let j = s.pts.length - 1; j >= 0; j--) {
      const i = s.pts[j], x = this.sx(q.x[i]), y = this.sy(q.y[i]); if (!(x > -10 && y > -10 && x < this.W + 10 && y < this.H + 10)) continue; const r = this.pr(i), f = s.pf?.[i], z = f ?? { c: P.dot, pat: 'flat' as const }; c.beginPath(); c.arc(x, y, r + 1.6, 0, 7); c.fillStyle = P.halo; c.fill(); const p = new Path2D(); p.arc(x, y, r, 0, 7); this.fill(c, z, p);
      if (z.pat !== 'flat' || z.c === P.none) { c.strokeStyle = z.c === P.none ? P.grey : z.c; c.lineWidth = 1.2; c.stroke(p); }
    }
  }
  /** Az országos nézet kis egységei: az északkeleti part feliratai az óceánon, vonallal a helyükhöz kötve; a fővárosnak, a szigetterületeknek és minden más, ennél a nagyításnál nem látszó egységnek színes jele is van. A jel a tagállami rétegben választható. */
  private edge(c: CanvasRenderingContext2D, used: number[][]): void {
    const s = this.scene!, S = s.states, B = this.stGeo!.box, A = anchors(S), ar = areas(S), k = this.view.k, P = COLORS[s.th], own = s.S === S, tags = this.tags, size = 11.5; c.font = `600 ${size}${FONT}`;
    const bw = (u: number): number => (B[4 * u + 2] - B[4 * u]) * k, bh = (u: number): number => (B[4 * u + 3] - B[4 * u + 1]) * k, all = [...S.keys.keys()], on = (x: number, y: number): boolean => x > 4 && y > 4 && x < this.W - 4 && y < this.H - 4;
    // alacsony színpadon (nyitott panel a telefonon) az oszlop magasabb volna a térképnél, ezért elmarad
    const room = this.H - this.inset[0] - this.inset[2] > 190, col = all.filter((u) => room && COAST.has(S.short[u]) && (S.short[u] === 'VT' ? ar[u] * k * k < SMALL : bw(u) < 60 || bh(u) < 22) && on(this.sx(A[2 * u]), this.sy(A[2 * u + 1]))).sort((a, b) => A[2 * a + 1] - A[2 * b + 1]);
    if (col.length) { const x = Math.min(this.W - 44, Math.max(...all.filter((u) => COAST.has(S.short[u])).map((u) => this.sx(B[4 * u + 2]))) + 14); let y = -Infinity; for (const u of col) { const ax = this.sx(A[2 * u]), ay = this.sy(A[2 * u + 1]); y = Math.max(y + 15, ay + 6); const mark = own && ar[u] * k * k < SMALL; tags.push({ u, x, y, mark, to: [ax, ay], w: c.measureText(S.short[u]).width + (mark ? 16 : 0) }); } }
    for (const u of all) { const f = frameOf(u); if (!f || S.short[u] === 'AK') continue; const small = ar[u] * k * k < SMALL, isle = bw(u) < 70; if (!small && !isle) continue; const ax = this.sx(A[2 * u]), ay = this.sy(A[2 * u + 1]); if (!on(ax, ay)) continue;
      // ahol az egység színe látszik, a felirat mellé kerül; ahol nem, a helyén színes jel áll
      const mark = own && small; const w = c.measureText(S.short[u]).width + (mark ? 16 : 0); tags.push({ u, x: mark ? ax - 5 : S.short[u] === 'PR' ? this.sx(B[4 * u]) - w - 4 : this.sx(B[4 * u + 2]) + 4, y: ay, mark, w }); /* Puerto Rico felirata balra áll: jobbra a Virgin-szigetek jele van */ }
    c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    // egymást takaró jelek lejjebb csúsznak (közeli szigetkeretek kis nagyításnál)
    for (const t of tags) { const b = [t.x - 3, t.y - 8, t.x + t.w + 3, t.y + 8]; if (!t.to) for (let i = 0; i < 6 && used.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]); i++) { t.y += 9; b[1] += 9; b[3] += 9; } used.push(b); }
    for (const t of tags) if (t.to) { c.strokeStyle = P.text; c.globalAlpha = 0.55; c.lineWidth = 1; c.beginPath(); c.moveTo(t.x - 3, t.y); c.lineTo(t.to[0], t.to[1]); c.stroke(); c.globalAlpha = 1; c.fillStyle = P.text; c.beginPath(); c.arc(t.to[0], t.to[1], 1.6, 0, 7); c.fill(); }
    for (const t of tags) { const tx = t.x + (t.mark ? 15 : 0); if (t.mark) { const q = new Path2D(); q.roundRect(t.x, t.y - 5.5, 11, 11, 2.5); this.fill(c, s.fills[t.u], q); c.strokeStyle = P.text; c.lineWidth = 1; c.stroke(q); } c.strokeStyle = P.halo; c.lineWidth = 3; c.globalAlpha = 0.9; c.strokeText(S.short[t.u], tx, t.y); c.globalAlpha = 1; c.fillStyle = P.text; c.fillText(S.short[t.u], tx, t.y); }
  }
  private labels(c: CanvasRenderingContext2D): void {
    const s = this.scene!, P = COLORS[s.th], k = this.view.k, used: number[][] = []; this.tags = []; if (s.parent < 0) this.edge(c, used); const done = new Set(this.tags.map((t) => t.u)); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; let n = 0;
    const put = (t: string, x: number, y: number, size: number, w0: number, maxW: number): boolean => {
      c.font = `${w0} ${size}${FONT}`; const w = c.measureText(t).width; if (w > maxW) return false; const a = w / 2 + 3, h = size / 2 + 2; if (x < a || x > this.W - a || y < h || y > this.H - h) return true; for (const u of used) if (x - a < u[2] && x + a > u[0] && y - h < u[3] && y + h > u[1]) return true;
      used.push([x - a, y - h, x + a, y + h]); c.strokeStyle = P.halo; c.lineWidth = 3; c.globalAlpha = 0.9; c.strokeText(t, x, y); c.globalAlpha = 1; c.fillStyle = P.text; c.fillText(t, x, y); n++; return true;
    };
    const units = (S: MapShapes, B: Float64Array, only: number): void => {
      const A = anchors(S), st = S.lv === 'st', cty = S.lv === 'cty', ord = [...S.keys.keys()]; if (!st) ord.sort((a, b) => (B[4 * b + 2] - B[4 * b]) * (B[4 * b + 3] - B[4 * b + 1]) - (B[4 * a + 2] - B[4 * a]) * (B[4 * a + 3] - B[4 * a + 1]));
      for (const u of ord) {
        if ((only >= 0 && u !== only) || n > 700 || (st && done.has(u))) continue; const x = this.sx(A[2 * u]), y = this.sy(A[2 * u + 1]); if (!(x > -80 && y > -20 && x < this.W + 80 && y < this.H + 20)) continue; const w = (B[4 * u + 2] - B[4 * u]) * k, h = (B[4 * u + 3] - B[4 * u + 1]) * k;
        if (st) { if (w < 12 && h < 12) continue; if (!(k > 0.3 && w > 70 && h > 24 && put(S.n[u], x, y, 12.5, 600, w * 0.95))) put(S.short[u], x, y, 11.5, 600, Infinity); }
        else if (cty) { if (h > 13) put(S.short[u], x, y, w > 120 ? 12.5 : 11, 520, w * 1.05); } else if (h > 11) put(S.short[u], x, y, w > 60 ? 13 : 11, 620, Math.max(18, w * 1.05));
      }
    };
    const q = s.P; if (q && s.pts.length) {
      // a települések népesség szerint csökkenő sorrendben állnak: a felirat a pont fölé vagy alá kerül, és csak a nála nagyobb települések pontja és a már kitett feliratok zárják ki –
      // a kisebb szomszédok pontjai nem, különben a nagyvárosok maradnának felirat nélkül az elővárosaik miatt
      let m = 0; for (const i of s.pts) { const x = this.sx(q.x[i]), y = this.sy(q.y[i]), before = n, r0 = this.pr(i); if (x > 0 && y > 0 && x < this.W && y < this.H) used.push([x - r0, y - r0, x + r0, y + r0]); if (++m > 260) continue; const z = q.pop[i] > 1e5 ? 12.5 : 11.5, w = q.pop[i] > 1e5 ? 620 : 500; put(q.n[i], x, y - this.pr(i) - z / 2 - 3, z, w, Infinity); if (n === before) put(q.n[i], x, y + this.pr(i) + z / 2 + 3, z, w, Infinity); }
    }
    if (s.S === s.states) units(s.S, this.geo!.box, -1); else if (s.parent < 0) units(s.states, this.stGeo!.box, -1); else if (!s.pts.length) units(s.S, this.geo!.box, -1);
  }
  /** A jelölőréteg: rámutatás és kijelölés körvonala. */
  private drawTop(): void {
    const s = this.scene, o = this.o; if (!s || !this.visible) return; o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, this.top.width, this.top.height); const P = COLORS[s.th], k = this.view.k, G = this.geo ? pathsOf(this.geo) : null; if (!G) return;
    const mark = (key: string, strong: boolean): void => {
      if (!key) return; const u = s.S.keys.indexOf(key); o.lineJoin = 'round'; const t = s.S === s.states ? this.tags.find((q) => q.u === u && q.mark) : undefined;
      if (t) { o.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); o.beginPath(); o.roundRect(t.x - 2.5, t.y - 8, 16, 16, 4); o.strokeStyle = P.sel; o.lineWidth = strong ? 2.4 : 1.5; o.stroke(); }
      if (u >= 0) { this.world(o); if (strong) { o.strokeStyle = P.halo; o.lineWidth = 5.5 / k; o.stroke(G.unit[u]); } o.strokeStyle = P.sel; o.lineWidth = (strong ? 2.6 : 1.6) / k; o.globalAlpha = strong ? 1 : 0.85; o.stroke(G.unit[u]); o.globalAlpha = 1; return; }
      const i = s.P ? s.P.keys.indexOf(key) : -1; if (i < 0 || !s.P) return; o.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); const x = this.sx(s.P.x[i]), y = this.sy(s.P.y[i]), r = this.pr(i) + 3.5; if (!s.pts.includes(i)) { o.fillStyle = P.dot; o.beginPath(); o.arc(x, y, r - 3.5, 0, 7); o.fill(); } o.beginPath(); o.arc(x, y, r, 0, 7); if (strong) { o.strokeStyle = P.halo; o.lineWidth = 5; o.stroke(); } o.strokeStyle = P.sel; o.lineWidth = strong ? 2.4 : 1.6; o.stroke();
    };
    if (this.hov?.key && this.hov.key !== s.sel) mark(this.hov.key, false); mark(s.sel, true);
  }
  // ------------------------------------------------------------ pontkeresés és bemenet
  pick(px: number, py: number, touch = false): Hit {
    const s = this.scene; if (!s) return { key: '', piece: -1 }; const v = this.view, x = v.x + (px - this.W / 2) / v.k, y = v.y + (py - this.H / 2) / v.k;
    if (s.P && s.pickPts && s.pts.length) { const on = new Set(s.pts), i = nearest(s.P, x, y, (touch ? 20 : 12) / v.k, (q) => on.has(q)); if (i >= 0) return { key: s.P.keys[i], piece: -1 }; }
    if (s.parent < 0 && s.S === s.states) { const r = touch ? 20 : 12; let b = Infinity, q = -1; for (const t of this.tags) { const dx = Math.max(t.x - px, 0, px - t.x - t.w), dy = Math.abs(py - t.y), d = Math.hypot(dx, Math.max(0, dy - 5)); if (d < b && d < (t.mark ? r : touch ? 8 : 3)) { b = d; q = t.u; } } if (q >= 0) { const at = unitAtPiece(s.S, pieceAt(x, y)); if (at < 0 || b < 4) return { key: s.S.keys[q], piece: -1 }; } }
    let piece = pieceAt(x, y); if (piece >= 0 && s.parent >= 0 && frameOf(pieceUnits('st')[piece]) !== frameOf(s.parent)) piece = -1; const u = unitAtPiece(s.S, piece); return { key: u >= 0 && !(s.P && s.pickPts && s.area < 0) ? s.S.keys[u] : '', piece };
  }
  private hover(h: Hit | null, x: number, y: number): void { const a = this.hov?.key ?? ''; this.hov = h; if ((h?.key ?? '') !== a) { this.cv.style.cursor = h?.key ? 'pointer' : 'grab'; this.drawTop(); } this.onHover(h && (h.key || h.piece >= 0) ? h : null, x, y); }
  private step(dx: number, dy: number): void { const s = this.scene; if (!s) return; const pts = s.P && s.pickPts && s.pts.length, xy = pts ? s.pts.flatMap((i) => [s.P!.x[i], s.P!.y[i]]) : anchors(s.S), keys = pts ? s.pts.map((i) => s.P!.keys[i]) : s.S.keys; let f = keys.indexOf(s.sel); if (f < 0) { let b = Infinity; for (let i = 0; i < keys.length; i++) { const d = (xy[2 * i] - this.view.x) ** 2 + (xy[2 * i + 1] - this.view.y) ** 2; if (d < b) { b = d; f = i; } } if (f >= 0) this.onMove(keys[f]); return; } const n = neighbour(xy, f, dx, dy); if (n >= 0) { this.onMove(keys[n]); const sx = this.sx(xy[2 * n]), sy = this.sy(xy[2 * n + 1]); if (sx < 30 || sy < 30 || sx > this.W - 30 || sy > this.H - 30) { this.auto = false; this.goal = { x: xy[2 * n], y: xy[2 * n + 1], k: this.goal.k }; this.invalidate(); } } }
  private input(): void {
    const cv = this.cv, at = (e: PointerEvent | WheelEvent | MouseEvent): [number, number] => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, P = new Map<number, [number, number]>(); let moved = 0, pinch = 0;
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); P.set(e.pointerId, at(e)); if (P.size === 1) moved = 0; pinch = 0; this.held = false; this.hover(null, 0, 0); });
    cv.addEventListener('pointermove', (e) => {
      const p = at(e), o = P.get(e.pointerId); if (!o) { if (e.pointerType === 'mouse') this.hover(this.pick(p[0], p[1]), e.clientX, e.clientY); return; } P.set(e.pointerId, p);
      if (P.size === 1) { const dx = p[0] - o[0], dy = p[1] - o[1]; moved += Math.abs(dx) + Math.abs(dy); if (moved > 5) { if (!this.moving) { this.moving = true; cv.style.cursor = 'grabbing'; } clearTimeout(this.settle); this.auto = false; this.view.x -= dx / this.view.k; this.view.y -= dy / this.view.k; this.clamp(this.view); this.goal = { ...this.view }; this.invalidate(); } return; }
      const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); moved = 99; if (pinch > 0 && d > 0) { this.moving = true; clearTimeout(this.settle); this.goal = { ...this.view }; this.zoomBy(d / pinch, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], true); if (P.size) this.view = { ...this.goal }; } pinch = d;
    });
    const end = (e: PointerEvent): void => { const had = P.delete(e.pointerId); pinch = 0; if (!P.size) cv.style.cursor = 'grab'; if (had && !P.size && this.moving) { this.moving = false; clearTimeout(this.settle); this.invalidate(); } if (had && P.size === 0 && moved <= 5 && e.type === 'pointerup') { const p = at(e), t = e.pointerType !== 'mouse'; this.onPick(this.pick(p[0], p[1], t), t); } };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('pointerleave', () => { if (!P.size) this.hover(null, 0, 0); });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); this.hover(null, 0, 0); this.zoomBy(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0028), at(e), true); clearTimeout(this.spin); this.spin = window.setTimeout(() => { this.held = false; }, 260); }, { passive: false });
    cv.addEventListener('keydown', (e) => {
      const g = this.goal, s = 70 / g.k, A: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }, d = A[e.key]; let ok = true; if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (d && e.shiftKey) this.step(d[0], d[1]); else if (d) { this.auto = false; g.x += d[0] * s; g.y += d[1] * s; this.clamp(g); this.invalidate(); } else if (e.key === '+' || e.key === '=') this.zoomBy(1.5); else if (e.key === '-') this.zoomBy(1 / 1.5); else if (e.key === 'Home') this.fit(this.box, false, this.kMaxFit); else if (e.key === 'Enter') this.onEnter(); else if (e.key === 'Escape') this.onEscape(); else ok = false; if (ok) { e.preventDefault(); e.stopPropagation(); }
    });
  }
}
