// atmosphere.flood — routes water, declares floods, drains all standing water.
//
// Every day the runoff of the climate module travels one cell down the drainage network
// (hydrology.js). Where a river carries more than its banks hold, or a cloudburst / cyclone
// drops more than the ground and brooks can take, water stands in the cell. Connected wet
// cells form a flood event whose footprint follows the crest downstream. Surge water left on
// the coast by a cyclone becomes a coastal flood with the storm as its cause. Floods started
// from the sandbox or by a dam failure follow a prescribed hydrograph instead.
//
// `fields.flood` (m) belongs to this module: others only add, here it drains.

import { clamp } from '../../core/geo.js';
import { dexp, dlog10 } from '../../core/dmath.js';
import { climatology } from './climatology.js';
import { hydrology, courseFrom, ROUTE_K, FLOOD_ID } from './hydrology.js';
import { dailyRunoff } from './climate.js';
import { CLIMATE_ID, accept, clusterCells, footprint, exposed, finish, finishThreats, impactSeverity, isLive, lifeCurve, naturalRate } from './common.js';

const EVERY = 3;                 // ticks between updates of prescribed floods
const MIN_DEPTH = 0.3;           // m that counts as flooded
const CREST_KM_DAY = 110;        // speed of a flood crest on a river (one cell per day)
const DAM_KM_H = 22;             // speed of a dam-break wave

/** Depth of water in the flood plain for a discharge relative to bank-full. */
function overbank(q, bank, size) {
  const x = q / bank;
  return x <= 1 ? 0 : (0.9 + 2.6 * size) * (Math.sqrt(x) - 1) * 2.2;
}

/** Share of a city's people who live where the water of this event reaches. */
function cityShare(sim, H, k, city, kind) {
  const w = sim.world, r = w.resilience[w.cityCountry[city]];
  const c = w.cities[city];
  if (kind === 'coastal') return c.coastal ? 0.16 * (1.3 - r) * clamp(1.4 - c.elev / 14, 0.05, 1) : 0;
  const base = k >= 0 ? H.plain[k] : 0.05;
  return base * (0.5 - 0.4 * r) * (kind === 'dam' ? 1.8 : 1);
}

/** Applies the water standing in one cell to the people living there. */
function hit(sim, ev, H, i, depth, kind) {
  const world = sim.world, k = H.idx[i];
  const country = world.layers.country[i];
  const r = country >= 0 ? world.resilience[country] : 0.4;
  if (world.cellRuralPop[i] > 0) {
    const share = (kind === 'coastal' ? 0.05 : k >= 0 ? H.plain[k] : 0.05) * (0.5 - 0.4 * r);
    sim.impact.cell(ev, 'flood', i, depth, exposed('flood', share, LETHALITY[kind]));
  }
  const list = world.cellCities[i];
  if (list) for (const c of list) {
    const share = cityShare(sim, H, k, c, kind);
    if (share > 0) sim.impact.city(ev, 'flood', c, depth, exposed('flood', share, LETHALITY[kind]));
  }
}
/** Slow river floods give time to leave; flash floods and dam breaks do not. */
const LETHALITY = { river: 0.05, flash: 0.05, coastal: 0.08, dam: 1.2 };

/** Threat list: listed cities along the river below the crest. */
function riverThreats(sim, H, ev, k0, depth, kmPerTick, startTick, maxKm) {
  const world = sim.world, out = [];
  const have = ev.hits.flood || {};
  for (const { k, distKm } of courseFrom(world, H, k0, maxKm)) {
    const list = world.cellCities[H.cells[k]];
    if (!list) continue;
    const d = depth * dexp(-distKm / (maxKm * 0.8)) * clamp(1.3 - 0.5 * (H.size[k] - H.size[k0]), 0.5, 1.2);
    if (d < 0.4) continue;
    for (const c of list) {
      if (have[c] >= d * 0.8) continue;
      out.push({ city: c, eta: Math.round(startTick + distKm / kmPerTick), level: clamp(d / 7, 0.03, 0.9), hazard: 'flood' });
    }
  }
  return finishThreats(out);
}

