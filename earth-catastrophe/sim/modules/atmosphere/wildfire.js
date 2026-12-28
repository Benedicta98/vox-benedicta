// atmosphere.wildfire — ignition, spread on the grid, smoke, burnt land.
//
// Fuel comes from the vegetation the climate normals allow; fire danger from dry soil, heat,
// wind and the absence of rain and snow. Each fire keeps the share of every grid cell it has
// burnt and the front that is burning now; the front advances with the danger and the wind
// and jumps into neighbouring cells. Fire-fighting (income, governance) and rain put it out.

import { clamp, smoothstep, wrapLon, KM_PER_DEG } from '../../core/geo.js';
import { dexp, dlog10 } from '../../core/dmath.js';
import { climatology } from './climatology.js';
import { cosDeg, finish, finishThreats, flatKm, impactSeverity, isLive, naturalRate } from './common.js';

const ID = 'atmosphere.wildfire';
const STEP = 6;                  // hours between updates of a fire
const SAMPLES = 260;             // land points tested for ignition per day

function buildStatic(world) {
  const C = climatology(world), grid = world.grid, L = world.layers, nl = C.cells.length;
  const fuel = new Float32Array(nl), cum = new Float64Array(nl);
  let s = 0;
  for (let k = 0; k < nl; k++) {
    const i = C.cells[k], p = C.pMean[i];
    // little burns in deserts (nothing there), ice (nothing there) and rain forest (too wet)
    const veg = smoothstep(0.18, 1.1, p) * smoothstep(5, 13, C.warm[i]);
    const farmed = Math.min(0.75, world.cellRuralPop[i] / 1.6e6);   // fields and towns break the fuel up
    fuel[k] = veg * (1 - farmed) * (L.landFrac[i] / 255);
    s += fuel[k] * grid.cellAreaKm2(i);
    cum[k] = s;
  }
  return { fuel, cum, total: s };
}

/** Fire danger 0..1 in a land cell today. */
function danger(sim, C, S, k) {
  const i = C.cells[k], F = sim.fields;
  if (S.fuel[k] <= 0 || F.snow[i] > 1) return 0;
  const dry = 1 - smoothstep(0.1, 0.5, F.soil[i]);
  // slopes and valleys inside a high cell are warmer than its mean altitude suggests
  const hot = smoothstep(6, 27, F.temp[i] + 0.0035 * clamp(sim.world.layers.elevation[i], 0, 2500));
  const rain = 1 - smoothstep(0.5, 7, F.precip[i]);
  const w = Math.sqrt(F.windU[i] * F.windU[i] + F.windV[i] * F.windV[i]);
  return dry * hot * rain * (0.45 + 0.55 * smoothstep(2, 15, w)) * (1 - F.burned[i]) * Math.min(1, S.fuel[k] * 1.4);
}

function start(sim, st, params, opts, i) {
  const world = sim.world, grid = world.grid, F = sim.fields;
  const size = params.startSizeKm2 ?? 20, a = grid.cellAreaKm2(i);
  const lat = opts.lat ?? grid.latOf(i), lon = opts.lon ?? grid.lonOf(i);
  const country = world.nearestCountry(lat, lon, 300);
  const r = country >= 0 ? world.resilience[country] : 0.3, gov = country >= 0 ? sim.politics(country).governance : 0.3;
  const share = Math.min(0.8, size / a);
  const ev = sim.events.create('wildfire', {
    lat, lon, cause: opts.cause, name: opts.name, phase: 'onset', severity: 0.04, radiusKm: Math.max(2, Math.sqrt(size / 3.1416)),
    params: { ...params, ignition: params.ignition || 'human', startSizeKm2: size, areaKm2: size },
    data: {
      // cell → [burnt share, share burning now]
      cells: { [i]: [share, Math.min(share, 0.6)] }, fight: 0.25 + 0.4 * r + 0.35 * gov, last: size, peak: 0, calm: 0, front: size,
    },
  });
  F.fire[i] = Math.max(F.fire[i], share);
  F.burned[i] = Math.max(F.burned[i], share * 0.7);
  return ev;
}

