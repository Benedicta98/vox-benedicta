// infrastructure.transport — airports, sea ports and long-distance land traffic.
//
// Every airport and port has an operating level 0..1 derived from the state of the place it
// stands in (ash in the air, storms passing over it, standing flood water, damaged access roads,
// missing electricity, radio blackout during geomagnetic storms). Countries aggregate their
// airports into `countries.airTraffic`; because aviation is a network, a country also loses
// flights when the hubs of its partner countries are closed. Closures that matter become
// `transport_disruption` events attributed to the hazard behind them.

import { haversineKm, KM_PER_DEG } from '../../core/geo.js';
import { clamp, dlog10, dpow, smoothstep } from '../../core/dmath.js';
import { activeEvent, causeClass, enumCause, geomagLat, geomagStress, outageSeverity } from './common.js';

export const TRANSPORT_ID = 'infrastructure.transport';

export const TRANSPORT_PARAMS = {
  /** Airborne-ash index at which flights start to be cancelled / the airspace is closed. */
  ashFrom: 0.08, ashClosed: 0.28,
  /** Standing water (m, cell mean) at which runways and quays start to close / are closed. */
  floodFrom: 0.2, floodClosed: 1.2,
  /** An air closure becomes an event once this many daily passengers are grounded. */
  minPassengersPerDay: 40000,
  /** A port closure becomes an event once this share of world port capacity is out. */
  minPortShare: 0.004,
  /** People cut off (population × lost surface transport) before road / rail trouble becomes an event. */
  minCutOff: 800000,
  /** How strongly a country's flights depend on its partners' airports being open. */
  networkWeight: 0.35,
  /** Background strikes and technical failures per year, world-wide. */
  backgroundPerYear: 6,
};
const P = TRANSPORT_PARAMS;
const STEP_H = 3;

const CLS = ['technical', 'ash', 'storm', 'snow', 'flood', 'earthquake', 'geomagnetic', 'epidemic', 'strike'];
const [TECH, ASH, STORM, SNOW, FLOOD, QUAKE, GEOMAG] = [0, 1, 2, 3, 4, 5, 6];
/** Event types that can explain a closure of each class. */
const EXPLAINS = {
  ash: ['volcanic_eruption'],
  storm: ['tropical_cyclone', 'thunderstorm', 'tornado_outbreak'],
  snow: ['blizzard', 'cold_wave'],
  flood: ['tsunami', 'flood', 'tropical_cyclone'],
  geomagnetic: ['geomagnetic_storm', 'solar_storm'],
};
const SEARCH_KM = { ash: 9000, storm: 1500, snow: 1500, flood: 2500, geomagnetic: 30000 };
const MODES = ['air', 'sea', 'road', 'rail'];

