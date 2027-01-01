/** Sokszögek gömbfelszínre: lyukas fülvágás, él alapú (illeszkedő) finomítás, határvonal-szakaszok. */
import { arcs, ring, ringArea } from '../geo/topology.ts';
import { GEO } from '../world/data.ts';

export const RAD = Math.PI / 180;
export const sph = (lon: number, lat: number, r = 1): [number, number, number] => { const c = Math.cos(lat * RAD) * r; return [c * Math.sin(lon * RAD), Math.sin(lat * RAD) * r, c * Math.cos(lon * RAD)]; };
/** lon/lat gyűrűk (külső, lyukak…) háromszögekre bontva; a pontok listáját és az indexeket adja */
export function earcut(outer: number[], holes: number[][] = []): { p: number[]; ix: number[] } {
  let P = outer.slice(); if (ringArea(P) < 0) P = rev(P);
  for (const h0 of holes.map((h) => (ringArea(h) > 0 ? rev(h) : h)).sort((a, b) => maxX(b)[0] - maxX(a)[0])) { // a lyuk jobb szélső pontját összekötjük a külső gyűrűvel
    const [, hi] = maxX(h0), hx = h0[2 * hi], hy = h0[2 * hi + 1], n = P.length / 2; let best = -1, bd = Infinity;
    for (let i = 0; i < n; i++) { const x = P[2 * i], y = P[2 * i + 1], d = (x - hx) ** 2 + (y - hy) ** 2; if (d < bd && visible(P, hx, hy, x, y)) { bd = d; best = i; } } if (best < 0) continue;
    const m = h0.length / 2, ins: number[] = [P[2 * best], P[2 * best + 1]]; for (let k = 0; k <= m; k++) { const j = (hi + k) % m; ins.push(h0[2 * j], h0[2 * j + 1]); } P.splice(2 * best + 2, 0, ...ins.slice(2), P[2 * best], P[2 * best + 1]);
  }
  const n = P.length / 2, V = Array.from({ length: n }, (_, i) => i), ix: number[] = [], X = (i: number) => P[2 * i], Y = (i: number) => P[2 * i + 1], cr = (a: number, b: number, c: number) => (X(b) - X(a)) * (Y(c) - Y(a)) - (Y(b) - Y(a)) * (X(c) - X(a));
  let i = 0, fail = 0, eps = 0; while (V.length > 3) {
    const l = V.length, a = V[(i + l - 1) % l], b = V[i % l], c = V[(i + 1) % l]; let ok = cr(a, b, c) > -eps;
    if (ok) { const x0 = Math.min(X(a), X(b), X(c)), x1 = Math.max(X(a), X(b), X(c)), y0 = Math.min(Y(a), Y(b), Y(c)), y1 = Math.max(Y(a), Y(b), Y(c)); for (const q of V) { if (q === a || q === b || q === c) continue; const x = X(q), y = Y(q); if (x < x0 || x > x1 || y < y0 || y > y1) continue; if ((x === X(a) && y === Y(a)) || (x === X(b) && y === Y(b)) || (x === X(c) && y === Y(c))) continue; if (cr(a, b, q) >= 0 && cr(b, c, q) >= 0 && cr(c, a, q) >= 0) { ok = false; break; } } }
    if (ok || eps > 1) { ix.push(a, b, c); V.splice(i % l, 1); fail = 0; if (i >= V.length) i = 0; else i = (i + 1) % V.length; } else { i = (i + 1) % l; if (++fail > l) { eps = eps ? eps * 100 : 1e-9; fail = 0; } }
  } if (V.length === 3) ix.push(V[0], V[1], V[2]); return { p: P, ix };
}
const rev = (r: number[]): number[] => { const o: number[] = []; for (let i = r.length / 2 - 1; i >= 0; i--) o.push(r[2 * i], r[2 * i + 1]); return o; };
const maxX = (r: number[]): [number, number] => { let m = -Infinity, k = 0; for (let i = 0; i < r.length / 2; i++) if (r[2 * i] > m) { m = r[2 * i]; k = i; } return [m, k]; };
function visible(P: number[], ax: number, ay: number, bx: number, by: number): boolean { const n = P.length / 2, s = (x1: number, y1: number, x2: number, y2: number, x: number, y: number) => (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1); for (let i = 0, j = n - 1; i < n; j = i++) { const cx = P[2 * j], cy = P[2 * j + 1], dx = P[2 * i], dy = P[2 * i + 1]; if ((cx === bx && cy === by) || (dx === bx && dy === by)) continue; if (s(ax, ay, bx, by, cx, cy) > 0 !== s(ax, ay, bx, by, dx, dy) > 0 && s(cx, cy, dx, dy, ax, ay) > 0 !== s(cx, cy, dx, dy, bx, by) > 0) return false; } return true; }

