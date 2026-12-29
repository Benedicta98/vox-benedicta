/** Procedurális geometria: alapidomok, forgástestek, söprések, lekerekítések. Minden méret méterben, az UV is méteres. */
import { type M4, type V3, cross, dir, dot, ident, len, mmul, point, sub, unit } from './math.ts';

export class Geo {
  p: number[] = []; n: number[] = []; uv: number[] = []; c: number[] = []; ix: number[] = [];
  private m: M4 = ident(); private stack: M4[] = []; private tint: [number, number, number] = [1, 1, 1];
  get count(): number { return this.p.length / 3; }
  push(m: M4): this { this.stack.push(this.m); this.m = mmul(this.m, m); return this; }
  pop(): this { this.m = this.stack.pop()!; return this; }
  in(m: M4, f: (g: this) => void): this { this.push(m); f(this); return this.pop(); }
  color(r: number, g = r, b = r): this { this.tint = [r, g, b]; return this; }
  v(p: V3, n: V3, u = 0, v = 0): number { const q = point(this.m, p), k = unit(dir(this.m, n)); this.p.push(...q); this.n.push(...k); this.uv.push(u, v); this.c.push(...this.tint); return this.count - 1; }
  tri(a: number, b: number, c: number): this { this.ix.push(a, b, c); return this; }
  /** sík négyszög négy sarokból (óramutatóval ellentétes), méretarányos UV-vel */
  quad(a: V3, b: V3, c: V3, d: V3, seg = 1): this {
    const n = unit(cross(sub(c, a), sub(d, b))), U = Math.max(len(sub(b, a)), len(sub(c, d))), V = Math.max(len(sub(d, a)), len(sub(c, b))), s = seg, i0 = this.count;
    for (let j = 0; j <= s; j++) for (let i = 0; i <= s; i++) { const x = i / s, y = j / s, p: V3 = [0, 0, 0]; for (let k = 0; k < 3; k++) p[k] = (a[k] * (1 - x) + b[k] * x) * (1 - y) + (d[k] * (1 - x) + c[k] * x) * y; this.v(p, n, x * U, y * V); }
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const o = i0 + j * (s + 1) + i; this.tri(o, o + 1, o + s + 2).tri(o, o + s + 2, o + s + 1); }
    return this;
  }
  /** lekerekített élű doboz, középpont az alap közepén (y=0) */
  box(w: number, h: number, d: number, r = 0.006, o: { cy?: boolean } = {}): this {
    const x = w / 2, z = d / 2, y0 = o.cy ? -h / 2 : 0, y1 = y0 + h; r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
    if (r <= 0) { this.quad([-x, y0, z], [x, y0, z], [x, y1, z], [-x, y1, z]).quad([x, y0, -z], [-x, y0, -z], [-x, y1, -z], [x, y1, -z]).quad([x, y0, z], [x, y0, -z], [x, y1, -z], [x, y1, z]).quad([-x, y0, -z], [-x, y0, z], [-x, y1, z], [-x, y1, -z]).quad([-x, y1, z], [x, y1, z], [x, y1, -z], [-x, y1, -z]); return this.quad([-x, y0, -z], [x, y0, -z], [x, y0, z], [-x, y0, z]); }
    // hat lap + élszalagok + sarkok, simított normálisokkal: 3 rács laponként
    const F: [V3, V3, V3][] = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]], [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[1, 0, 0], [0, 0, 1], [0, -1, 0]]];
    const H: V3 = [x, (y1 - y0) / 2, z], cy = (y0 + y1) / 2;
    for (const [U, V, N] of F) {
      const hu = Math.abs(dot(U, H)), hv = Math.abs(dot(V, H)), hn = Math.abs(dot(N, H)), us = [-hu, -hu + r, hu - r, hu], vs = [-hv, -hv + r, hv - r, hv], i0 = this.count;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const eu = i === 0 ? -1 : i === 3 ? 1 : 0, ev = j === 0 ? -1 : j === 3 ? 1 : 0, nn = unit([N[0] + U[0] * eu + V[0] * ev, N[1] + U[1] * eu + V[1] * ev, N[2] + U[2] * eu + V[2] * ev]);
        const cu = Math.max(-hu + r, Math.min(hu - r, us[i])), cv = Math.max(-hv + r, Math.min(hv - r, vs[j])), p: V3 = [0, 0, 0]; for (let k = 0; k < 3; k++) p[k] = U[k] * cu + V[k] * cv + N[k] * (hn - r) + nn[k] * r; p[1] += cy; this.v(p, nn, us[i] + hu, vs[j] + hv);
      }
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const q = i0 + j * 4 + i; this.tri(q, q + 1, q + 5).tri(q, q + 5, q + 4); }
    }
    return this;
  }
  /** forgástest: [sugár, magasság] profil, alulról felfelé */
  lathe(prof: [number, number][], seg = 32, a0 = 0, a1 = Math.PI * 2, sharp = 0.5): this {
    let L = 0;
    for (let k = 0; k < prof.length - 1; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy); if (l < 1e-7) continue; const nn = (i: number): [number, number] => { const a = prof[i - 1], b = prof[i], c = prof[i + 1]; const n0 = b && a ? [b[1] - a[1], a[0] - b[0]] : null, n1 = b && c ? [c[1] - b[1], b[0] - c[0]] : null; const m = [dy / l, -dr / l]; const q = (v: number[] | null) => { if (!v) return m; const h = Math.hypot(v[0], v[1]) || 1; return [v[0] / h, v[1] / h]; }; const A = q(n0), B = q(n1); if (A[0] * B[0] + A[1] * B[1] < sharp) return m as [number, number]; const s = [A[0] + B[0], A[1] + B[1]], h = Math.hypot(s[0], s[1]) || 1; return [s[0] / h, s[1] / h]; };
      const na = nn(k), nb = nn(k + 1), i0 = this.count;
      for (let i = 0; i <= seg; i++) { const a = a0 + ((a1 - a0) * i) / seg, c = Math.cos(a), s = Math.sin(a), u = a * Math.max(r0, r1); this.v([r0 * c, y0, r0 * s], [na[0] * c, na[1], na[0] * s], u, L); this.v([r1 * c, y1, r1 * s], [nb[0] * c, nb[1], nb[0] * s], u, L + l); }
      for (let i = 0; i < seg; i++) { const q = i0 + i * 2; if (r1 > 1e-6) this.tri(q, q + 1, q + 3); if (r0 > 1e-6) this.tri(q, q + 3, q + 2); } L += l;
    }
    return this;
  }
  cyl(r: number, h: number, seg = 24, bevel = 0.003): this { const b = Math.min(bevel, r / 2, h / 2); return this.lathe([[0, 0], [r - b, 0], [r, b], [r, h - b], [r - b, h], [0, h]], seg); }
  sphere(r: number, seg = 24, ry = r): this { const p: [number, number][] = []; const k = Math.max(6, seg >> 1); for (let i = 0; i <= k; i++) { const a = -Math.PI / 2 + (Math.PI * i) / k; p.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * ry]); } return this.lathe(p, seg, 0, Math.PI * 2, -1); }
  /** síkbeli zárt sokszög kihúzása y irányban; a kontúr óramutatóval ellentétes (x,z) */
  extrude(poly: [number, number][], h: number, o: { bottom?: boolean; bevel?: number; smooth?: number } = {}): this {
    { let A = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) A += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]; if (A < 0) poly = [...poly].reverse(); }
    const n = poly.length, b = o.bevel ?? 0; let L = 0; const T = triangulate(poly);
    const nrm = (i: number): V3 => { const a = poly[(i + n) % n], c = poly[(i + 1 + n) % n]; const dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz) || 1; return [dz / l, 0, -dx / l]; };
    const avg = (i: number): V3 => { const A = nrm(i - 1), B = nrm(i); return dot(A, B) > (o.smooth ?? 0.7) ? unit([A[0] + B[0], 0, A[2] + B[2]]) : B; }, avgE = (i: number): V3 => { const A = nrm(i), B = nrm(i + 1); return dot(A, B) > (o.smooth ?? 0.7) ? unit([A[0] + B[0], 0, A[2] + B[2]]) : A; };
    const inset = poly.map((p, i) => { const A = nrm(i - 1), B = nrm(i), k = b / Math.max(0.35, 1 + dot(A, B)); return [p[0] - (A[0] + B[0]) * k, p[1] - (A[2] + B[2]) * k] as [number, number]; });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = poly[i], c = poly[j], l = Math.hypot(c[0] - a[0], c[1] - a[1]), na = avg(i), nc = avgE(i), q = this.v([a[0], 0, a[1]], na, L, 0); this.v([c[0], 0, c[1]], nc, L + l, 0); this.v([c[0], h - b, c[1]], nc, L + l, h); this.v([a[0], h - b, a[1]], na, L, h); this.tri(q, q + 2, q + 1).tri(q, q + 3, q + 2);
      if (b) { const e = inset[i], f = inset[j], k = Math.SQRT1_2, s = this.v([a[0], h - b, a[1]], [na[0] * k, k, na[2] * k], L, 0); this.v([c[0], h - b, c[1]], [nc[0] * k, k, nc[2] * k], L + l, 0); this.v([f[0], h, f[1]], [0, 1, 0], L + l, b); this.v([e[0], h, e[1]], [0, 1, 0], L, b); this.tri(s, s + 2, s + 1).tri(s, s + 3, s + 2); }
      L += l;
    }
    const top = this.count; for (const p of inset) this.v([p[0], h, p[1]], [0, 1, 0], p[0], p[1]); for (let i = 0; i < T.length; i += 3) this.tri(top + T[i], top + T[i + 2], top + T[i + 1]);
    if (o.bottom) { const bt = this.count; for (const p of poly) this.v([p[0], 0, p[1]], [0, -1, 0], p[0], p[1]); for (let i = 0; i < T.length; i += 3) this.tri(bt + T[i], bt + T[i + 1], bt + T[i + 2]); }
    return this;
  }
  /** keresztmetszet (x: kifelé, y: felfelé) söprése egy vízszintes pályán; pálya: [x, z, irány-normális szöge] */
  sweep(path: { p: V3; out: V3 }[], prof: [number, number][], closed = false, sharp = 0.6): this {
    const L: number[] = [0]; for (let i = 1; i < path.length; i++) L.push(L[i - 1] + len(sub(path[i].p, path[i - 1].p)));
    const N = prof.length, segs = closed ? N : N - 1;
    for (let k = 0; k < segs; k++) {
      const a = prof[k], b = prof[(k + 1) % N], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, n0: [number, number] = [dy / l, -dx / l], nb = (i: number, j: number): [number, number] => { if (!closed && (i < 0 || j >= N)) return n0; const p = prof[(i + N) % N], q = prof[(j + N) % N], ex = q[0] - p[0], ey = q[1] - p[1], m = Math.hypot(ex, ey) || 1, o: [number, number] = [ey / m, -ex / m]; if (o[0] * n0[0] + o[1] * n0[1] < sharp) return n0; const s = Math.hypot(o[0] + n0[0], o[1] + n0[1]); return [(o[0] + n0[0]) / s, (o[1] + n0[1]) / s]; };
      const na = nb(k - 1, k), nc = nb(k + 1, k + 2), i0 = this.count;
      path.forEach((s, i) => { const f = (q: [number, number]): V3 => [s.p[0] + s.out[0] * q[0], s.p[1] + q[1], s.p[2] + s.out[2] * q[0]], g = (q: [number, number]): V3 => [s.out[0] * q[0], q[1], s.out[2] * q[0]]; this.v(f(a), g(na), L[i], 0); this.v(f(b), g(nc), L[i], l); });
      for (let i = 0; i < path.length - 1; i++) { const q = i0 + i * 2; this.tri(q, q + 1, q + 3).tri(q, q + 3, q + 2); }
    }
    return this;
  }
  /** cső tetszőleges térgörbe mentén */
  tube(pts: V3[], r: number | ((t: number) => number), seg = 8): this {
    let up: V3 = [0, 1, 0]; const i0 = this.count, n = pts.length; let L = 0;
    for (let i = 0; i < n; i++) { const t = unit(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])); let x = cross(up, t); if (len(x) < 0.05) x = cross([1, 0, 0], t); x = unit(x); const y = cross(t, x); up = y; const R = typeof r === 'number' ? r : r(i / (n - 1)); if (i) L += len(sub(pts[i], pts[i - 1])); for (let k = 0; k <= seg; k++) { const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), d: V3 = [x[0] * c + y[0] * s, x[1] * c + y[1] * s, x[2] * c + y[2] * s]; this.v([pts[i][0] + d[0] * R, pts[i][1] + d[1] * R, pts[i][2] + d[2] * R], d, a * R, L); } }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const q = i0 + i * (seg + 1) + k; this.tri(q, q + 1, q + seg + 2).tri(q, q + seg + 2, q + seg + 1); } return this;
  }
  add(o: Geo, m?: M4): this { if (m) this.push(m); const i0 = this.count; for (let i = 0; i < o.count; i++) { this.tint = [o.c[3 * i], o.c[3 * i + 1], o.c[3 * i + 2]]; this.v([o.p[3 * i], o.p[3 * i + 1], o.p[3 * i + 2]], [o.n[3 * i], o.n[3 * i + 1], o.n[3 * i + 2]], o.uv[2 * i], o.uv[2 * i + 1]); } for (const k of o.ix) this.ix.push(k + i0); this.tint = [1, 1, 1]; if (m) this.pop(); return this; }
}