function buildStatic(world) {
  const nC = world.countries.length;
  const site = (list, weightOf) => {
    const n = list.length;
    const out = {
      n, lat: new Float64Array(n), lon: new Float64Array(n), cell: new Int32Array(n),
      city: new Int32Array(n), country: new Int32Array(n), w: new Float64Array(n), mag: new Float32Array(n),
    };
    for (let i = 0; i < n; i++) {
      const a = list[i];
      let city = a.city >= 0 ? a.city : -1;
      if (city < 0) { const near = world.nearestCity(a.lat, a.lon, 80); if (near) city = near.id; }
      out.lat[i] = a.lat; out.lon[i] = a.lon;
      out.cell[i] = world.grid.index(a.lat, a.lon);
      out.city[i] = city;
      out.country[i] = city >= 0 ? world.cityCountry[city] : world.nearestCountry(a.lat, a.lon, 500);
      out.w[i] = weightOf(a);
      out.mag[i] = Math.abs(geomagLat(a.lat, a.lon));
    }
    return out;
  };
  // rank 1 = largest hub; capacity roughly halves with every rank
  const air = site(world.airports, (a) => dpow(0.6, a.rank));
  const sea = site(world.ports, (p) => dpow(0.5, p.rank));
  const airSum = new Float64Array(nC), seaSum = new Float64Array(nC);
  for (let i = 0; i < air.n; i++) if (air.country[i] >= 0) airSum[air.country[i]] += air.w[i];
  for (let i = 0; i < sea.n; i++) if (sea.country[i] >= 0) seaSum[sea.country[i]] += sea.w[i];
  /** Passengers per day handled by each airport. */
  const pax = new Float64Array(air.n);
  for (let i = 0; i < air.n; i++) {
    const k = air.country[i];
    if (k >= 0) pax[i] = ((world.countries[k].airPassengers || 0) / 365) * (air.w[i] / airSum[k]);
  }
  let paxTotal = 0;
  const paxK = new Float64Array(nC);
  for (let k = 0; k < nC; k++) { paxK[k] = world.countries[k].airPassengers || 0; paxTotal += paxK[k]; }
  let seaTotal = 0;
  for (let i = 0; i < sea.n; i++) seaTotal += sea.w[i];

  // Air partners: gravity model over passengers and distance, 10 strongest per country.
  const partner = new Int32Array(nC * 10).fill(-1), partnerW = new Float32Array(nC * 10);
  for (let k = 0; k < nC; k++) {
    const a = world.countries[k], list = [];
    for (let j = 0; j < nC; j++) {
      if (j === k || !(paxK[j] > 0)) continue;
      const b = world.countries[j];
      list.push([j, Math.sqrt(paxK[j]) / (400 + haversineKm(a.lat, a.lon, b.lat, b.lon))]);
    }
    list.sort((x, y) => y[1] - x[1] || x[0] - y[0]);
    let s = 0;
    const m = Math.min(10, list.length);
    for (let i = 0; i < m; i++) s += list[i][1];
    for (let i = 0; i < m; i++) { partner[k * 10 + i] = list[i][0]; partnerW[k * 10 + i] = list[i][1] / s; }
  }
  return { air, sea, airSum, seaSum, pax, paxK, paxTotal, seaTotal, partner, partnerW, openK: new Float64Array(nC), demand: new Float64Array(nC) };
}

function init(sim) {
  const S = sim.world.derived[TRANSPORT_ID];
  return {
    air: new Float32Array(S.air.n).fill(1),       // operating level per airport
    sea: new Float32Array(S.sea.n).fill(1),       // operating level per port
    portLevel: new Float32Array(sim.countries.pop.length).fill(1), // capacity-weighted, per country
    airOff: 0, seaOff: 0,                         // sites below full operation last time
    evs: [],                                      // [{ id, key, mode, peak }] derived disruptions
    forced: [],                                   // [{ id, mode, lat, lon, r, sev, until }] spawned disruptions
  };
}

/** Storms and snowfall that close airports and ports where they stand right now. */
function weatherEvents(sim) {
  const out = [];
  for (const ev of sim.events.active) {
    if (ev.phase === 'forecast' || ev.phase === 'recovery') continue;
    let r = 0, loss = 0, cls = STORM;
    if (ev.type === 'tropical_cyclone') {
      const wind = ev.params.maxWindMs || 18 + 9 * (ev.params.category || 0);
      r = Math.max(60, (ev.params.radiusKm || ev.radiusKm || 200) * 0.8);
      loss = clamp((wind - 12) / 14, 0, 1);
    } else if (ev.type === 'blizzard') {
      r = (ev.params.radiusKm || ev.radiusKm || 300) * 0.8;
      loss = clamp(0.25 + (ev.params.snowCm || 40) / 100, 0, 1); cls = SNOW;
    } else if (ev.type === 'thunderstorm') {
      r = Math.min(120, (ev.params.radiusKm || ev.radiusKm || 60) * 0.5);
      loss = clamp(((ev.params.gustMs || 25) - 18) / 30, 0, 0.7);
    }
    if (loss > 0.05 && r > 0) out.push({ id: ev.id, lat: ev.lat, lon: ev.lon, r, dLat: r / KM_PER_DEG, loss, cls });
  }
  return out;
}

