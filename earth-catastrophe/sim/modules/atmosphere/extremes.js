// atmosphere.extremes — heatwaves, cold waves and blizzards.
//
// The climate fields decide: land cells that stay beyond the local heat (cold) threshold for
// several days and hang together over a large area become an event that follows the pattern
// until it breaks down. Blizzards are heavy snowfall with strong wind. Events started from
// the sandbox impose a regional weather anomaly on the climate module and are then judged by
// exactly the same yardstick — a "heatwave" in a cool season is only unusual, not deadly.

import { clamp } from '../../core/geo.js';
import { dcos, dlog10, TWO_PI } from '../../core/dmath.js';
import { climatology } from './climatology.js';
import { addPatch, removePatches } from './climate.js';
import { accept, clusterCells, exposed, finish, finishThreats, footprint, impactSeverity, isDaily, isLive, naturalRate } from './common.js';

const ID = 'atmosphere.extremes';
const URBAN_HEAT = 1.2;          // °C a big city is warmer than its surroundings on hot days

const KINDS = {
  heatwave: { hazard: 'heat', sign: 1, margin: 0.6, minKm2: 1.3e5, minPeople: 2.5e6 },
  cold_wave: { hazard: 'cold', sign: -1, margin: 1.5, minKm2: 3e5, minPeople: 2.5e6 },
};

/** Degrees beyond the local threshold (positive = dangerous) in a grid cell. */
function excess(sim, C, type, i) {
  return type === 'heatwave' ? sim.fields.temp[i] - C.heatThr[i] : C.coldThr[i] - sim.fields.temp[i];
}

const peopleIn = (sim, i) => {
  let p = sim.world.cellRuralPop[i];
  const l = sim.world.cellCities[i];
  if (l) for (const c of l) p += sim.cities.pop[c];
  return p;
};

function severityOf(ev, area, over) {
  return clamp(Math.max(0.04 + 0.035 * dlog10(1 + area / 1e5) + 0.022 * over, impactSeverity(ev)), 0.03, 0.9);
}

/** One day of heat or cold over the cells of an event. */
function dayOf(sim, C, ev, cells) {
  const world = sim.world, grid = world.grid, F = sim.fields, type = ev.type, K = KINDS[type], p = ev.params, d = ev.data;
  let area = 0, sum = 0, anomSum = 0, extreme = K.sign > 0 ? -99 : 99, over = 0;
  for (const i of cells) {
    const a = grid.cellAreaKm2(i), x = excess(sim, C, type, i);
    area += a; anomSum += a * F.tempAnom[i];
    if (K.sign > 0 ? F.temp[i] > extreme : F.temp[i] < extreme) extreme = F.temp[i];
    if (x > 0) {
      sum += x * a;
      if (x > over) over = x;
      if (world.cellRuralPop[i] > 0) sim.impact.cell(ev, K.hazard, i, x, { days: 1, exposure: 1 });
    }
    const list = world.cellCities[i];
    if (list) for (const c of list) {
      const y = K.sign > 0 ? x + URBAN_HEAT * clamp(sim.cities.pop[c] / 2e6, 0.2, 1) : x;
      if (y > 0) sim.impact.city(ev, K.hazard, c, y, { days: 1 });
    }
  }
  const anom = anomSum / Math.max(1, area);
  // the mean anomaly understates the core of the pattern
  const peak = anom + K.sign * 1.0;
  if (!d.forced) { if (K.sign * (peak - (d.peakAnom ?? 0)) > 0) d.peakAnom = peak; p.peakAnomC = d.peakAnom ?? peak; }
  const key = K.sign > 0 ? 'peakTempC' : 'minTempC';
  if (p[key] === undefined || K.sign * (extreme - p[key]) > 0) p[key] = extreme;
  ev.severity = severityOf(ev, area, over);
  return { area, mean: sum / Math.max(1, area), over };
}

