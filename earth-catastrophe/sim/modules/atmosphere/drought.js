// atmosphere.drought — soil-moisture drought and the stress it puts on crops.
//
// A drought index per land cell follows, with a memory of weeks, how far the soil has fallen
// below its seasonal normal. Large connected areas with a high index become a drought event
// that lives until rain has refilled the soil. Independently of any declared event, cells
// where crops are growing accumulate `fields.cropStress` from dry soil, extreme heat and
// growing seasons that are too cold (volcanic or impact winter); the field fades within a
// season. Other modules may add to it (ash, ultraviolet light); it is drained here.

import { clamp, smoothstep } from '../../core/geo.js';
import { dlog10 } from '../../core/dmath.js';
import { climatology, monthPos } from './climatology.js';
import { addPatch, removePatches } from './climate.js';
import { accept, clusterCells, finish, finishThreats, footprint, impactSeverity, isLive, naturalRate } from './common.js';

const ID = 'atmosphere.drought';
const CADENCE = 72;              // three days: droughts are slow
const DT = CADENCE / 24;
const ENTER = 0.42, STAY = 0.27;
const FADE = 1 - DT / 75;        // stress leaves the fields with the season

function buildStatic(world) {
  const C = climatology(world), nl = C.cells.length, crop = new Float32Array(nl), watch = new Uint8Array(nl);
  for (let k = 0; k < nl; k++) {
    const i = C.cells[k];
    let wet = 0;
    for (let m = 0; m < 12; m++) wet = Math.max(wet, C.soilMon[m * nl + k]);
    // farming needs people, a warm season and some rain
    crop[k] = smoothstep(500, 30000, world.cellRuralPop[i]) * smoothstep(8, 15, C.warm[i]) * smoothstep(0.06, 0.22, wet);
    watch[k] = wet > 0.14 && C.warm[i] > 8 ? 1 : 0;      // a desert cannot have a drought
  }
  return { crop, watch };
}

function updateFields(sim, st, C, S) {
  const { soil, temp, cropStress, snow } = sim.fields, cells = C.cells, nl = cells.length;
  const { a, b, f } = monthPos(sim.yearFrac), idx = st.index, G = sim.globals;
  const chill = Math.max(0, -G.globalTempAnom), dim = 1 - G.sunlight;
  for (let i = 0; i < cropStress.length; i++) if (cropStress[i] > 0) { cropStress[i] *= FADE; if (cropStress[i] < 1e-3) cropStress[i] = 0; }
  for (let k = 0; k < nl; k++) {
    if (!S.watch[k]) continue;
    const i = cells[k], norm = C.soilMon[a * nl + k] * (1 - f) + C.soilMon[b * nl + k] * f;
    const lack = norm > 0.09 ? clamp((norm - soil[i]) / norm, 0, 1) : 0;
    idx[k] += ((norm > 0.09 ? lack : idx[k] * 0.98) - idx[k]) * (DT / 32);
    const c = S.crop[k];
    if (c <= 0) continue;
    const t = temp[i], grow = smoothstep(6, 14, t) * (snow[i] > 3 ? 0 : 1);
    let add = 0;
    if (grow > 0) {
      const dry = Math.max(0, idx[k] - 0.25) / 0.75;
      add += 0.011 * dry * grow * (soil[i] < 0.35 ? 1 : 0.5);
      if (t > 32) add += 0.0016 * (t - 32);
    }
    if (chill > 0.25 || dim > 0.02) {
      // a colder, dimmer season: hurts most where summers are only just warm enough
      const margin = clamp(1.6 - (C.warm[i] - 12) / 14, 0.35, 1.6);
      add += (0.0016 * Math.max(0, chill - 0.25) + 0.012 * dim) * margin;
    }
    if (add > 0) {
      // slows down as it approaches total loss
      cropStress[i] = Math.min(1, cropStress[i] + add * DT * c * (1 - cropStress[i]));
    }
  }
}