// ---- natural floods ---------------------------------------------------------------------

function routeWater(sim, st, H) {
  const run = dailyRunoff(sim), { order, down, area } = H, n = H.count, sto = st.store;
  for (let q = 0; q < n; q++) {
    const k = order[q], out = sto[k] * ROUTE_K, d = down[k];
    sto[k] += (run[k] * area[k]) / 86.4 - out;
    if (d >= 0) sto[d] += out;
  }
}

function naturalFloods(sim, st, H) {
  const world = sim.world, grid = world.grid, flood = sim.fields.flood, C = climatology(world);
  const run = dailyRunoff(sim), rate = naturalRate(sim);
  // hazardRate shifts the thresholds: a rarer world has higher banks
  const lift = rate > 0 ? 1 / Math.sqrt(Math.sqrt(rate)) : 1;
  const wet = [], depthOf = new Map(), kindOf = new Map();
  const { cells, qBank, size } = H, sto = st.store;
  for (let k = 0; k < cells.length; k++) {
    const q = sto[k] * ROUTE_K, i = cells[k];
    let d = q > qBank[k] * lift ? overbank(q, qBank[k] * lift, size[k]) : 0, kind = 'river';
    const thr = (38 + 7 * C.pMean[i]) * lift;
    if (run[k] > thr) {
      const f = Math.min(3.2, (run[k] - thr) / 45 + 0.25);
      if (f > d) { d = f; kind = 'flash'; }
    }
    if (d >= MIN_DEPTH) { d = Math.min(d, 9); wet.push(i); depthOf.set(i, d); kindOf.set(i, kind); }
  }
  // sea water left behind by a storm surge
  if (st.surgeWatch > 0) {
    st.surgeWatch--;
    const taken = st.owned;
    for (let i = 0; i < grid.size; i++) {
      if (flood[i] > 0.9 && !depthOf.has(i) && !taken[i] && world.layers.landFrac[i] > 20) {
        const src = sim.events.nearestActive(grid.latOf(i), grid.lonOf(i), ['tropical_cyclone', 'tsunami'], 900);
        if (!src || src.type !== 'tropical_cyclone') continue;
        wet.push(i); depthOf.set(i, flood[i] * 0.8); kindOf.set(i, 'coastal');
      }
    }
  }
  const floods = sim.events.ofType('flood').filter((e) => isLive(e) && !e.data.forced);
  if (!wet.length && !floods.length) return;

  // which running event does a cluster continue?
  const near = new Map();
  for (const ev of floods) for (const i of ev.data.cells) if (!near.has(i)) near.set(i, ev);
  const next = new Map();
  for (const ev of floods) next.set(ev, []);
  for (const group of clusterCells(grid, wet, 1)) {
    let owner = null;
    for (const i of group) { const e = near.get(i); if (e && (!owner || e.id < owner.id)) owner = e; }
    if (!owner) owner = declare(sim, st, H, group, depthOf, kindOf, rate);
    if (!owner) continue;
    if (!next.has(owner)) next.set(owner, []);
    const mine = next.get(owner);
    for (const i of group) mine.push(i);
  }
  for (const [ev, list] of next) update(sim, st, H, ev, list, depthOf);
}