/** Fülvágás egyszerű (lyuk nélküli) sokszögre. */
export function triangulate(poly: [number, number][]): number[] {
  const n = poly.length, ix = Array.from({ length: n }, (_, i) => i), out: number[] = []; let area = 0; for (let i = 0, j = n - 1; i < n; j = i++) area += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]; if (area < 0) ix.reverse();
  const cr = (a: number, b: number, c: number) => (poly[b][0] - poly[a][0]) * (poly[c][1] - poly[a][1]) - (poly[b][1] - poly[a][1]) * (poly[c][0] - poly[a][0]); let g = 0;
  while (ix.length > 3 && g++ < 9999) { let cut = false; for (let i = 0; i < ix.length; i++) { const a = ix[(i + ix.length - 1) % ix.length], b = ix[i], c = ix[(i + 1) % ix.length]; if (cr(a, b, c) <= 1e-12) continue; let ok = true; for (const k of ix) if (k !== a && k !== b && k !== c && cr(a, b, k) > -1e-12 && cr(b, c, k) > -1e-12 && cr(c, a, k) > -1e-12) { ok = false; break; } if (!ok) continue; out.push(a, b, c); ix.splice(i, 1); cut = true; break; } if (!cut) break; }
  if (ix.length === 3) out.push(...ix); return out;
}
/** körív menti pálya a söpréshez; a kifelé irány a körközépponttól távolodik (vagy inside esetén befelé) */
export function arcPath(cx: number, cz: number, r: number, a0: number, a1: number, seg: number, y = 0, inside = false): { p: V3; out: V3 }[] {
  const o: { p: V3; out: V3 }[] = []; for (let i = 0; i <= seg; i++) { const a = a0 + ((a1 - a0) * i) / seg, c = Math.cos(a), s = Math.sin(a); o.push({ p: [cx + r * c, y, cz + r * s], out: inside ? [-c, 0, -s] : [c, 0, s] }); } return o;
}
