// Deterministic random numbers.
//
// The simulation never calls Math.random(). Every module draws from its own named stream
// (`sim.rng('geology.earthquake')`), so adding or removing a module does not shift the
// numbers any other module sees. Stream state lives in `state.rng` and is saved with the game.
//
// Generator: sfc32 (128-bit state, integer-only arithmetic → bit-identical in every JS engine).

/** FNV-1a 32-bit hash of a string. */
export function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Turns any seed (number or string) into a uint32. */
export function normalizeSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return (Math.floor(seed) >>> 0);
  return hashString(String(seed));
}

function splitmix32(a) {
  return function () {
    a = (a + 0x9e3779b9) | 0;
    let t = a ^ (a >>> 16);
    t = Math.imul(t, 0x21f0aaad);
    t = t ^ (t >>> 15);
    t = Math.imul(t, 0x735a2d97);
    return (t ^ (t >>> 15)) >>> 0;
  };
}

/** Creates the 4-word state of a stream from the master seed and the stream name. */
export function seedStreamState(seed, name) {
  const mix = splitmix32((normalizeSeed(seed) ^ hashString(name)) >>> 0);
  const s = new Uint32Array(4);
  s[0] = mix(); s[1] = mix(); s[2] = mix(); s[3] = 1;
  const stream = new RngStream(s);
  for (let i = 0; i < 12; i++) stream.u32(); // warm-up
  return s;
}

export class RngStream {
  /** @param {Uint32Array} state 4 words, mutated in place */
  constructor(state) {
    this.s = state;
  }

  /** Uniform uint32. */
  u32() {
    const s = this.s;
    let a = s[0] | 0, b = s[1] | 0, c = s[2] | 0, d = s[3] | 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    s[0] = a; s[1] = b; s[2] = c; s[3] = d;
    return t >>> 0;
  }

  /** Uniform float in [0, 1). */
  next() {
    return this.u32() / 4294967296;
  }

  /** Uniform float in [min, max). */
  range(min, max) {
    return min + (max - min) * this.next();
  }

  /** Uniform integer in [0, n). */
  int(n) {
    return Math.floor(this.next() * n);
  }

  /** True with probability p. */
  chance(p) {
    return this.next() < p;
  }

  /** Random element of a non-empty array. */
  pick(arr) {
    return arr[this.int(arr.length)];
  }

  /** Index drawn proportionally to non-negative weights; -1 if all weights are zero. */
  weighted(weights) {
    let total = 0;
    for (let i = 0; i < weights.length; i++) total += weights[i];
    if (!(total > 0)) return -1;
    let r = this.next() * total;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r < 0) return i;
    }
    return weights.length - 1;
  }

  /** Standard normal (Box–Muller, one value per call so the stream position is predictable). */
  normal(mean = 0, sd = 1) {
    let u = this.next();
    if (u < 1e-12) u = 1e-12;
    const v = this.next();
    return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /** Exponential with the given rate (mean 1/rate). */
  exp(rate) {
    let u = this.next();
    if (u < 1e-12) u = 1e-12;
    return -Math.log(u) / rate;
  }

  /** Poisson-distributed count with mean lambda. */
  poisson(lambda) {
    if (!(lambda > 0)) return 0;
    if (lambda > 40) {
      const n = Math.round(this.normal(lambda, Math.sqrt(lambda)));
      return n < 0 ? 0 : n;
    }
    const limit = Math.exp(-lambda);
    let k = 0, p = 1;
    do {
      k++;
      p *= this.next();
    } while (p > limit);
    return k - 1;
  }

  /** Pareto-like power-law sample in [min, max] with exponent alpha (> 0), heavy tail towards max. */
  powerLaw(min, max, alpha) {
    const u = this.next();
    const a = Math.pow(min, -alpha), b = Math.pow(max, -alpha);
    return Math.pow(a - u * (a - b), -1 / alpha);
  }
}