function declare(sim, st, H, group, depthOf, kindOf, rate) {
  const world = sim.world, grid = world.grid;
  const counts = { river: 0, flash: 0, coastal: 0 };
  let people = 0, best = group[0], score = -1;
  for (const i of group) {
    const d = depthOf.get(i), k = H.idx[i];
    counts[kindOf.get(i)]++;
    let pop = world.cellRuralPop[i];
    const list = world.cellCities[i];
    if (list) for (const c of list) pop += sim.cities.pop[c];
    people += pop * (k >= 0 ? H.plain[k] : 0.06) * Math.min(1, d);
    const s = d * (1 + pop / 1e5);
    if (s > score) { score = s; best = i; }
  }
  const kind = counts.coastal > 0 && counts.coastal >= counts.river + counts.flash ? 'coastal' : counts.flash > counts.river ? 'flash' : 'river';
  const lat = grid.latOf(best), lon = grid.lonOf(best);
  let cause = sim.events.nearestActive(lat, lon, kind === 'coastal' ? ['tropical_cyclone'] : ['tropical_cyclone', 'thunderstorm'], 450);
  if (cause && !isLive(cause) && sim.tick - cause.phaseTick > 6 * 24) cause = null;
  // a flood nobody notices is not an event; with natural hazards off only consequences count
  if (!cause && rate <= 0) return null;
  if (people < (cause ? 12000 : 32000) && !(group.length >= 25 && people > 8000)) return null;
  if (!cause && !accept(sim, st.skip, sim.rng(FLOOD_ID + '.natural'), Math.sqrt(rate), lat, lon, 10, 500)) return null;
  let dMax = 0;
  for (const i of group) dMax = Math.max(dMax, depthOf.get(i));
  const f = footprint(grid, group);
  return sim.events.create('flood', {
    lat, lon, cause, phase: 'onset', severity: 0.06, radiusKm: f.radiusKm,
    params: { kind, depthM: dMax, radiusKm: f.radiusKm, durationDays: 0, areaKm2: 0 },
    data: { forced: false, cells: [], max: 0, dry: 0, seen: 0 },
  });
}

function update(sim, st, H, ev, list, depthOf) {
  const grid = sim.world.grid, flood = sim.fields.flood, d = ev.data, p = ev.params;
  d.cells = list;
  const age = (sim.tick - ev.startTick) / 24;
  if (!list.length) {
    d.dry++;
    if (ev.phase !== 'decay') sim.events.setPhase(ev, 'decay');
    ev.threats = [];
    if (d.dry >= 2) finish(sim, ev);
    return;
  }
  d.dry = 0;
  let volume = 0, area = 0, dMax = 0, crest = list[0], crestQ = -1;
  for (const i of list) {
    const depth = depthOf.get(i), k = H.idx[i];
    if (p.kind !== 'coastal' || flood[i] < depth) flood[i] = Math.max(flood[i], depth);
    st.owned[i] = 1;
    hit(sim, ev, H, i, depth, p.kind);
    const wetArea = grid.cellAreaKm2(i) * (k >= 0 ? H.plain[k] : 0.05);
    area += wetArea; volume += wetArea * depth;
    if (depth > dMax) dMax = depth;
    const q = k >= 0 ? H.size[k] * depth : 0;
    if (q > crestQ) { crestQ = q; crest = i; }
  }
  const f = footprint(grid, list, (i) => depthOf.get(i));
  ev.lat = f.lat; ev.lon = f.lon;
  ev.radiusKm = Math.max(30, f.radiusKm);
  p.radiusKm = Math.max(p.radiusKm, ev.radiusKm); p.durationDays = age;
  p.depthM = Math.max(p.depthM, dMax); p.areaKm2 = Math.max(p.areaKm2, area);
  if (volume > d.max) {
    d.max = volume;
    if (ev.phase === 'decay') sim.events.setPhase(ev, 'peak');
  } else if (ev.phase === 'onset') { sim.events.setPhase(ev, 'peak'); sim.events.log(ev, 'crest', { depthM: dMax, areaKm2: Math.round(area) }); }
  if (ev.phase === 'peak' && volume < 0.55 * d.max) sim.events.setPhase(ev, 'decay');
  ev.severity = clamp(Math.max(0.05 + 0.05 * dlog10(1 + area / 200) + 0.012 * dMax, impactSeverity(ev)), 0.04, 0.95);
  ev.threats = p.kind === 'river' && H.idx[crest] >= 0 && ev.phase !== 'decay'
    ? riverThreats(sim, H, ev, H.idx[crest], dMax * 0.8, CREST_KM_DAY / 24, sim.tick, 900) : [];
}

// ---- prescribed floods (sandbox, dam failure) ---------------------------------------------

