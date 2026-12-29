// Event → render parameters: what an event looks like from one place, right now.
//
// `eventEffects` translates simulation state (phase, severity, catalogue parameters, shared
// fields at the place) into a flat map of numbers in physical units that an effect
// controller can bind to directly. Nothing here is invented for show: each value is read
// from the state or follows from it by a published empirical relation or plain geometry
// (noted at each formula). The simulation itself never reads these values.
//
// Pure; reads only.

import { EVENT_TYPES } from '../core/event-types.js';
import { clamp, haversineKm, bearingDeg } from '../core/geo.js';
import { dexp, dlog, dlog10, dpow, dhypot, datan2, RAD2DEG, PI } from '../core/dmath.js';
import { roundTo, q } from './util.js';

/** Event type → effect controller. Types not listed have no local visual of their own ('none'). */
export const EFFECT_KINDS = {
  earthquake: 'earthquake', volcanic_eruption: 'volcano', tsunami: 'tsunami', landslide: 'landslide', subsidence: 'landslide',
  tropical_cyclone: 'cyclone', tornado_outbreak: 'tornado', thunderstorm: 'storm', lightning_strike: 'storm',
  heatwave: 'heat', cold_wave: 'cold', blizzard: 'snow', drought: 'drought', wildfire: 'wildfire', flood: 'flood',
  meteor_impact: 'impact', solar_storm: 'aurora', geomagnetic_storm: 'aurora',
  blackout: 'outage', comms_outage: 'outage', water_crisis: 'outage', industrial_accident: 'industrial',
};

/** Share of its severity an event shows in each phase (presentation weight, not physics). */
export const PHASE_WEIGHT = { forecast: 0.1, onset: 0.6, peak: 1, decay: 0.5, recovery: 0, ended: 0 };

const G = 9.81;

/** Shared-field value at a cell, 0 when the field is missing. */
const at = (sim, name, cell) => (sim.fields[name] ? sim.fields[name][cell] : 0);

/** Large-scale wind at a cell: speed (m/s) and the direction it blows FROM (deg clockwise from north). */
export function windAt(sim, cell) {
  const u = at(sim, 'windU', cell), v = at(sim, 'windV', cell);
  const speedMs = dhypot(u, v);
  return { speedMs, fromDeg: speedMs > 0 ? (datan2(-u, -v) * RAD2DEG + 360) % 360 : 0 };
}

/**
 * Macroseismic intensity at a distance, Blake–Shebalin form I = 1.5 M − 3.5 log10 R + 3
 * (R = hypocentral distance, km). Used only where the simulation holds no shaking value.
 */
export function estimateMmi(magnitude, depthKm, distKm) {
  const R = Math.max(5, dhypot(distKm, depthKm));
  return clamp(1.5 * magnitude - 3.5 * dlog10(R) + 3, 1, 12);
}

/**
 * Surface wind of a cyclone at a distance from its centre: solid rotation inside the
 * radius of maximum wind, modified Rankine profile outside, fitted so that it falls to
 * gale force (17.5 m/s) at the gale radius the simulation reports.
 */
export function cycloneWind(maxWindMs, rMaxKm, galeKm, distKm) {
  if (!(maxWindMs > 0)) return 0;
  if (distKm <= rMaxKm) return maxWindMs * (distKm / rMaxKm);
  const x = maxWindMs > 17.5 && galeKm > rMaxKm * 1.01 ? clamp(dlog(maxWindMs / 17.5) / dlog(galeKm / rMaxKm), 0.3, 1.5) : 0.6;
  return maxWindMs * dpow(rMaxKm / distKm, x);
}

