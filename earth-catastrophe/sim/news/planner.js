// Content selection & planning rules of the news desk: what is newsworthy, how urgent it
// is, when a follow-up is due, which programme format fits. Pure functions and constants;
// the desk (desk.js) applies them to the simulation.

import { EVENT_TYPES } from '../core/event-types.js';
import { dlog10 } from '../core/dmath.js';
import { orderOf, pow10 } from './format.js';

/** Story kinds (programme formats). */
export const KINDS = [
  'breaking', 'update', 'weather', 'live_map', 'epi_briefing', 'press_conference',
  'studio', 'field_report', 'daily_summary', 'weekly_summary',
];

/** Nominal air time per kind, seconds. */
export const DURATION_SEC = {
  breaking: 45, update: 30, weather: 60, live_map: 40, epi_briefing: 70, press_conference: 80,
  studio: 120, field_report: 60, daily_summary: 90, weekly_summary: 150,
};

/** Priority tiers (0..100). */
export const PRIORITY = { MINOR: 25, MAJOR: 50, SPECIAL: 70 };

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Severity band 0..5 for thresholds 0.1 / 0.3 / 0.5 / 0.7 / 0.9. */
export function sevBand(sev) {
  return sev >= 0.9 ? 5 : sev >= 0.7 ? 4 : sev >= 0.5 ? 3 : sev >= 0.3 ? 2 : sev >= 0.1 ? 1 : 0;
}

/**
 * Next reporting threshold above a value already reported, on the 1–2–5 ladder
 * (10, 20, 50, 100, 200 …), never below `min`.
 */
export function ladderNext(v, min) {
  if (!(v >= min)) return min;
  const base = pow10(orderOf(v));
  for (const m of [1, 2, 5, 10]) if (m * base > v * (1 + 1e-9)) return m * base;
  return 10 * base;
}

/** Largest ladder value that is ≤ v (0 if v < min). */
export function ladderFloor(v, min) {
  if (!(v >= min)) return 0;
  const base = pow10(orderOf(v));
  let out = base;
  for (const m of [1, 2, 5]) if (m * base <= v * (1 + 1e-9)) out = m * base;
  return Math.max(out, min);
}

/** Next power-of-ten threshold above v, never below min. */
export function decadeNext(v, min) {
  if (!(v >= min)) return min;
  return pow10(orderOf(v) + 1);
}

export function isDecadeCrossing(prev, cur) {
  if (!(cur >= 10)) return false;
  if (!(prev >= 1)) return true;
  return orderOf(cur) > orderOf(prev);
}

export const SCOPE_RANK = { local: 1, regional: 2, pandemic: 3 };
export const SPREAD_STEPS = [5, 10, 25, 50, 100, 150];

export function spreadNext(v) {
  for (const s of SPREAD_STEPS) if (s > v) return s;
  return Infinity;
}

/**
 * Newsworthiness 0..100 from an event's facts.
 * x.novelty 0..1 — how unusual this type of event has been on air lately.
 */
export function eventPriority(f, x = {}) {
  const sev = clamp01(f.sev || 0);
  const deathScore = clamp01(dlog10(1 + (f.deaths || 0)) / 6);
  const affScore = clamp01(dlog10(1 + (f.affected || 0)) / 8);
  const core = Math.max(sev, deathScore * 0.9, affScore * 0.6);
  let cityScore = 0;
  if (f.city >= 0 && f.cityPop > 0) {
    const near = f.cityDistKm <= Math.max(100, f.radiusKm || 0) ? 1 : clamp01(1 - (f.cityDistKm - 100) / 300);
    cityScore = clamp01(dlog10(Math.max(f.cityPop, 1) / 1e5) / 2.5) * near;
  }
  const chainScore = clamp01(((f.chainN || 1) - 1) / 3);
  const novelty = x.novelty === undefined ? 0.5 : clamp01(x.novelty);
  const p = 0.6 * core + 0.15 * (sev + deathScore) / 2 + 0.1 * cityScore + 0.08 * chainScore + 0.07 * novelty;
  return Math.round(100 * clamp01(p));
}

/** Cheap priority estimate straight from the event object (no place lookup). */
export function quickPriority(ev, toll) {
  const sev = clamp01(ev.severity || 0);
  const deathScore = clamp01(dlog10(1 + toll) / 6);
  const affScore = clamp01(dlog10(1 + (ev.impact.affected || 0)) / 8);
  const core = Math.max(sev, deathScore * 0.9, affScore * 0.6);
  return Math.round(100 * clamp01(0.6 * core + 0.15 * (sev + deathScore) / 2 + 0.05));
}

/** Minimum gap in ticks between two follow-ups on the same event. */
export function followUpGap(priority) {
  return priority >= PRIORITY.MAJOR ? 3 : priority >= PRIORITY.MINOR ? 6 : 24;
}

/**
 * Map layer the UI should show for a type of event (semantic ids; the presentation
 * layer maps them onto its own layer list).
 */