/** Operating level of one site; returns the level and leaves the dominant cause in `why`. */
const why = { cls: TECH, id: -1 };
function siteLevel(sim, set, i, weather, forced, kp, isAir) {
  const F = sim.fields, C = sim.cities;
  const cell = set.cell[i], city = set.city[i];
  let level = 1, worst = 1;
  why.cls = TECH; why.id = -1;
  const take = (f, cls, id) => { level *= f; if (f < worst) { worst = f; why.cls = cls; why.id = id; } };
  if (isAir) {
    const ash = F.ashAir[cell];
    if (ash > P.ashFrom) take(1 - smoothstep(P.ashFrom, P.ashClosed, ash), ASH, -1);
    if (F.ash[cell] > 2) take(1 - clamp((F.ash[cell] - 2) / 20, 0, 0.9), ASH, -1);   // runway cover
  }
  const water = F.flood[cell];
  if (water > P.floodFrom) take(1 - 0.95 * smoothstep(P.floodFrom, P.floodClosed, water), FLOOD, -1);
  for (let w = 0; w < weather.length; w++) {
    const e = weather[w];
    if (Math.abs(set.lat[i] - e.lat) > e.dLat) continue;
    const d = haversineKm(set.lat[i], set.lon[i], e.lat, e.lon);
    if (d < e.r) take(1 - e.loss * (1 - 0.6 * (d / e.r) * (d / e.r)), e.cls, e.id);
  }
  if (city >= 0) {
    const integrity = C.transportInt[city];
    if (integrity < 0.97) take(clamp(0.1 + 0.95 * integrity, 0, 1), QUAKE, C.lastEvent[city]);
    // terminals have their own generators; long city-wide outages still cripple them
    if (C.power[city] < 0.7) take(0.6 + 0.57 * C.power[city], TECH, C.lastEvent[city]);
  }
  if (isAir && kp >= 7) {
    const g = geomagStress(set.mag[i], kp);
    if (g > 0) take(1 - 0.45 * g, GEOMAG, -1);
  }
  for (let q = 0; q < forced.length; q++) {
    const f = forced[q];
    if (f.mode !== (isAir ? 'air' : 'sea')) continue;
    const d = haversineKm(set.lat[i], set.lon[i], f.lat, f.lon);
    if (d <= f.r) take(1 - f.sev, TECH, f.id);
  }
  return level < 0.02 ? 0 : level;
}

/** Collects a closed site into the group of its cause. */
function collect(sim, groups, mode, lat, lon, weight, lost, unit) {
  let cls = CLS[why.cls], cause = null;
  if (why.id > 0) cause = sim.events.get(why.id);
  if (cause && cause.moduleId === TRANSPORT_ID) return;       // already an event of its own
  if (!cause && EXPLAINS[cls]) cause = sim.events.nearestActive(lat, lon, EXPLAINS[cls], SEARCH_KM[cls]);
  if (cause && why.cls !== STORM && why.cls !== SNOW && why.cls !== ASH) cls = causeClass(cause);
  const key = `${mode}:${cause ? cause.id : 'x' + Math.round(lat / 20) + '_' + Math.round(lon / 20)}:${cls}`;
  let g = groups.find((x) => x.key === key);
  if (!g) groups.push((g = { key, mode, cls, cause, w: 0, lost: 0, lat, lon, best: 0, pts: [], unit }));
  g.w += weight; g.lost += lost;
  g.pts.push(lat, lon);
  if (lost > g.best) { g.best = lost; g.lat = lat; g.lon = lon; }
}

