/** A földgömb kamerája: nézet és cél, országra illesztés, vetítés és visszavetítés. */
import { invert, lookAt, type M4, mmul, perspective, type V3 } from '../render/math.ts';
import { regionsOf, ring } from '../geo/topology.ts';
import { ROW } from '../world/data.ts';
import { type Flight, planFlight } from './flight.ts';
import { RAD, sph } from './mesh.ts';

export interface GlobeView { lon: number; lat: number; dist: number }

/** ahol a legnagyobb egybefüggő régió nem az ország törzse (Alaszka): középpont és fél kiterjedés fokban */
const CORE: Record<string, [lon: number, lat: number, dLon: number, dLat: number]> = { USA: [-96.5, 38.5, 32, 14] };

export class GlobeCamera {
  view: GlobeView = { lon: 19.3, lat: 38, dist: 3.4 };
  goal: GlobeView = { ...this.view };
  /** a képközép eltolása a fölé lógó panelek miatt (cél), és a pillanatnyi értéke */
  shift: [number, number] = [0, 0];
  protected sh: [number, number] = [0, 0];
  vp: M4 = new Float32Array(16);
  protected ivp: M4 = new Float32Array(16);
  eye: V3 = [0, 0, 3];
  fov = 30;
  protected w = 1;
  protected h = 1;

