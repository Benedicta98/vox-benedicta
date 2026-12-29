// Scene descriptor: a cinematic scene script for ONE local event, produced by
// re-simulating a stretch of a run and sampling it. This is what the Unreal Sequencer
// script (unreal/EarthCatastrophe/Content/Python/build_cinematic.py) consumes.
//
// It contains the place (origin, coarse terrain patch, nearby cities), the time of day
// (sun angles per frame), a keyframed track of the hazard and its consequences (event
// phase / position / radius / parameters, local field values, city damage and services)
// and suggested camera shots derived from that data.
//
// Local coordinates: a flat tangent plane around the origin — eastKm, northKm (kilometres
// east / north of the origin) and upM (metres above mean sea level).
//
// Pure: no I/O. By default the given simulation is not touched; sampling runs on a private
// restored copy (`mutate: true` steps the given simulation instead and saves the copy).

import { Simulation } from '../core/engine.js';
import { EVENT_TYPES } from '../core/event-types.js';
import { KM_PER_DEG, DEG, haversineKm, clamp, wrapLon } from '../core/geo.js';
import { dcos, dhypot, smoothstep } from '../core/dmath.js';
import { sunAngles } from './solar.js';
import { eventEffects, windAt } from './effects.js';
import { offset, bearingOf } from './cameras.js';
import { sourceOf, PROTOCOL_VERSION, DISCLAIMER } from './source.js';
import { q, roundTo, toPlain } from './util.js';

export const SCENE_FORMAT = 'earth-catastrophe-scene';
export const SCENE_VERSION = 1;

const DEFAULT_FIELDS = ['flood', 'fire', 'burned', 'smoke', 'ash', 'ashAir', 'precip', 'snow', 'temp', 'tempAnom', 'shake', 'contam', 'soil'];
const DEFAULT_CITY_COLUMNS = ['pop', 'deaths', 'injured', 'displaced', 'evacuated', 'alert', 'damage', 'power', 'comms', 'water', 'transport', 'health'];
/** Shared-field values at the city's grid cell, added to every city track. */
const CITY_CELL_COLUMNS = { floodM: 'flood', fire: 'fire', smoke: 'smoke', ashMm: 'ash' };
const DEFAULT_GLOBALS = ['kp', 'sunlight', 'aerosolCooling', 'ozoneLoss', 'globalTempAnom', 'seaLevelM'];
const IMPACT_KEYS = ['deaths', 'injured', 'displaced', 'lossUsd', 'affected'];
const MAX_MOMENTS = 200;

// ---- local geometry --------------------------------------------------------------------

function lonDelta(lon, lon0) {
  return wrapLon(lon - lon0);
}

/** Geographic → local tangent plane (km east, km north of the origin). */
export function toLocalKm(lat0, lon0, lat, lon) {
  const cos0 = Math.max(0.05, dcos(lat0 * DEG));
  return { eastKm: lonDelta(lon, lon0) * KM_PER_DEG * cos0, northKm: (lat - lat0) * KM_PER_DEG };
}

/** Local tangent plane → geographic. */
export function fromLocalKm(lat0, lon0, eastKm, northKm) {
  const cos0 = Math.max(0.05, dcos(lat0 * DEG));
  return {
    lat: clamp(lat0 + northKm / KM_PER_DEG, -89.9, 89.9),
    lon: wrapLon(lon0 + eastKm / (KM_PER_DEG * cos0)),
  };
}

/** Bilinear sample of a world grid layer at a point (longitude wraps, latitude clamps). */
export function sampleLayer(grid, arr, lat, lon) {
  const w = grid.w, h = grid.h;
  const fr = (90 - lat) / grid.cellDeg - 0.5;
  const fc = (wrapLon(lon) + 180) / grid.cellDeg - 0.5;
  const rf = Math.floor(fr), cf = Math.floor(fc);
  const tr = fr - rf, tc = fc - cf;
  const r0 = clamp(rf, 0, h - 1), r1 = clamp(rf + 1, 0, h - 1);
  const c0 = ((cf % w) + w) % w, c1 = (c0 + 1) % w;
  const a = arr[r0 * w + c0], b = arr[r0 * w + c1], c = arr[r1 * w + c0], d = arr[r1 * w + c1];
  return (a * (1 - tc) + b * tc) * (1 - tr) + (c * (1 - tc) + d * tc) * tr;
}

/** Beyond this scene size the ground under single cities is not corrected (it would not be visible). */
const CITY_GROUND_MAX_KM = 400;

/**
 * Ground sampler of a scene: (eastKm, northKm) → { elevationM, land }. Elevation is interpolated
 * from the world grid, whose 1° cells put many coastal cities below sea level; within a few
 * kilometres of a city the ground is therefore raised to the city's own elevation (≥ 3 m),
 * and known volcanoes stand as cones of their catalogued summit height.
 */