function cityThreats(sim, C, ev, cells, eta, boost) {
  const out = [], K = KINDS[ev.type], have = ev.hits[K.hazard] || {};
  for (const i of cells) {
    const list = sim.world.cellCities[i];
    if (!list) continue;
    const x = excess(sim, C, ev.type, i) + boost;
    if (x <= 0) continue;
    for (const c of list) if (have[c] === undefined) out.push({ city: c, eta, level: clamp(x / 14, 0.03, 0.8), hazard: K.hazard });
  }
  return finishThreats(out);
}

// ---- natural heatwaves and cold waves ---------------------------------------------------------

function natural(sim, st, C, type) {
  const K = KINDS[type], grid = sim.world.grid, cells = C.cells, run = type === 'heatwave' ? st.hot : st.cold;
  const rate = naturalRate(sim), margin = K.margin * (rate > 0 ? clamp(1 - 1.1 * dlog10(rate), 0.2, 1.8) : 1);
  const forced = [], live = [];
  for (const ev of sim.events.ofType(type)) if (isLive(ev)) (ev.data.forced ? forced : live).push(ev);
  const taken = new Set();
  for (const ev of forced) for (const i of ev.data.cells) taken.add(i);
  const now = [];
  for (let k = 0; k < cells.length; k++) {
    const i = cells[k];
    if (excess(sim, C, type, i) > margin) { if (run[k] < 250) run[k]++; } else run[k] = 0;
    if (run[k] >= 2 && !taken.has(i)) now.push(i);
  }
  if (!live.length && (rate <= 0 || !now.length)) return;
  const near = new Map();
  for (const ev of live) for (const i of ev.data.cells) if (!near.has(i)) near.set(i, ev);
  const next = new Map(live.map((e) => [e, []]));
  for (const group of clusterCells(grid, now, 2)) {
    let owner = null;
    for (const i of group) { const e = near.get(i); if (e && (!owner || e.id < owner.id)) owner = e; }
    if (!owner) {
      if (rate <= 0) continue;
      let people = 0;
      const f = footprint(grid, group);
      if (f.areaKm2 < K.minKm2 / Math.max(1, rate)) continue;
      for (const i of group) people += peopleIn(sim, i);
      if (people < K.minPeople / Math.max(1, rate) || !accept(sim, st.skip, sim.rng(ID), rate, f.lat, f.lon, 6)) continue;
      // forecast: the pattern is in place; the declared heat (cold) begins tomorrow
      owner = sim.events.create(type, {
        lat: f.lat, lon: f.lon, phase: 'forecast', radiusKm: f.radiusKm, severity: 0.05,
        params: { peakAnomC: 0, durationDays: 0, radiusKm: f.radiusKm }, data: { forced: false, cells: group, gone: 0, max: 0 },
      });
      dayParams(sim, C, owner, group);
      owner.threats = cityThreats(sim, C, owner, group, sim.tick + 24, 1);
      continue;
    }
    const mine = next.get(owner);
    for (const i of group) mine.push(i);
  }
  for (const [ev, list] of next) {
    const d = ev.data;
    if (!list.length) {
      d.gone++;
      ev.threats = [];
      if (ev.phase === 'forecast') { sim.events.end(ev); continue; }
      if (ev.phase !== 'decay') sim.events.setPhase(ev, 'decay');
      if (d.gone >= 2) finish(sim, ev);
      continue;
    }
    d.gone = 0; d.cells = list;
    const f = footprint(grid, list);
    ev.lat = f.lat; ev.lon = f.lon; ev.radiusKm = Math.min(3000, f.radiusKm);
    ev.params.radiusKm = Math.max(ev.params.radiusKm, ev.radiusKm);   // the parameter keeps the greatest extent
    if (ev.phase === 'forecast') sim.events.setPhase(ev, 'onset');
    const r = dayOf(sim, C, ev, list);
    ev.params.durationDays = Math.round((sim.tick - ev.startTick) / 24);
    const force = r.area * (1 + r.mean);
    if (force > d.max) { d.max = force; if (ev.phase === 'decay') sim.events.setPhase(ev, 'peak'); }
    else if (ev.phase === 'onset') { sim.events.setPhase(ev, 'peak'); sim.events.log(ev, 'peak', { tempC: Math.round(ev.params.peakTempC ?? ev.params.minTempC), areaKm2: Math.round(r.area) }); }
    if (ev.phase === 'peak' && force < 0.5 * d.max) sim.events.setPhase(ev, 'decay');
    ev.threats = ev.phase === 'decay' ? [] : cityThreats(sim, C, ev, list, sim.tick + 24, 0.5);
  }
}