function runForced(sim, st, H, ev) {
  const d = ev.data, p = ev.params, t = sim.tick, flood = sim.fields.flood;
  if (t < d.t0) { ev.phase === 'forecast' || sim.events.setPhase(ev, 'forecast'); return; }
  const dur = d.dur;
  const x = (t - d.t0) / dur;
  const a = p.kind === 'dam' ? 0.03 : p.kind === 'coastal' || p.kind === 'flash' ? 0.12 : 0.3;
  let area = 0, wet = false;
  for (let q = 0; q < d.cells.length; q++) {
    const i = d.cells[q];
    const cx = (t - d.t0 - d.delay[q]) / dur;
    const depth = p.depthM * d.w[q] * lifeCurve(cx + 1e-6, a, a + 0.25);
    if (depth < 0.02) continue;
    wet = true;
    if (flood[i] < depth) flood[i] = depth;
    st.owned[i] = 1;
    if (depth >= MIN_DEPTH) {
      hit(sim, ev, H, i, depth, p.kind);
      area += sim.world.grid.cellAreaKm2(i) * (H.idx[i] >= 0 ? H.plain[H.idx[i]] : 0.05);
    }
  }
  if (area > p.areaKm2) p.areaKm2 = area;
  ev.severity = clamp(Math.max(0.05 + 0.05 * dlog10(1 + p.areaKm2 / 200) + 0.012 * p.depthM, impactSeverity(ev)), 0.04, 0.95);
  ev.threats = ev.threats.filter((th) => th.eta >= t);
  if (x > 0 && ev.phase === 'forecast') sim.events.setPhase(ev, 'onset');
  if (x >= a && ev.phase === 'onset') { sim.events.setPhase(ev, 'peak'); sim.events.log(ev, 'crest', { depthM: p.depthM, areaKm2: Math.round(area) }); }
  if (x >= a + 0.3 && ev.phase === 'peak') sim.events.setPhase(ev, 'decay');
  if (!wet && x > 0.5) finish(sim, ev);
}

function spawnForced(sim, H, params, opts) {
  const world = sim.world, grid = world.grid, L = world.layers, rng = sim.rng(FLOOD_ID);
  let lat = opts.lat, lon = opts.lon;
  if (lat === undefined || lon === undefined) {
    const c = world.cities[rng.int(Math.min(300, world.cities.length))];
    lat = c.lat; lon = c.lon;
  }
  const kind = params.kind || 'river';
  // move a point at sea to the nearest land
  let cell = grid.index(lat, lon);
  if (H.idx[cell] < 0) {
    let best = -1, bd = Infinity;
    grid.forCellsWithin(lat, lon, 350, (i, dist) => { if (H.idx[i] >= 0 && dist < bd) { bd = dist; best = i; } });
    if (best < 0) return null;
    cell = best;
  }
  const depthM = params.depthM ?? 2.5;
  const radiusKm = params.radiusKm ?? (kind === 'flash' ? 80 : 250);
  const durationDays = params.durationDays ?? (kind === 'flash' ? 2 : kind === 'dam' ? 4 : kind === 'coastal' ? 4 : 14);
  const cells = [], w = [], delay = [], threats = [];
  const lead = opts.cause || kind === 'dam' ? 0 : kind === 'river' ? 36 : kind === 'coastal' ? 12 : 3;
  const t0 = sim.tick + lead, dur = Math.max(12, durationDays * 24);
  const k0 = H.idx[cell];
  if (kind === 'dam') {
    for (const { k, distKm } of courseFrom(world, H, k0, Math.max(120, radiusKm * 1.6))) {
      const i = H.cells[k], att = dexp(-distKm / Math.max(60, radiusKm * 0.7));
      cells.push(i); w.push(att); delay.push(Math.round(distKm / DAM_KM_H));
    }
  } else {
    let sMax = 0.05;
    grid.forCellsWithin(lat, lon, radiusKm, (i) => { const k = H.idx[i]; if (k >= 0 && H.size[k] > sMax) sMax = H.size[k]; });
    const add = (i, dist) => {
      const k = H.idx[i];
      if (k < 0) return;
      const far = 1 - 0.5 * Math.min(1, dist / radiusKm);
      let x;
      if (kind === 'coastal') { if (L.coastDistKm[i] > 60 || L.elevation[i] > 80) return; x = far; }
      else if (kind === 'flash') x = far * (0.6 + 0.4 * Math.min(1, L.ruggedness[i] / 90));
      else { const s = H.size[k] / sMax; x = far * (0.12 + 0.88 * s * s); }
      if (i === cell) x = 1;
      if (x * depthM < 0.15) return;
      cells.push(i); w.push(x);
      delay.push(kind === 'river' ? Math.round((dist / CREST_KM_DAY) * 8) : 0);
    };
    grid.forCellsWithin(lat, lon, radiusKm, add);
    if (!cells.includes(cell)) add(cell, 0);
    if (!cells.length) return null;
  }
  for (let q = 0; q < cells.length; q++) {
    const list = world.cellCities[cells[q]];
    if (list && w[q] * depthM >= 0.4) for (const c of list) threats.push({ city: c, eta: t0 + delay[q] + Math.round(dur * (kind === 'river' ? 0.1 : 0.03)), level: clamp((w[q] * depthM) / 7, 0.03, 0.95), hazard: 'flood' });
  }
  if (opts.lat === undefined) { lat = grid.latOf(cell); lon = grid.lonOf(cell); }
  const ev = sim.events.create('flood', {
    lat, lon, cause: opts.cause, name: opts.name, phase: lead > 0 ? 'forecast' : 'onset',
    radiusKm, severity: clamp(0.08 + 0.02 * depthM, 0.05, 0.4),
    params: { ...params, kind, depthM, radiusKm, durationDays, areaKm2: 0 },
    data: { forced: true, cells, w, delay, t0, dur },
  });
  ev.threats = finishThreats(threats);
  return ev;
}