export function groundSampler(world, lat0, lon0, radiusKm) {
  const grid = world.grid, L = world.layers;
  const towns = [], cones = [];
  if (radiusKm <= CITY_GROUND_MAX_KM) {
    world.forCitiesWithin(lat0, lon0, radiusKm * 1.5 + 30, (id) => {
      const c = world.cities[id], p = toLocalKm(lat0, lon0, c.lat, c.lon);
      towns.push({ id, x: p.eastKm, y: p.northKm, elev: Math.max(3, c.elev || 0), r: 3 + 3 * Math.sqrt(c.pop / 1e6) });
    });
    towns.sort((a, b) => a.id - b.id);
    for (const v of world.volcanoes) {
      if (!(v.elev > 200) || Math.abs(v.lat - lat0) > 6) continue;
      const p = toLocalKm(lat0, lon0, v.lat, v.lon), r = (v.elev / 1000) * 6; // mean flank slope 1 : 6
      if (dhypot(p.eastKm, p.northKm) < radiusKm * 1.5 + r) cones.push({ x: p.eastKm, y: p.northKm, elev: v.elev, r });
    }
  }
  return (eastKm, northKm) => {
    const p = fromLocalKm(lat0, lon0, eastKm, northKm);
    let elevationM = sampleLayer(grid, L.elevation, p.lat, p.lon);
    let land = L.landFrac ? sampleLayer(grid, L.landFrac, p.lat, p.lon) / 255 : elevationM > 0 ? 1 : 0;
    for (let i = 0; i < towns.length; i++) {
      const t = towns[i];
      if (elevationM >= t.elev) continue;
      // Flat city ground out to its radius, sloping to the grid value at 2.5 radii.
      const w = 1 - smoothstep(t.r, 2.5 * t.r, dhypot(eastKm - t.x, northKm - t.y));
      if (w > 0) { elevationM += (t.elev - elevationM) * w; if (w > land) land = w; }
    }
    for (let i = 0; i < cones.length; i++) {
      const v = cones[i], d = dhypot(eastKm - v.x, northKm - v.y);
      if (d >= v.r) continue;
      const flank = v.elev * (1 - d / v.r) * (1 - d / v.r) * (1 + 0.6 * (d / v.r)); // steeper towards the summit
      if (flank > elevationM) { elevationM = flank; land = 1; }
    }
    return { elevationM, land };
  };
}

/** n × n elevation / land patch around a point (see groundSampler). */
export function terrainPatch(world, lat0, lon0, radiusKm, n) {
  const grid = world.grid, L = world.layers;
  const ground = groundSampler(world, lat0, lon0, radiusKm);
  const step = (2 * radiusKm) / (n - 1);
  const elevationM = new Array(n * n), land = new Array(n * n);
  let lo = Infinity, hi = -Infinity;
  for (let r = 0; r < n; r++) {
    const northKm = radiusKm - r * step;
    for (let c = 0; c < n; c++) {
      const g = ground(-radiusKm + c * step, northKm);
      const e = Math.round(g.elevationM) + 0;
      elevationM[r * n + c] = e;
      land[r * n + c] = roundTo(g.land, 2);
      if (e < lo) lo = e;
      if (e > hi) hi = e;
    }
  }
  const cell = grid.index(lat0, lon0);
  const elev0 = L.elevation[cell];
  return {
    n,
    sizeKm: roundTo(2 * radiusKm, 3),
    spacingKm: roundTo(step, 4),
    order: 'row-major; row 0 = north edge, column 0 = west edge',
    elevationM,
    land,
    minM: lo,
    maxM: hi,
    /** Hints for procedural detail: the data grid is far coarser than a film set. */
    detail: {
      sourceCellKm: roundTo(grid.cellDeg * KM_PER_DEG, 1),
      centreElevationM: elev0,
      reliefM: L.elevMax ? Math.max(0, L.elevMax[cell] - elev0) : 0,
      ruggedness: L.ruggedness ? roundTo(L.ruggedness[cell] / 255, 3) : 0,
      coastDistKm: L.coastDistKm ? L.coastDistKm[cell] : -1,
    },
  };
}

/** Where a point is, for captions. */
export function placeView(world, lat, lon) {
  const place = world.describePlace(lat, lon);
  const country = place.country >= 0 ? world.countries[place.country] : null;
  const city = place.city >= 0 ? world.cities[place.city] : null;
  return {
    country: country ? { id: place.country, iso3: country.iso3, name: country.name, nameHu: country.nameHu || country.name } : null,
    nearestCity: city ? { id: place.city, name: city.name, nameHu: city.nameHu || city.name, distKm: roundTo(place.cityDistKm, 1) } : null,
    offshore: !!place.offshore,
    ocean: place.ocean ? { en: place.ocean.en, hu: place.ocean.hu } : null,
  };
}

