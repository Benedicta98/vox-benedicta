// atmosphere.convective — severe thunderstorm complexes, tornado outbreaks, lightning.
//
// Every day a fixed number of random land points is tested for the ingredients: warmth,
// moisture in the ground and air, and wind shear (the strength of the flow). Storms last
// hours, move with the wind, and hand rain to fields.precip. Tornado outbreaks need the same
// ingredients plus the geography that makes them common (plains between dry and moist air).

import { clamp, destination, smoothstep, KM_PER_DEG, wrapLon } from '../../core/geo.js';
import { dcos, dexp, dlog10, dpow, DEG2RAD, RAD2DEG, datan2 } from '../../core/dmath.js';
import { climatology } from './climatology.js';
import { cosDeg, exposed, finish, finishThreats, impactSeverity, isLive, lifeCurve, localHour, naturalRate } from './common.js';

const ID = 'atmosphere.convective';
const SAMPLES = 90;              // land points tested per day

/** Where tornadoes are common: [lat, lon, rLat, rLon, weight]. */
const ALLEYS = [
  [36, -97, 6, 5, 5], [34, -89, 4, 7, 4.5], [41, -92, 4, 7, 3], [28, -82, 2.5, 2.5, 1.5], [51, -103, 3, 8, 1], [24, 90, 3, 3, 2],
  [-32, -60, 6, 6, 1.6], [-27, -52, 4, 5, 1.2], [50, 12, 6, 16, 0.7], [54, 40, 5, 14, 0.4], [-28, 29, 4, 4, 0.6], [33, 118, 5, 5, 0.7],
  [36, 138, 4, 4, 0.6], [-32, 150, 5, 4, 0.5], [-33, 117, 3, 2, 0.4], [44, 11, 3, 6, 0.6],
];

function buildStatic(world) {
  const C = climatology(world), grid = world.grid, nl = C.cells.length;
  const alley = new Float32Array(nl), cum = new Float64Array(nl);
  let s = 0;
  for (let k = 0; k < nl; k++) {
    const i = C.cells[k], lat = grid.latOf(i), lon = grid.lonOf(i);
    let a = 0.04;
    for (const [la, lo, ra, ro, w] of ALLEYS) {
      const y = (lat - la) / ra, x = wrapLon(lon - lo) / ro;
      if (x * x + y * y < 9) a += w * dexp(-0.5 * (x * x + y * y));
    }
    alley[k] = a;
    // storms over empty deserts and ice are of no interest; people make them events
    const settled = 0.15 + Math.min(1, world.cellRuralPop[i] / 120000);
    s += Math.abs(lat) < 66 ? grid.cellAreaKm2(i) * settled : 0;
    cum[k] = s;
  }
  return { alley, cum, total: s };
}

/** Random land cell (index into C.cells), by area and settlement. */
function pick(S, rng) {
  const x = rng.next() * S.total;
  let a = 0, b = S.cum.length - 1;
  while (a < b) { const m = (a + b) >> 1; if (S.cum[m] < x) a = m + 1; else b = m; }
  return a;
}

/** Convective instability 0..~1.5 and shear 0..1 at a cell today. */
function ingredients(sim, i) {
  const F = sim.fields;
  const warm = smoothstep(14, 28, F.temp[i]), moist = smoothstep(0.12, 0.5, F.soil[i]);
  const lift = 0.35 + 0.65 * Math.min(1, F.precip[i] / 9);
  const wind = Math.sqrt(F.windU[i] * F.windU[i] + F.windV[i] * F.windV[i]);
  // rotating storms need less heat than tropical downpours, but moist air and a front
  const spin = smoothstep(8, 20, F.temp[i]) * moist * lift;
  return { cape: warm * moist * lift, spin, shear: smoothstep(5, 16, wind) };
}

function drift(sim, lat, lon) {
  const i = sim.world.grid.index(lat, lon), F = sim.fields;
  const u = F.windU[i], v = F.windV[i];
  const sp = clamp(Math.sqrt(u * u + v * v) * 1.1, 5, 22);
  return { head: (datan2(u, v) * RAD2DEG + 360) % 360, kmh: sp * 3.6 };
}