/** Háromszöghalmaz gyűjtő: 4 lebegőpontos/csúcs (x,y,z,azonosító), a hosszú élek felezésével. */
export class Patch {
  v: number[] = []; ix: number[] = []; private lim: number; constructor(limDeg = 2.6) { this.lim = 2 * Math.sin((limDeg * RAD) / 2); }
  add(outer: number[], holes: number[][], id: number, r = 1): void {
    const { p, ix } = earcut(outer, holes), base = this.v.length / 4, L: number[] = [], key = new Map<string, number>();
    const put = (lon: number, lat: number): number => { const q = sph(lon, lat, r); this.v.push(q[0], q[1], q[2], id); L.push(lon, lat); return L.length / 2 - 1; };
    for (let i = 0; i < p.length; i += 2) put(p[i], p[i + 1]); const V = this.v, lim2 = (this.lim * r) ** 2, long = (a: number, b: number) => { const i = 4 * (base + a), j = 4 * (base + b); return (V[i] - V[j]) ** 2 + (V[i + 1] - V[j + 1]) ** 2 + (V[i + 2] - V[j + 2]) ** 2 > lim2; };
    const mid = (a: number, b: number): number => { const k = a < b ? `${a}_${b}` : `${b}_${a}`; let m = key.get(k); if (m === undefined) key.set(k, (m = put((L[2 * a] + L[2 * b]) / 2, (L[2 * a + 1] + L[2 * b + 1]) / 2))); return m; };
    const st: [number, number, number, number][] = []; for (let i = 0; i < ix.length; i += 3) st.push([ix[i], ix[i + 1], ix[i + 2], 0]);
    while (st.length) { const [a, b, c, d] = st.pop()!, x = d < 9 && long(a, b), y = d < 9 && long(b, c), z = d < 9 && long(c, a), e = d + 1; if (!x && !y && !z) { this.ix.push(base + a, base + b, base + c); continue; }
      if (x && y && z) { const p1 = mid(a, b), q = mid(b, c), s = mid(c, a); st.push([a, p1, s, e], [p1, b, q, e], [s, q, c, e], [p1, q, s, e]); } else if (x && y) { const p1 = mid(a, b), q = mid(b, c); st.push([p1, b, q, e], [a, p1, q, e], [a, q, c, e]); } else if (y && z) { const q = mid(b, c), s = mid(c, a); st.push([q, c, s, e], [b, q, s, e], [b, s, a, e]); } else if (z && x) { const s = mid(c, a), p1 = mid(a, b); st.push([s, a, p1, e], [c, s, p1, e], [c, p1, b, e]); } else if (x) { const p1 = mid(a, b); st.push([a, p1, c, e], [p1, b, c, e]); } else if (y) { const q = mid(b, c); st.push([b, q, a, e], [q, c, a, e]); } else { const s = mid(c, a); st.push([c, s, b, e], [s, a, b, e]); } }
  }
}
export function landPatch(): Patch { const P = new Patch(); GEO.regions.forEach((g, i) => { for (const poly of g.a) P.add(ring(poly[0]), poly.slice(1).map((h) => ring(h)), i); }); return P; }

/** Vonalszakaszok: 7 lebegőpontos/szakasz (a, b, típus). típus: 0 part, 1 országhatár, 2 belső határ, 3 folyó, 4 kiemelés, 5 körzethatár */
export class Lines { d: number[] = []; add(p: ArrayLike<number>, type: number, closed = false): void { const n = p.length / 2; for (let i = 0; i < (closed ? n : n - 1); i++) { const j = (i + 1) % n, x0 = p[2 * i], y0 = p[2 * i + 1], x1 = p[2 * j], y1 = p[2 * j + 1], k = Math.max(1, Math.ceil(Math.hypot((x1 - x0) * Math.cos(y0 * RAD), y1 - y0) / 2)); for (let s = 0; s < k; s++) { const a = sph(x0 + ((x1 - x0) * s) / k, y0 + ((y1 - y0) * s) / k), b = sph(x0 + ((x1 - x0) * (s + 1)) / k, y0 + ((y1 - y0) * (s + 1)) / k); this.d.push(...a, ...b, type); } } } }
let owners: Int32Array | null = null;
/** ívenként a két szomszédos régió sorszáma (−1: tenger) */
export function arcOwners(): Int32Array { if (owners) return owners; const o = new Int32Array(arcs().length * 2).fill(-1); GEO.regions.forEach((g, i) => { for (const poly of g.a) for (const r of poly) for (const a of r) { const k = (a < 0 ? ~a : a) * 2; if (o[k] < 0) o[k] = i; else o[k + 1] = i; } }); return (owners = o); }
export function borderLines(): Lines { const L = new Lines(), o = arcOwners(), A = arcs(); A.forEach((p, i) => { const a = o[2 * i], b = o[2 * i + 1]; if (a < 0) return; if (b < 0 && p.length > 3 && Math.abs(Math.abs(p[0]) - 180) < 1e-6 && Math.abs(Math.abs(p[p.length - 2]) - 180) < 1e-6) return; if (b < 0 && p[1] < -89.5) return; L.add(p, b < 0 ? 0 : GEO.regions[a].c === GEO.regions[b].c ? 2 : 1); }); return L; }
export function countryOutline(c: string): Lines { const L = new Lines(), o = arcOwners(); arcs().forEach((p, i) => { const a = o[2 * i], b = o[2 * i + 1], A = a >= 0 && GEO.regions[a].c === c, B = b >= 0 && GEO.regions[b].c === c; if (A !== B) L.add(p, 4); }); return L; }
export function regionOutline(i: number): Lines { const L = new Lines(); for (const poly of GEO.regions[i].a) for (const r of poly) L.add(ring(r), 4, true); return L; }
/** sima vonal a megadott pontokon át (Catmull–Rom): a durván egyszerűsített folyóvonalak közelről sem törnek meg élesen */
export function curve(p: number[], k = 6): number[] {
  const n = p.length / 2, o: number[] = []; if (n < 3) return p; const at = (i: number, c: number): number => p[2 * Math.max(0, Math.min(n - 1, i)) + c];
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < k; s++) { const t = s / k; for (const c of [0, 1]) { const a = at(i - 1, c), b = at(i, c), d = at(i + 1, c), e = at(i + 2, c); o.push(b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a)))); } }
  o.push(p[2 * n - 2], p[2 * n - 1]); return o;
}
