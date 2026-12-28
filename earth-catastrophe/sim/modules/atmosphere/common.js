// Helpers shared by the atmosphere package (private to sim/modules/atmosphere).

import { clamp } from '../../core/geo.js';
import { HAZARDS } from '../../core/impact.js';
import { dlog10, dpow, dcos, DEG2RAD } from '../../core/dmath.js';

export const CLIMATE_ID = 'atmosphere.climate';

/** True on the ticks when daily work is done (the climate module has just stepped). */
export const isDaily = (sim) => sim.tick % 24 === 0;

/**
 * Severity (0..1) implied by what an event has actually done, on the shared scale of
 * ARCHITECTURE §6 (0.1 minor/local … 0.5 major national disaster … 0.9 civilisation-scale).
 */
export function impactSeverity(ev) {
  const im = ev.impact;
  const byDeaths = im.deaths > 0.5 ? 0.12 * dlog10(1 + im.deaths) : 0;
  const byLoss = im.lossUsd > 1e8 ? 0.13 * (dlog10(im.lossUsd) - 7.5) : 0;
  const byDisplaced = im.displaced > 100 ? 0.085 * (dlog10(im.displaced) - 1.5) : 0;
  return clamp(Math.max(byDeaths, byLoss, byDisplaced), 0, 0.97);
}

/**
 * Options for `sim.impact.city/cell` that make casualties linear in the exposed share.
 * The kernel computes deaths ∝ (damage · exposure)^p; for hazards that destroy a small part
 * of a place completely (tornado path, surge zone, flood plain, fire front) the people at
 * risk are the exposed share, so we compensate with lethality = exposure^(1-p).
 */
export function exposed(hazard, exposure, lethality = 1) {
  const e = clamp(exposure, 0, 1);
  const p = HAZARDS[hazard].p || 1;
  return { exposure: e, lethality: e > 0 ? lethality * (p === 1 ? 1 : dpow(e, 1 - p)) : 0 };
}

/** Local solar hour (0..24) at a longitude. */
export function localHour(sim, lon) {
  return (((sim.hour + lon / 15) % 24) + 24) % 24;
}

/** Saffir–Simpson category from 1-minute sustained wind in m/s (0 = tropical storm, -1 = depression). */
export function saffirSimpson(v) {
  if (v < 17.5) return -1;
  if (v < 33) return 0;
  if (v < 43) return 1;
  if (v < 50) return 2;
  if (v < 58) return 3;
  if (v < 70) return 4;
  return 5;
}

/** Representative sustained wind (m/s) of a Saffir–Simpson category (0..5), for sandbox storms. */
export const CATEGORY_WIND = [25, 38, 46.5, 54, 64, 75];

/** Keeps at most `max` threats: the strongest ones, sorted by eta (then city id). */
export function finishThreats(list, max = 40) {
  list.sort((a, b) => b.level - a.level || a.city - b.city);
  if (list.length > max) list.length = max;
  list.sort((a, b) => a.eta - b.eta || a.city - b.city);
  return list;
}

/** Fast approximate distance (km) for points a few thousand km apart; `cosLat` = cosine of a nearby latitude. */
export function flatKm(lat1, lon1, lat2, lon2, cosLat) {
  let dl = lon2 - lon1;
  if (dl > 180) dl -= 360; else if (dl < -180) dl += 360;
  const x = dl * cosLat, y = lat2 - lat1;
  return 111.195 * Math.sqrt(x * x + y * y);
}

/**
 * Groups grid cells into connected clusters. Two cells belong together when they are at most
 * `reach` cells apart in both directions. Returns arrays of cells, in order of first appearance.
 */
export function clusterCells(grid, cells, reach = 1) {
  const w = grid.w, h = grid.h;
  const open = new Set(cells);
  const out = [];
  for (const start of cells) {
    if (!open.delete(start)) continue;
    const group = [start];
    for (let q = 0; q < group.length; q++) {
      const i = group[q], r = (i / w) | 0, c = i % w;
      for (let dr = -reach; dr <= reach; dr++) {
        const rr = r + dr;
        if (rr < 0 || rr >= h) continue;
        for (let dc = -reach; dc <= reach; dc++) {
          const j = rr * w + ((c + dc + w) % w);
          if (open.delete(j)) group.push(j);
        }
      }
    }
    out.push(group);
  }
  return out;
}

/**
 * Weighted centre, equivalent radius and area of a group of cells.
 * @returns {{lat:number, lon:number, radiusKm:number, areaKm2:number}}
 */
export function footprint(grid, cells, weightOf) {
  const lon0 = grid.lonOf(cells[0]);
  let sw = 0, sLat = 0, sLon = 0, area = 0;
  for (const i of cells) {
    const a = grid.cellAreaKm2(i);
    const w = a * (weightOf ? Math.max(1e-6, weightOf(i)) : 1);
    let dl = grid.lonOf(i) - lon0;
    if (dl > 180) dl -= 360; else if (dl < -180) dl += 360;
    sw += w; sLat += w * grid.latOf(i); sLon += w * dl; area += a;
  }
  let lon = lon0 + sLon / sw;
  if (lon >= 180) lon -= 360; else if (lon < -180) lon += 360;
  return { lat: sLat / sw, lon, radiusKm: Math.sqrt(area / Math.PI), areaKm2: area };
}

/** Trapezoid life curve 0..1: rises over [0, a], stays 1 until b, falls to 0 at 1. */
export function lifeCurve(x, a, b) {
  if (x <= 0 || x >= 1) return 0;
  if (x < a) return x / a;
  if (x > b) return (1 - x) / (1 - b);
  return 1;
}

/** Cosine of a latitude in degrees. */
export const cosDeg = (lat) => dcos(lat * DEG2RAD);

/** True if this event did anything that needs repair (otherwise the owner ends it directly). */
export function leftDamage(ev) {
  const im = ev.impact;
  return im.deaths >= 1 || im.displaced >= 1 || im.lossUsd >= 1e6;
}

/** Closes the physical part of an event: `recovery` when something has to be repaired, else ended. */
export function finish(sim, ev) {
  ev.threats = [];
  if (leftDamage(ev)) sim.events.setPhase(ev, 'recovery');
  else sim.events.end(ev);
}

/** Position of an event in physical life: true until it is in recovery or ended. */
export const isLive = (ev) => ev.phase !== 'recovery' && ev.phase !== 'ended';

/**
 * Thins out emergent events when hazardRate < 1: a pattern that qualifies is declared with
 * probability `p`; a rejected one is ignored in that region for `days`. Rejections are kept in
 * `list` (module state). Always true, without drawing a number, when p ≥ 1.
 */
export function accept(sim, list, rng, p, lat, lon, days, km = 1500) {
  let w = 0;
  for (const r of list) if (r.until > sim.tick) list[w++] = r;
  list.length = w;
  if (p >= 1) return true;
  const cl = cosDeg(lat);
  for (const r of list) if (flatKm(r.lat, r.lon, lat, lon, cl) < km) return false;
  if (rng.chance(p)) return true;
  list.push({ lat, lon, until: sim.tick + days * 24 });
  return false;
}

/** Rate multiplier for naturally arising hazards (0 when they are switched off). */
export function naturalRate(sim) {
  if (!sim.config.naturalHazards) return 0;
  const r = sim.config.hazardRate;
  return typeof r === 'number' && r > 0 ? r : 0;
}