/** Cities the storm track will cross: arrival time and level. */
function threatsAlong(sim, ev, hazard, level) {
  const d = ev.data, out = [], R = d.R;
  const len = d.kmh * d.dur;
  const [mla, mlo] = destination(d.lat0, d.lon0, d.head, len / 2);
  const cs = dcos(d.head * DEG2RAD), sn = cosDeg(d.lat0);
  sim.world.forCitiesWithin(mla, mlo, len / 2 + R, (c) => {
    const ct = sim.world.cities[c];
    const y = (ct.lat - d.lat0) * KM_PER_DEG, x = wrapLon(ct.lon - d.lon0) * KM_PER_DEG * sn;
    const sh = d.sinH, along = x * sh + y * cs, across = Math.abs(x * cs - y * sh);
    if (across > R || along < -R || along > len + R) return;
    out.push({ city: c, eta: d.t0 + Math.max(0, Math.round((along - R) / d.kmh)), level: clamp(level * (1 - 0.6 * across / R), 0.02, 1), hazard });
  });
  return finishThreats(out);
}

// ---- thunderstorms -------------------------------------------------------------------------

function spawnThunderstorm(sim, params, opts, rng, at) {
  const { lat, lon } = at;
  const dr = drift(sim, lat, lon);
  const gustMs = params.gustMs ?? rng.range(25, 42), hailCm = params.hailCm ?? Math.min(12, rng.exp(0.45)), rainMmH = params.rainMmH ?? rng.range(25, 90);
  const R = params.radiusKm ?? rng.range(60, 220);
  const lead = opts.cause ? 0 : opts.lead ?? 3, dur = rng.int(5, 12);
  const d = { lat0: lat, lon0: lon, head: dr.head, kmh: dr.kmh, R, t0: sim.tick + lead, dur, fired: 0, tor: 0, sinH: 0 };
  d.sinH = dcos((d.head - 90) * DEG2RAD);
  const ev = sim.events.create('thunderstorm', {
    lat, lon, cause: opts.cause, name: opts.name, phase: lead ? 'forecast' : 'onset', radiusKm: R,
    severity: clamp(0.03 + (gustMs - 20) / 260 + hailCm / 130 + rainMmH / 1500, 0.03, 0.35),
    params: { ...params, gustMs, hailCm, rainMmH, radiusKm: R, strikes: 0 }, data: d,
  });
  ev.threats = threatsAlong(sim, ev, 'wind', clamp((gustMs - 15) / 90 + hailCm / 60, 0.05, 0.7));
  return ev;
}

