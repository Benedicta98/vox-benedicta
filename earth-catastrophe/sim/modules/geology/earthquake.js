// Earthquakes: tapered Gutenberg–Richter seismicity on the real plate boundaries, finite
// ruptures, intensity attenuation, Omori aftershock sequences, and the cascades into
// tsunamis, landslides and ground failure.
//
// Small events nobody feels are only entered in a rolling catalogue (`queries.recent`);
// an event entity is created for M ≥ 6 and for anything that shakes a populated place.

import { DEG, KM_PER_DEG, bearingDeg, destination, wrapLon } from '../../core/geo.js';
import { clamp, dcos, dexp, dlog, dpow } from '../../core/dmath.js';
import {
  HOURS_PER_YEAR, cityRadiusKm, distToSegmentKm, finishEvent, forLive, hasPoint, impactSeverity, isSea, nearestCell, pickCumulative,
} from './common.js';

export const QUAKE_ID = 'geology.earthquake';

// Independent M ≥ 5 earthquakes per year, largest magnitude and b-value by tectonic setting
// (index = boundaryType: 0 plate interior, 1 subduction, 2 collision, 3 ridge / rift, 4 transform).
const M_MIN = 5;
const RATE = [25, 480, 95, 70, 80];
const M_MAX = [7.6, 9.5, 8.6, 7.1, 8.3];
const B = [1, 0.95, 1, 1.15, 1];
const CATALOGUE_MAX = 240;
const SEQ_DAYS = 400, OMORI_C = 0.06, OMORI_Q = 0.1; // rate ∝ (t + c)^-(1+q)
const SHAKE_CUTOFF = 5.3; // MMI below which nothing breaks

// ---- source physics -------------------------------------------------------------------------

/** Rupture length and width, km (Wells & Coppersmith 1994). */
export const ruptureLengthKm = (m) => dpow(10, 0.59 * m - 2.44);
const ruptureWidthKm = (m) => dpow(10, 0.32 * m - 1.01);
/** Average slip, m. */
export const slipM = (m) => dpow(10, 0.69 * m - 4.8);

/** Intensity model for one magnitude: { base, r2 }, see mmiAt(). */
function mmiModel(m) {
  const x = m - 7;
  const base = x <= 0 ? 8.5 + 1.35 * x : 8.5 + 1.35 * x - 0.18 * x * x;
  const near = 1 + 0.3 * dexp(Math.min(m, 9) - 5);
  return { base: base + 1.107 * 2.6, r2: near * near };
}
/** Modified Mercalli intensity at `r` km from the rupture. */
function mmiAt(model, r) {
  return Math.min(12, model.base - 0.5535 * dlog(r * r + model.r2) - 0.002 * r);
}
/** Distance at which the intensity falls to `mmi`. */
function radiusForMmi(model, mmi) {
  if (mmiAt(model, 0) <= mmi) return 0;
  let lo = 0, hi = 3000;
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (mmiAt(model, mid) > mmi) lo = mid; else hi = mid; }
  return hi;
}
const topDepthKm = (m, depth) => Math.max(3, depth - 0.35 * ruptureWidthKm(m));

/** Magnitude from a truncated Gutenberg–Richter law. */
function drawMagnitude(rng, mMin, mMax, b) {
  const beta = b * 2.302585092994046;
  const u = rng.next();
  return mMin - dlog(1 - u * (1 - dexp(-beta * (mMax - mMin)))) / beta;
}

// ---- static tectonics -----------------------------------------------------------------------

