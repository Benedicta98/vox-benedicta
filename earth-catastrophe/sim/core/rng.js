// Deterministic random numbers — the political simulator's generator, unchanged.
//
// The simulation never calls Math.random(). Every module draws from its own named stream
// (`sim.rng('geology.earthquake')`), so adding or removing a module does not shift the numbers
// any other module sees. Stream state lives in `state.rng` and is saved with the game.
//
// Generator, seeding and state layout come from sim/foundation/rng.js (generated from the
// Global Political Simulator's src/core/rng.ts): sfc32, state = plain array of four int32,
// seeded with `seedState(seed + '/' + streamName)` exactly like the political simulator's
// `rngOf(w, stream)`. Earth streams are stored under the key `earth:<name>`, so they can sit
// next to the political streams in one `World.rng` record: the same world seed gives the same
// catastrophes whether this simulation runs on its own or inside the political simulator.

import { Rng, hashString, next, seedState } from '../foundation/rng.js';
import { dexp, dlog, dpow } from '../foundation/dmath.js';

export { hashString, seedState };

/** Prefix of every Earth stream key in `state.rng` (and in a political `World.rng`). */
export const STREAM_PREFIX = 'earth:';

/** Key of a stream in `state.rng`. */
export const streamKey = (name) => STREAM_PREFIX + name;

/** Seeds are strings, as in the political simulator; numbers are written out in decimal. */
export const normalizeSeed = (seed) => String(seed);

/** Creates the 4-word state of a stream from the world seed and the stream name. */
export function seedStreamState(seed, name) {
  return seedState(normalizeSeed(seed) + '/' + STREAM_PREFIX + name);
}

/**
 * A named stream. Extends the political simulator's `Rng`, so its methods work as they do
 * there (`f()`, `range(a, b)`, `int(a, b)` inclusive, `bool(p)`, `n(mean, sd)`, `pick(arr)`,
 * `weighted(arr, weightFn)`, `shuffle(arr)`), plus the helpers the hazard models need.
 */
export class RngStream extends Rng {
  /** Uniform float in [0, 1). */
  next() {
    return next(this.s);
  }

  /** Uniform uint32. */
  u32() {
    return (next(this.s) * 4294967296) >>> 0;
  }

  /** `int(n)` → integer in [0, n); `int(a, b)` → integer in [a, b] (both ends included). */
  int(a, b) {
    return b === undefined ? Math.floor(next(this.s) * a) : super.int(a, b);
  }

  /** True with probability p. */
  chance(p) {
    return next(this.s) < p;
  }

  /**
   * `weighted(weights)` → index drawn proportionally to the non-negative weights (−1 if all are zero);
   * `weighted(items, weightFn)` → an item, as in the political simulator.
   */
  weighted(a, w) {
    if (typeof w === 'function') return super.weighted(a, w);
    let total = 0;
    for (let i = 0; i < a.length; i++) total += a[i];
    if (!(total > 0)) return -1;
    let r = next(this.s) * total;
    for (let i = 0; i < a.length; i++) {
      r -= a[i];
      if (r < 0) return i;
    }
    return a.length - 1;
  }

  /** Normal distribution (the political simulator's polar method). */
  normal(mean = 0, sd = 1) {
    return this.n(mean, sd);
  }

  /** Exponential with the given rate (mean 1/rate). */
  exp(rate) {
    let u = next(this.s);
    if (u < 1e-12) u = 1e-12;
    return -dlog(u) / rate;
  }

  /** Poisson-distributed count with mean lambda. */
  poisson(lambda) {
    if (!(lambda > 0)) return 0;
    if (lambda > 40) {
      const n = Math.round(this.n(lambda, Math.sqrt(lambda)));
      return n < 0 ? 0 : n;
    }
    const limit = dexp(-lambda);
    let k = 0, p = 1;
    do {
      k++;
      p *= next(this.s);
    } while (p > limit);
    return k - 1;
  }

  /** Power-law sample in [min, max] with exponent alpha (> 0); small values are the most likely. */
  powerLaw(min, max, alpha) {
    const u = next(this.s);
    const a = dpow(min, -alpha), b = dpow(max, -alpha);
    return dpow(a - u * (a - b), -1 / alpha);
  }
}
