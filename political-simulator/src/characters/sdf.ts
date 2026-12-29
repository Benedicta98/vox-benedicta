/** Távolságmezők és felületháló: a szereplők minden alkatrésze képletből készül, modellfájl nincs. */
import type { V3 } from '../render/math.ts';
export type Sdf = (x: number, y: number, z: number) => number;
export const smin = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * h * k * (1 / 6); };
export const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);
export const ell = (x: number, y: number, z: number, rx: number, ry: number, rz: number): number => { const a = Math.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2), b = Math.sqrt((x / (rx * rx)) ** 2 + (y / (ry * ry)) ** 2 + (z / (rz * rz)) ** 2); return b < 1e-9 ? -Math.min(rx, ry, rz) : (a * (a - 1)) / b; };
export const sph = (x: number, y: number, z: number, r: number): number => Math.sqrt(x * x + y * y + z * z) - r;
/** elkeskenyedő kapszula a→b, sugarak ra→rb */
export function cone(x: number, y: number, z: number, a: V3, b: V3, ra: number, rb: number): number { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz))); return Math.sqrt((px - dx * t) ** 2 + (py - dy * t) ** 2 + (pz - dz * t) ** 2) - (ra + (rb - ra) * t); }
export function rbox(x: number, y: number, z: number, hx: number, hy: number, hz: number, r: number): number { const a = Math.abs(x) - hx + r, b = Math.abs(y) - hy + r, c = Math.abs(z) - hz + r; return Math.sqrt(Math.max(a, 0) ** 2 + Math.max(b, 0) ** 2 + Math.max(c, 0) ** 2) + Math.min(Math.max(a, b, c), 0) - r; }
export const S01 = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** táblázatos sima görbe (Catmull–Rom), x szerint növekvő kulcsokkal */
export function curve(k: [number, number][]): (x: number) => number { const n = k.length; return (x) => { if (x <= k[0][0]) return k[0][1]; if (x >= k[n - 1][0]) return k[n - 1][1]; let i = 0; while (x > k[i + 1][0]) i++; const p1 = k[i], p2 = k[i + 1], p0 = k[i - 1] ?? p1, p3 = k[i + 2] ?? p2, h = p2[0] - p1[0], t = (x - p1[0]) / h, m1 = i ? ((p2[1] - p0[1]) / (p2[0] - p0[0])) * h : p2[1] - p1[1], m2 = i < n - 2 ? ((p3[1] - p1[1]) / (p3[0] - p1[0])) * h : p2[1] - p1[1], t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2; }; }
/** nem egyenletes rácstengely: a finom sávban `f`, azon kívül fokozatosan durvuló lépés */
export function axis(lo: number, hi: number, fine: [number, number], f: number, c: number): number[] { const o: number[] = []; let x = lo; while (x < hi) { o.push(x); const d = x < fine[0] ? fine[0] - x : x > fine[1] ? x - fine[1] : 0; x += Math.min(c, f + d * 0.16); } o.push(hi); return o; }