function buildStatic(world) {
  const lat = [], lon = [], strike = [], type = [], len = [];
  for (const b of world.plateBoundaries) {
    for (let i = 1; i < b.points.length; i++) {
      const p = b.points[i - 1], q = b.points[i];
      const dLon = wrapLon(q[1] - p[1]);
      const mLat = (p[0] + q[0]) / 2, mLon = wrapLon(p[1] + dLon / 2);
      const x = dLon * KM_PER_DEG * dcos(mLat * DEG), y = (q[0] - p[0]) * KM_PER_DEG;
      const l = Math.sqrt(x * x + y * y);
      if (l < 0.5) continue;
      lat.push(mLat); lon.push(mLon); type.push(b.type); len.push(l);
      strike.push(bearingDeg(p[0], p[1], q[0], q[1]));
    }
  }
  const n = lat.length;
  // Overriding plate of a subduction zone: the higher side (island arc / continent).
  const side = new Int8Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (const d of [90, 180, 270]) {
      const a = destination(lat[i], lon[i], strike[i] + 90, d), b = destination(lat[i], lon[i], strike[i] - 90, d);
      s += world.elevationAt(a[0], a[1]) - world.elevationAt(b[0], b[1]);
    }
    side[i] = s >= 0 ? 1 : -1;
  }
  const typeLen = [0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) typeLen[type[i]] += len[i];
  const cum = [null];
  const segOf = [null];
  for (let t = 1; t <= 4; t++) {
    const ids = [], c = [];
    let sum = 0;
    for (let i = 0; i < n; i++) if (type[i] === t) { sum += len[i]; ids.push(i); c.push(sum); }
    cum.push(c); segOf.push(ids);
  }
  // Plate interiors: land cells away from the boundaries.
  const inner = [], innerCum = [];
  let s = 0;
  const L = world.layers;
  for (let i = 0; i < world.grid.size; i++) {
    if (L.landFrac[i] < 128 || L.boundaryDistKm[i] < 250) continue;
    s += world.grid.cellAreaKm2(i) * (1 + L.ruggedness[i] / 40) * (L.boundaryDistKm[i] < 1200 ? 2 : 0.6);
    inner.push(i); innerCum.push(s);
  }
  const rate = [inner.length ? RATE[0] : 0, 0, 0, 0, 0];
  for (let t = 1; t <= 4; t++) rate[t] = typeLen[t] > 0 ? RATE[t] : 0;
  return { n, lat, lon, strike, type, len, side, typeLen, cum, segOf, inner, innerCum, rate, total: rate.reduce((a, b) => a + b, 0), cache: {} };
}

