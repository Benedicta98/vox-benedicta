// Landslides and ground subsidence.
//
// Natural landslides follow the weather: every day the wetness (rain, soil moisture, melting
// snow) of all steep cells is compared with the usual level, which sets both how many slopes
// fail and where. Earthquakes and eruptions start further slides through `sim.spawn`.

import { wrapLon } from '../../core/geo.js';
import { clamp, dlog10, dpow, gauss } from '../../core/dmath.js';
import { cityRadiusKm, finishEvent, forLive, hasPoint, impactSeverity, isSea, nearestCell, pickCumulative } from './common.js';

export const LANDSLIDE_ID = 'geology.landslide';

const SLIDES_PER_YEAR = 26;      // notable natural slides at normal wetness
const SUBSIDENCE_PER_YEAR = 3;

/** Ground covered by a slide of V million m³, km². */
const slideAreaKm2 = (v) => 0.25 * dpow(v, 0.67);

function buildStatic(world) {
  const L = world.layers, grid = world.grid;
  const cells = [], weight = [];
  for (let i = 0; i < grid.size; i++) {
    if (L.landFrac[i] < 90 || L.ruggedness[i] < 24 || isSea(world, i)) continue;
    // people make slopes unstable (roads, deforestation) and slides get reported where they live
    const people = clamp(world.cellRuralPop[i] / 4e5, 0, 2);
    cells.push(i);
    weight.push((L.ruggedness[i] / 100) * (0.15 + people) * (grid.cellAreaKm2(i) / 12000));
  }
  // Subsidence: big, low-lying or poorer cities pump more groundwater than returns.
  const cityCum = [];
  let s = 0;
  for (const c of world.cities) {
    const low = c.elev < 30 ? 2 : c.elev < 150 ? 1 : 0.5;
    s += Math.sqrt(c.pop / 1e6) * low * (1.4 - world.resilience[c.country]);
    cityCum.push(s);
  }
  return { cells, weight, cityCum, score: new Float64Array(cells.length) };
}

// ---- natural occurrence -------------------------------------------------------------------------

function daily(sim, st) {
  const world = sim.world, S = world.derived[LANDSLIDE_ID], F = sim.fields;
  if (!sim.config.naturalHazards || !(sim.config.hazardRate > 0)) return;
  const rng = sim.rng(LANDSLIDE_ID);
  const grid = world.grid, itcz = 9 * gauss(sim.dayOfYear - 200, 55) - 5; // tropical rain belt
  const score = S.score;
  let total = 0;
  for (let k = 0; k < S.cells.length; k++) {
    const i = S.cells[k];
    const rain = F.precip[i], T = F.temp[i];
    const melt = F.snow[i] > 5 && T > 0 && T < 12 ? 3 : 0;
    const usual = gauss(grid.latOf(i) - itcz, 14);
    const soil = F.soil[i];
    total += S.weight[k] * (0.15 + usual + 0.0012 * rain * rain * (0.4 + soil) + soil * soil + melt);
    score[k] = total;
  }
  if (total > 0) {
    st.usual = st.usual > 0 ? st.usual + (total - st.usual) / 120 : total;
    const wetness = clamp(total / st.usual, 0.3, 4);
    let n = rng.poisson((SLIDES_PER_YEAR / 365.25) * sim.config.hazardRate * wetness);
    while (n-- > 0) {
      const i = S.cells[pickCumulative(score, rng.next() * total)];
      const lat = grid.latOf(i) + rng.range(-0.5, 0.5) * grid.cellDeg, lon = wrapLon(grid.lonOf(i) + rng.range(-0.5, 0.5) * grid.cellDeg);
      const thaw = F.snow[i] > 5 && F.temp[i] > 0;
      const storm = sim.events.nearestActive(lat, lon, ['tropical_cyclone', 'flood', 'thunderstorm'], 200);
      spawnSlide(sim, st, { trigger: thaw ? 'thaw' : 'rain' }, { lat, lon, cause: storm });
    }
  }
  let n = rng.poisson((SUBSIDENCE_PER_YEAR / 365.25) * sim.config.hazardRate);
  while (n-- > 0 && S.cityCum.length) {
    const c = world.cities[pickCumulative(S.cityCum, rng.next() * S.cityCum[S.cityCum.length - 1])];
    spawnSubsidence(sim, st, {}, { lat: c.lat, lon: c.lon });
  }
}