/** csontsúlyok 8 bitre, pontosan 255 összeggel (különben a csúcs elúszna a felületről) */
export function putW(o: Uint8Array, k: number, w: number[]): void { const t = w[0] + w[1] + w[2] + w[3] || 1; let s = 0, m = 0; for (let i = 0; i < 4; i++) { o[k + i] = Math.round((w[i] / t) * 255); s += o[k + i]; if (w[i] > w[m]) m = i; } o[k + m] += 255 - s; }
export interface Skin { p: Float32Array; n: Float32Array; uv: Float32Array; c: Float32Array; ix: Uint32Array; j: Uint8Array; w: Uint8Array; ma: Uint8Array; mb: Uint8Array }
export interface Vtx { c?: [number, number, number, number]; uv?: [number, number]; j: [number, number, number, number]; w: [number, number, number, number]; ma?: [number, number, number, number]; mb?: [number, number, number, number]; p?: V3 }
/** Felületháló (surface nets) keskeny sávos kiértékeléssel; a csúcsok Newton-lépéssel a felületre kerülnek. */
export function polygonize(f: Sdf, X: number[], Y: number[], Z: number[], attr: (p: V3, n: V3) => Vtx): Skin {
  const nx = X.length, ny = Y.length, nz = Z.length, D = new Float32Array(nx * ny * nz), id = (i: number, j: number, k: number) => i + nx * (j + ny * k), B = 4;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const i1 = Math.min(nx - 1, i + B), j1 = Math.min(ny - 1, j + B), k1 = Math.min(nz - 1, k + B), cx = (X[i] + X[i1]) / 2, cy = (Y[j] + Y[j1]) / 2, cz = (Z[k] + Z[k1]) / 2, d = f(cx, cy, cz), R = Math.hypot(X[i1] - X[i], Y[j1] - Y[j], Z[k1] - Z[k]) * 0.5, far = Math.abs(d) > R * 1.7 + 0.004;
    for (let c = k; c < Math.min(nz, k + B); c++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) D[id(a, b, c)] = far ? d : f(X[a], Y[b], Z[c]);
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), P: number[] = [], ix: number[] = [], E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let q = 0; q < 8; q++) { v[q] = D[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (v[q] < 0) m |= 1 << q; } if (m === 0 || m === 255) continue; let x = 0, y = 0, z = 0, c = 0;
    for (const [a, b] of E) { const s = (m >> a) & 1, t = (m >> b) & 1; if (s === t) continue; const u = v[a] / (v[a] - v[b]), ax = a & 1, ay = (a >> 1) & 1, az = a >> 2, bx = b & 1, by = (b >> 1) & 1, bz = b >> 2; x += X[i + ax] + (X[i + bx] - X[i + ax]) * u; y += Y[j + ay] + (Y[j + by] - Y[j + ay]) * u; z += Z[k + az] + (Z[k + bz] - Z[k + az]) * u; c++; }
    vid[id(i, j, k)] = P.length / 3; P.push(x / c, y / c, z / c);
  }
  const Q = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) ix.push(a, c, b, a, d, c); else ix.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = D[id(i, j, k)] < 0; if (o !== D[id(i + 1, j, k)] < 0) Q(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], !o); if (o !== D[id(i, j + 1, k)] < 0) Q(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], !o); if (o !== D[id(i, j, k + 1)] < 0) Q(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], !o); }
  const N = P.length / 3, out: Skin = { p: new Float32Array(N * 3), n: new Float32Array(N * 3), uv: new Float32Array(N * 2), c: new Float32Array(N * 4), ix: new Uint32Array(ix), j: new Uint8Array(N * 4), w: new Uint8Array(N * 4), ma: new Uint8Array(N * 4).fill(0), mb: new Uint8Array(N * 4) }, e = 0.0007;
  // egy Newton-lépés tetraéderes gradienssel, majd terület szerint súlyozott hálónormálisok
  for (let i = 0; i < N; i++) { const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2], a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e); const gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d, l = Math.hypot(gx, gy, gz) || 1, m = (a + b + c + d) / 4, s = Math.max(-0.003, Math.min(0.003, m * Math.min(1.2, (4 * e) / l))); P[3 * i] = x - (gx / l) * s; P[3 * i + 1] = y - (gy / l) * s; P[3 * i + 2] = z - (gz / l) * s; }
  const nn = new Float64Array(N * 3); for (let i = 0; i < ix.length; i += 3) { const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, c]) { nn[k] += x; nn[k + 1] += y; nn[k + 2] += z; } }
  let sgn = 0; for (let i = 0; i < N; i += Math.max(1, N >> 6)) { const l = Math.hypot(nn[3 * i], nn[3 * i + 1], nn[3 * i + 2]) || 1, h = 0.002; sgn += f(P[3 * i] + (nn[3 * i] / l) * h, P[3 * i + 1] + (nn[3 * i + 1] / l) * h, P[3 * i + 2] + (nn[3 * i + 2] / l) * h) > 0 ? 1 : -1; } const S = sgn < 0 ? -1 : 1;
  for (let i = 0; i < N; i++) {
    const l = (Math.hypot(nn[3 * i], nn[3 * i + 1], nn[3 * i + 2]) || 1) * S, n: V3 = [nn[3 * i] / l, nn[3 * i + 1] / l, nn[3 * i + 2] / l], q0: V3 = [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
    const a = attr(q0, n), q = a.p ?? q0; out.p.set(q, 3 * i); out.n.set(n, 3 * i); out.uv.set(a.uv ?? [q0[0], q0[1]], 2 * i); out.c.set(a.c ?? [1, 1, 1, 0], 4 * i); out.j.set(a.j, 4 * i); putW(out.w, 4 * i, a.w); const ma = a.ma ?? [0.5, 0, 0, 0], mb = a.mb ?? [0, 0, 0, 0]; for (let k = 0; k < 4; k++) { out.ma[4 * i + k] = Math.round(ma[k] * 255); out.mb[4 * i + k] = Math.round(mb[k] * 255); }
  }
  return out;
}
/** gyűjtő kézzel épített részletekhez (szemöldök, szempilla, szemgolyó, fogak, gombok) */
export class Bits {
  p: number[] = []; n: number[] = []; uv: number[] = []; c: number[] = []; ix: number[] = []; j: number[] = []; w: number[] = []; ma: number[] = []; mb: number[] = [];
  v(p: V3, n: V3, a: { bone: number; uv?: [number, number]; c?: [number, number, number, number]; ma?: number[]; mb?: number[] }): number { this.p.push(...p); this.n.push(...n); this.uv.push(...(a.uv ?? [0, 0])); this.c.push(...(a.c ?? [1, 1, 1, 0])); this.j.push(a.bone, 0, 0, 0); this.w.push(255, 0, 0, 0); this.ma.push(...(a.ma ?? [0.5, 0, 0, 0]).map((x) => Math.round(x * 255))); this.mb.push(...(a.mb ?? [0, 0, 0, 0]).map((x) => Math.round(x * 255))); return this.p.length / 3 - 1; }
  tri(a: number, b: number, c: number): void { this.ix.push(a, b, c); }
  done(): Skin { return { p: new Float32Array(this.p), n: new Float32Array(this.n), uv: new Float32Array(this.uv), c: new Float32Array(this.c), ix: new Uint32Array(this.ix), j: new Uint8Array(this.j), w: new Uint8Array(this.w), ma: new Uint8Array(this.ma), mb: new Uint8Array(this.mb) }; }
}
