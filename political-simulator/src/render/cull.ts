/** Láthatóság: a látótérből (kamera, tükörkép, árnyékot vető fény) teljesen kieső hálók kimaradnak a rajzolásból. */
import type { M4 } from './math.ts';

/** középpont és sugár */
export type Ball = [number, number, number, number];
/** a vetítés hat síkja (befelé mutató, egységnyi normálissal), hat négyes egymás után */
export function frustum(m: M4): Float32Array {
  const F = new Float32Array(24);
  for (let i = 0; i < 6; i++) {
    const r = i >> 1, s = i & 1 ? -1 : 1, a = m[3] + s * m[r], b = m[7] + s * m[4 + r], c = m[11] + s * m[8 + r], d = m[15] + s * m[12 + r], l = Math.hypot(a, b, c) || 1;
    F.set([a / l, b / l, c / l, d / l], i * 4);
  }
  return F;
}
/** A háló (és ha vannak, az összes példánya) befoglaló gömbje; óvatos becslés, a valódinál csak nagyobb lehet. */
export function ballOf(p: ArrayLike<number>, inst?: ArrayLike<number> | null): Ball | null {
  if (!p.length) return null;
  let a0 = 1e9, a1 = 1e9, a2 = 1e9, b0 = -1e9, b1 = -1e9, b2 = -1e9;
  for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; if (x < a0) a0 = x; if (x > b0) b0 = x; if (y < a1) a1 = y; if (y > b1) b1 = y; if (z < a2) a2 = z; if (z > b2) b2 = z; }
  const c = [(a0 + b0) / 2, (a1 + b1) / 2, (a2 + b2) / 2]; let r = Math.hypot(b0 - a0, b1 - a1, b2 - a2) / 2;
  if (inst) {
    const L = [1e9, 1e9, 1e9], U = [-1e9, -1e9, -1e9];
    for (let i = 0; i + 20 <= inst.length; i += 20) {
      let q = 0; for (let k = 0; k < 12; k++) if (k % 4 < 3) q += inst[i + k] ** 2; const R = r * Math.sqrt(q);
      for (let k = 0; k < 3; k++) { const o = i + 4 * k, v = inst[o] * c[0] + inst[o + 1] * c[1] + inst[o + 2] * c[2] + inst[o + 3]; if (v - R < L[k]) L[k] = v - R; if (v + R > U[k]) U[k] = v + R; }
    }
    if (L[0] > U[0]) return null;
    for (let k = 0; k < 3; k++) c[k] = (L[k] + U[k]) / 2; r = Math.hypot(U[0] - L[0], U[1] - L[1], U[2] - L[2]) / 2;
  }
  return Number.isFinite(c[0] + c[1] + c[2] + r) ? [c[0], c[1], c[2], r * 1.01 + 0.01] : null;
}
/** Látszhat-e a gömb; gömb nélkül mindig igaz. */
export function seen(F: Float32Array, b: Ball | null | undefined, m: M4): boolean {
  if (!b) return true;
  const x = m[0] * b[0] + m[4] * b[1] + m[8] * b[2] + m[12], y = m[1] * b[0] + m[5] * b[1] + m[9] * b[2] + m[13], z = m[2] * b[0] + m[6] * b[1] + m[10] * b[2] + m[14];
  const k = Math.max(m[0] ** 2 + m[1] ** 2 + m[2] ** 2, m[4] ** 2 + m[5] ** 2 + m[6] ** 2, m[8] ** 2 + m[9] ** 2 + m[10] ** 2), r = b[3] * (Math.abs(k - 1) < 1e-4 ? 1 : Math.sqrt(k) * 1.75);
  for (let i = 0; i < 24; i += 4) if (F[i] * x + F[i + 1] * y + F[i + 2] * z + F[i + 3] < -r) return false;
  return true;
}