const MODELS = {
  earthquake(sim, ev, c) {
    const M = c.p.magnitude || 0, depth = c.p.depthKm || 10;
    const R = dhypot(c.distKm, depth);
    const hit = c.cityId >= 0 && ev.hits && ev.hits.shaking ? ev.hits.shaking[c.cityId] : undefined;
    const field = at(sim, 'shake', c.cell);
    const mmi = hit !== undefined ? hit : field > 0 ? field : M > 0 ? estimateMmi(M, depth, c.distKm) : 0;
    return {
      magnitude: M, depthKm: depth, mmi,
      /** 1 = taken from the simulation, 0 = estimated from magnitude and distance. */
      mmiSimulated: hit !== undefined || field > 0 ? 1 : 0,
      // Wald et al. (1999): MMI = 3.66 log10(PGA) − 1.66, PGA in cm/s².
      pgaG: mmi > 1 ? dpow(10, (mmi + 1.66) / 3.66) / 981 : 0,
      /** The strong shaking lasts seconds to minutes, all inside the event's first tick. */
      shaking: ev.endTick < 0 && c.ageTicks < 1 ? 1 : 0,
      strongMotionS: clamp(dpow(10, 0.5 * M - 2.4), 2, 240),
      pWaveDelayS: R / 6, sWaveDelayS: R / 3.5,
    };
  },
  tsunami(sim, ev, c) {
    const world = sim.world;
    const sea = Math.max(20, -world.layers.elevation[world.grid.index(ev.lat, ev.lon)]);
    const speed = Math.sqrt(G * sea); // long-wave speed √(g h) at the source
    const water = at(sim, 'flood', c.cell);
    return {
      sourceAmplitudeM: c.p.sourceAmplitudeM || 0, maxRunupM: c.p.maxRunupM || 0, waterM: water,
      flowSpeedMs: Math.sqrt(G * water), waveSpeedMs: speed, frontRadiusKm: (speed * c.ageTicks * 3600) / 1000,
    };
  },
  flood(sim, ev, c) {
    const water = at(sim, 'flood', c.cell);
    const fast = c.p.kind === 'flash' || c.p.kind === 'dam' ? 0.8 : 0.25; // Froude number: torrent / slow river flood
    return { depthM: c.p.depthM || 0, waterM: water, flowSpeedMs: fast * Math.sqrt(G * water), areaKm2: c.p.areaKm2 || 0, rainMmH: at(sim, 'precip', c.cell) / 24 };
  },
  cyclone(sim, ev, c) {
    const V = c.p.maxWindMs || 0;
    // Willoughby et al. (2006): radius of maximum wind from intensity and latitude.
    const rMax = clamp(46.4 * dexp(-0.0155 * V + 0.0169 * Math.abs(ev.lat)), 8, 120);
    const gale = c.p.radiusKm || ev.radiusKm || 0;
    const north = ev.lat >= 0;
    const toPlace = (c.bearingDeg + 180) % 360; // bearing of the place as seen from the eye
    return {
      category: c.p.category || 0, maxWindMs: V, pressureHpa: c.p.pressureHpa || 0, galeRadiusKm: gale, eyewallRadiusKm: rMax,
      localWindMs: cycloneWind(V, rMax, gale, c.distKm),
      // Cyclonic rotation with 20° inflow towards the centre.
      localWindFromDeg: (toPlace + (north ? 70 : 290)) % 360,
      rotation: north ? 1 : -1, insideEye: V > 0 && c.distKm < rMax * 0.6 ? 1 : 0,
      headingDeg: c.p.headingDeg || 0, rainMmH: at(sim, 'precip', c.cell) / 24, surgeM: at(sim, 'flood', c.cell),
    };
  },
  volcano(sim, ev, c) {
    const plume = c.p.plumeKm || 0;
    const w = windAt(sim, sim.world.grid.index(ev.lat, ev.lon));
    return {
      vei: c.p.vei || 0, plumeKm: plume,
      // Mastin et al. (2009): H = 2.00 V^0.241 (km, m³/s dense rock).
      eruptionRateM3s: plume > 0 ? dpow(plume / 2, 1 / 0.241) : 0,
      erupting: ev.phase === 'onset' || ev.phase === 'peak' || ev.phase === 'decay' ? 1 : 0,
      driftToDeg: (w.fromDeg + 180) % 360, driftMs: w.speedMs,
      ashAir: at(sim, 'ashAir', c.cell), ashMm: at(sim, 'ash', c.cell),
    };
  },
  wildfire(sim, ev, c) {
    const w = windAt(sim, c.cell), area = c.p.areaKm2 || 0;
    return {
      areaKm2: area, perimeterKm: 2 * Math.sqrt(PI * area), burning: at(sim, 'fire', c.cell), burned: at(sim, 'burned', c.cell),
      smoke: at(sim, 'smoke', c.cell), windMs: w.speedMs, spreadToDeg: (w.fromDeg + 180) % 360,
    };
  },
  impact(sim, ev, c) {
    const mt = c.p.energyMt || 0;
    return {
      diameterM: c.p.diameterM || 0, velocityKms: c.p.velocityKms || 0, angleDeg: c.p.angleDeg || 0, energyMt: mt,
      airburst: c.p.airburst ? 1 : 0, craterKm: c.p.craterKm || 0,
      // Collins et al. (2005): fireball radius 0.002 E^(1/3) m, E in joules.
      fireballKm: mt > 0 ? (0.002 * dpow(mt * 4.184e15, 1 / 3)) / 1000 : 0,
      flash: ev.phase !== 'forecast' && c.ageTicks < 1 ? 1 : 0,
    };
  },
  storm: (sim, ev, c) => ({ gustMs: c.p.gustMs || 0, hailCm: c.p.hailCm || 0, rainMmH: c.p.rainMmH || 0, strikes: c.p.strikes || 0 }),
  tornado: (sim, ev, c) => ({ maxEf: c.p.maxEf || 0, count: c.p.count || 0 }),
  snow: (sim, ev, c) => ({ snowCm: at(sim, 'snow', c.cell), windMs: c.p.windMs || 0 }),
  heat: (sim, ev, c) => ({ tempC: at(sim, 'temp', c.cell), anomalyC: at(sim, 'tempAnom', c.cell) }),
  cold: (sim, ev, c) => ({ tempC: at(sim, 'temp', c.cell), anomalyC: at(sim, 'tempAnom', c.cell) }),
  drought: (sim, ev, c) => ({ soil: at(sim, 'soil', c.cell) }),
  landslide: (sim, ev, c) => ({ volumeMm3: c.p.volumeMm3 || 0, dropM: c.p.dropM || 0 }),
  aurora: (sim, ev, c) => ({ kp: sim.globals.kp, aurora: auroraIntensity(sim.globals.kp, c.lat) }),
  outage: (sim, ev, c) => ({ lost: c.p.severity || 0 }),
  industrial: (sim, ev, c) => ({ contam: at(sim, 'contam', c.cell), radiusKm: c.p.radiusKm || 0 }),
};