  /** Az ország befoglaló nézete; `fit` esetén a panelek mellett szabadon maradó képarányhoz igazítva. */
  frame(c: string, fit = false): GlobeView {
    const wide = fit && this.w > this.h ? Math.max(0.5, Math.min(1.05, 0.88 / ((this.w * (1 - Math.abs(this.shift[0]))) / this.h))) : 0.62;
    const all: number[][] = regionsOf(c).flatMap((r) => r.a.map((p) => ring(p[0])));
    let best: number[] = [], A = 0;
    for (const r of all) {
      let a0 = 999, a1 = -999, b0 = 99, b1 = -99;
      for (let i = 0; i < r.length; i += 2) { a0 = Math.min(a0, r[i]); a1 = Math.max(a1, r[i]); b0 = Math.min(b0, r[i + 1]); b1 = Math.max(b1, r[i + 1]); }
      const s = (a1 - a0) * (b1 - b0); if (s > A) { A = s; best = [a0, a1, b0, b1]; }
    }
    if (!best.length) { const q = ROW.get(c); return { lon: q?.lon ?? 0, lat: q?.lat ?? 0, dist: 1.05 }; }
    // a legnagyobb tag körüli, attól nem túl távoli részek férjenek bele
    const [cx, cy, dx, dy] = CORE[c] ?? [(best[0] + best[1]) / 2, (best[2] + best[3]) / 2, 45, 30];
    let x0 = 999, x1 = -999, y0 = 99, y1 = -99;
    for (const r of all) for (let i = 0; i < r.length; i += 2) {
      if (Math.abs(r[i] - cx) > dx || Math.abs(r[i + 1] - cy) > dy) continue;
      x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]);
    }
    const la = (y0 + y1) / 2, ext = Math.max((x1 - x0) * Math.cos(la * RAD) * wide, y1 - y0, 1.1) * RAD;
    return { lon: (x0 + x1) / 2, lat: la, dist: 1 + Math.min(2.2, ext * 2.35) };
  }

  /** folyamatban lévő repülés: a pálya, az eltelt idő, és a cél, ahogy induláskor állt */
  private trip: { f: Flight; t: number; goal: GlobeView; to: GlobeView } | null = null;
  /** Repülés indul a mostani célhoz, ha az elég messze van; közelre marad a csillapított mozgás. */
  protected takeoff(): void { const f = planFlight(this.view, this.goal); this.trip = f.len > 0.8 ? { f, t: 0, goal: this.goal, to: { ...this.goal } } : null; }
  protected land(): void { this.trip = null; }
  get flying(): boolean { return !!this.trip; }
  /**
   * A repülés egy lépése; hamis, ha nincs repülés. Bármely beavatkozás (húzás, görgő, nagyítógomb, másik cél) a célt írja át: ekkor a repülés azonnal véget ér,
   * a nézet ott marad, ahol tart, és csak a kért nagyítás érvényesül.
   */
  protected step(dt: number): boolean {
    const T = this.trip; if (!T) return false; const g = this.goal;
    if (g !== T.goal || g.dist !== T.to.dist || g.lon !== T.to.lon || g.lat !== T.to.lat) { this.trip = null; if (g === T.goal) this.goal = { ...this.view, dist: 1 + Math.max(0.028, Math.min(4.2, ((this.view.dist - 1) * (g.dist - 1)) / (T.to.dist - 1))) }; return false; }
    T.t += dt; const k = T.t / T.f.ms; Object.assign(this.view, T.f.at(k)); if (k >= 1) { this.trip = null; this.goal = { ...this.view }; } return true;
  }

  protected camera(): void {
    const v = this.view, alt = v.dist - 1, tilt = 0.62 * Math.max(0, 1 - alt / 0.75) ** 1.5, T = sph(v.lon, v.lat) as V3, la = v.lat * RAD, lo = v.lon * RAD;
    const nr: V3 = [-Math.sin(la) * Math.sin(lo), Math.cos(la), -Math.sin(la) * Math.cos(lo)], c = Math.cos(tilt) * alt, s = Math.sin(tilt) * alt;
    this.eye = [T[0] * (1 + c) - nr[0] * s, T[1] * (1 + c) - nr[1] * s, T[2] * (1 + c) - nr[2] * s];
    const near = Math.max(0.002, alt * 0.25), P = perspective(this.fov * RAD, this.w / this.h, near, v.dist + 2.2), V = lookAt(this.eye, T, nr);
    if (this.h > this.w) { const k = Math.max(0.62, this.w / this.h); P[0] *= k * 1.18; P[5] *= k * 1.18; }
    P[8] = -this.sh[0]; P[9] = -this.sh[1]; this.vp = mmul(P, V); this.ivp = invert(this.vp);
  }

  /** képernyőkoordináta [0..1] és láthatóság */
  project(lon: number, lat: number): [number, number, boolean] {
    const p = sph(lon, lat), m = this.vp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15], x = (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, y = (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w;
    const E = this.eye, f = p[0] * (E[0] - p[0]) + p[1] * (E[1] - p[1]) + p[2] * (E[2] - p[2]);
    return [x * 0.5 + 0.5, 0.5 - y * 0.5, w > 0 && f > 0.02 * (this.view.dist - 1) + 0.0005 && Math.abs(x) < 1.05 && Math.abs(y) < 1.05];
  }

  /** a felszín fölé emelt pont (egységgömb-koordináta) helye a képen; takarásban van, ha a Föld eltakarja */
  lift(p: V3): [number, number, boolean] {
    const m = this.vp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15], x = (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, y = (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, E = this.eye;
    const d: V3 = [p[0] - E[0], p[1] - E[1], p[2] - E[2]], a = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, b = E[0] * d[0] + E[1] * d[1] + E[2] * d[2], D = b * b - a * (E[0] ** 2 + E[1] ** 2 + E[2] ** 2 - 1), t = D > 0 ? (-b - Math.sqrt(D)) / a : 9;
    return [x * 0.5 + 0.5, 0.5 - y * 0.5, w > 0 && !(t > 0 && t < 0.999) && Math.abs(x) < 1.05 && Math.abs(y) < 1.05];
  }

  /** a képernyőpont alatti földrajzi hely */
  unproject(x: number, y: number): [number, number] | null {
    const m = this.ivp, X = x * 2 - 1, Y = 1 - y * 2, q = [0, 1, 2, 3].map((i) => m[i] * X + m[4 + i] * Y + m[8 + i] + m[12 + i]), E = this.eye;
    const d: V3 = [q[0] / q[3] - E[0], q[1] / q[3] - E[1], q[2] / q[3] - E[2]], l = Math.hypot(...d), n: V3 = [d[0] / l, d[1] / l, d[2] / l];
    const b = E[0] * n[0] + E[1] * n[1] + E[2] * n[2], c = E[0] ** 2 + E[1] ** 2 + E[2] ** 2 - 1, D = b * b - c; if (D < 0) return null;
    const t = -b - Math.sqrt(D); if (t < 0) return null;
    const p: V3 = [E[0] + n[0] * t, E[1] + n[1] * t, E[2] + n[2] * t];
    return [Math.atan2(p[0], p[2]) / RAD, Math.asin(Math.max(-1, Math.min(1, p[1]))) / RAD];
  }

  get moving(): boolean { return !!this.trip || Math.abs(this.goal.dist - this.view.dist) > 0.002 || Math.abs(this.goal.lon - this.view.lon) > 0.02; }
}