function stepThunderstorm(sim, ev) {
  const d = ev.data, p = ev.params, world = sim.world, grid = world.grid, t = sim.tick;
  if (t < d.t0) return;
  const x = (t - d.t0 + 0.5) / d.dur;
  if (x >= 1) {
    finish(sim, ev);
    return;
  }
  if (ev.phase === 'forecast') sim.events.setPhase(ev, 'onset');
  const [lat, lon] = destination(d.lat0, d.lon0, d.head, d.kmh * (t - d.t0));
  ev.lat = lat; ev.lon = lon;
  const k = lifeCurve(x, 0.3, 0.65);
  if (x >= 0.3 && ev.phase === 'onset') sim.events.setPhase(ev, 'peak');
  if (x >= 0.65 && ev.phase === 'peak') sim.events.setPhase(ev, 'decay');
  ev.threats = ev.threats.filter((th) => th.eta >= t);
  const rng = sim.rng(ID + '.storm'), R = p.radiusKm;
  // rain cores cover a small part of the complex
  grid.forCellsWithin(lat, lon, R, (i, r) => { sim.fields.precip[i] += p.rainMmH * 0.2 * k * (1 - 0.7 * (r / R)); });
  // the damaging gust front passes over part of the places below the storm
  const gust = p.gustMs * k, hail = p.hailCm * k;
  if (gust > 22) {
    const o = exposed('wind', 0.12, 0.5);
    world.forCitiesWithin(lat, lon, R * 0.7, (c, r) => { sim.impact.city(ev, 'wind', c, gust * 0.78 * (1 - 0.35 * (r / R)), o); });
    grid.forCellsWithin(lat, lon, R * 0.7, (i, r) => { if (world.cellRuralPop[i] > 0) sim.impact.cell(ev, 'wind', i, gust * 0.78 * (1 - 0.35 * (r / R)), o); });
  }
  if (hail > 2) world.forCitiesWithin(lat, lon, R * 0.5, (c) => { sim.impact.city(ev, 'hail', c, hail, { exposure: 0.1 }); });
  // lightning
  const flashes = Math.round(k * (R / 100) * (R / 100) * (350 + 9 * p.rainMmH) * rng.range(0.7, 1.3));
  p.strikes += flashes;
  if (d.fired < 3 && rng.chance(Math.min(0.3, flashes / 22000))) {
    const [la, lo] = destination(lat, lon, rng.range(0, 360), R * Math.sqrt(rng.next()));
    const i = grid.index(la, lo);
    if (world.isLand(i)) {
      const F = sim.fields, dry = F.soil[i] < 0.24 && F.temp[i] > 16;
      const effect = dry ? 'ignition' : rng.chance(0.55) ? 'outage' : 'casualty';
      if (sim.spawn('lightning_strike', { effect }, { lat: la, lon: lo, cause: ev })) d.fired++;
    }
  }
  if (!d.tor && x > 0.25 && ev.causeId < 0) {
    d.tor = 1;
    const i = grid.index(lat, lon), C = climatology(world), S = world.derived[ID];
    const li = C.landIndex[i];
    const ing = ingredients(sim, i);
    if (li >= 0 && gust > 24 && rng.chance(0.25 * Math.min(1, S.alley[li]) * (0.3 + ing.shear))) {
      sim.spawn('tornado_outbreak', { maxEf: rng.int(0, 3), count: rng.int(1, 6) }, { lat, lon, cause: ev });
    }
  }
  ev.severity = clamp(Math.max(0.03 + (gust - 20) / 260 + hail / 130 + p.rainMmH / 1500, impactSeverity(ev)), 0.02, 0.8);
}

// ---- tornado outbreaks -----------------------------------------------------------------------

/** Mean path length (km) and width (km) by EF class. */
const PATH_KM = [2, 5, 11, 24, 42, 62], PATH_W = [0.04, 0.09, 0.18, 0.4, 0.7, 1.0];

function spawnTornado(sim, params, opts, rng, at) {
  const { lat, lon } = at;
  const maxEf = Math.round(params.maxEf ?? clamp(Math.floor(rng.exp(0.85)), 0, 5));
  const count = Math.round(params.count ?? clamp(1 + rng.exp(1 / (2 + 5 * maxEf)), 1, 120));
  const dr = drift(sim, lat, lon);
  const R = clamp(25 + 32 * Math.sqrt(count), 30, 450);
  const lead = opts.cause ? 0 : opts.lead ?? 2, dur = clamp(Math.round(2 + Math.sqrt(count) * 1.3), 3, 18);
  const d = { lat0: lat, lon0: lon, head: dr.head, kmh: dr.kmh * 0.8, R, t0: sim.tick + lead, dur, done: 0, sinH: dcos((dr.head - 90) * DEG2RAD), hitAt: rng.int(0, Math.max(1, Math.min(count, dur) - 1)) };
  const ev = sim.events.create('tornado_outbreak', {
    lat, lon, cause: opts.cause, name: opts.name, phase: lead ? 'forecast' : 'onset', radiusKm: R,
    severity: clamp(0.04 + 0.03 * maxEf + 0.03 * dlog10(count), 0.03, 0.3), params: { ...params, maxEf, count }, data: d,
  });
  ev.threats = threatsAlong(sim, ev, 'tornado', clamp(0.08 + 0.1 * maxEf, 0.05, 0.7));
  return ev;
}

