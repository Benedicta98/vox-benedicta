// Small helpers shared by the three modules of the epidemic package.

import { dlog, dpow } from '../../core/dmath.js';

export const HEALTH_ID = 'health.system';
export const CORE_ID = 'epidemic.core';
export const POLICY_ID = 'epidemic.policy';

export const L = (hu, en) => ({ hu, en });

/** Active event by id, or null (archived events no longer accept consequences). */
export function activeEvent(sim, id) {
  if (!(id > 0)) return null;
  const ev = sim.events.get(id);
  return ev && ev.endTick < 0 ? ev : null;
}

/** Validated country id from a command payload, or -1. */
export function countryArg(sim, payload) {
  const k = payload ? payload.country : -1;
  return Number.isInteger(k) && k >= 0 && k < sim.world.countries.length ? k : -1;
}

/** Finite number within [lo, hi], or undefined when `v` is not a usable number. */
export function numArg(v, lo, hi) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  return v < lo ? lo : v > hi ? hi : v;
}

/** Reference point of a country for country-level events: its capital, else its largest city, else the label point. */
export function countryPoint(world, k) {
  const c = world.countries[k];
  const city = c.capitalCity >= 0 ? c.capitalCity : world.countryCities[k].length ? world.countryCities[k][0] : -1;
  return city >= 0 ? world.cities[city] : c;
}

export function sumArray(a) {
  let t = 0;
  for (let i = 0; i < a.length; i++) t += a[i];
  return t;
}

/** Gamma-distributed random factor with mean 1 and the given shape (Marsaglia–Tsang). */
export function gammaMean1(rng, shape) {
  let boost = 1, a = shape;
  if (a < 1) {
    boost = dpow(Math.max(rng.next(), 1e-12), 1 / a);
    a += 1;
  }
  const d = a - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (let guard = 0; guard < 64; guard++) {
    const x = rng.normal();
    const t = 1 + c * x;
    if (t <= 0) continue;
    const v = t * t * t;
    const u = Math.max(rng.next(), 1e-300);
    if (dlog(u) < 0.5 * x * x + d * (1 - v + dlog(v))) return (d * v * boost) / shape;
  }
  return 1;
}