// ---- small helpers ---------------------------------------------------------------------

function argmaxFirst(arr) {
  let best = 0, bestV = -Infinity;
  for (let i = 0; i < arr.length; i++) if (arr[i] > bestV) { bestV = arr[i]; best = i; }
  return best;
}

function frameAtTick(ticks, tick) {
  let best = 0;
  for (let i = 0; i < ticks.length; i++) if (ticks[i] <= tick) best = i;
  return best;
}

const km = (x) => roundTo(x, 3);
const m1 = (x) => roundTo(x, 1);

// ---- main ------------------------------------------------------------------------------

/**
 * Builds the scene descriptor.
 *
 * The simulation must be at or before `fromTick`: take a save or a Timeline, seek / replay
 * to the start of the window (see sim/bridge/replay.js → sceneFromSave, sceneFromTimeline)
 * and pass that simulation. It is stepped to `toTick` on a private copy.
 *
 * @param {Simulation} sim
 * @param {object} o
 * @param {number} [o.eventId]      event to follow (it may not exist yet at fromTick — then give lat/lon)
 * @param {number} [o.lat], [o.lon] scene origin; default: the event's position now
 * @param {number} [o.radiusKm]     half-size of the scene; default 1.25 × event radius, or 120
 * @param {number} [o.fromTick]     default: sim.tick
 * @param {number} [o.toTick]       default: fromTick + 72
 * @param {number} [o.sampleEvery=1] ticks between frames (raised automatically to respect maxFrames)
 * @param {number} [o.maxFrames=240]
 * @param {number} [o.terrainSamples=33] terrain patch is n × n (5..129)
 * @param {number} [o.maxCities=12]
 * @param {number} [o.maxRelated=12]
 * @param {string[]} [o.fields]     grid fields to track (default: the hazard-relevant ones that exist)
 * @param {string[]} [o.cityColumns]
 * @param {boolean} [o.mutate=false] step the given simulation instead of a copy
 */