function touchdown(sim, ev, rng, ef, lat, lon) {
  const world = sim.world, grid = world.grid;
  const len = PATH_KM[ef] * rng.range(0.5, 1.6), wid = PATH_W[ef] * rng.range(0.6, 1.5), path = len * wid;
  const i = grid.index(lat, lon);
  if (!world.isLand(i)) return;
  // only the core of the path sees the rated wind
  const o = (area) => exposed('tornado', Math.min(0.5, (0.45 * path) / area), 1);
  sim.impact.cell(ev, 'tornado', i, ef + 0.4, o(grid.cellAreaKm2(i)));
  let city = -1, cd = Infinity;
  world.forCitiesWithin(lat, lon, 120, (c, dist) => { if (dist < cd) { cd = dist; city = c; } });
  if (city < 0) return;
  const urban = 14 + 210 * dpow(sim.cities.pop[city] / 1e6, 0.85);           // built-up area, km²
  const radius = Math.sqrt(urban / 3.1416);
  // chance that the path crosses the town
  const p = cd < radius ? 1 : clamp((2 * radius) / (6.2832 * cd) * clamp((len + radius - cd) / len + 0.05, 0, 1), 0, 1);
  if (p > 0 && rng.chance(p)) {
    const inside = Math.min(len, radius * 1.3) * wid * 0.45;
    sim.impact.city(ev, 'tornado', city, ef + 0.4, exposed('tornado', Math.min(0.4, inside / urban), 1));
    sim.events.log(ev, 'city_hit', { city, ef });
  }
}

function stepTornado(sim, ev) {
  const d = ev.data, p = ev.params, t = sim.tick;
  if (t < d.t0) return;
  if (ev.phase === 'forecast') sim.events.setPhase(ev, 'onset');
  const x = (t - d.t0 + 1) / d.dur, rng = sim.rng(ID + '.tornado');
  const [lat, lon] = destination(d.lat0, d.lon0, d.head, d.kmh * (t - d.t0) * 0.6);
  ev.lat = lat; ev.lon = lon;
  if (x >= 0.3 && ev.phase === 'onset') sim.events.setPhase(ev, 'peak');
  if (x >= 0.75 && ev.phase === 'peak') sim.events.setPhase(ev, 'decay');
  const due = Math.min(p.count, Math.round(p.count * Math.min(1, x)));
  while (d.done < due) {
    // the strongest tornado comes at a random moment; the others are mostly weak
    const ef = d.done === d.hitAt ? p.maxEf : Math.min(p.maxEf, Math.floor(rng.exp(1.0)));
    const [la, lo] = d.done === 0 ? [lat, lon] : destination(lat, lon, rng.range(0, 360), d.R * Math.sqrt(rng.next()) * 0.9);
    d.done++;
    touchdown(sim, ev, rng, ef, la, lo);
  }
  ev.threats = ev.threats.filter((th) => th.eta >= t);
  ev.severity = clamp(Math.max(0.04 + 0.03 * p.maxEf + 0.03 * dlog10(p.count), impactSeverity(ev)), 0.03, 0.85);
  if (x >= 1) finish(sim, ev);
}

// ---- lightning ---------------------------------------------------------------------------------

function spawnLightning(sim, params, opts, rng, at) {
  const { lat, lon } = at, world = sim.world;
  const effect = params.effect || 'ignition';
  const ev = sim.events.create('lightning_strike', {
    lat, lon, cause: opts.cause, name: opts.name, phase: 'peak', severity: 0.02, radiusKm: 1, params: { effect }, data: { end: sim.tick + 6 },
  });
  const near = world.largestCityWithin(lat, lon, 90), country = world.nearestCountry(lat, lon, 200);
  if (effect === 'ignition') {
    const fire = sim.spawn('wildfire', { ignition: 'lightning', startSizeKm2: rng.range(1, 6) }, { lat, lon, cause: ev });
    sim.events.log(ev, 'ignition', { caught: !!fire });
  } else if (effect === 'outage' && near) {
    const c = near.id, share = clamp(0.35 - 0.04 * dlog10(sim.cities.pop[c]), 0.06, 0.3);
    sim.impact.infra(ev, c, 'power', share * rng.range(0.6, 1.4));
    sim.impact.infra(ev, c, 'comms', share * 0.3);
    if (country >= 0) sim.impact.loss(ev, country, rng.range(0.3, 3) * 1e6);
    sim.events.log(ev, 'outage', { city: c });
    ev.severity = 0.05;
  } else if (country >= 0) {
    const deaths = rng.int(1, 6);
    sim.impact.casualties(ev, country, deaths, { injured: deaths * rng.int(2, 6) });
    ev.severity = 0.04;
  }
  return ev;
}