function evaluate(sim, st, C, S, ev, list) {
  const world = sim.world, grid = world.grid, d = ev.data, p = ev.params;
  let area = 0, deficit = 0;
  for (const i of list) { const a = grid.cellAreaKm2(i); area += a; deficit += a * st.index[C.landIndex[i]]; }
  deficit /= Math.max(1, area);
  if (!d.forced) { p.areaKm2 = Math.round(area); p.intensity = Math.max(p.intensity || 0, deficit); }
  p.soilDeficit = deficit;
  const days = (sim.tick - ev.startTick) / 24;
  // crops and herds lost so far, booked country by country
  const cs = sim.fields.cropStress;
  for (const i of list) {
    const c = world.layers.country[i], s = cs[i];
    if (c < 0 || s < 0.12) continue;
    const K = world.countries[c];
    // the cell's share of a year's farm output, spread over a 120-day season
    const share = world.cellRuralPop[i] / Math.max(1, K.pop * (1 - K.urbanPct / 100) + 1);
    sim.impact.loss(ev, c, K.gdpUsd * (K.agriGdpPct / 100) * Math.min(1, share) * (s - 0.12) * 0.25 * (DT / 120));
  }
  ev.severity = clamp(Math.max((0.05 + 0.05 * dlog10(1 + area / 2e5) + 0.3 * deficit * smoothstep(0, 120, days)), 0.8 * impactSeverity(ev)), 0.04, 0.85);
  // reservoirs run dry when a hard drought lasts
  if (d.crises < 3 && days > 75 && deficit > 0.5 && sim.tick >= d.nextCrisis) {
    let best = -1, bs = 0;
    for (const i of list) {
      const l = world.cellCities[i], x = st.index[C.landIndex[i]];
      if (l && x > 0.55) for (const c of l) {
        const s = sim.cities.pop[c] * x * (1.4 - world.resilience[world.cityCountry[c]]);
        if (s > bs) { bs = s; best = c; }
      }
    }
    if (best >= 0) {
      const ct = world.cities[best];
      const w = sim.spawn('water_crisis', { cause: 'drought', severity: clamp(0.25 + 0.5 * (deficit - 0.4), 0.2, 0.7), radiusKm: 160, durationHours: 1100 }, { lat: ct.lat, lon: ct.lon, cause: ev });
      if (w) { d.crises++; sim.events.log(ev, 'water_shortage', { city: best }); }
    }
    d.nextCrisis = sim.tick + 45 * 24;
  }
  return { area, deficit };
}

function setThreats(sim, st, C, ev, list) {
  const out = [];
  for (const i of list) {
    const l = sim.world.cellCities[i], x = st.index[C.landIndex[i]];
    if (l) for (const c of l) if (sim.cities.pop[c] > 3e5) out.push({ city: c, eta: sim.tick + 30 * 24, level: clamp(x * 0.35, 0.03, 0.4), hazard: 'drought' });
  }
  ev.threats = finishThreats(out);
}

function natural(sim, st, C, S) {
  const grid = sim.world.grid, rate = naturalRate(sim), lift = rate > 0 ? clamp(1 - 0.22 * dlog10(rate), 0.6, 1.6) : 1;
  const live = [], taken = new Set();
  for (const ev of sim.events.ofType('drought')) if (isLive(ev)) { if (ev.data.forced) for (const i of ev.data.cells) taken.add(i); else live.push(ev); }
  if (rate <= 0 && !live.length) return;
  const near = new Map();
  for (const ev of live) for (const i of ev.data.cells) near.set(i, ev);
  const now = [];
  for (let k = 0; k < C.cells.length; k++) {
    const i = C.cells[k];
    if (st.index[k] > (near.has(i) ? STAY : ENTER) * lift && !taken.has(i)) now.push(i);
  }
  const next = new Map(live.map((e) => [e, []]));
  for (const group of now.length ? clusterCells(grid, now, 1) : []) {
    let owner = null;
    for (const i of group) { const e = near.get(i); if (e && (!owner || e.id < owner.id)) owner = e; }
    if (!owner) {
      if (rate <= 0) continue;
      const f = footprint(grid, group, (i) => st.index[C.landIndex[i]]);
      let people = 0;
      for (const i of group) people += sim.world.cellRuralPop[i];
      if (f.areaKm2 < 2.6e5 || people < 1.2e6 || !accept(sim, st.skip, sim.rng(ID), rate, f.lat, f.lon, 120)) continue;
      owner = sim.events.create('drought', {
        lat: f.lat, lon: f.lon, phase: 'onset', radiusKm: f.radiusKm, severity: 0.08,
        params: { intensity: 0, durationDays: 0, radiusKm: f.radiusKm, areaKm2: f.areaKm2, soilDeficit: 0 },
        data: { forced: false, cells: group, max: 0, crises: 0, nextCrisis: 0 },
      });
      next.set(owner, []);
    }
    const mine = next.get(owner);
    for (const i of group) mine.push(i);
  }
  for (const [ev, list] of next) {
    const d = ev.data;
    let area = 0;
    for (const i of list) area += grid.cellAreaKm2(i);
    if (area < 6e4) { ev.threats = []; if (ev.phase !== 'decay') sim.events.setPhase(ev, 'decay'); else finish(sim, ev); continue; }
    d.cells = list;
    const f = footprint(grid, list, (i) => st.index[C.landIndex[i]]);
    ev.lat = f.lat; ev.lon = f.lon; ev.radiusKm = ev.params.radiusKm = Math.min(3500, f.radiusKm);
    ev.params.durationDays = Math.round((sim.tick - ev.startTick) / 24);
    const r = evaluate(sim, st, C, S, ev, list), force = r.area * r.deficit;
    if (force > d.max) { d.max = force; if (ev.phase === 'decay') sim.events.setPhase(ev, 'peak'); }
    if (ev.phase === 'onset' && (r.deficit > 0.55 || ev.params.durationDays > 45)) { sim.events.setPhase(ev, 'peak'); sim.events.log(ev, 'peak', { areaKm2: Math.round(r.area) }); }
    else if (ev.phase === 'peak' && force < 0.45 * d.max) sim.events.setPhase(ev, 'decay');
    if (ev.phase === 'decay') ev.threats = []; else setThreats(sim, st, C, ev, list);
  }
}

