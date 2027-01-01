/**
 * Síktérkép: az egész világ egyszerre, területtartó (Equal Earth) vetületben, 2D-vásznon. A földgömb olvasható párja: kikapcsolt vagy nem elérhető 3D
 * mellett is működik, és visszajátszáskor nem marad takarásban a Föld túlsó fele. Határok: ugyanaz a térképadat, mint a földgömbé.
 */
import { GEO } from '../world/data.ts';
import { arcs, ring } from '../geo/topology.ts';
import type { C3 } from './registry.ts';
import type { Target } from './paint.ts';

const A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796, M = Math.sqrt(3) / 2, RAD = Math.PI / 180;
/** azok az élek, amelyek két ország között vagy a parton futnak (a közigazgatási egységek belső határai kimaradnak) */
let edges: Float64Array[] | null = null;
function borders(): Float64Array[] {
  if (edges) return edges; const A = arcs(), own = A.map(() => ['', '']); for (const g of GEO.regions) for (const a of g.a) for (const r of a) for (const i of r as unknown as number[]) { const k = own[i < 0 ? ~i : i]; if (k[0]) k[1] = g.c; else k[0] = g.c; }
  return (edges = A.filter((_, i) => own[i][0] && own[i][0] !== own[i][1]));
}
/** Equal Earth vetület (Šavrič, Patterson, Jenny 2018): hosszúság és szélesség fokban → sík koordináta */
export function project(lon: number, lat: number): [number, number] { const t = Math.asin(M * Math.sin(lat * RAD)), t2 = t * t, t6 = t2 * t2 * t2; return [(lon * RAD * Math.cos(t)) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))), t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))]; }
const XM = project(180, 0)[0], Y1 = project(0, 84)[1], Y0 = project(0, -57)[1];