// ---- natural occurrence --------------------------------------------------------------------------

function occur(sim) {
  const world = sim.world, S = world.derived[ID], C = climatology(world), grid = world.grid, rng = sim.rng(ID);
  const rate = naturalRate(sim);
  if (rate <= 0) return;
  for (let q = 0; q < SAMPLES; q++) {
    const k = pick(S, rng), u = rng.next(), w = rng.next(), i = C.cells[k];
    const { cape, spin, shear } = ingredients(sim, i);
    if (spin <= 0.02) continue;
    const lat = grid.latOf(i), lon = grid.lonOf(i);
    // storms break out in the local afternoon and evening
    const lead = 3 + Math.round((15 + 5 * rng.next() - 3 - localHour(sim, lon) + 48) % 24);
    // outbreaks favour spring and early summer, when the jet is still strong
    const season = 0.35 + 0.65 * Math.max(0, dcos(2 * Math.PI * (sim.yearFrac - (lat >= 0 ? 0.36 : 0.86))));
    if (u < 0.17 * rate * S.alley[k] * season * spin * (0.1 + shear)) spawnTornado(sim, {}, { lead }, rng, { lat, lon });
    else if (w < 0.17 * rate * cape * (0.45 + 0.8 * shear)) {
      const strong = 1 + 0.5 * shear;
      spawnThunderstorm(sim, { gustMs: clamp(20 + 7 * strong * rng.exp(1), 18, 62), hailCm: clamp(1.4 * strong * rng.exp(1), 0, 13), rainMmH: clamp(22 + 32 * cape * rng.exp(1), 10, 160), radiusKm: rng.range(50, 230) }, { lead }, rng, { lat, lon });
    }
  }
}

export default {
  id: ID,
  version: 1,
  cadence: 1,
  eventTypes: ['thunderstorm', 'tornado_outbreak', 'lightning_strike'],
  buildStatic,
  init: () => ({}),

  step(sim, st) {
    if (sim.tick % 24 === 0) occur(sim);
    for (const ev of sim.events.active.slice()) {
      if (!isLive(ev) || ev.startTick === sim.tick) continue;
      if (ev.type === 'thunderstorm') stepThunderstorm(sim, ev);
      else if (ev.type === 'tornado_outbreak') stepTornado(sim, ev);
      else if (ev.type === 'lightning_strike' && sim.tick >= ev.data.end) finish(sim, ev);
    }
  },

  spawn(sim, st, params, opts, type) {
    const rng = sim.rng(ID + '.sandbox');
    let { lat, lon } = opts;
    if (lat === undefined || lon === undefined) {
      const i = climatology(sim.world).cells[pick(sim.world.derived[ID], rng)];
      lat = sim.world.grid.latOf(i); lon = sim.world.grid.lonOf(i);
    }
    const at = { lat, lon };
    if (type === 'thunderstorm') return spawnThunderstorm(sim, params, opts, rng, at);
    if (type === 'tornado_outbreak') return spawnTornado(sim, params, opts, rng, at);
    return spawnLightning(sim, params, opts, rng, at);
  },

  queries: {
    /** Thunderstorm ingredients at a point: { cape, shear } on 0..1 scales. */
    ingredients: (sim, st, { lat = 0, lon = 0 }) => ingredients(sim, sim.world.grid.index(lat, lon)),
  },
};