export function sceneDescriptor(sim, o = {}) {
  const world = sim.world, grid = world.grid;
  const focusId = Number.isInteger(o.eventId) ? o.eventId : -1;
  const known = focusId >= 0 ? sim.events.get(focusId) : null;
  let lat0 = o.lat, lon0 = o.lon;
  if (!(Number.isFinite(lat0) && Number.isFinite(lon0))) {
    if (!known) throw new Error('sceneDescriptor: give lat/lon, or an eventId that exists in this simulation state');
    lat0 = known.lat; lon0 = known.lon;
  }
  lon0 = wrapLon(lon0);
  const fromTick = Math.floor(o.fromTick ?? sim.tick);
  if (fromTick < sim.tick) {
    throw new Error(`sceneDescriptor: the simulation is at tick ${sim.tick}, after fromTick ${fromTick} — seek or replay to fromTick first (sim/bridge/replay.js)`);
  }
  const toTick = Math.floor(o.toTick ?? fromTick + 72);
  if (!(toTick > fromTick)) throw new Error('sceneDescriptor: toTick must be after fromTick');
  const span = toTick - fromTick;
  const maxFrames = clamp(Math.floor(o.maxFrames ?? 240), 2, 2000);
  let sampleEvery = Math.max(1, Math.floor(o.sampleEvery ?? 1));
  if (Math.ceil(span / sampleEvery) + 1 > maxFrames) sampleEvery = Math.ceil(span / (maxFrames - 1));
  let radiusKm = o.radiusKm;
  if (!Number.isFinite(radiusKm)) radiusKm = known && known.radiusKm > 0 ? known.radiusKm * 1.25 : 120;
  radiusKm = clamp(radiusKm, 5, 3000);
  const terrainN = clamp(Math.floor(o.terrainSamples ?? 33), 5, 129);
  const maxCities = clamp(Math.floor(o.maxCities ?? 12), 0, 32);
  const maxRelated = clamp(Math.floor(o.maxRelated ?? 12), 0, 32);

  const work = o.mutate ? sim : Simulation.restore(sim.serialize(), { world, modules: sim.modules });
  work.scenario = sim.scenario;
  if (work.tick < fromTick) work.step(fromTick - work.tick);

  // ---- static part: place, terrain, cities
  const local = (lat, lon) => toLocalKm(lat0, lon0, lat, lon);
  const ground = groundSampler(world, lat0, lon0, radiusKm);
  const groundM = (eastKm, northKm) => Math.max(0, ground(eastKm, northKm).elevationM);
  const near = [];
  world.forCitiesWithin(lat0, lon0, radiusKm, (id, d) => near.push({ id, d }));
  near.sort((a, b) => world.cities[b.id].pop - world.cities[a.id].pop || a.id - b.id);
  if (near.length > maxCities) near.length = maxCities;
  const cities = near.map(({ id, d }) => {
    const c = world.cities[id];
    const p = local(c.lat, c.lon);
    const k = world.countries[c.country];
    return {
      id, name: c.name, nameHu: c.nameHu || c.name, country: c.country, iso3: k ? k.iso3 : '',
      pop: Math.round(c.pop), lat: roundTo(c.lat, 4), lon: roundTo(c.lon, 4),
      eastKm: km(p.eastKm), northKm: km(p.northKm), distKm: roundTo(d, 2),
      elevM: Math.round(c.elev || 0), coastal: !!c.coastal, capital: !!c.capital,
    };
  });
  const cityCols = (o.cityColumns || DEFAULT_CITY_COLUMNS).filter((n) => work.cities[n]);
  const fieldNames = (o.fields || DEFAULT_FIELDS).filter((n) => work.fields[n]);
  const hasWind = !!(work.fields.windU && work.fields.windV);
  const globalNames = DEFAULT_GLOBALS.filter((n) => typeof work.globals[n] === 'number');

  const cells = [];
  grid.forCellsWithin(lat0, lon0, Math.max(radiusKm, grid.cellDeg * KM_PER_DEG * 0.75), (cell) => cells.push(cell));
  const centreCell = grid.index(lat0, lon0);
  if (!cells.includes(centreCell)) cells.push(centreCell);

  // ---- tracks (struct of arrays over the shared `ticks`)
  const ticks = [];
  const sun = { elevationDeg: [], azimuthDeg: [], localSolarHour: [] };
  const focus = { active: [], phase: [], lat: [], lon: [], eastKm: [], northKm: [], radiusKm: [], severity: [], params: {}, impact: {} };
  for (const k of IMPACT_KEYS) focus.impact[k] = [];
  const fields = {};
  for (const n of fieldNames) fields[n] = { centre: [], mean: [], max: [] };
  const wind = hasWind ? { speedMs: [], fromDeg: [] } : null;
  const cityTracks = {};
  for (const c of cities) { cityTracks[c.id] = {}; for (const n of cityCols) cityTracks[c.id][n] = []; }
  const cellCols = Object.keys(CITY_CELL_COLUMNS).filter((n) => work.fields[CITY_CELL_COLUMNS[n]]);
  for (const c of cities) for (const n of cellCols) cityTracks[c.id][n] = [];
  const effects = { kind: 'none', intensity: [], values: {} };
  const globals = {};
  for (const n of globalNames) globals[n] = [];
  const related = new Map();
  let focusRoot = known ? known.rootId : -1;
  let lastFocus = null;

  const sampleFrame = () => {
    const f = ticks.length;
    ticks.push(work.tick);
    const sa = sunAngles(work.epochMs, lat0, lon0);
    sun.elevationDeg.push(roundTo(sa.elevationDeg, 2));
    sun.azimuthDeg.push(roundTo(sa.azimuthDeg, 2));
    sun.localSolarHour.push(roundTo(sa.localSolarHour, 3));

    const fe = focusId >= 0 ? work.events.get(focusId) : null;
    if (fe) { lastFocus = fe; focusRoot = fe.rootId; }
    const live = !!fe && fe.endTick < 0;
    focus.active.push(live ? 1 : 0);
    focus.phase.push(fe ? fe.phase : 'none');
    const fLat = fe ? fe.lat : lat0, fLon = fe ? fe.lon : lon0;
    const p = local(fLat, fLon);
    focus.lat.push(roundTo(fLat, 4));
    focus.lon.push(roundTo(fLon, 4));
    focus.eastKm.push(km(p.eastKm));
    focus.northKm.push(km(p.northKm));
    focus.radiusKm.push(fe ? roundTo(fe.radiusKm || 0, 2) : 0);
    focus.severity.push(fe ? roundTo(fe.severity || 0, 4) : 0);
    const params = fe ? fe.params || {} : {};
    for (const name of Object.keys(params)) {
      if (typeof params[name] === 'number' && !focus.params[name]) focus.params[name] = new Array(f).fill(0);
    }
    for (const name of Object.keys(focus.params)) {
      const v = params[name];
      const arr = focus.params[name];
      arr.push(typeof v === 'number' && Number.isFinite(v) ? q(v) : f > 0 ? arr[f - 1] : 0);
    }
    for (const k of IMPACT_KEYS) focus.impact[k].push(fe ? q(fe.impact[k] || 0) : 0);

    for (const n of fieldNames) {
      const a = work.fields[n];
      let sum = 0, max = -Infinity;
      for (let i = 0; i < cells.length; i++) { const v = a[cells[i]]; sum += v; if (v > max) max = v; }
      fields[n].centre.push(q(a[centreCell]));
      fields[n].mean.push(q(sum / cells.length));
      fields[n].max.push(q(max));
    }
    if (wind) {
      // Meteorological convention: the direction the wind blows FROM, clockwise from north.
      const w = windAt(work, centreCell);
      wind.speedMs.push(roundTo(w.speedMs, 2));
      wind.fromDeg.push(roundTo(w.fromDeg, 1));
    }
    for (const c of cities) {
      const t = cityTracks[c.id];
      for (const n of cityCols) t[n].push(q(work.cities[n][c.id]));
      for (const n of cellCols) t[n].push(q(work.fields[CITY_CELL_COLUMNS[n]][world.cityCell[c.id]]));
    }
    // Effect parameters of the focus event as seen from the origin (0 before it exists, held after it ended).
    const fx = fe ? eventEffects(work, fe, { lat: lat0, lon: lon0 }) : null;
    if (fx) effects.kind = fx.kind;
    effects.intensity.push(fx ? fx.intensity : 0);
    if (fx) for (const name of Object.keys(fx.values)) if (!effects.values[name]) effects.values[name] = new Array(f).fill(0);
    for (const name of Object.keys(effects.values)) effects.values[name].push(fx ? fx.values[name] : 0);
    for (const n of globalNames) globals[n].push(q(work.globals[n]));

    for (const e of work.events.active) {
      if (e.id === focusId) continue;
      let rec = related.get(e.id);
      if (!rec) {
        if (related.size >= maxRelated) continue;
        const info = EVENT_TYPES[e.type];
        const isGlobal = !!(info && info.global);
        const d = isGlobal ? 0 : haversineKm(lat0, lon0, e.lat, e.lon) - (e.radiusKm || 0);
        const sameChain = focusRoot >= 0 && e.rootId === focusRoot;
        if (!(d <= radiusKm || (sameChain && d <= radiusKm * 3))) continue;
        rec = {
          id: e.id, type: e.type, category: e.category, name: e.name || '', causeId: e.causeId, rootId: e.rootId,
          startTick: e.startTick, endTick: -1, global: isGlobal,
          frames: [], phase: [], eastKm: [], northKm: [], radiusKm: [], severity: [],
        };
        related.set(e.id, rec);
      }
      const rp = local(e.lat, e.lon);
      rec.frames.push(f);
      rec.phase.push(e.phase);
      rec.eastKm.push(km(rp.eastKm));
      rec.northKm.push(km(rp.northKm));
      rec.radiusKm.push(roundTo(e.radiusKm || 0, 2));
      rec.severity.push(roundTo(e.severity || 0, 4));
    }
  };

  sampleFrame();
  while (work.tick < toTick) {
    work.step(Math.min(sampleEvery, toTick - work.tick));
    sampleFrame();
  }

  // ---- key moments: event log entries and observed phase changes inside the window
  const moments = [];
  const addLog = (ev) => {
    for (const e of ev.log || []) {
      if (e.t < fromTick || e.t > toTick) continue;
      const { t, k, ...rest } = e;
      moments.push({ t, eventId: ev.id, k: String(k), data: toPlain(rest) });
    }
  };
  if (lastFocus) addLog(lastFocus);
  const relatedList = [];
  for (const rec of related.values()) {
    const ev = work.events.get(rec.id);
    if (ev) { rec.endTick = ev.endTick; addLog(ev); }
    relatedList.push(rec);
  }
  for (let f = 1; f < ticks.length; f++) {
    if (focus.phase[f] !== focus.phase[f - 1]) {
      moments.push({ t: ticks[f], eventId: focusId, k: 'phase', data: { from: focus.phase[f - 1], to: focus.phase[f] } });
    }
  }
  moments.sort((a, b) => a.t - b.t || a.eventId - b.eventId);
  if (moments.length > MAX_MOMENTS) moments.length = MAX_MOMENTS;

  const info = lastFocus ? EVENT_TYPES[lastFocus.type] : null;
  const playSeconds = clamp(span * 0.75, 20, 180);

  const scene = {
    format: SCENE_FORMAT,
    version: SCENE_VERSION,
    kind: 'scene',
    protocolVersion: PROTOCOL_VERSION,
    source: sourceOf(work),
    /** Presentation contract: every rendered broadcast, map or film shows this label. */
    disclaimer: DISCLAIMER,
    generator: {
      seed: work.state.seed,
      world: world.signature,
      startDate: new Date(work.state.startEpochMs).toISOString(),
      modules: work.modules.map((m) => m.id),
    },
    origin: {
      lat: roundTo(lat0, 4),
      lon: roundTo(lon0, 4),
      radiusKm: roundTo(radiusKm, 2),
      ...placeView(world, lat0, lon0),
    },
    time: {
      fromTick,
      toTick,
      sampleEvery,
      frames: ticks.length,
      startDate: new Date(work.state.startEpochMs + fromTick * 3600000).toISOString(),
      endDate: new Date(work.state.startEpochMs + toTick * 3600000).toISOString(),
      ticksPerDay: 24,
    },
    playback: { fps: 30, durationS: roundTo(playSeconds, 2), secondsPerTick: roundTo(playSeconds / span, 4) },
    seaLevelM: typeof work.globals.seaLevelM === 'number' ? q(work.globals.seaLevelM) : 0,
    terrain: terrainPatch(world, lat0, lon0, radiusKm, terrainN),
    cities,
    event: lastFocus ? {
      id: lastFocus.id, type: lastFocus.type, category: lastFocus.category,
      label: info ? { hu: info.label.hu, en: info.label.en } : { hu: lastFocus.type, en: lastFocus.type },
      name: lastFocus.name || '', startTick: lastFocus.startTick, endTick: lastFocus.endTick,
      causeId: lastFocus.causeId, rootId: lastFocus.rootId, country: lastFocus.country,
      params: toPlain(lastFocus.params || {}),
    } : null,
    track: { ticks, sun, event: focus, effects, fields, wind, cities: cityTracks, globals },
    related: relatedList,
    moments,
    shots: [],
  };
  scene.shots = suggestShots(scene, groundM);
  return scene;
}