function stepForced(sim, st, C, S, ev) {
  const d = ev.data, p = ev.params, t = sim.tick, x = (t - d.t0) / (d.t1 - d.t0);
  const r = evaluate(sim, st, C, S, ev, d.cells);
  if (ev.phase === 'onset' && (x > 0.3 || r.deficit > 0.5)) { sim.events.setPhase(ev, 'peak'); sim.events.log(ev, 'peak', { areaKm2: p.areaKm2 }); }
  if (x >= 1 && ev.phase !== 'decay') { sim.events.setPhase(ev, 'decay'); removePatches(sim, ev.id); ev.threats = []; }
  // the rains are back: over once the soil has recovered
  if (ev.phase === 'decay') { if (r.deficit < 0.22 || t > d.t1 + 150 * 24) finish(sim, ev); } else setThreats(sim, st, C, ev, d.cells);
}

export default {
  id: ID,
  version: 1,
  cadence: CADENCE,
  eventTypes: ['drought'],
  buildStatic,

  init(sim) {
    return { index: new Float32Array(climatology(sim.world).cells.length), skip: [] };
  },

  step(sim, st) {
    const C = climatology(sim.world), S = sim.world.derived[ID];
    updateFields(sim, st, C, S);
    for (const ev of sim.events.ofType('drought')) if (ev.data.forced && isLive(ev)) stepForced(sim, st, C, S, ev);
    natural(sim, st, C, S);
  },

  spawn(sim, st, params, opts) {
    const world = sim.world, C = climatology(world), S = world.derived[ID], rng = sim.rng(ID + '.sandbox');
    let { lat, lon } = opts;
    if (lat === undefined || lon === undefined) {
      let k = 0;
      for (let q = 0; q < 400; q++) { k = rng.int(C.cells.length); if (S.crop[k] > 0.5) break; }
      lat = world.grid.latOf(C.cells[k]); lon = world.grid.lonOf(C.cells[k]);
    }
    const intensity = params.intensity ?? 0.7, durationDays = params.durationDays ?? 240, radiusKm = params.radiusKm ?? 1200;
    const cells = [];
    let area = 0;
    world.grid.forCellsWithin(lat, lon, radiusKm, (i) => { const k = C.landIndex[i]; if (k >= 0 && S.watch[k]) { cells.push(i); area += world.grid.cellAreaKm2(i); } });
    if (!cells.length) return null;                       // open sea or desert
    const t0 = sim.tick, t1 = t0 + Math.round(durationDays * 24);
    const ev = sim.events.create('drought', {
      lat, lon, cause: opts.cause, name: opts.name, phase: 'onset', radiusKm, severity: 0.08 + 0.1 * intensity,
      params: { ...params, intensity, durationDays, radiusKm, areaKm2: Math.round(area), soilDeficit: 0 },
      data: { forced: true, cells, t0, t1, crises: 0, nextCrisis: 0 },
    });
    addPatch(sim, { ev: ev.id, kind: 'dry', lat, lon, r: radiusKm, amp: intensity, t0: t0 - 72, t1, rise: 24, fall: 24 });
    addPatch(sim, { ev: ev.id, kind: 'warm', lat, lon, r: radiusKm, amp: 2.5 * intensity, t0, t1, rise: 240, fall: 240 });
    setThreats(sim, st, C, ev, cells);
    return ev;
  },

  queries: {
    /** Drought index 0..1 at a point (0 = soil at its seasonal normal). */
    index: (sim, st, { lat = 0, lon = 0 }) => { const k = climatology(sim.world).landIndex[sim.world.grid.index(lat, lon)]; return k < 0 ? 0 : st.index[k]; },
  },
  archiveEvent: (sim, st, ev) => ({ soilDeficit: ev.params.soilDeficit }),
};