/** Derived parameters of a fresh forecast without applying any consequences. */
function dayParams(sim, C, ev, cells) {
  let s = 0, n = 0, x = KINDS[ev.type].sign > 0 ? -99 : 99;
  for (const i of cells) { s += sim.fields.tempAnom[i]; n++; const t = sim.fields.temp[i]; x = KINDS[ev.type].sign > 0 ? Math.max(x, t) : Math.min(x, t); }
  ev.params.peakAnomC = ev.data.peakAnom = s / n + KINDS[ev.type].sign;
  ev.params[KINDS[ev.type].sign > 0 ? 'peakTempC' : 'minTempC'] = x;
}

// ---- blizzards ----------------------------------------------------------------------------------

function windOf(sim, i) {
  const u = sim.fields.windU[i], v = sim.fields.windV[i];
  return Math.sqrt(u * u + v * v);
}

function snowDay(sim, ev, cells, fallOf, windMs) {
  const world = sim.world, d = ev.data;
  for (const i of cells) {
    const k = (d.fallen[i] = (d.fallen[i] || 0) + fallOf(i));
    const eff = k * (0.55 + windMs / 45);
    if (eff < 15) continue;
    // people shelter from snow: few are really exposed
    if (world.cellRuralPop[i] > 0) sim.impact.cell(ev, 'snow', i, eff, exposed('snow', 0.8, 0.5));
    const list = world.cellCities[i];
    if (list) for (const c of list) sim.impact.city(ev, 'snow', c, eff, exposed('snow', 0.8, 0.5));
  }
}

function naturalBlizzards(sim, st, C) {
  const grid = sim.world.grid, F = sim.fields, rate = naturalRate(sim);
  const live = sim.events.ofType('blizzard').filter((e) => isLive(e) && !e.data.forced);
  if (rate <= 0 && !live.length) return;
  const lift = rate > 0 ? clamp(1 - 0.3 * dlog10(rate), 0.5, 1.8) : 1, now = [];
  for (const i of C.cells) {
    if (F.temp[i] < -1 && F.precip[i] > 11 * lift && windOf(sim, i) > 9 && grid.latOf(i) > -60) now.push(i);
  }
  const used = new Set();
  for (const group of now.length ? clusterCells(grid, now, 1) : []) {
    const f = footprint(grid, group);
    let people = 0, wind = 0, snow = 0;
    for (const i of group) { people += peopleIn(sim, i); wind = Math.max(wind, windOf(sim, i)); snow = Math.max(snow, F.precip[i]); }
    const gale = clamp(wind * 1.5, 10, 45);
    let ev = null;
    for (const e of live) if (!used.has(e) && Math.abs(e.lat - f.lat) < 12 && Math.abs(((e.lon - f.lon + 540) % 360) - 180) < 20) { ev = e; break; }
    if (!ev) {
      if (rate <= 0 || f.areaKm2 < 1e5 || people < 8e5 || !accept(sim, st.skip, sim.rng(ID), rate, f.lat, f.lon, 4)) continue;
      ev = sim.events.create('blizzard', {
        lat: f.lat, lon: f.lon, phase: 'onset', radiusKm: f.radiusKm, severity: 0.08,
        params: { snowCm: snow, windMs: gale, durationDays: 1, radiusKm: f.radiusKm }, data: { forced: false, cells: group, fallen: {}, max: 0 },
      });
      // the storm travels east: tell the places ahead of it
      const ahead = [];
      sim.world.forCitiesWithin(f.lat, ((f.lon + 9 + 540) % 360) - 180, f.radiusKm + 350, (c) => {
        const i = sim.world.cityCell[c];
        if (F.temp[i] < 1 && !group.includes(i)) ahead.push({ city: c, eta: sim.tick + 24, level: clamp(0.08 + snow / 250, 0.05, 0.5), hazard: 'snow' });
      });
      ev.threats = finishThreats(ahead);
    } else {
      ev.lat = f.lat; ev.lon = f.lon; ev.radiusKm = f.radiusKm; ev.params.radiusKm = Math.max(ev.params.radiusKm, f.radiusKm); ev.data.cells = group;
      ev.params.durationDays = Math.round((sim.tick - ev.startTick) / 24) + 1;
      ev.params.windMs = Math.max(ev.params.windMs, gale); ev.threats = [];
      sim.events.setPhase(ev, 'peak');
    }
    used.add(ev);
    snowDay(sim, ev, group, (i) => F.precip[i], gale);
    let mx = 0;
    for (const i of group) mx = Math.max(mx, ev.data.fallen[i]);
    ev.params.snowCm = Math.max(ev.params.snowCm, mx);
    ev.severity = clamp(Math.max(0.06 + mx / 700 + gale / 400, impactSeverity(ev)), 0.04, 0.8);
  }
  for (const ev of live) if (!used.has(ev)) { if (ev.phase === 'decay') finish(sim, ev); else { sim.events.setPhase(ev, 'decay'); ev.threats = []; } }
}

