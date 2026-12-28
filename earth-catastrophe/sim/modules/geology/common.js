// Helpers shared by the geological and cosmic hazard modules (one workstream, two packages).

import { DEG, KM_PER_DEG, wrapLon } from '../../core/geo.js';
import { HAZARDS } from '../../core/impact.js';
import { clamp, dcos, dlog10, dpow } from '../../core/dmath.js';

export const HOURS_PER_YEAR = 8766;

/** Severity (0..1) implied by what an event has actually done (scale of ARCHITECTURE §6). */
export function impactSeverity(ev) {
  const im = ev.impact;
  const byDeaths = im.deaths > 0.5 ? 0.12 * dlog10(1 + im.deaths) : 0;
  const byLoss = im.lossUsd > 1e8 ? 0.13 * (dlog10(im.lossUsd) - 7.5) : 0;
  const byDisplaced = im.displaced > 100 ? 0.085 * (dlog10(im.displaced) - 1.5) : 0;
  return clamp(Math.max(byDeaths, byLoss, byDisplaced), 0, 0.98);
}

/** Radius (km) of the built-up area of a city with `pop` people. */
export function cityRadiusKm(pop) {
  return Math.sqrt(Math.max(pop, 1000) / (Math.PI * 5500));
}

/**
 * Options for `sim.impact.*` when a small part of a place is hit completely: the kernel's
 * deaths go with (damage · exposure)^p, while the people at risk are simply the exposed share.
 */
export function exposed(hazard, exposure, lethality = 1) {
  const e = clamp(exposure, 0, 1);
  const p = HAZARDS[hazard].p || 1;
  return { exposure: e, lethality: e > 0 ? lethality * dpow(e, 1 - p) : 0 };
}

/** Keeps at most `max` threats — the strongest ones — sorted by eta (then city id). */
export function finishThreats(list, max = 40) {
  list.sort((a, b) => b.level - a.level || a.city - b.city);
  if (list.length > max) list.length = max;
  list.sort((a, b) => a.eta - b.eta || a.city - b.city);
  return list;
}

/** Removes an id from an array of ids (order preserved). */
export function dropId(list, id) {
  const i = list.indexOf(id);
  if (i >= 0) list.splice(i, 1);
}

/** The physical hazard is over: wait for the repairs if anything was hit, otherwise archive. */
export function finishEvent(sim, ev) {
  if (ev.threats.length) ev.threats = [];
  if (ev.impact.cities > 0 || ev.impact.deaths >= 1 || ev.impact.displaced >= 100) sim.events.setPhase(ev, 'recovery');
  else sim.events.end(ev);
}

/**
 * Calls fn(ev) for every event of a `live` id list that is still active; forgets the others.
 * fn returns false to drop the event from the list.
 */
export function forLive(sim, live, fn) {
  let k = 0;
  const ids = live.slice();
  for (let i = 0; i < ids.length; i++) {
    const ev = sim.events.get(ids[i]);
    if (ev && ev.endTick < 0 && fn(ev) !== false) k++;
    else dropId(live, ids[i]);
  }
  return k;
}

/** True when opts carries usable coordinates. */
export function hasPoint(o) {
  return !!o && Number.isFinite(o.lat) && Number.isFinite(o.lon);
}

/** East and north offset in km of point 2 from point 1 (local flat approximation, fine to ~2000 km). */
export function localXY(lat1, lon1, lat2, lon2) {
  return [wrapLon(lon2 - lon1) * KM_PER_DEG * dcos((lat1 + lat2) * 0.5 * DEG), (lat2 - lat1) * KM_PER_DEG];
}

/** Distance in km from a point to a segment { lat1, lon1, lat2, lon2 }. */
export function distToSegmentKm(seg, lat, lon) {
  const k = KM_PER_DEG * dcos((seg.lat1 + seg.lat2 + 2 * lat) * 0.25 * DEG);
  const ax = wrapLon(seg.lon1 - lon) * k, ay = (seg.lat1 - lat) * KM_PER_DEG;
  const dx = wrapLon(seg.lon2 - seg.lon1) * k, dy = (seg.lat2 - seg.lat1) * KM_PER_DEG;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? clamp(-(ax * dx + ay * dy) / len2, 0, 1) : 0;
  const x = ax + t * dx, y = ay + t * dy;
  return Math.sqrt(x * x + y * y);
}

/** Index of the first element of a cumulative-weight array that exceeds x. */
export function pickCumulative(cum, x) {
  let lo = 0, hi = cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] > x) hi = mid; else lo = mid + 1;
  }
  return lo;
}

/** Nearest cell for which test(cell) holds, within maxKm; -1 if none. */
export function nearestCell(world, lat, lon, maxKm, test) {
  const here = world.grid.index(lat, lon);
  if (test(here)) return here;
  let best = -1, bestD = Infinity;
  world.grid.forCellsWithin(lat, lon, maxKm, (cell, d) => {
    if (d < bestD && test(cell)) { best = cell; bestD = d; }
  });
  return best;
}

/** Sea cell: mostly water and below sea level. */
export function isSea(world, cell) {
  return world.layers.landFrac[cell] < 128 && world.layers.elevation[cell] < 0;
}