export class FlatMap implements Target {
  readonly cv: HTMLCanvasElement; private c: CanvasRenderingContext2D; private W = 0; private H = 0; private d = 1; private paths = new Map<string, Path2D>(); private of: (c: string) => C3 | null = () => null; private edge = new Path2D(); private drawn = new Map<string, string>(); private sel: string | null = null; private hov: string | null = null;
  /** a feliratok és a sáv által takart részek [fent, lent] képpontban */ inset: [number, number] = [0, 0]; sea = '#0b0f15'; line = '#0b0f15'; ink = '#ffffff';
  /** külső réteg (eseményjelek) a térkép fölött: rajzoló (képpontban vetít), és a bemenet elsőbbsége (igaz: a térkép nem foglalkozik vele) */ over: ((c: CanvasRenderingContext2D, at: (p: [number, number]) => [number, number, boolean], px: number) => void) | null = null; before: ((x: number, y: number, e: MouseEvent, click: boolean) => boolean) | null = null; private T: [number, number, number] = [0, 0, 1];
  onPick: (c: string) => void = () => {}; onHover: (c: string | null, e: PointerEvent) => void = () => {};
  constructor(label: string) {
    this.cv = document.createElement('canvas'); this.cv.className = 'chflat'; this.cv.setAttribute('role', 'img'); this.cv.setAttribute('aria-label', label); this.c = this.cv.getContext('2d')!;
    this.cv.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch' && this.before?.(e.offsetX, e.offsetY, e, false)) { this.cv.style.cursor = 'pointer'; if (this.hov) { this.hov = null; this.draw(); } return; } const h = this.hit(e); if (h !== this.hov) { this.hov = h; this.draw(); } this.cv.style.cursor = h ? 'pointer' : ''; this.onHover(e.pointerType === 'touch' ? null : h, e); });
    this.cv.addEventListener('pointerleave', (e) => { if (this.hov) { this.hov = null; this.draw(); } this.onHover(null, e); }); this.cv.addEventListener('click', (e) => { if (this.before?.(e.offsetX, e.offsetY, e, true)) return; const h = this.hit(e); if (h) this.onPick(h); });
  }
  private build(): void {
    this.paths.clear(); const k = Math.min(this.W / (2 * XM), (this.H - this.inset[0] - this.inset[1]) / (Y1 - Y0)) * 0.985, cx = this.W / 2, cy = this.inset[0] + (this.H - this.inset[0] - this.inset[1]) / 2 + ((Y1 + Y0) / 2) * k; this.T = [cx, cy, k];
    for (const g of GEO.regions) { let p = this.paths.get(g.c); if (!p) { p = new Path2D(); this.paths.set(g.c, p); } for (const a of g.a) for (const r of a) { const q = ring(r as unknown as number[]); for (let i = 0; i < q.length; i += 2) { const [x, y] = project(q[i], q[i + 1]); if (i) p.lineTo(cx + x * k, cy - y * k); else p.moveTo(cx + x * k, cy - y * k); } p.closePath(); } }
    this.edge = new Path2D(); for (const a of borders()) for (let i = 0; i < a.length; i += 2) { const [x, y] = project(a[i], a[i + 1]); if (i && Math.abs(a[i] - a[i - 2]) < 180) this.edge.lineTo(cx + x * k, cy - y * k); else this.edge.moveTo(cx + x * k, cy - y * k); }
  }
  get ratio(): number { return this.d; }
  /** méret és takart részek; igazat ad, ha változott */
  fit(w: number, h: number, inset: [number, number]): boolean {
    const d = Math.min(2, devicePixelRatio || 1); w = Math.round(w); h = Math.round(h); if (w < 20 || h < 20 || (w === this.W && h === this.H && d === this.d && inset[0] === this.inset[0] && inset[1] === this.inset[1])) return false;
    this.W = w; this.H = h; this.d = d; this.inset = inset; this.cv.width = w * d; this.cv.height = h * d; this.build(); this.draw(); return true;
  }
  paint(of: (c: string) => C3 | null, mid = false): void { this.of = of; this.draw(mid); }
  select(c: string | null): void { if (c !== this.sel) { this.sel = c; this.draw(); } }
  private hit(e: MouseEvent): string | null { const r = this.cv.getBoundingClientRect(), x = (e.clientX - r.left) * this.d, y = (e.clientY - r.top) * this.d; this.c.setTransform(this.d, 0, 0, this.d, 0, 0); for (const [id, p] of this.paths) if (this.c.isPointInPath(p, x, y, 'evenodd')) return id; return null; }
  /** `part`: csak a változott színű országok újrafestése (átmenet közben) */
  draw(part = false): void {
    const c = this.c; if (!this.W) return; c.setTransform(this.d, 0, 0, this.d, 0, 0); if (!part || !this.drawn.size) { part = false; this.drawn.clear(); c.fillStyle = this.sea; c.fillRect(0, 0, this.W, this.H); } c.lineJoin = 'round'; c.lineWidth = 0.9;
    for (const [id, p] of this.paths) { const q = this.of(id) ?? [74, 78, 86], s = `rgb(${q.join()})`; if (part && this.drawn.get(id) === s) continue; this.drawn.set(id, s); c.fillStyle = c.strokeStyle = s; c.lineWidth = 0.5; c.fill(p, 'evenodd'); c.stroke(p); } // a saját színű körvonal eltünteti a közigazgatási egységek közti hajszálrést
    c.strokeStyle = this.line; c.lineWidth = 0.6; c.stroke(this.edge);
    c.strokeStyle = this.ink; for (const [id, lw] of [[this.hov, 1], [this.sel, 1.8]] as [string | null, number][]) { const p = id && this.paths.get(id); if (p) { c.lineWidth = lw; c.stroke(p); } }
    if (this.over && !part) { c.setTransform(1, 0, 0, 1, 0, 0); this.over(c, (p) => { const [x, y] = project(p[0], p[1]), [cx, cy, k] = this.T; return [(cx + x * k) * this.d, (cy - y * k) * this.d, true]; }, this.d); }
  }
}