/** Nearest boundary segment (optionally of one type) within maxKm: { i, distKm } or null. */
function nearestSegment(S, lat, lon, maxKm, type = 0) {
  const k = KM_PER_DEG * dcos(lat * DEG);
  let best = -1, bestD = maxKm * maxKm;
  for (let i = 0; i < S.n; i++) {
    if (type && S.type[i] !== type) continue;
    const y = (S.lat[i] - lat) * KM_PER_DEG;
    if (y > maxKm || y < -maxKm) continue;
    const x = wrapLon(S.lon[i] - lon) * k;
    const d = x * x + y * y;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best < 0 ? null : { i: best, distKm: Math.sqrt(bestD) };
}

/** Draws a natural source: location, tectonic setting, magnitude, depth. */
function drawSource(sim, S, rng) {
  const t = rng.weighted(S.rate);
  if (t < 0) return null;
  const magnitude = drawMagnitude(rng, M_MIN, M_MAX[t], B[t]);
  if (t === 0) {
    const cell = S.inner[pickCumulative(S.innerCum, rng.next() * S.innerCum[S.innerCum.length - 1])];
    const g = sim.world.grid;
    return {
      magnitude, type: 0, depthKm: rng.range(5, 25),
      lat: g.latOf(cell) + rng.range(-0.5, 0.5) * g.cellDeg, lon: wrapLon(g.lonOf(cell) + rng.range(-0.5, 0.5) * g.cellDeg),
    };
  }
  const cum = S.cum[t];
  const seg = S.segOf[t][pickCumulative(cum, rng.next() * cum[cum.length - 1])];
  let off, depth;
  if (t === 1) {
    // Benioff zone: sources get deeper with distance from the trench, under the overriding plate.
    const u = magnitude > 8 ? 0 : rng.next();
    if (u < 0.74) { off = rng.range(5, 130); depth = 8 + off * 0.27 + rng.range(-4, 4); }
    else if (u < 0.82) { off = rng.range(130, 330); depth = rng.range(5, 25); } // crust of the arc
    else { off = 130 + 420 * rng.next() * rng.next(); depth = clamp(45 + (off - 130) * 1.35 + rng.range(-15, 15), 45, 650); }
    off *= S.side[seg];
  } else {
    off = rng.normal(0, t === 2 ? 130 : t === 4 ? 25 : 18);
    depth = t === 2 ? rng.range(5, 35) : rng.range(4, 16);
  }
  const along = destination(S.lat[seg], S.lon[seg], S.strike[seg], rng.range(-0.5, 0.5) * S.len[seg]);
  const p = destination(along[0], along[1], S.strike[seg] + 90, off);
  return { magnitude, type: t, depthKm: depth, lat: p[0], lon: p[1] };
}

/** A great earthquake releases the strain on its fault: fewer independent events there for decades. */
function strainFactor(sim, st, lat, lon) {
  let f = 1;
  for (const r of st.released) {
    if (distToSegmentKm(r, lat, lon) > 80) continue;
    f *= clamp(0.1 + (sim.tick - r.t) / (HOURS_PER_YEAR * 80), 0.1, 1);
  }
  return f;
}

// ---- life of an earthquake ------------------------------------------------------------------

function defaults(sim, S, rng, params, lat, lon) {
  const cell = sim.world.grid.index(lat, lon);
  const thrustish = params.faultType === undefined || params.faultType === 'thrust';
  let seg = thrustish ? nearestSegment(S, lat, lon, 420, 1) : null;
  if (!seg || (seg.distKm > 250 && params.faultType === undefined)) seg = nearestSegment(S, lat, lon, 900) || seg;
  const t = seg && seg.distKm < 500 ? S.type[seg.i] : 0;
  let faultType = params.faultType;
  if (!faultType) {
    const w = t === 1 ? [0.8, 0.12, 0.08] : t === 2 ? [0.6, 0.1, 0.3] : t === 3 ? [0, 0.6, 0.4] : t === 4 ? [0.08, 0.07, 0.85] : [0.4, 0.2, 0.4];
    faultType = ['thrust', 'normal', 'strike-slip'][rng.weighted(w)];
  }
  const strike = seg ? S.strike[seg.i] : rng.range(0, 180);
  return { cell, faultType, strike };
}

function spawnQuake(sim, st, params, opts) {
  const S = sim.world.derived[QUAKE_ID];
  const rng = sim.rng(QUAKE_ID + '.source');
  let lat = opts.lat, lon = opts.lon, depthKm = params.depthKm, magnitude = params.magnitude;
  if (!hasPoint(opts)) {
    const src = drawSource(sim, S, rng);
    if (!src) return null;
    lat = src.lat; lon = src.lon;
    if (depthKm === undefined) depthKm = src.depthKm;
    if (magnitude === undefined) magnitude = Math.max(6, src.magnitude);
  }
  if (magnitude === undefined) magnitude = drawMagnitude(rng, 6, 8.2, 0.9);
  if (depthKm === undefined) depthKm = rng.range(8, 30);
  magnitude = Math.round(clamp(magnitude, 4, 9.6) * 100) / 100;
  depthKm = Math.round(clamp(depthKm, 3, 650) * 10) / 10;

  const world = sim.world;
  const cause = opts.cause || null;
  const fromImpact = !!cause && cause.type === 'meteor_impact';
  const D = defaults(sim, S, rng, params, lat, lon);
  if (typeof params.strikeDeg === 'number') D.strike = params.strikeDeg;
  const model = mmiModel(magnitude);
  const top = topDepthKm(magnitude, depthKm);
  const given = typeof params.ruptureKm === 'number';
  const lenKm = fromImpact ? 1 : given ? clamp(params.ruptureKm, 5, 1600) : Math.min(1300, ruptureLengthKm(magnitude));
  // The rupture runs along the fault from the hypocentre, mostly to one side (directivity).
  let share = rng.range(0.15, 0.85);
  if (typeof params.ruptureShare === 'number') share = clamp(params.ruptureShare, 0, 1);
  const a = destination(lat, lon, D.strike, lenKm * share), b = destination(lat, lon, D.strike + 180, lenKm * (1 - share));
  const rupture = { lat1: a[0], lon1: a[1], lat2: b[0], lon2: b[1] };
  const maxMmi = Math.max(1, mmiAt(model, top));
  const p = {
    magnitude, depthKm, faultType: D.faultType,
    submarine: isSea(world, D.cell), maxMmi: Math.round(maxMmi * 10) / 10,
  };
  const isAftershock = Number.isInteger(params.aftershockOf);
  if (isAftershock) p.aftershockOf = params.aftershockOf;
  if (given) p.ruptureKm = Math.round(lenKm);
  if (typeof params.strikeDeg === 'number') p.strikeDeg = params.strikeDeg;
  const reach = radiusForMmi(model, SHAKE_CUTOFF);
  const surf = Math.sqrt(Math.max(0, reach * reach - top * top));
  const ev = sim.events.create('earthquake', {
    lat, lon, params: p, cause, name: opts.name, phase: 'onset',
    severity: clamp((magnitude - 4) * 0.045, 0.01, 0.3),
    radiusKm: Math.round(surf + lenKm / 2),
    data: { rupture, strike: Math.round(D.strike * 10) / 10, lengthKm: Math.round(lenKm), aftershocks: 0, largest: 0 },
  });
  st.live.push(ev.id);
  st.stats.events++;
  remember(sim, st, lat, lon, magnitude, depthKm, ev.id);

  shake(sim, st, ev, model, top, surf, magnitude);
  ev.severity = Math.max(ev.severity, impactSeverity(ev));
  sim.events.log(ev, 'rupture', { magnitude, lengthKm: Math.round(lenKm) });

  if (!isAftershock && !fromImpact && magnitude >= 5.8 && depthKm < 120) startSequence(sim, st, ev, magnitude, lenKm);
  if (magnitude >= 7.3 && !fromImpact && depthKm < 70) {
    st.released.push({ ...rupture, t: sim.tick });
    if (st.released.length > 60) st.released.shift();
  }
  if (!fromImpact) raiseTsunami(sim, ev, magnitude, depthKm, D);
  groundFailure(sim, st, ev, model, top, surf, magnitude);
  return ev;
}

function shake(sim, st, ev, model, top, surf, magnitude) {
  const world = sim.world, seg = ev.data.rupture;
  const noise = sim.rng(QUAKE_ID + '.site');
  // Small ruptures shake briefly; people indoors at night are at greater risk.
  const local = (((sim.hour + ev.lon / 15) % 24) + 24) % 24;
  const lethality = clamp((magnitude - 4.8) / 2, 0.08, 1) * (local < 6 || local > 21 ? 1.25 : 0.9);
  const outer = surf + ev.data.lengthKm + 50;
  if (surf > 0) {
    const top2 = top * top;
    sim.impact.area(ev, 'shaking', ev.lat, ev.lon, outer, (dist, lat, lon, city) => {
      const d = distToSegmentKm(seg, lat, lon);
      if (d > surf + 60) return 0;
      // mean distance inside the built-up area / the grid cell, not the distance to its centre
      const spread = city >= 0 ? 0.5 * cityRadiusKm(world.cities[city].pop) : 38;
      let I = mmiAt(model, Math.sqrt(d * d + top2 + spread * spread));
      if (city >= 0) I += clamp(noise.normal(0, 0.3), -0.7, 0.7); // local soil
      return I >= SHAKE_CUTOFF ? I : 0;
    }, { lethality });
  }
  // display field
  const seen = radiusForMmi(model, 3.5) + ev.data.lengthKm;
  const F = sim.fields.shake;
  sim.world.grid.forCellsWithin(ev.lat, ev.lon, Math.max(80, seen), (cell) => {
    const d = distToSegmentKm(seg, world.grid.latOf(cell), world.grid.lonOf(cell));
    const I = mmiAt(model, Math.sqrt(d * d + top * top));
    if (I > 3.5 && I > F[cell]) F[cell] = I;
  });
  const own = world.grid.index(ev.lat, ev.lon);
  const I0 = mmiAt(model, top);
  if (I0 > F[own]) F[own] = Math.max(0, I0);
  st.shaking = true;
}

function remember(sim, st, lat, lon, m, depth, id) {
  st.catalogue.push([sim.tick, Math.round(lat * 100) / 100, Math.round(lon * 100) / 100, Math.round(m * 10) / 10, Math.round(depth), id]);
  if (st.catalogue.length > CATALOGUE_MAX) st.catalogue.splice(0, st.catalogue.length - CATALOGUE_MAX);
}

// ---- cascades ---------------------------------------------------------------------------------

function raiseTsunami(sim, ev, m, depthKm, D) {
  if (m < 7.2 || depthKm > 80) return;
  const sea = nearestCell(sim.world, ev.lat, ev.lon, 110, (c) => isSea(sim.world, c));
  if (sea < 0) return;
  // Uplift of the sea floor: a share of the slip, less for deep, onshore and strike-slip ruptures.
  let uplift = 0.33 * Math.min(slipM(m), 30);
  uplift *= D.faultType === 'thrust' ? 1 : D.faultType === 'normal' ? 0.8 : 0.12;
  uplift *= dexp(-Math.max(0, depthKm - 20) / 28);
  if (!ev.params.submarine) uplift *= 0.45;
  if (uplift < 0.35) return;
  sim.spawn('tsunami', { sourceAmplitudeM: Math.round(uplift * 100) / 100, source: 'earthquake' }, { lat: ev.lat, lon: ev.lon, cause: ev });
}

function groundFailure(sim, st, ev, model, top, surf, m) {
  if (m < 6) return;
  const world = sim.world, L = world.layers, rng = sim.rng(QUAKE_ID + '.cascade');
  const seg = ev.data.rupture;
  const cand = [], w = [];
  let total = 0;
  world.grid.forCellsWithin(ev.lat, ev.lon, Math.min(900, ev.data.lengthKm + surf), (cell) => {
    if (L.landFrac[cell] < 100 || L.ruggedness[cell] < 14) return;
    const d = distToSegmentKm(seg, world.grid.latOf(cell), world.grid.lonOf(cell));
    const I = mmiAt(model, Math.sqrt(d * d + top * top + 400));
    if (I < 6.5) return;
    const h = (I - 6.2) * (L.ruggedness[cell] / 60) * (0.5 + sim.fields.soil[cell]);
    cand.push(cell); w.push(h); total += h;
  });
  const n = Math.min(4, rng.poisson(total * 0.16));
  for (let k = 0; k < n; k++) {
    const i = rng.weighted(w);
    if (i < 0) break;
    w[i] = 0;
    const cell = cand[i];
    sim.spawn('landslide', { trigger: 'earthquake', volumeMm3: rng.powerLaw(0.5, 60 * dpow(4, m - 7) + 1, 0.7) }, {
      lat: world.grid.latOf(cell) + rng.range(-0.4, 0.4), lon: wrapLon(world.grid.lonOf(cell) + rng.range(-0.4, 0.4)), cause: ev,
    });
  }
  // Liquefaction under a strongly shaken lowland city.
  const hit = ev.hits.shaking;
  if (hit && m >= 6.5) {
    let best = -1, bestI = 8;
    for (const k of Object.keys(hit)) {
      const c = world.cities[+k];
      if (c.elev < 40 && hit[k] > bestI) { best = +k; bestI = hit[k]; }
    }
    if (best >= 0 && rng.chance(0.4)) {
      const c = world.cities[best];
      sim.spawn('subsidence', { trigger: 'earthquake', areaKm2: rng.range(1, 12), dropM: rng.range(0.3, 1.8) }, { lat: c.lat, lon: c.lon, cause: ev });
    }
  }
}

// ---- aftershock sequences ---------------------------------------------------------------------

const omoriF = (days) => 1 - dpow(1 + days / OMORI_C, -OMORI_Q);
const OMORI_END = omoriF(SEQ_DAYS);

/** Båth's law fixes the productivity: one aftershock of M − 1.2 is expected. */
function startSequence(sim, st, ev, m, lenKm) {
  const mMin = Math.max(4.6, m - 2.6);
  const seq = {
    id: ev.id, t0: sim.tick, m, mMin, n: dpow(10, m - 1.2 - mMin), done: 0, next: 0,
    depthKm: ev.params.depthKm, widthKm: Math.max(6, 0.22 * lenKm), ...ev.data.rupture,
  };
  if (scheduleNext(sim, seq)) st.sequences.push(seq);
}

/** Next event of a non-homogeneous Poisson process with the Omori rate, by inversion. */
function scheduleNext(sim, seq) {
  seq.done += sim.rng(QUAKE_ID + '.aftershock').exp(1);
  const f = (seq.done / seq.n) * OMORI_END;
  if (f >= OMORI_END) return false;
  const days = OMORI_C * (dpow(1 - f, -1 / OMORI_Q) - 1);
  seq.next = Math.max(sim.tick + 1, seq.t0 + Math.ceil(days * 24));
  return true;
}

function aftershock(sim, st, seq) {
  const rng = sim.rng(QUAKE_ID + '.aftershock');
  const m = drawMagnitude(rng, seq.mMin, Math.min(9.5, seq.m + 0.25), 1);
  const u = rng.next();
  const base = [seq.lat1 + (seq.lat2 - seq.lat1) * u, wrapLon(seq.lon1 + wrapLon(seq.lon2 - seq.lon1) * u)];
  const p = destination(base[0], base[1], rng.range(0, 360), Math.abs(rng.normal(0, seq.widthKm)));
  const depthKm = clamp(seq.depthKm + rng.normal(0, 6), 3, 200);
  const main = sim.events.get(seq.id);
  if (main && main.endTick < 0) {
    main.data.aftershocks++;
    if (m > main.data.largest) main.data.largest = Math.round(m * 10) / 10;
  }
  if (!matters(sim, p[0], p[1], m, depthKm)) { remember(sim, st, p[0], p[1], m, depthKm, -1); return; }
  const ev = spawnQuake(sim, st, { magnitude: m, depthKm, aftershockOf: seq.id }, { lat: p[0], lon: p[1], cause: main });
  if (main && main.endTick < 0) sim.events.log(main, 'aftershock', { magnitude: ev.params.magnitude, id: ev.id });
  // A shock as large as the mainshock takes over with a sequence of its own.
  if (m > seq.m) startSequence(sim, st, ev, m, ruptureLengthKm(m));
}

/** Worth an event entity: M ≥ 6, or damaging shaking in a listed city. */
function matters(sim, lat, lon, m, depthKm) {
  if (m >= 6) return true;
  const top = topDepthKm(m, depthKm);
  const r = radiusForMmi(mmiModel(m), 6.2);
  if (r <= top) return false;
  let hit = false;
  sim.world.forCitiesWithin(lat, lon, Math.sqrt(r * r - top * top), () => { hit = true; });
  return hit;
}

// ---- module -----------------------------------------------------------------------------------

export default {
  id: QUAKE_ID,
  version: 1,
  cadence: 1,
  eventTypes: ['earthquake'],
  buildStatic,

  init: () => ({ live: [], sequences: [], released: [], catalogue: [], shaking: false, stats: { events: 0, felt5: 0 } }),

  step(sim, st) {
    const S = sim.world.derived[QUAKE_ID];
    if (sim.config.naturalHazards && sim.config.hazardRate > 0 && S.total > 0) {
      const rng = sim.rng(QUAKE_ID);
      const n = rng.poisson((S.total / HOURS_PER_YEAR) * sim.config.hazardRate);
      for (let k = 0; k < n; k++) {
        const src = drawSource(sim, S, rng);
        if (!src || (st.released.length && !rng.chance(strainFactor(sim, st, src.lat, src.lon)))) continue;
        st.stats.felt5++;
        if (matters(sim, src.lat, src.lon, src.magnitude, src.depthKm)) {
          spawnQuake(sim, st, { magnitude: src.magnitude, depthKm: src.depthKm }, { lat: src.lat, lon: src.lon });
        } else remember(sim, st, src.lat, src.lon, src.magnitude, src.depthKm, -1);
      }
    }

    for (let i = 0; i < st.sequences.length; i++) {
      const seq = st.sequences[i];
      if (sim.tick < seq.next) continue;
      aftershock(sim, st, seq);
      if (!scheduleNext(sim, seq)) st.sequences.splice(i--, 1);
    }

    if (st.live.length) {
      forLive(sim, st.live, (ev) => {
        const age = sim.tick - ev.startTick;
        if (ev.phase === 'onset' && age >= 1) sim.events.setPhase(ev, 'peak');
        else if (ev.phase === 'peak' && age >= 3) sim.events.setPhase(ev, 'decay');
        else if (ev.phase === 'decay' && age >= (ev.params.magnitude >= 7 ? 96 : 36)) { finishEvent(sim, ev); return false; }
        return true;
      });
    }

    if (st.shaking && sim.tick % 6 === 0) {
      const F = sim.fields.shake;
      let any = false;
      for (let i = 0; i < F.length; i++) {
        if (F[i] === 0) continue;
        const v = F[i] * 0.93 - 0.02;
        if (v > 1) { F[i] = v; any = true; } else F[i] = 0;
      }
      st.shaking = any;
    }
  },

  spawn: spawnQuake,

  archiveEvent: (sim, st, ev) => ({
    rupture: ev.data.rupture, strike: ev.data.strike, lengthKm: ev.data.lengthKm,
    aftershocks: ev.data.aftershocks, largest: ev.data.largest,
  }),

  queries: {
    /** Rolling catalogue of the latest M ≥ ~5 earthquakes: [{ tick, lat, lon, magnitude, depthKm, eventId }]. */
    recent: (sim, st) => st.catalogue.map((r) => ({ tick: r[0], lat: r[1], lon: r[2], magnitude: r[3], depthKm: r[4], eventId: r[5] })),
    /** Relative long-term seismic hazard per grid cell, 0..1 (static, cached). */
    hazardMap(sim) {
      const S = sim.world.derived[QUAKE_ID];
      if (S.cache.hazard) return S.cache.hazard;
      const L = sim.world.layers, out = new Float32Array(sim.world.grid.size);
      const level = [0, 1, 0.75, 0.3, 0.7], width = [1, 160, 220, 60, 60];
      for (let i = 0; i < out.length; i++) {
        const t = L.boundaryType[i];
        out[i] = Math.min(1, 0.04 + (t > 0 && t < 5 ? level[t] * dexp(-L.boundaryDistKm[i] / width[t]) : 0));
      }
      return (S.cache.hazard = out);
    },
    /** Aftershock outlook of a mainshock: expected number of M ≥ magnitude events in the next `days`. */
    aftershockOutlook(sim, st, { event, magnitude = 5, days = 7 }) {
      const seq = st.sequences.find((q) => q.id === event);
      if (!seq) return { expected: 0, probability: 0 };
      const age = (sim.tick - seq.t0) / 24;
      const share = (omoriF(age + days) - omoriF(age)) / OMORI_END;
      const expected = Math.max(0, share) * dpow(10, seq.m - 1.2 - Math.max(magnitude, seq.mMin));
      return { expected, probability: 1 - dexp(-expected) };
    },
  },
  metrics: { 'geology.quakesM5': (sim, st) => st.stats.felt5 },
};