function burn(sim, st, C, S, ev) {
  const world = sim.world, grid = world.grid, F = sim.fields, d = ev.data, p = ev.params, rng = sim.rng(ID + '.spread');
  const keys = Object.keys(d.cells), age = (sim.tick - ev.startTick) / 24;
  let front = 0, area = 0, wLat = 0, wLon = 0, wSum = 0, hot = 0;
  const lon0 = ev.lon;
  const born = [];
  for (const key of keys) {
    const i = +key, c = d.cells[key], k = C.landIndex[i], a = grid.cellAreaKm2(i);
    const dg = k >= 0 ? danger(sim, C, S, k) : 0;
    if (dg > hot) hot = dg;
    if (c[1] > 0) {
      // perimeter growth: a front of burning area A spreads by its edge
      const burning = c[1] * a;
      const ros = 0.09 + 2.6 * dg * dg;                                    // km per hour at the head
      const crews = d.fight * (0.35 + 0.65 * Math.min(1, age / 8));        // suppression builds up
      const grow = Math.sqrt(burning) * ros * STEP * 0.85 * Math.max(0.05, 1 - 0.6 * crews) / (1 + p.areaKm2 / 4000); // big fires run into their own scars
      const left = Math.max(0, (k >= 0 ? S.fuel[k] : 0) * 0.85 - c[0]);
      const g = Math.min(left, grow / a) * (dg > 0.015 ? 1 : 0.1);
      c[0] += g;
      // what burned six hours ago is mostly out; rain and crews finish the rest
      const out = 0.1 + 0.26 * crews * (1 - 0.6 * dg) + 0.35 * smoothstep(2, 12, F.precip[i]) + (dg < 0.05 ? 0.12 : 0);
      c[1] = Math.max(0, c[1] * (1 - Math.min(0.95, out)) + g * 0.8);
      if (c[1] * a < 0.5) c[1] = 0;
      F.fire[i] = Math.min(1, Math.max(c[1], F.fire[i] * 0.5));
      if (F.burned[i] < c[0]) F.burned[i] = c[0];
      F.smoke[i] = Math.min(1, F.smoke[i] + c[1] * 1.6 + Math.min(0.25, (c[1] * a) / 900));
      front += c[1] * a;
      wLat += grid.latOf(i) * burning; wLon += wrapLon(grid.lonOf(i) - lon0) * burning; wSum += burning;
      if (c[1] * a > 1.5) hurt(sim, ev, i, c[1], c[0]);
      if (c[0] > 0.1 && dg > 0.08) {
        const u = F.windU[i], v = F.windV[i], spd = Math.sqrt(u * u + v * v) + 0.01, ri = (i / grid.w) | 0, cl = grid.rowCellWidthKm[ri] / KM_PER_DEG;
        grid.forNeighbors(i, (j) => {
          if (d.cells[j] !== undefined || born.includes(j) || C.landIndex[j] < 0) return;
          const kj = C.landIndex[j], dj = danger(sim, C, S, kj);
          if (dj < 0.05) return;
          // cosine between the wind and the direction to the neighbour
          const dx = wrapLon((j % grid.w) - (i % grid.w)) * cl, dy = ri - ((j / grid.w) | 0);
          const al = (dx * u + dy * v) / (Math.sqrt(dx * dx + dy * dy) * spd);
          const pr = 0.3 * dj * c[0] * (0.25 + 0.75 * Math.max(0, al) * Math.min(1, spd / 9)) * (1 - 0.6 * crews) / (1 + p.areaKm2 / 8000);
          if (rng.chance(pr)) born.push(j);
        }, true);
      }
    }
    area += c[0] * a;
  }
  for (const j of born) if (keys.length + born.length < 60) d.cells[j] = [2 / grid.cellAreaKm2(j), 2 / grid.cellAreaKm2(j)];
  if (wSum > 0) { ev.lat = clamp(wLat / wSum, -89, 89); ev.lon = wrapLon(lon0 + wLon / wSum); }
  p.areaKm2 = Math.max(p.areaKm2, Math.round(area * 10) / 10);
  ev.radiusKm = Math.max(2, Math.sqrt(p.areaKm2 / 3.1416));
  d.front = front;
  if (front > d.peak) d.peak = front;
  ev.severity = clamp(Math.max(0.02 + 0.055 * dlog10(1 + p.areaKm2 / 20), impactSeverity(ev)), 0.03, 0.85);
  // life cycle follows the burning front
  if (ev.phase === 'onset' && (front < 0.92 * d.peak || age > 6)) { sim.events.setPhase(ev, 'peak'); sim.events.log(ev, 'peak', { areaKm2: Math.round(p.areaKm2) }); }
  else if (ev.phase === 'peak' && front < 0.45 * d.peak) sim.events.setPhase(ev, 'decay');
  else if (ev.phase === 'decay' && front > 0.8 * d.peak) sim.events.setPhase(ev, 'peak');
  if (front <= 0.5 || age > 150) {
    for (const key of Object.keys(d.cells)) F.fire[+key] = 0;
    sim.events.log(ev, 'contained', { areaKm2: Math.round(p.areaKm2) });
    ev.threats = [];
    finish(sim, ev);
    return;
  }
  if ((sim.tick - ev.startTick) % 24 < STEP) threats(sim, ev, hot);
}