/** Creates, updates and ends the disruption events that follow from the closed sites. */
function trackEvents(sim, st, S, groups) {
  const tick = sim.tick;
  for (const g of groups) {
    const rec = st.evs.find((e) => e.key === g.key);
    const people = g.mode === 'air' ? g.lost : g.mode === 'sea' ? g.lost * 2e7 : g.lost;
    const enough = g.mode === 'air' ? g.lost >= P.minPassengersPerDay : g.mode === 'sea' ? g.lost >= P.minPortShare : g.lost >= P.minCutOff;
    let ev = rec ? activeEvent(sim, rec.id) : null;
    if (!ev && !enough) continue;
    let radius = 40;
    for (let i = 0; i < g.pts.length; i += 2) radius = Math.max(radius, 40 + haversineKm(g.lat, g.lon, g.pts[i], g.pts[i + 1]));
    radius = Math.min(6000, Math.round(radius));
    const share = clamp(g.w > 0 ? g.lost / g.w : 0, 0, 1);
    if (!ev) {
      ev = sim.events.create('transport_disruption', {
        lat: g.lat, lon: g.lon, cause: g.cause, radiusKm: radius, phase: 'onset',
        params: { mode: g.mode, radiusKm: radius, severity: share, durationHours: 48, cause: enumCause('transport_disruption', g.cls) },
        data: { mode: g.mode },
      });
      st.evs.push({ id: ev.id, key: g.key, mode: g.mode, peak: 0, seen: tick });
    }
    const r = st.evs.find((e) => e.id === ev.id);
    r.seen = tick;
    const hours = tick - ev.startTick;
    ev.lat = g.lat; ev.lon = g.lon; ev.radiusKm = radius;
    ev.params.radiusKm = radius;
    ev.params.severity = Math.round(share * 1000) / 1000;
    if (people > r.peak) r.peak = people;
    if (people > ev.impact.affected) ev.impact.affected = people;
    ev.severity = Math.max(ev.severity, clamp(outageSeverity(r.peak * (g.mode === 'air' ? 6 : 1), hours) * 0.9, 0.03, 0.8));
    if (ev.phase === 'onset' && hours >= 6) sim.events.setPhase(ev, 'peak');
    else if (ev.phase === 'peak' && people < 0.5 * r.peak) sim.events.setPhase(ev, 'decay');
    if (hours > ev.params.durationHours - 24) ev.params.durationHours = hours + (ev.phase === 'decay' ? 24 : 48);
  }
  let w = 0;
  for (const r of st.evs) {
    const ev = activeEvent(sim, r.id);
    if (!ev) continue;
    if (tick - r.seen > 24) { ev.params.durationHours = Math.max(1, r.seen - ev.startTick); sim.events.end(ev); continue; }
    st.evs[w++] = r;
  }
  st.evs.length = w;
}

function stepSites(sim, st, S) {
  const kp = sim.globals.kp;
  const weather = weatherEvents(sim);
  const groups = [];
  const A = S.air, B = S.sea, C = sim.cities;
  let off = 0;
  for (let i = 0; i < A.n; i++) {
    const v = siteLevel(sim, A, i, weather, st.forced, kp, true);
    st.air[i] = v;
    if (v < 1) { off++; if (v < 0.75) collect(sim, groups, 'air', A.lat[i], A.lon[i], S.pax[i], S.pax[i] * (1 - v)); }
  }
  st.airOff = off;
  off = 0;
  for (let i = 0; i < B.n; i++) {
    const v = siteLevel(sim, B, i, weather, st.forced, kp, false);
    st.sea[i] = v;
    if (v < 1) { off++; if (v < 0.75) collect(sim, groups, 'sea', B.lat[i], B.lon[i], B.w[i] / S.seaTotal, (B.w[i] / S.seaTotal) * (1 - v)); }
  }
  if (off || st.seaOff) {
    const lost = S.demand; lost.fill(0);
    for (let i = 0; i < B.n; i++) if (B.country[i] >= 0) lost[B.country[i]] += B.w[i] * (1 - st.sea[i]);
    for (let k = 0; k < lost.length; k++) st.portLevel[k] = S.seaSum[k] > 0 ? 1 - lost[k] / S.seaSum[k] : 1;
  }
  st.seaOff = off;

  // surface traffic: standing water stops it without breaking it; broken networks become events
  const cell = sim.world.cityCell, flood = sim.fields.flood, res = sim.world.resilience;
  for (let c = 0; c < C.pop.length; c++) {
    const w = flood[cell[c]];
    if (w > 0.3) sim.exec('grid:fault', { city: c, system: 'transport', loss: clamp(0.45 * (w - 0.3), 0, 0.7), hours: 30, cause: Math.max(0, C.lastEvent[c]), causeClass: 'flood' });
    if (C.transport[c] < 0.6 && (C.transportInt[c] < 0.75 || w > 0.3)) {
      why.id = C.lastEvent[c]; why.cls = QUAKE;
      const k = sim.world.cityCountry[c], city = sim.world.cities[c];
      if (why.id > 0) collect(sim, groups, k >= 0 && res[k] > 0.65 ? 'rail' : 'road', city.lat, city.lon, C.pop[c], C.pop[c] * (1 - C.transport[c]));
    }
  }
  if (groups.length || st.evs.length) trackEvents(sim, st, S, groups);
}

