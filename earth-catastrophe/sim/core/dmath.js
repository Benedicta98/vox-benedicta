// Deterministic maths for the whole simulation.
//
// The political simulator's rule applies here too: Math.exp / log / pow / sin … may differ in
// the last bits between JS engines, so simulation code never calls them. Everything below is
// built from + − × ÷ and Math.sqrt (which IEEE 754 defines exactly); the same seed and the same
// commands therefore give a bit-identical world in Node, in every browser and inside the
// political simulator.
//
// `dexp`, `dlog`, `dpow`, `dtanh`, `sigmoid`, `clamp`, `lerp`, `approach` … come unchanged from
// the political simulator (sim/foundation/dmath.js). The trigonometry and the few extras the
// Earth model needs are defined here in the same style (candidates for its core/dmath.ts).
//
// Allowed directly: Math.sqrt, abs, min, max, floor, ceil, round, trunc, sign, imul, fround, PI.
// Not allowed in sim/: Math.exp, log*, pow, sin, cos, tan, asin, acos, atan*, sinh, cosh, tanh,
// cbrt, hypot, expm1, and the `**` operator (tests/core/determinism-lint.test.js enforces it).

import { dexp, dlog } from '../foundation/dmath.js';

export * from '../foundation/dmath.js';

const PI = 3.141592653589793;
const TWO_PI = 6.283185307179586;
const HALF_PI = 1.5707963267948966;
const LN10 = 2.302585092994046;
const LN2 = 0.6931471805599453;

// Taylor coefficients of sin(r)/r in r², written as exact reciprocals of factorials.
const S3 = -1 / 6, S5 = 1 / 120, S7 = -1 / 5040, S9 = 1 / 362880, S11 = -1 / 39916800,
  S13 = 1 / 6227020800, S15 = -1 / 1307674368000, S17 = 1 / 355687428096000, S19 = -1 / 121645100408832000;

/** Sine. Accurate to ~1e-15 for |x| up to about 1e6 rad. */
export function dsin(x) {
  let r = x - TWO_PI * Math.round(x / TWO_PI);          // → [−π, π]
  if (r > HALF_PI) r = PI - r; else if (r < -HALF_PI) r = -PI - r; // → [−π/2, π/2]
  const q = r * r;
  return r * (1 + q * (S3 + q * (S5 + q * (S7 + q * (S9 + q * (S11 + q * (S13 + q * (S15 + q * (S17 + q * S19)))))))));
}

/** Cosine. */
export const dcos = (x) => dsin(x + HALF_PI);

/** Tangent. */
export const dtan = (x) => dsin(x) / dcos(x);

/** Arctangent, result in (−π/2, π/2). */
export function datan(x) {
  if (x !== x) return NaN;
  if (x < 0) return -datan(-x);
  if (x > 1) return x === Infinity ? HALF_PI : HALF_PI - datan(1 / x);
  // two half-angle steps bring the argument below tan(π/16) ≈ 0.199
  let t = x / (1 + Math.sqrt(1 + x * x));
  t = t / (1 + Math.sqrt(1 + t * t));
  const q = t * t;
  let s = 0;
  for (let k = 25; k >= 1; k -= 2) s = 1 / k - q * s;
  return 4 * t * s;
}

/** Two-argument arctangent, result in (−π, π]. */
export function datan2(y, x) {
  if (x > 0) return datan(y / x);
  if (x < 0) return y >= 0 ? datan(y / x) + PI : datan(y / x) - PI;
  return y > 0 ? HALF_PI : y < 0 ? -HALF_PI : 0;
}

/** Arcsine of x in [−1, 1]. */
export const dasin = (x) => (x >= 1 ? HALF_PI : x <= -1 ? -HALF_PI : datan2(x, Math.sqrt(1 - x * x)));

/** Arccosine of x in [−1, 1]. */
export const dacos = (x) => HALF_PI - dasin(x);

/** Base-10 and base-2 logarithms. */
export const dlog10 = (x) => dlog(x) / LN10;
export const dlog2 = (x) => dlog(x) / LN2;

/** Cube root (keeps the sign). */
export const dcbrt = (x) => (x === 0 ? 0 : x > 0 ? dexp(dlog(x) / 3) : -dexp(dlog(-x) / 3));

/** √(a² + b²). */
export const dhypot = (a, b) => Math.sqrt(a * a + b * b);

/** x². Use instead of `x ** 2`. */
export const sq = (x) => x * x;

/** Gaussian bump exp(−½ (d/σ)²). */
export const gauss = (d, sigma) => dexp(-0.5 * (d / sigma) * (d / sigma));

/** Smooth 0..1 step between edges a and b. */
export function smoothstep(a, b, x) {
  const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a);
  return t * t * (3 - 2 * t);
}

export const DEG2RAD = PI / 180;
export const RAD2DEG = 180 / PI;
export { PI, TWO_PI, HALF_PI };