// ---- sandbox events --------------------------------------------------------------------------------

function discCells(world, C, lat, lon, r) {
  const out = [];
  world.grid.forCellsWithin(lat, lon, r, (i) => { if (C.land[i]) out.push(i); });
  return out;
}

function stepForced(sim, C, ev) {
  const d = ev.data, p = ev.params, t = sim.tick;
  if (t < d.t0) return;
  if (ev.phase === 'forecast') sim.events.setPhase(ev, 'onset');
  const x = (t - d.t0) / (d.t1 - d.t0);
  if (ev.type === 'blizzard') {
    if (x <= 1) snowDay(sim, ev, d.cells, (i) => (p.snowCm / p.durationDays) * Math.min(1, sim.fields.precip[i] / (1.1 * p.snowCm / p.durationDays + 0.01)), p.windMs);
    ev.severity = clamp(Math.max(0.06 + p.snowCm / 700 + p.windMs / 400, impactSeverity(ev)), 0.04, 0.8);
  } else {
    const r = dayOf(sim, C, ev, d.cells);
    if (!d.logged && x >= 0.4) { d.logged = 1; sim.events.log(ev, 'peak', { tempC: Math.round(p.peakTempC ?? p.minTempC), areaKm2: Math.round(r.area) }); }
  }
  ev.threats = ev.threats.filter((th) => th.eta > t);
  if (x >= 0.3 && ev.phase === 'onset') sim.events.setPhase(ev, 'peak');
  if (x >= 0.75 && ev.phase === 'peak') sim.events.setPhase(ev, 'decay');
  if (x >= 1) { removePatches(sim, ev.id); finish(sim, ev); }
}