// ---- landslide ----------------------------------------------------------------------------------

function spawnSlide(sim, st, params, opts) {
  const world = sim.world, S = world.derived[LANDSLIDE_ID], rng = sim.rng(LANDSLIDE_ID + '.source');
  let { lat, lon } = opts;
  if (!hasPoint(opts)) {
    if (!S.cells.length) return null;
    const i = S.cells[rng.weighted(S.weight)];
    lat = world.grid.latOf(i); lon = world.grid.lonOf(i);
  }
  const cell = world.grid.index(lat, lon);
  if (isSea(world, cell) && nearestCell(world, lat, lon, 120, (c) => !isSea(world, c)) < 0) return null; // open sea
  const volumeMm3 = Math.round(clamp(params.volumeMm3 !== undefined ? params.volumeMm3 : rng.powerLaw(0.05, 400, 0.75), 0.01, 5000) * 100) / 100;
  const trigger = params.trigger || 'rain';
  const area = slideAreaKm2(volumeMm3);
  const ev = sim.events.create('landslide', {
    lat, lon, params: { volumeMm3, trigger }, cause: opts.cause, name: opts.name, phase: 'onset',
    severity: clamp(0.04 + 0.05 * dlog10(1 + volumeMm3), 0.03, 0.3), radiusKm: Math.max(1, Math.round(10 * Math.sqrt(area)) / 10),
    data: { areaKm2: Math.round(area * 100) / 100 },
  });
  st.live.push(ev.id);
  st.slides++;

  // Villages gather in the valleys the debris runs through, hence the concentration factor.
  const land = world.grid.cellAreaKm2(cell) * Math.max(0.1, world.layers.landFrac[cell] / 255);
  const dense = rng.powerLaw(1.5, 40, 0.9);
  sim.impact.cell(ev, 'landslide', cell, 1, { exposure: clamp((area * dense) / land, 0, 0.5) });
  world.forCitiesWithin(lat, lon, 22, (city, d) => {
    const R = cityRadiusKm(world.cities[city].pop), run = 1.5 * Math.sqrt(area);
    if (!rng.chance(clamp((R + run) / (d + R + 4), 0, 0.9))) return;
    const buried = clamp((area * rng.range(0.1, 0.6)) / (Math.PI * R * R + area), 0, 0.8);
    if (buried > 0.0002) sim.impact.city(ev, 'landslide', city, buried);
  });
  ev.severity = Math.max(ev.severity, impactSeverity(ev));

  if (volumeMm3 >= 10) {
    const sea = nearestCell(world, lat, lon, 60, (c) => isSea(world, c));
    if (sea >= 0 && rng.chance(sea === cell ? 0.6 : 0.12)) {
      sim.spawn('tsunami', { source: 'landslide', sourceAmplitudeM: Math.min(120, 2.5 * dpow(volumeMm3, 0.45)) }, { lat, lon, cause: ev });
    } else if (volumeMm3 >= 20 && rng.chance(0.3)) {
      // The debris dams a valley; the lake behind it breaks through days later.
      st.dams.push({ id: ev.id, lat, lon, volumeMm3, at: sim.tick + rng.int(60, 500) });
      sim.events.log(ev, 'valley_dammed', {});
    }
  }
  return ev;
}

// ---- subsidence -----------------------------------------------------------------------------------

function spawnSubsidence(sim, st, params, opts) {
  const world = sim.world, S = world.derived[LANDSLIDE_ID], rng = sim.rng(LANDSLIDE_ID + '.subsidence');
  let { lat, lon } = opts;
  if (!hasPoint(opts)) {
    if (!S.cityCum.length) return null;
    const c = world.cities[pickCumulative(S.cityCum, rng.next() * S.cityCum[S.cityCum.length - 1])];
    lat = c.lat; lon = c.lon;
  }
  const cell = world.grid.index(lat, lon);
  if (isSea(world, cell) && !world.nearestCity(lat, lon, 25)) return null;
  const trigger = params.trigger || ['groundwater', 'mining', 'karst'][rng.weighted([0.55, 0.25, 0.2])];
  const sudden = trigger !== 'groundwater';
  const areaKm2 = params.areaKm2 !== undefined ? params.areaKm2 : Math.round((sudden ? rng.powerLaw(0.01, 5, 0.6) : rng.powerLaw(1, 300, 0.7)) * 100) / 100;
  const dropM = params.dropM !== undefined ? params.dropM : Math.round((sudden ? rng.range(2, 25) : rng.range(0.2, 2)) * 10) / 10;
  const ev = sim.events.create('subsidence', {
    lat, lon, params: { areaKm2, dropM, trigger }, cause: opts.cause, name: opts.name, phase: 'onset',
    severity: 0.04, radiusKm: Math.max(1, Math.round(10 * Math.sqrt(areaKm2 / Math.PI)) / 10),
    data: { hours: sudden ? 8 : 120 },
  });
  st.live.push(ev.id);
  return ev;
}