// ---- camera shots ----------------------------------------------------------------------

/** If the window is too short for every shot, keep the most telling ones first. */
const SHOT_PRIORITY = ['aerial', 'street', 'satellite', 'news', 'radar'];

/**
 * Suggests camera shots from the sampled data. Every shot has explicit camera keys
 * (position + look-at in local coordinates), so the renderer needs no camera maths:
 *
 *   satellite     establishing view from orbit, north up, pushing in on the hazard
 *   radar         top-down weather-radar framing (atmospheric events only)
 *   street        eye-level camera in the worst-hit city while it is hit, looking towards the hazard
 *   aerial        helicopter orbit around the hazard at its peak, sun behind the camera
 *   news          long-lens broadcast shot of that city in the aftermath, with lower-third facts
 */
function suggestShots(scene, groundM) {
  const T = scene.track, ticks = T.ticks, nF = ticks.length;
  const { fromTick, toTick } = scene.time;
  const span = toTick - fromTick;
  const radiusKm = scene.origin.radiusKm;
  const E = T.event;
  const hasFocus = E.active.some((a) => a === 1) || E.severity.some((s) => s > 0);

  // Frame of the strongest hazard at this place.
  let fPeak;
  if (hasFocus) {
    // Severity as felt here: a storm at full strength a thousand kilometres away is not this scene's peak.
    fPeak = argmaxFirst(E.severity.map((v, f) => (v * radiusKm) / (radiusKm + dhypot(E.eastKm[f], E.northKm[f]))));
  } else {
    const idx = new Array(nF).fill(0);
    for (const name of Object.keys(T.fields)) {
      const mx = T.fields[name].max;
      let top = 0;
      for (const v of mx) if (Math.abs(v) > top) top = Math.abs(v);
      if (top > 0 && name !== 'temp' && name !== 'soil') for (let f = 0; f < nF; f++) idx[f] += Math.abs(mx[f]) / top;
    }
    fPeak = idx.some((v) => v > 0) ? argmaxFirst(idx) : Math.floor(nF / 2);
  }

  // Worst-hit city: most damage gained in the window, then most deaths, then largest.
  let worst = null, worstGain = -1, worstDeaths = -1;
  for (const c of scene.cities) {
    const t = T.cities[c.id];
    const gain = t.damage ? t.damage[nF - 1] - t.damage[0] : 0;
    const deaths = t.deaths ? t.deaths[nF - 1] - t.deaths[0] : 0;
    if (gain > worstGain + 1e-9 || (Math.abs(gain - worstGain) <= 1e-9 && deaths > worstDeaths)) { worst = c; worstGain = gain; worstDeaths = deaths; }
  }
  let fHit = fPeak, hitReason = worst ? 'largest_city' : 'scene_origin';
  if (worst && worstGain > 0) {
    const dmg = T.cities[worst.id].damage;
    let best = 0;
    for (let f = 1; f < nF; f++) if (dmg[f] - dmg[f - 1] > best) { best = dmg[f] - dmg[f - 1]; fHit = f; }
    hitReason = 'steepest_damage_rise';
  }

  // Where the hazard is at a frame (the event centre once it exists, else the origin).
  let firstActive = E.active.indexOf(1);
  if (firstActive < 0) firstActive = 0;
  const hazardAt = (f) => {
    const g = hasFocus ? Math.max(f, firstActive) : f;
    return [E.eastKm[g], E.northKm[g]];
  };
  let maxEventRadius = 0;
  for (const r of E.radiusKm) if (r > maxEventRadius) maxEventRadius = r;
  const atmospheric = scene.event ? scene.event.category === 'atmospheric' : !!(T.fields.precip && T.fields.precip.max.some((v) => v > 0));

  // ---- which shots, and when
  // Order follows the story: approach (satellite, radar), then the two key moments in the
  // order they happen (street = the city is hit, aerial = the hazard at its peak), then
  // the aftermath (news). Cuts are placed around those moments.
  const tPeak = ticks[fPeak], tHit = ticks[fHit];
  const middle = tHit <= tPeak ? ['street', 'aerial'] : ['aerial', 'street'];
  let kinds = ['satellite', ...(atmospheric ? ['radar'] : []), ...middle, 'news'];
  if (span < kinds.length) {
    const keep = SHOT_PRIORITY.filter((k) => kinds.includes(k)).slice(0, Math.max(1, span));
    kinds = kinds.filter((k) => keep.includes(k));
  }
  const n = kinds.length;
  const minLen = Math.max(1, Math.floor(span / (n * 3)));
  const tA = Math.min(tPeak, tHit), tB = Math.max(tPeak, tHit);
  const lead = Math.max(1, Math.round(0.05 * span));
  const want = {
    satellite: fromTick,
    radar: Math.round(fromTick + 0.6 * (tA - lead - fromTick)),
    [middle[0]]: tA - lead,
    [middle[1]]: tA === tB ? tA + Math.round(0.1 * span) : Math.round((tA + tB) / 2),
    news: tB + Math.round(0.2 * span),
  };
  const bounds = kinds.map((k) => want[k]);
  bounds[0] = fromTick;
  bounds.push(toTick);
  for (let i = 1; i < n; i++) if (bounds[i] < bounds[i - 1] + minLen) bounds[i] = bounds[i - 1] + minLen;
  for (let i = n - 1; i >= 1; i--) if (bounds[i] > bounds[i + 1] - minLen) bounds[i] = bounds[i + 1] - minLen;

  const sunAt = (tick) => {
    const f = frameAtTick(ticks, tick);
    return { el: T.sun.elevationDeg[f], az: T.sun.azimuthDeg[f] };
  };
  // Camera on the Sun's side of the subject → the subject is front-lit; at night: from the south.
  const litBearing = (tick) => { const s = sunAt(tick); return s.el > 0 ? s.az : 180; };
  const cityPos = worst ? [worst.eastKm, worst.northKm] : [0, 0];
  const key = (tick, pos, look) => ({
    tick,
    pos: [km(pos[0]), km(pos[1]), m1(pos[2])],
    lookAt: [km(look[0]), km(look[1]), m1(look[2])],
  });

  const shots = [];
  for (let i = 0; i < n; i++) {
    const kind = kinds[i];
    const t0 = bounds[i], t1 = bounds[i + 1], mid = Math.round((t0 + t1) / 2);
    const shot = { id: `shot_${i + 1}_${kind}`, kind, fromTick: t0, toTick: t1 };
    if (kind === 'satellite') {
      const [x, y] = hazardAt(frameAtTick(ticks, t1));
      const hKm = clamp(2.2 * Math.max(radiusKm, maxEventRadius), 40, 6000);
      // A hair south of the nadir keeps north at the top of the frame.
      Object.assign(shot, {
        heroTick: t0, reason: 'establishing', move: 'push_in',
        lens: { focalLengthMm: 35, apertureF: 8 },
        target: { eastKm: km(x), northKm: km(y), upM: 0 },
        keys: [
          key(t0, [x, y - 0.03 * hKm, hKm * 1000], [x, y, 0]),
          key(t1, [x, y - 0.02 * hKm, hKm * 650], [x, y, 0]),
        ],
      });
    } else if (kind === 'radar') {
      const [x, y] = hazardAt(frameAtTick(ticks, mid));
      const hKm = clamp(1.6 * Math.max(radiusKm, maxEventRadius), 30, 4000);
      Object.assign(shot, {
        heroTick: mid, reason: 'weather_overview', move: 'static',
        lens: { focalLengthMm: 50, apertureF: 8 },
        projection: 'orthographic', orthoWidthKm: roundTo(2.4 * Math.max(radiusKm, maxEventRadius), 1),
        overlay: ['precip', 'windSpeed'].filter((nme) => nme === 'windSpeed' ? !!T.wind : !!T.fields[nme]),
        target: { eastKm: km(x), northKm: km(y), upM: 0 },
        keys: [
          key(t0, [x, y - 0.001 * hKm, hKm * 1000], [x, y, 0]),
          key(t1, [x, y - 0.001 * hKm, hKm * 1000], [x, y, 0]),
        ],
      });
    } else if (kind === 'aerial') {
      const fHero = clamp(fPeak, frameAtTick(ticks, t0), frameAtTick(ticks, t1));
      let [x, y] = hazardAt(fHero);
      if (dhypot(x, y) > radiusKm) [x, y] = cityPos; // the hazard centre is outside the set: orbit the city
      const rKm = clamp(0.25 * radiusKm, 1.5, 60);
      const g = groundM(x, y);
      const upM = g + clamp(0.3 * rKm, 0.25, 12) * 1000;
      const b0 = litBearing(mid) - 60, sweep = 120, nKeys = 5;
      const keys = [];
      for (let k = 0; k < nKeys; k++) {
        const tick = Math.round(t0 + ((t1 - t0) * k) / (nKeys - 1));
        const [px, py] = offset(x, y, b0 + (sweep * k) / (nKeys - 1), rKm);
        keys.push(key(tick, [px, py, upM], [x, y, g]));
      }
      Object.assign(shot, {
        heroTick: clamp(ticks[fHero], t0, t1), reason: hasFocus ? 'peak_severity' : 'peak_hazard', move: 'orbit',
        lens: { focalLengthMm: 24, apertureF: 5.6 },
        orbit: { radiusKm: km(rKm), sweepDeg: sweep, startBearingDeg: roundTo(((b0 % 360) + 360) % 360, 1) },
        target: { eastKm: km(x), northKm: km(y), upM: m1(g) },
        keys,
      });
    } else if (kind === 'street') {
      const fHero = clamp(fHit, frameAtTick(ticks, t0), frameAtTick(ticks, t1));
      const [x, y] = cityPos;
      const [hx, hy] = hazardAt(fHero);
      const dist = dhypot(hx - x, hy - y);
      // Look towards the hazard; if it is right here, look away from the Sun.
      const look = dist > 0.5 ? bearingOf(hx - x, hy - y) : (litBearing(mid) + 180) % 360;
      const g = groundM(x, y);
      const eye = 1.7;
      const [ax, ay] = offset(x, y, look, -0.015), [bx, by] = offset(x, y, look, 0.015);
      const [lx, ly] = offset(x, y, look, 0.4);
      Object.assign(shot, {
        heroTick: clamp(ticks[fHero], t0, t1), reason: hitReason, move: 'walk',
        lens: { focalLengthMm: 24, apertureF: 2.8 },
        cityId: worst ? worst.id : -1,
        snapToGround: true, heightAboveGroundM: eye, lookBearingDeg: roundTo(look, 1),
        target: { eastKm: km(lx), northKm: km(ly), upM: m1(g + 12) },
        keys: [
          key(t0, [ax, ay, g + eye], [lx, ly, g + 12]),
          key(t1, [bx, by, g + eye], [lx, ly, g + 12]),
        ],
      });
    } else if (kind === 'news') {
      const [x, y] = cityPos;
      const g = groundM(x, y);
      const dKm = clamp(0.12 * radiusKm, 1.2, 8);
      const upM = g + 300 + 60 * dKm;
      const b0 = litBearing(mid) - 8;
      const [ax, ay] = offset(x, y, b0, dKm), [bx, by] = offset(x, y, b0 + 16, dKm);
      const fEnd = frameAtTick(ticks, t1);
      const ct = worst ? T.cities[worst.id] : null;
      Object.assign(shot, {
        heroTick: t1, reason: 'aftermath', move: 'slow_orbit',
        lens: { focalLengthMm: 85, apertureF: 4 },
        cityId: worst ? worst.id : -1,
        /** Language-free facts for the broadcast caption (the renderer words them and shows the disclaimer). */
        lowerThird: {
          disclaimer: scene.disclaimer,
          place: worst ? { cityId: worst.id, name: worst.name, nameHu: worst.nameHu } : null,
          eventType: scene.event ? scene.event.type : '',
          eventName: scene.event ? scene.event.name : '',
          facts: {
            eventDeaths: E.impact.deaths[fEnd],
            eventDisplaced: E.impact.displaced[fEnd],
            cityDeaths: ct && ct.deaths ? ct.deaths[fEnd] - ct.deaths[0] : 0,
            cityDamage: ct && ct.damage ? ct.damage[fEnd] : 0,
            cityPower: ct && ct.power ? ct.power[fEnd] : 1,
          },
        },
        target: { eastKm: km(x), northKm: km(y), upM: m1(g + 20) },
        keys: [
          key(t0, [ax, ay, upM], [x, y, g + 20]),
          key(t1, [bx, by, upM], [x, y, g + 20]),
        ],
      });
    }
    shots.push(shot);
  }
  return shots;
}
