/**
 * Determinisztikus elemi függvények.
 * A Math.exp/log/pow/sin pontossága böngészőnként eltérhet, ezért a szimuláció kizárólag
 * az itt lévő, alapműveletekből épített változatokat használja: ugyanaz a mag és ugyanazok a
 * döntések minden gépen bitre azonos világot adnak.
 */
const LN2 = 0.6931471805599453;
const buf = new DataView(new ArrayBuffer(8));

export function dexp(x: number): number {
  if (x > 700) x = 700;
  if (x < -700) return 0;
  const k = Math.round(x / LN2);
  const r = x - k * LN2;
  let term = 1, sum = 1;
  for (let i = 1; i < 14; i++) { term = (term * r) / i; sum += term; }
  let p = 1, b = k < 0 ? 0.5 : 2, n = Math.abs(k);
  while (n > 0) { if (n & 1) p *= b; b *= b; n >>= 1; }
  return sum * p;
}

export function dlog(x: number): number {
  if (!(x > 0)) return x === 0 ? -745 : NaN;
  buf.setFloat64(0, x);
  let hi = buf.getUint32(0);
  let e = ((hi >>> 20) & 0x7ff) - 1023;
  if (e === -1023) return dlog(x * 18014398509481984) - 54 * LN2;
  hi = (hi & 0x000fffff) | 0x3ff00000;
  buf.setUint32(0, hi);
  let m = buf.getFloat64(0);
  if (m > 1.4142135623730951) { m /= 2; e++; }
  const t = (m - 1) / (m + 1), t2 = t * t;
  let s = 0, p = t;
  for (let i = 1; i < 26; i += 2) { s += p / i; p *= t2; }
  return 2 * s + e * LN2;
}

export const dpow = (a: number, b: number): number => (a <= 0 ? 0 : dexp(b * dlog(a)));
export const dsqrt = Math.sqrt; // az IEEE 754 pontosan előírja
export const sigmoid = (x: number): number => 1 / (1 + dexp(-x));
export const dtanh = (x: number): number => { const e = dexp(2 * x); return (e - 1) / (e + 1); };
export const logit = (p: number): number => dlog(p / (1 - p));

export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);
export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Elsőrendű közelítés a célértékhez: tau évnyi időállandó, dt évnyi lépés. */
export const approach = (x: number, target: number, tau: number, dt: number): number => x + (target - x) * (1 - dexp(-dt / tau));
export const sum = (a: readonly number[]): number => { let s = 0; for (const x of a) s += x; return s; };
export const round = (x: number, d = 0): number => { const k = 10 ** d; return Math.round(x * k) / k; };

export function softmaxInto(u: number[] | Float64Array, out: number[] | Float64Array): void {
  let m = -Infinity;
  for (let i = 0; i < u.length; i++) if (u[i] > m) m = u[i];
  let s = 0;
  for (let i = 0; i < u.length; i++) { out[i] = dexp(u[i] - m); s += out[i]; }
  for (let i = 0; i < u.length; i++) out[i] /= s;
}
