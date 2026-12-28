// Helpers shared by the infrastructure and society modules (one workstream, two packages).

import { dsin, dcos, dasin, dlog10, DEG2RAD as DEG, clamp } from '../../core/dmath.js';
import { EVENT_TYPES } from '../../core/event-types.js';

/** Bilingual label. */
export const L = (hu, en) => ({ hu, en });

/**
 * Geomagnetic (centred-dipole) latitude in degrees — what matters for auroral currents,
 * induced currents in power lines and polar radio blackouts. Pole at 80.7°N, 72.7°W.
 */
export function geomagLat(lat, lon) {
  const p = 80.7 * DEG, l = -72.7 * DEG;
  const s = dsin(lat * DEG) * dsin(p) + dcos(lat * DEG) * dcos(p) * dcos(lon * DEG - l);
  return dasin(clamp(s, -1, 1)) / DEG;
}

/**
 * How strongly a place feels a geomagnetic storm of the given Kp, 0..1.
 * The auroral zone expands equatorwards as Kp grows (≈ 52° at Kp 7, ≈ 45° at Kp 9).
 */
export function geomagStress(absMagLat, kp) {
  if (kp < 7) return 0;
  const edge = 75 - 3.3 * kp;
  const x = (absMagLat - edge) / 12;
  return (x <= 0 ? 0 : x >= 1 ? 1 : x) * Math.min(1, (kp - 6) / 3);
}

/** Coarse physical class of the event behind a failure (language-free keyword). */
const CLASS_OF_TYPE = {
  earthquake: 'earthquake', landslide: 'earthquake', subsidence: 'earthquake',
  volcanic_eruption: 'ash', tsunami: 'flood', flood: 'flood',
  tropical_cyclone: 'storm', tornado_outbreak: 'storm', thunderstorm: 'storm', lightning_strike: 'storm',
  blizzard: 'snow', cold_wave: 'cold', heatwave: 'heat', drought: 'drought', wildfire: 'fire',
  climate_shift: 'climate', meteor_impact: 'impact', solar_storm: 'geomagnetic', geomagnetic_storm: 'geomagnetic',
  cosmic_event: 'cosmic', blackout: 'power', comms_outage: 'comms', water_crisis: 'water',
  transport_disruption: 'transport', industrial_accident: 'contamination', supply_chain_disruption: 'supply',
  epidemic: 'epidemic', health_system_overload: 'epidemic',
  food_crisis: 'food', economic_crisis: 'economy', humanitarian_crisis: 'humanitarian',
};

export function causeClass(ev) {
  return ev ? CLASS_OF_TYPE[ev.type] || 'technical' : 'technical';
}

const FALLBACK = { snow: 'storm', impact: 'earthquake', cascade: 'technical', cosmic: 'geomagnetic', fire: 'storm', ash: 'storm', comms: 'cable' };

/** Maps a cause class onto the `cause` enum of an event type from the catalogue. */
export function enumCause(type, cls) {
  const spec = EVENT_TYPES[type].params.cause;
  const options = spec && spec.options;
  if (!options) return cls;
  if (options.includes(cls)) return cls;
  const fb = FALLBACK[cls];
  if (fb && options.includes(fb)) return fb;
  return spec.default || options[0];
}

/** Cross-type event severity (0..1, see ARCHITECTURE §6) for "N people lost a service". */
export function outageSeverity(people, hours) {
  if (!(people > 0)) return 0.02;
  const s = 0.05 + 0.115 * dlog10(1 + people / 1e5);
  const d = 1 + 0.35 * Math.min(1, hours / 336);
  return Math.min(0.85, s * d);
}

/** Deterministic pseudo-random number in [0,1) from integers (for static placement in buildStatic). */
export function hash01(a, b = 0) {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12; h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** The active event that best explains trouble in a country: its worst-hit city's last event, else the most severe local event. */
export function dominantEvent(sim, country, skipTypes) {
  const C = sim.cities, list = sim.world.countryCities[country];
  let best = null, bestScore = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    const id = C.lastEvent[c];
    if (id < 0) continue;
    const score = (C.damage[c] + (1 - C.power[c]) * 0.5 + (1 - C.transport[c]) * 0.3) * C.pop[c];
    if (score > bestScore) {
      const ev = sim.events.get(id);
      if (ev && !(skipTypes && skipTypes.includes(ev.type))) { best = ev; bestScore = score; }
    }
  }
  if (best) return best;
  for (const ev of sim.events.active) {
    if (ev.country !== country && !(ev.countries && ev.countries[country] > 0)) continue;
    if (skipTypes && skipTypes.includes(ev.type)) continue;
    if (!best || ev.severity > best.severity) best = ev;
  }
  return best;
}

/** Integer payload index in [0, n), or -1 when it is missing or out of range. */
export function payloadId(v, n) {
  return Number.isInteger(v) && v >= 0 && v < n ? v : -1;
}

/** Finite payload number clamped to [lo, hi]; `def` when it is missing or not a number. */
export function payloadNum(v, def, lo, hi) {
  return typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : def;
}

/** Restores the event object if it is still active, else null. */
export function activeEvent(sim, id) {
  if (!(id > 0)) return null;
  const ev = sim.events.get(id);
  return ev && ev.endTick < 0 ? ev : null;
}

/** Price level of a country relative to a high-income economy (labour-heavy costs). */
export function priceLevel(world, country) {
  return clamp(world.gdpPerCap[country] / 30000, 0.08, 1.6);
}