/**
 * Aurora brightness 0..1 at a latitude: the equatorward boundary of the oval lies near
 * 66.5° − 2° · Kp (geomagnetic; geographic latitude is used as a stand-in).
 */
export function auroraIntensity(kp, lat) {
  const edge = 66.5 - 2 * kp;
  return clamp((Math.abs(lat) - edge) / 6, 0, 1) * clamp((kp - 2) / 7, 0, 1);
}

/**
 * Render parameters of one event for an observer at { lat, lon }.
 * @param {object} place { lat, lon, cityId = -1 }  cityId: city whose recorded hazard intensity applies
 * @returns {{ kind, intensity, phaseWeight, ageTicks, distKm, bearingDeg, values: Record<string, number> }}
 *   intensity = severity × phase weight, 0..1; bearingDeg = direction from the place to the event.
 */
export function eventEffects(sim, ev, { lat, lon, cityId = -1 }) {
  const info = EVENT_TYPES[ev.type];
  const global = !!(info && info.global);
  const kind = EFFECT_KINDS[ev.type] || 'none';
  const weight = PHASE_WEIGHT[ev.phase] || 0;
  const c = {
    lat, lon, cityId,
    cell: sim.world.grid.index(lat, lon),
    p: ev.params || {},
    ageTicks: sim.tick - ev.startTick,
    distKm: global ? 0 : haversineKm(lat, lon, ev.lat, ev.lon),
    bearingDeg: global ? 0 : bearingDeg(lat, lon, ev.lat, ev.lon),
  };
  const raw = MODELS[kind] ? MODELS[kind](sim, ev, c) : {};
  const values = {};
  for (const k of Object.keys(raw)) values[k] = q(raw[k]);
  return {
    kind,
    intensity: roundTo(clamp((ev.severity || 0) * weight, 0, 1), 4),
    phaseWeight: weight,
    ageTicks: c.ageTicks,
    distKm: roundTo(c.distKm, 2),
    bearingDeg: roundTo(c.bearingDeg, 1),
    values,
  };
}