export const LAYER_BY_TYPE = {
  earthquake: 'shake', volcanic_eruption: 'ash', tsunami: 'flood', landslide: 'damage', subsidence: 'damage',
  tropical_cyclone: 'wind', tornado_outbreak: 'wind', thunderstorm: 'precip', lightning_strike: 'precip',
  heatwave: 'temperature', cold_wave: 'temperature', blizzard: 'snow', drought: 'soil', wildfire: 'fire',
  flood: 'flood', climate_shift: 'temperature',
  meteor_impact: 'damage', solar_storm: 'kp', geomagnetic_storm: 'power', cosmic_event: 'natural',
  blackout: 'power', comms_outage: 'comms', transport_disruption: 'transport', water_crisis: 'water',
  industrial_accident: 'contamination', supply_chain_disruption: 'trade',
  epidemic: 'epidemic', health_system_overload: 'health',
  food_crisis: 'food', economic_crisis: 'economy', humanitarian_crisis: 'displaced',
};

/** Camera focus for a story about an event. */
export function mapFocus(f) {
  const isGlobal = !!f.global;
  const r = f.radiusKm || 0;
  return {
    lat: isGlobal ? 20 : f.lat, lon: isGlobal ? 0 : f.lon,
    altitudeKm: isGlobal ? 20000 : Math.round(Math.max(600, Math.min(12000, (r || 250) * 4))),
    layer: LAYER_BY_TYPE[f.type] || 'natural',
  };
}

/** Whether an event type lives in the atmosphere desk's remit (weather reports). */
export function isWeatherType(type) {
  const info = EVENT_TYPES[type];
  return !!info && info.category === 'atmospheric' && type !== 'climate_shift' && type !== 'lightning_strike';
}

/** Events that are over in a moment: their peak and decay are no news. */
export const MOMENTARY = new Set(['earthquake', 'landslide', 'lightning_strike', 'meteor_impact', 'industrial_accident']);

/** Event log kinds the desk turns into follow-ups (others stay in the timeline only). */
export const LOG_KINDS = {
  landfall: 3, arrival: 2.5, wave_arrival: 2.5, crest: 2, breach: 3, contained: 2, containment: 2,
  evacuation: 2, paroxysm: 3, collapse: 3, airburst: 4, impact: 4, cme_arrival: 3, meltdown: 4, release: 3,
};

/** Country-state aspects the desk watches: band (0 = fine) from the current value. */
export const COUNTRY_ASPECTS = {
  hosp: { band: (f) => (f.hospRatio >= 3 ? 4 : f.hospRatio >= 2 ? 3 : f.hospRatio >= 1.5 ? 2 : f.hospRatio >= 1.05 ? 1 : 0), ok: (f) => f.hospRatio < 0.9, eventType: 'health_system_overload', layer: 'health' },
  power: { band: (f) => (f.power < 0.25 ? 2 : f.power < 0.5 ? 1 : 0), ok: (f) => f.power >= 0.9, eventType: 'blackout', layer: 'power' },
  water: { band: (f) => (f.water < 0.25 ? 2 : f.water < 0.5 ? 1 : 0), ok: (f) => f.water >= 0.9, eventType: 'water_crisis', layer: 'water' },
  comms: { band: (f) => (f.comms < 0.25 ? 2 : f.comms < 0.5 ? 1 : 0), ok: (f) => f.comms >= 0.9, eventType: 'comms_outage', layer: 'comms' },
  food: { band: (f) => (f.food < 0.4 ? 2 : f.food < 0.6 ? 1 : 0), ok: (f) => f.food >= 0.8, eventType: 'food_crisis', layer: 'food' },
  gdp: { band: (f) => (f.gdpRatio < 0.65 ? 3 : f.gdpRatio < 0.8 ? 2 : f.gdpRatio < 0.9 ? 1 : 0), ok: (f) => f.gdpRatio >= 0.95, eventType: 'economic_crisis', layer: 'economy' },
  unrest: { band: (f) => (f.stability < 0.2 ? 2 : f.stability < 0.3 ? 1 : 0), ok: (f) => f.stability >= 0.45, eventType: '', layer: 'stability' },
};

/** Planet-wide indicators the desk watches: band (0 = normal) from the current value. */
export const INDICATORS = {
  air: { get: (g) => g.air, band: (v) => (v < 0.2 ? 4 : v < 0.4 ? 3 : v < 0.6 ? 2 : v < 0.8 ? 1 : 0), layer: 'airTraffic' },
  trade: { get: (g) => g.trade, band: (v) => (v < 0.6 ? 3 : v < 0.75 ? 2 : v < 0.9 ? 1 : 0), layer: 'trade' },
  foodPrice: { get: (g) => g.foodPrice, band: (v) => (v > 3 ? 4 : v > 2 ? 3 : v > 1.5 ? 2 : v > 1.25 ? 1 : 0), layer: 'food' },
  temp: { get: (g) => g.tempAnom, band: (v) => { const a = Math.abs(v); return a >= 4 ? 4 : a >= 2 ? 3 : a >= 1 ? 2 : a >= 0.5 ? 1 : 0; }, layer: 'temperature' },
  sunlight: { get: (g) => g.sunlight, band: (v) => (v < 0.5 ? 3 : v < 0.7 ? 2 : v < 0.9 ? 1 : 0), layer: 'temperature' },
  ozone: { get: (g) => g.ozoneLoss, band: (v) => (v > 0.5 ? 2 : v > 0.2 ? 1 : 0), layer: 'natural' },
};