/** Houses and people in a burning cell. */
function hurt(sim, ev, i, burning, burnt) {
  const world = sim.world;
  const heat = Math.min(1, 0.25 + burning * 6);
  if (world.cellRuralPop[i] > 0) sim.impact.cell(ev, 'fire', i, heat, { exposure: Math.min(0.12, burnt * 0.02), lethality: 0.6 });
  const list = world.cellCities[i];
  // only the edge of a city meets the forest
  if (list && burnt > 0.04) for (const c of list) sim.impact.city(ev, 'fire', c, heat, { exposure: Math.min(0.05, burnt * 0.012), lethality: 0.6 });
}

function threats(sim, ev, dg) {
  const world = sim.world, i = world.grid.index(ev.lat, ev.lon), F = sim.fields;
  const u = F.windU[i], v = F.windV[i], sp = Math.sqrt(u * u + v * v) + 0.1, cl = cosDeg(ev.lat);
  const reach = ev.radiusKm + 40 + 220 * dg, out = [];
  if (dg > 0.05) world.forCitiesWithin(ev.lat, ev.lon, reach, (c) => {
    const ct = world.cities[c], dist = Math.max(0, flatKm(ev.lat, ev.lon, ct.lat, ct.lon, cl) - ev.radiusKm);
    const dx = wrapLon(ct.lon - ev.lon) * cl * KM_PER_DEG, dy = (ct.lat - ev.lat) * KM_PER_DEG, dd = Math.sqrt(dx * dx + dy * dy) + 1;
    const down = (dx * u + dy * v) / (dd * sp);                       // 1 = straight downwind
    const speed = (0.1 + 1.2 * dg * dg) * (0.35 + 0.65 * Math.max(0, down));
    const eta = Math.round(dist / Math.max(0.05, speed));
    if (eta > 14 * 24) return;
    out.push({ city: c, eta: sim.tick + eta, level: clamp(0.5 * dg * (0.4 + 0.6 * Math.max(0, down)) * dexp(-dist / 90) + 0.02, 0.02, 0.6), hazard: 'fire' });
  });
  ev.threats = finishThreats(out);
}

/** Smoke drifts with the wind and thins out; burnt land regrows within a few years. */
function daily(sim, st) {
  const F = sim.fields, smoke = F.smoke, burned = F.burned, fire = F.fire, grid = sim.world.grid, w = grid.w, h = grid.h, n = smoke.length;
  let any = false;
  for (let i = 0; i < n; i++) {
    if (burned[i] > 0) burned[i] = burned[i] > 1e-3 ? burned[i] * 0.9985 : 0;
    if (fire[i] > 0 && !st.live) fire[i] = 0;
    if (smoke[i] > 0) any = true;
  }
  if (!any) return;
  // explicit transport of each smoky cell to where its air goes in a day, in three hops
  for (let hop = 0; hop < 3; hop++) {
    const src = [];
    for (let i = 0; i < n; i++) if (smoke[i] > 0) { src.push(i, smoke[i]); smoke[i] = 0; }
    for (let q = 0; q < src.length; q += 2) {
      const i = src[q], s = src[q + 1] * 0.84;
      if (s < 0.012) continue;
      const r = (i / w) | 0, c = i % w;
      const dy = (-F.windV[i] * 8 * 3.6) / 111.2, dx = (F.windU[i] * 8 * 3.6) / Math.max(20, grid.rowCellWidthKm[r]);
      const y = clamp(r + dy, 0, h - 1.001), x = c + clamp(dx, -40, 40);
      const y0 = Math.floor(y), x0 = Math.floor(x), fy = y - y0, fx = x - x0;
      const c0 = ((x0 % w) + w) % w, c1 = (c0 + 1) % w;
      const put = (j, m) => { if (m > 0) smoke[j] = Math.min(1, smoke[j] + m); };
      // part stays around the source: the fire keeps feeding it for hours
      put(i, s * 0.25);
      put(y0 * w + c0, s * 0.75 * (1 - fy) * (1 - fx)); put(y0 * w + c1, s * 0.75 * (1 - fy) * fx);
      put((y0 + 1) * w + c0, s * 0.75 * fy * (1 - fx)); put((y0 + 1) * w + c1, s * 0.75 * fy * fx);
    }
  }
}