/** Countries: what the airports can handle × what travel policy and the partner network leave of the demand. */
function updateCountries(sim, st, S) {
  const K = sim.countries, A = S.air, nC = K.pop.length, open = S.openK;
  open.fill(0);
  if (st.airOff) for (let i = 0; i < A.n; i++) if (A.country[i] >= 0) open[A.country[i]] += A.w[i] * (1 - st.air[i]);
  for (let k = 0; k < nC; k++) {
    const cap = S.airSum[k] > 0 ? 1 - open[k] / S.airSum[k] : 1;
    const policy = 0.65 * K.travel[k] + 0.35 * (1 - 0.7 * K.npi[k]);   // international + domestic demand
    const fear = 1 - Math.min(0.4, 6 * K.epiPrev[k]);
    open[k] = clamp(cap * policy * fear * (1 - 0.6 * sim.politics(k).war), 0, 1);
  }
  let t = 0;
  for (let k = 0; k < nC; k++) {
    let p = 0;
    for (let i = 0; i < 10; i++) { const j = S.partner[k * 10 + i]; if (j >= 0) p += S.partnerW[k * 10 + i] * (1 - open[j]); }
    const v = clamp(open[k] * (1 - P.networkWeight * p), 0, 1);
    K.airTraffic[k] = v;
    t += S.paxK[k] * (1 - v);
  }
  sim.globals.airTrafficIndex = S.paxTotal > 0 ? clamp(1 - t / S.paxTotal, 0, 1) : 1;
}

function stepForced(sim, st) {
  let w = 0;
  for (const f of st.forced) {
    const ev = activeEvent(sim, f.id);
    if (!ev) continue;
    if (sim.tick >= f.until) { sim.events.end(ev); continue; }
    const age = sim.tick - ev.startTick, total = f.until - ev.startTick;
    if (ev.phase === 'onset' && age >= Math.min(6, total * 0.2)) sim.events.setPhase(ev, 'peak');
    if (ev.phase === 'peak' && age >= total * 0.8) sim.events.setPhase(ev, 'decay');
    st.forced[w++] = f;
  }
  st.forced.length = w;
}

function background(sim) {
  if (!sim.config.naturalHazards) return;
  const rng = sim.rng(TRANSPORT_ID + '.background');
  const n = rng.poisson((P.backgroundPerYear / 365) * (sim.config.hazardRate ?? 1));
  for (let i = 0; i < n; i++) {
    const S = sim.world.derived[TRANSPORT_ID];
    const air = rng.chance(0.6), set = air ? S.air : S.sea;
    const j = rng.weighted(air ? S.pax : S.sea.w);
    if (j < 0) continue;
    sim.spawn('transport_disruption', {
      mode: air ? 'air' : 'sea', cause: rng.chance(0.5) ? 'strike' : 'technical',
      radiusKm: rng.range(60, 500), severity: rng.range(0.3, 0.9), durationHours: rng.range(12, 120),
    }, { lat: set.lat[j], lon: set.lon[j] });
  }
}