function spawnForced(sim, C, type, params, opts) {
  const world = sim.world, grid = world.grid, rng = sim.rng(ID + '.sandbox');
  let { lat, lon } = opts;
  if (lat === undefined || lon === undefined) {
    // a populous place where it is the right season
    let best = 0, bs = -Infinity;
    for (let q = 0; q < 40; q++) {
      const c = rng.int(Math.min(400, world.cities.length)), i = world.cityCell[c];
      const s = type === 'heatwave' ? sim.fields.temp[i] - C.heatThr[i] : C.coldThr[i] - sim.fields.temp[i];
      if (s > bs) { bs = s; best = c; }
    }
    lat = world.cities[best].lat; lon = world.cities[best].lon;
  }
  const radiusKm = params.radiusKm ?? (type === 'blizzard' ? 500 : 900);
  const cells = discCells(world, C, lat, lon, radiusKm);
  if (!cells.length) return null;
  const i0 = grid.index(lat, lon);
  if (type === 'blizzard' && sim.fields.temp[i0] > 20) return null;   // no snowstorm in tropical heat
  const durationDays = params.durationDays ?? (type === 'heatwave' ? 12 : type === 'cold_wave' ? 10 : 3);
  const lead = opts.cause ? 0 : type === 'blizzard' ? 24 : 36;
  // events act on daily weather: begin at the next midnight after the lead time
  const t0 = Math.ceil((sim.tick + lead) / 24) * 24, t1 = t0 + Math.max(1, Math.round(durationDays)) * 24;
  const p = { ...params, durationDays, radiusKm };
  if (type === 'blizzard') { p.snowCm = params.snowCm ?? 60; p.windMs = params.windMs ?? 22; }
  else p.peakAnomC = params.peakAnomC ?? (type === 'heatwave' ? 9 : -12);
  const ev = sim.events.create(type, {
    lat, lon, cause: opts.cause, name: opts.name, phase: lead ? 'forecast' : 'onset', radiusKm, severity: 0.08, params: p,
    data: { forced: true, cells, t0, t1, fallen: {}, logged: 0 },
  });
  const base = { ev: ev.id, lat, lon, r: radiusKm, t0, t1 };
  if (type === 'blizzard') {
    addPatch(sim, { ...base, kind: 'rain', amp: (1.25 * p.snowCm) / durationDays, rise: 12, fall: 12 });
    addPatch(sim, { ...base, kind: 'chill', amp: -4, rise: 12, fall: 12 });
    addPatch(sim, { ...base, kind: 'wind', amp: p.windMs * 0.8, rise: 12, fall: 12 });
  } else {
    const ramp = clamp(durationDays * 24 * 0.25, 12, 96);
    addPatch(sim, { ...base, kind: 'temp', amp: p.peakAnomC, rise: ramp, fall: ramp });
    if (type === 'heatwave') addPatch(sim, { ...base, kind: 'dry', amp: 0.85, rise: ramp, fall: ramp });
  }
  // warn with what the anomaly will mean on top of the seasonal normal
  const threats = [], K = KINDS[type];
  const cw = dcos(TWO_PI * sim.yearFrac), sw = dcos(TWO_PI * (sim.yearFrac - 0.25));
  for (const i of cells) {
    const list = world.cellCities[i];
    if (!list) continue;
    let level;
    if (K) {
      const t = C.tMean[i] + C.tCos[i] * cw + C.tSin[i] * sw + p.peakAnomC;
      const x = K.sign > 0 ? t - C.heatThr[i] : C.coldThr[i] - t;
      if (x <= 0) continue;
      level = clamp(x / 14, 0.03, 0.9);
    } else level = clamp(0.06 + p.snowCm / 300 + p.windMs / 200, 0.05, 0.8);
    for (const c of list) threats.push({ city: c, eta: t0 + 12, level, hazard: K ? K.hazard : 'snow' });
  }
  ev.threats = finishThreats(threats);
  return ev;
}

export default {
  id: ID,
  version: 1,
  cadence: 24,
  eventTypes: ['heatwave', 'cold_wave', 'blizzard'],

  init(sim) {
    const n = climatology(sim.world).cells.length;
    return { hot: new Uint8Array(n), cold: new Uint8Array(n), skip: [] };
  },

  step(sim, st) {
    if (!isDaily(sim)) return;
    const C = climatology(sim.world);
    for (const type of ['heatwave', 'cold_wave', 'blizzard']) {
      for (const ev of sim.events.ofType(type)) if (ev.data.forced && isLive(ev)) stepForced(sim, C, ev);
    }
    natural(sim, st, C, 'heatwave');
    natural(sim, st, C, 'cold_wave');
    naturalBlizzards(sim, st, C);
  },

  spawn: (sim, st, params, opts, type) => spawnForced(sim, climatology(sim.world), type, params, opts),

  queries: {
    /** Local danger thresholds of the daily mean temperature at a point: { heatC, coldC }. */
    thresholds: (sim, st, { lat = 0, lon = 0 }) => {
      const C = climatology(sim.world), i = sim.world.grid.index(lat, lon);
      return { heatC: C.heatThr[i], coldC: C.coldThr[i] };
    },
  },
};