function occur(sim, st, C, S) {
  const rate = naturalRate(sim);
  if (rate <= 0) return;
  const rng = sim.rng(ID), world = sim.world;
  for (let q = 0; q < SAMPLES; q++) {
    const x = rng.next() * S.total, u = rng.next();
    let a = 0, b = S.cum.length - 1;
    while (a < b) { const m = (a + b) >> 1; if (S.cum[m] < x) a = m + 1; else b = m; }
    const dg = danger(sim, C, S, a);
    if (dg < 0.1) continue;
    const i = C.cells[a];
    // people start most fires; lightning does it where nobody lives
    const human = Math.min(1, world.cellRuralPop[i] / 25000);
    if (u < 0.1 * rate * dg * dg * (0.4 + 0.6 * human)) {
      if (world.grid.latOf(i) > 72) continue;
      start(sim, st, { ignition: rng.chance(0.35 + 0.6 * human) ? 'human' : 'lightning', startSizeKm2: rng.range(3, 25) }, {}, i);
    }
  }
}

export default {
  id: ID,
  version: 1,
  cadence: 1,
  eventTypes: ['wildfire'],
  buildStatic,
  init: () => ({ live: 0 }),

  step(sim, st) {
    const day = sim.tick % 24 === 0;
    const C = climatology(sim.world), S = sim.world.derived[ID];
    const fires = [];
    for (const ev of sim.events.active) if (ev.type === 'wildfire' && isLive(ev)) fires.push(ev);
    for (const ev of fires) if (sim.tick > ev.startTick && (sim.tick - ev.startTick) % STEP === 0) burn(sim, st, C, S, ev);
    if (day) { st.live = fires.length; daily(sim, st); occur(sim, st, C, S); }
  },

  spawn(sim, st, params, opts) {
    const world = sim.world, grid = world.grid, C = climatology(world), S = world.derived[ID], rng = sim.rng(ID + '.sandbox');
    let i;
    if (opts.lat === undefined || opts.lon === undefined) {
      // the driest of a few random places with something to burn
      let best = 0, bs = -1;
      for (let q = 0; q < 60; q++) {
        const x = rng.next() * S.total;
        let a = 0, b = S.cum.length - 1;
        while (a < b) { const m = (a + b) >> 1; if (S.cum[m] < x) a = m + 1; else b = m; }
        const dg = danger(sim, C, S, a);
        if (dg > bs) { bs = dg; best = a; }
      }
      i = C.cells[best];
    } else {
      i = grid.index(opts.lat, opts.lon);
      if (C.landIndex[i] < 0 || S.fuel[C.landIndex[i]] < 0.03) {
        // the neighbouring cell may be the wooded shore
        let near = -1, nd = 1e9;
        grid.forCellsWithin(opts.lat, opts.lon, 130, (j, dist) => { const k = C.landIndex[j]; if (k >= 0 && S.fuel[k] >= 0.03 && dist < nd) { nd = dist; near = j; } });
        if (near < 0) return null;
        i = near;
      }
    }
    return start(sim, st, params, opts, i);
  },

  queries: {
    /** Fire danger 0..1 at a point. */
    danger: (sim, st, { lat = 0, lon = 0 }) => {
      const C = climatology(sim.world), k = C.landIndex[sim.world.grid.index(lat, lon)];
      return k < 0 ? 0 : danger(sim, C, sim.world.derived[ID], k);
    },
  },
  metrics: {
    'wildfire.burningKm2': (sim) => { let s = 0; for (const e of sim.events.active) if (e.type === 'wildfire' && isLive(e)) s += e.data.front; return s; },
  },
  archiveEvent: (sim, st, ev) => ({ peakFrontKm2: Math.round(ev.data.peak) }),
};