export default {
  id: TRANSPORT_ID,
  version: 1,
  cadence: STEP_H,
  eventTypes: ['transport_disruption'],
  buildStatic,
  init,

  step(sim, st) {
    const S = sim.world.derived[TRANSPORT_ID];
    if (sim.tick % 24 === 12) background(sim);
    if (st.forced.length) stepForced(sim, st);
    stepSites(sim, st, S);
    if (sim.tick % 6 === 0) updateCountries(sim, st, S);
  },

  /** Sandbox: closes one mode of transport in an area. params: { mode, radiusKm, severity, durationHours, cause }. */
  spawn(sim, st, params, opts) {
    const rng = sim.rng(TRANSPORT_ID + '.spawn'), world = sim.world;
    const S = world.derived[TRANSPORT_ID];
    const mode = params.mode || (opts.cause && opts.cause.category === 'geological' ? 'road' : 'air');
    let { lat, lon } = opts;
    if (lat === undefined || lon === undefined) {
      const c = rng.weighted(world.cities.map((x) => x.pop));
      if (c < 0) return null;
      lat = world.cities[c].lat; lon = world.cities[c].lon;
    }
    const radiusKm = params.radiusKm ?? rng.powerLaw(80, 1500, 1);
    const severity = params.severity ?? rng.range(0.4, 0.95);
    const hours = Math.round(params.durationHours ?? rng.powerLaw(12, 240, 1));
    let hit = 0;
    if (mode === 'air' || mode === 'sea') {
      const set = mode === 'air' ? S.air : S.sea;
      for (let i = 0; i < set.n; i++) if (haversineKm(lat, lon, set.lat[i], set.lon[i]) <= radiusKm) hit += mode === 'air' ? S.pax[i] : (set.w[i] / S.seaTotal) * 2e7;
    } else world.forCitiesWithin(lat, lon, radiusKm, (c) => { hit += sim.cities.pop[c]; });
    const ev = sim.events.create('transport_disruption', {
      lat, lon, cause: opts.cause, name: opts.name, radiusKm,
      severity: clamp(0.05 + 0.11 * dlog10(1 + (hit * severity) / 2e4), 0.03, 0.8),
      params: { mode, radiusKm, severity, durationHours: hours, cause: params.cause || enumCause('transport_disruption', causeClass(opts.cause)) },
      data: { mode, spawned: 1 },
    });
    ev.impact.affected = hit * severity;
    st.forced.push({ id: ev.id, mode, lat, lon, r: radiusKm, sev: severity, until: sim.tick + Math.max(1, hours) });
    if (mode === 'road' || mode === 'rail') {
      world.forCitiesWithin(lat, lon, radiusKm, (c, d) => {
        sim.exec('grid:fault', { city: c, system: 'transport', loss: severity * (mode === 'rail' ? 0.5 : 0.8) * (1 - 0.4 * (d / radiusKm)), hours, cause: ev.id, causeClass: 'technical' });
      });
    }
    return ev;
  },

  queries: {
    /** Capacity-weighted operating level of each country's sea ports (live array; 1 for landlocked countries). */
    portLevel: (sim, st) => st.portLevel,
    /** Static: total port capacity weight per country (0 = no sea port). */
    portCapacity: (sim) => sim.world.derived[TRANSPORT_ID].seaSum,
    /** Operating level per airport, index = world.airports id (live array). */
    airports: (sim, st) => st.air,
    /** Operating level per port, index = world.ports id (live array). */
    ports: (sim, st) => st.sea,
    /** Closed or restricted sites: { mode?: 'air'|'sea', below?: 0.5 } → [{ mode, id, level, city, country }]. */
    closures: (sim, st, a) => {
      const S = sim.world.derived[TRANSPORT_ID], out = [], below = a.below ?? 0.5;
      for (const mode of MODES.slice(0, 2)) {
        if (a.mode && a.mode !== mode) continue;
        const set = mode === 'air' ? S.air : S.sea, lv = mode === 'air' ? st.air : st.sea;
        for (let i = 0; i < set.n; i++) if (lv[i] < below) out.push({ mode, id: i, level: lv[i], city: set.city[i], country: set.country[i] });
      }
      return out;
    },
  },

  metrics: {
    'transport.airportsClosed': (sim, st) => { let n = 0; for (let i = 0; i < st.air.length; i++) if (st.air[i] < 0.5) n++; return n; },
    'transport.portsClosed': (sim, st) => { let n = 0; for (let i = 0; i < st.sea.length; i++) if (st.sea[i] < 0.5) n++; return n; },
  },

  archiveEvent: (sim, st, ev) => ({ mode: ev.data.mode }),
};