/** The ground gives way gradually: hours for a collapse, days for the damaging stage of slow sinking. */
function sink(sim, ev) {
  const world = sim.world, p = ev.params;
  const f = clamp((sim.tick - ev.startTick) / ev.data.hours, 0, 1);
  const broken = clamp(p.dropM / (p.dropM + 2.5), 0, 1) * f; // share of the buildings on the area that are lost
  const r = Math.sqrt(p.areaKm2 / Math.PI);
  world.forCitiesWithin(ev.lat, ev.lon, r + 25, (city, d) => {
    const R = cityRadiusKm(world.cities[city].pop);
    if (d > r + R) return;
    const lost = clamp(p.areaKm2 / Math.max(Math.PI * R * R, p.areaKm2), 0, 1) * broken;
    if (lost > 0.0002) sim.impact.city(ev, 'subsidence', city, lost, { lethality: ev.data.hours < 24 ? 3 / (1 + p.areaKm2 / 4) : 0.1 });
  });
  const cell = world.grid.index(ev.lat, ev.lon);
  sim.impact.cell(ev, 'subsidence', cell, clamp(p.areaKm2 / world.grid.cellAreaKm2(cell), 0, 1) * broken);
  ev.severity = Math.max(ev.severity, impactSeverity(ev));
}

// ---- module -----------------------------------------------------------------------------------------

export default {
  id: LANDSLIDE_ID,
  version: 1,
  cadence: 1,
  eventTypes: ['landslide', 'subsidence'],
  buildStatic,
  init: () => ({ live: [], dams: [], usual: 0, slides: 0 }),

  step(sim, st) {
    if (sim.tick % 24 === 12) daily(sim, st);
    for (let i = 0; i < st.dams.length; i++) {
      const d = st.dams[i];
      if (sim.tick < d.at) continue;
      st.dams.splice(i--, 1);
      sim.spawn('flood', { kind: 'dam', depthM: clamp(1 + 0.6 * dpow(d.volumeMm3, 0.35), 1, 9), radiusKm: 40, durationDays: 2 }, { lat: d.lat, lon: d.lon, cause: sim.events.get(d.id) });
    }
    if (!st.live.length) return;
    forLive(sim, st.live, (ev) => {
      const age = sim.tick - ev.startTick;
      const h = ev.type === 'subsidence' ? ev.data.hours : 1;
      if (ev.type === 'subsidence' && age <= h && (h < 24 || age % 6 === 0)) sink(sim, ev);
      if (ev.phase === 'onset' && age >= h) sim.events.setPhase(ev, 'peak');
      else if (ev.phase === 'peak' && age >= h + 4) sim.events.setPhase(ev, 'decay');
      else if (ev.phase === 'decay' && age >= h + 24) { finishEvent(sim, ev); return false; }
      return true;
    });
  },

  spawn: (sim, st, params, opts, type) => (type === 'subsidence' ? spawnSubsidence(sim, st, params, opts) : spawnSlide(sim, st, params, opts)),
  archiveEvent: (sim, st, ev) => (ev.type === 'landslide' ? { areaKm2: ev.data.areaKm2 } : {}),

  queries: {
    /** Slopes dammed by debris whose lake may still break out: [{ eventId, lat, lon, volumeMm3 }]. */
    dams: (sim, st) => st.dams.map((d) => ({ eventId: d.id, lat: d.lat, lon: d.lon, volumeMm3: d.volumeMm3 })),
  },
  metrics: { 'geology.landslides': (sim, st) => st.slides },
};