export default {
  id: FLOOD_ID,
  version: 1,
  cadence: EVERY,
  eventTypes: ['flood'],
  buildStatic: hydrology,

  init(sim) {
    const H = hydrology(sim.world), n = H.cells.length;
    const store = new Float32Array(n);
    // rivers start at the normal discharge of the season
    const m = Math.floor(sim.yearFrac * 12) % 12;
    for (let k = 0; k < n; k++) store[k] = H.qMon[m * n + k] / ROUTE_K;
    return { store, owned: new Uint8Array(sim.world.grid.size), surgeWatch: 0, skip: [] };
  },

  step(sim, st) {
    const H = hydrology(sim.world);
    if (sim.tick % 24 === 0) {
      // drain what nobody holds up any more, then lay down today's water
      const flood = sim.fields.flood, owned = st.owned;
      for (let i = 0; i < flood.length; i++) {
        if (flood[i] > 0) {
          flood[i] *= 0.62;
          if (flood[i] < 0.03) flood[i] = 0;
        }
        owned[i] = 0;
      }
      if (sim.has(CLIMATE_ID)) {
        routeWater(sim, st, H);
        for (const ev of sim.events.ofType('flood')) if (ev.data.forced && isLive(ev)) for (const i of ev.data.cells) owned[i] = 1;
        naturalFloods(sim, st, H);
      }
    }
    for (const ev of sim.events.ofType('flood')) if (ev.data.forced && isLive(ev)) runForced(sim, st, H, ev);
  },

  spawn(sim, st, params, opts) {
    const H = hydrology(sim.world);
    return spawnForced(sim, H, params, opts);
  },

  signals: {
    // surge water has to be watched for a few days after a storm came ashore
    'cyclone:surge': (sim, st) => { st.surgeWatch = 3; },
  },

  queries: {
    /** Discharge and bank-full discharge (m³/s) of the river in the cell at a point, or null at sea. */
    river: (sim, st, { lat = 0, lon = 0 }) => {
      const H = hydrology(sim.world), k = H.idx[sim.world.grid.index(lat, lon)];
      if (k < 0) return null;
      return { discharge: st.store[k] * ROUTE_K, bankFull: H.qBank[k], mean: H.qMean[k], basinKm2: H.upArea[k] };
    },
  },

  archiveEvent: (sim, st, ev) => ({ kind: ev.params.kind }),
};
