// atmosphere.cyclone — tropical cyclones.
//
// Genesis: each ocean basin has a climatological number of storms and a season; the actual
// rate follows the genesis potential of today's sea-surface temperature relative to the
// normal one, so a warmer ocean breeds more storms and a volcanic winter hardly any.
// Track: the storm drifts with the steering flow (fields.windU/V averaged around it) plus the
// poleward-westward beta drift and a slowly varying deviation of its own.
// Intensity: relaxes towards the potential intensity of the sea below it, decays over land,
// over cold water and in the westerlies.
// Consequences: wind field, storm surge on low coasts, rain into fields.precip (from which
// atmosphere.flood makes river and flash floods and the landslide module its slides).

import { clamp, destination, bearingDeg, haversineKm, wrapLon, KM_PER_DEG } from '../../core/geo.js';
import { dexp, dpow, dsin, dcos, TWO_PI, DEG2RAD } from '../../core/dmath.js';
import { climatology, monthPos } from './climatology.js';
import { CATEGORY_WIND, cosDeg, exposed, finish, finishThreats, flatKm, impactSeverity, isLive, naturalRate, saffirSimpson, CLIMATE_ID } from './common.js';
import { ensoIndex } from './climate.js';

const ID = 'atmosphere.cyclone';
const FORECAST_H = 120, FORECAST_STEP = 6;

// Basins: storms per year, share of each month, effect of El Niño, test, names.
const BASINS = [
  { id: 'WP', perYear: 27, enso: 0.03, months: [1, 0.6, 0.8, 1.2, 1.8, 2.8, 6, 8, 7.5, 6, 4, 2],
    box: [5, 27, 105, 180], names: 'Akira Bayan Chenli Dalisay Eunji Feng Ginto Haruto Ilaya Junho Kalani Liwen Minjun Nami Ondoy Pilar Qiang Rizal Sakura Tala Umi Vinh Wenling Xiao Yuna Zhen' },
  { id: 'EP', perYear: 18, enso: 0.15, months: [0, 0, 0, 0.1, 1.5, 3.5, 6, 7, 6.5, 3.5, 0.7, 0.1],
    box: [8, 23, -150, -92], names: 'Alma Bruno Celia Diego Elisa Fermin Gloria Hugo Ines Joaquin Karla Lucio Marta Nico Olivia Paco Rosario Saul Tirsa Ulises Vera Wilmer Xina Yago Zelda' },
  { id: 'NA', perYear: 15, enso: -0.3, months: [0, 0, 0, 0.1, 0.5, 1.4, 2.2, 6, 8, 4.5, 1.6, 0.2],
    box: [8, 32, -97, -18], names: 'Arden Bella Conrad Delia Edgar Fiona Grant Hollis Iris Jonas Kira Leopold Mabel Nolan Orla Porter Quinta Rufus Sabine Tobias Una Vance Willa' },
  { id: 'NI', perYear: 5.5, enso: 0, months: [0.3, 0.1, 0.2, 0.7, 2.2, 1.6, 0.3, 0.3, 0.7, 2.2, 3, 1.6],
    box: [5, 22, 52, 97], names: 'Asha Barun Chitra Deepak Esha Farid Gita Hamid Indu Jamal Kavya Lalit Meera Nadir Parvati Rafi Sagar Tara Uday Veena' },
  { id: 'SI', perYear: 11, enso: 0, months: [7, 7, 6, 3.5, 1, 0.1, 0.1, 0, 0.1, 0.5, 1.8, 4],
    box: [-22, -6, 45, 100], names: 'Amadi Bibi Cyrille Dalila Eliud Fanja Gaston Hanta Issa Jery Kwame Lalao Moussa Noro Omari Pascale Rindra Soraya Thabo Vola Zuri' },
  { id: 'AU', perYear: 9, enso: -0.15, months: [6.5, 7, 7, 4, 1, 0, 0, 0, 0, 0.4, 1.5, 4],
    box: [-20, -8, 100, 150], names: 'Amelie Barney Coral Darcy Elspeth Flynn Greta Heath Isla Jarrah Kirra Lachlan Maeve Nigel Opal Percy Ruby Stirling Tess Wade' },
  { id: 'SP', perYear: 8, enso: 0.1, months: [6.5, 7, 6, 3, 0.8, 0, 0, 0, 0, 0.3, 1.5, 4],
    box: [-20, -8, 150, 215], names: 'Anahera Bula Cakau Dovi Eteru Fetu Gavi Hina Iosefa Jale Kea Losa Mele Niko Ofa Pita Rewa Sione Tavita Vaea Wiremu Yani' },
].map((b) => ({ ...b, names: b.names.split(' ') }));

/** Potential intensity (m/s) over water of the given temperature. */
function potential(sst) {
  if (sst < 20) return 8;
  const v = 30 + 54 * dexp(0.175 * (sst - 30));
  return sst < 25.5 ? v * (0.25 + 0.75 * clamp((sst - 20) / 5.5, 0, 1)) : v;
}

/** How favourable a sea cell is for genesis. */
const genesisIndex = (sst, lat) => {
  const x = sst - 25.8;
  return x > 0 ? x * Math.sqrt(x) * clamp((Math.abs(lat) - 3) / 9, 0, 1) : 0;
};

function buildStatic(world) {
  const C = climatology(world), grid = world.grid, L = world.layers, n = grid.size;
  const cells = BASINS.map(() => []);
  for (let i = 0; i < n; i++) {
    if (L.landFrac[i] > 0 || L.coastDistKm[i] < 120) continue;
    const lat = grid.latOf(i), lon = grid.lonOf(i);
    for (let b = 0; b < BASINS.length; b++) {
      const [s, nn, w, e] = BASINS[b].box;
      if (lat < s || lat > nn || !(lon >= w && lon <= e || lon + 360 <= e && lon + 360 >= w)) continue;
      // the Pacific and Atlantic sides of Central America
      if (BASINS[b].id === 'EP' && lat > 17 && lon > -96 || BASINS[b].id === 'NA' && lon < -84 && lat < 16) continue;
      cells[b].push(i);
      break;
    }
  }
  // normal genesis potential of every basin and month
  const normal = BASINS.map((_, b) => {
    const row = [];
    for (let m = 0; m < 12; m++) {
      const yf = (m + 0.5) / 12, cw = dcos(TWO_PI * yf), sw = dsin(TWO_PI * yf);
      let s = 0;
      for (const i of cells[b]) s += genesisIndex(C.tMean[i] + C.tCos[i] * cw + C.tSin[i] * sw, grid.latOf(i));
      row.push(Math.max(s, 1e-3 * cells[b].length));
    }
    return row;
  });
  const share = BASINS.map((B) => { const t = B.months.reduce((a, x) => a + x, 0); return B.months.map((x) => x / t); });
  // shallow, funnel-like shelves pile the surge up
  const shelf = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (L.landFrac[i] < 12 || L.coastDistKm[i] > 60) continue;
    let sum = 0, k = 0;
    grid.forNeighbors(i, (j) => { if (L.landFrac[j] < 128) { sum += Math.max(0, -L.elevation[j]); k++; } }, true);
    if (k) shelf[i] = clamp(1.75 - 0.0055 * (sum / k), 0.55, 1.75) * (L.elevation[i] > 0 ? dexp(-L.elevation[i] / 260) : 1);
  }
  return { cells, normal, share, shelf };
}

/** Mean of a field around a point (3×3 cells, 2° apart) — the flow a storm feels. */
function steering(sim, lat, lon, out) {
  const g = sim.world.grid, U = sim.fields.windU, V = sim.fields.windV;
  let u = 0, v = 0;
  const r = g.rowOf(lat), c = g.colOf(lon);
  for (let a = -4; a <= 4; a += 4) for (let b = -4; b <= 4; b += 4) {
    const rr = r + a < 0 ? 0 : r + a >= g.h ? g.h - 1 : r + a;
    const i = rr * g.w + ((c + b + g.w) % g.w);
    u += U[i]; v += V[i];
  }
  out[0] = u / 9; out[1] = v / 9;
}

/** Motion vector (m/s east, north) from steering, beta drift, persistence and own deviation. */
function motion(sim, d, lat, lon, hours, out) {
  steering(sim, lat, lon, out);
  const h = lat >= 0 ? 1 : -1, trop = clamp(1.4 - Math.abs(lat) / 32, 0.2, 1);
  let u = out[0] * 0.78 - 1.3 * trop + d.du, v = out[1] * 0.75 + h * (0.7 + 0.022 * Math.abs(lat)) + d.dv;
  // a storm given a heading keeps it for the first days, then the flow takes over
  if (d.hw > 0) {
    const k = d.hw * dexp(-Math.max(0, hours - 60) / 40);
    u = u * (1 - k) + d.hu * k; v = v * (1 - k) + d.hv * k;
  }
  out[0] = u; out[1] = v;
}

/** One hour of intensity change. `land` = share of land below the centre. */
function intensify(sim, V, lat, sst, land, eff) {
  if (land > 0.5) return V > 12 ? 12 + (V - 12) * (1 - 0.055 * (0.6 + 0.4 * land)) : V - 0.12;
  let goal = potential(sst) * eff;
  if (Math.abs(lat) > 32) goal *= clamp(1 - (Math.abs(lat) - 32) / 24, 0.15, 1);
  return V + (goal - V) / (goal > V ? 40 : 38);
}

const pressureOf = (v) => Math.round(1011 - dpow((v * 1.944) / 6.7, 1 / 0.644));

/** Sustained wind at a distance from the centre. */
function windAt(d, r) {
  if (r <= d.rmw) return d.V * (0.35 + 0.65 * (r / d.rmw));
  return d.V * dpow(d.rmw / r, 0.56);
}

function sizes(d) {
  // radius of maximum wind shrinks with intensity; gale radius follows from the profile
  d.rmw = clamp((70 - 0.55 * d.V) * d.size, 15, 95);
  d.gale = d.V > 17 ? clamp(d.rmw * dpow(d.V / 17, 1 / 0.56), 40, 620) : 60;
}

function refresh(sim, ev) {
  const d = ev.data, p = ev.params;
  ev.lat = d.lat; ev.lon = d.lon;
  p.maxWindMs = Math.round(d.V * 10) / 10;
  p.category = Math.max(0, saffirSimpson(d.V));
  p.pressureHpa = pressureOf(d.V);
  p.radiusKm = ev.radiusKm = Math.round(d.gale);
}

/** Track cone for the next five days and the cities it threatens. */
function forecast(sim, ev) {
  const world = sim.world, grid = world.grid, L = world.layers, d = ev.data, temp = sim.fields.temp;
  let lat = d.lat, lon = d.lon, V = d.V;
  const out = [0, 0], pts = [[sim.tick, d.lat, d.lon, Math.round(V), 0]];
  let la0 = lat, la1 = lat, lo0 = 0, lo1 = 0, x = 0, nearLand = false;
  for (let h = FORECAST_STEP; h <= FORECAST_H; h += FORECAST_STEP) {
    motion(sim, d, lat, lon, sim.tick - d.born + h, out);
    const k = (FORECAST_STEP * 3.6) / KM_PER_DEG, dl = (out[0] * k) / Math.max(0.2, cosDeg(lat));
    lat = clamp(lat + out[1] * k, -70, 70); lon = wrapLon(lon + dl); x += dl;
    const i = grid.index(lat, lon);
    for (let q = 0; q < FORECAST_STEP; q++) V = intensify(sim, V, lat, temp[i], L.landFrac[i] / 255, d.eff);
    if (V < 15) break;
    pts.push([sim.tick + h, Math.round(lat * 100) / 100, Math.round(lon * 100) / 100, Math.round(V), Math.round(25 + 2.6 * h)]);
    if (lat < la0) la0 = lat; if (lat > la1) la1 = lat;
    if (x < lo0) lo0 = x; if (x > lo1) lo1 = x;
    if (L.coastDistKm[i] < 700) nearLand = true;
  }
  d.forecast = pts;
  const threats = [];
  if (nearLand || L.coastDistKm[grid.index(d.lat, d.lon)] < 500) {
    const cities = world.cities, pad = 6.5;
    const near = [];
    for (let c = 0; c < cities.length; c++) {
      const ct = cities[c];
      if (ct.lat < la0 - pad || ct.lat > la1 + pad) continue;
      const dx = wrapLon(ct.lon - d.lon);
      if (dx < lo0 - pad * 1.4 || dx > lo1 + pad * 1.4) continue;
      near.push(c);
    }
    for (const c of near) {
      const ct = cities[c], cl = cosDeg(ct.lat);
      let bestLevel = 0, eta = -1;
      for (let k = 0; k < pts.length; k++) {
        const [t, la, lo, v, err] = pts[k];
        const dist = flatKm(la, lo, ct.lat, ct.lon, cl);
        const reach = Math.max(80, d.gale * 0.8);
        if (dist > reach + err) continue;
        // likely wind there if the storm passes at the forecast distance, discounted by the cone
        const rmw = Math.max(25, d.rmw);
        const w = v * dpow(rmw / Math.max(rmw, dist - 0.4 * err), 0.56);
        const p = 1 / (1 + (err / 260) * (err / 260));
        const level = clamp((w - 14) / 56, 0, 1) * (0.45 + 0.55 * p) * (ct.coastal ? 1 : 0.85);
        if (level > bestLevel) bestLevel = level;
        if (eta < 0 && level > 0.04) eta = t;
      }
      if (bestLevel > 0.05 && eta >= 0) threats.push({ city: c, eta, level: Math.round(bestLevel * 1000) / 1000, hazard: 'wind' });
    }
  }
  ev.threats = finishThreats(threats);
}

function impacts(sim, ev) {
  const world = sim.world, grid = world.grid, L = world.layers, d = ev.data, F = sim.fields, S = world.derived[ID];
  const i0 = grid.index(d.lat, d.lon);
  // ---- rain, mm per hour spread over the cells below the storm
  const Rr = Math.min(480, 130 + d.gale * 0.75), peak = (2.2 + 0.095 * d.V) * d.wet;
  const near = L.coastDistKm[i0] < Rr + 160 || L.landFrac[i0] > 0;
  if (sim.tick % 3 === 0 && near) {
    grid.forCellsWithin(d.lat, d.lon, Rr, (i, r) => {
      if (L.landFrac[i] === 0) { F.precip[i] += 3 * peak * dexp(-r / 130); return; }
      const oro = 1 + 0.9 * (L.ruggedness[i] / 255);       // mountains wring the rain out
      F.precip[i] += 3 * peak * dexp(-r / 130) * oro;
    });
  }
  if (!near || d.V < 17.5) return;
  // ---- wind: friction over land weakens it with the distance from the coast
  const Rw = Math.min(420, d.rmw * dpow(d.V / 21, 1 / 0.56));
  if (d.V > 21) {
    sim.impact.area(ev, 'wind', d.lat, d.lon, Rw, (r, la, lo) => {
      const i = grid.index(la, lo);
      const fr = 0.82 - 0.17 * Math.min(1, L.coastDistKm[i] / 150);
      const v = windAt(d, r) * fr;
      const k = L.country[i];
      return v > 25 + 5 * (k >= 0 ? world.resilience[k] : 0.4) ? v : 0;
    }, exposed('wind', 0.6));                              // terrain shelters part of the people
  }
  // ---- surge: water pushed ashore where the wind blows onto the coast
  if (d.V > 28) {
    const Rs = Math.min(230, d.rmw * 4.2), h = d.lat >= 0 ? 1 : -1;
    let any = false;
    grid.forCellsWithin(d.lat, d.lon, Rs + 60, (i, r) => {
      const sh = S.shelf[i];
      if (!(sh > 0)) return;
      const la = grid.latOf(i), lo = grid.lonOf(i);
      // strongest to the right of the track (north), to the left (south)
      const rel = (bearingDeg(d.lat, d.lon, la, lo) - d.head) * DEG2RAD;
      const side = 0.68 + 0.32 * h * dsin(rel);
      const v = d.V * dpow(d.rmw / Math.max(d.rmw, r - 25), 0.8);
      const water = 0.00115 * v * v * sh * side;
      if (water < 0.5) return;
      if (F.flood[i] < water) F.flood[i] = water;
      if (water > d.maxSurge) d.maxSurge = water;
      any = true;
      const k = L.country[i], res = k >= 0 ? world.resilience[k] : 0.4;
      if (world.cellRuralPop[i] > 0) sim.impact.cell(ev, 'surge', i, water, exposed('surge', 0.022 * (1.35 - 0.8 * res), 0.4));
      const list = world.cellCities[i];
      if (list) for (const c of list) {
        const ct = world.cities[c];
        if (!ct.coastal) continue;
        // a city gets the water of its own shore, not of the middle of its grid cell
        const rc = haversineKm(d.lat, d.lon, ct.lat, ct.lon);
        const sideC = 0.68 + 0.32 * h * dsin((bearingDeg(d.lat, d.lon, ct.lat, ct.lon) - d.head) * DEG2RAD);
        const vc = d.V * dpow(d.rmw / Math.max(d.rmw, rc - 25), 0.8);
        const here = 0.00115 * vc * vc * sh * sideC;
        if (here < 0.5) continue;
        if (here > d.maxSurge) d.maxSurge = here;
        const low = clamp(1.35 - ct.elev / 14, 0.04, 1);   // share of the city on the low shore
        const held = here < 3 * res;                       // sea walls of rich cities hold moderate surges
        // a city lying barely above the sea floods widely once the water is over its defences
        const flat = clamp(1 - ct.elev / 9, 0, 1);
        const basin = held ? 0 : 0.9 * flat * Math.sqrt(flat);
        sim.impact.city(ev, 'surge', c, here, exposed('surge', 0.08 * low * (1.35 - 0.8 * res) * (held ? 0.25 : 1) + basin, 0.4));
      }
    });
    if (any) sim.emit('cyclone:surge', { eventId: ev.id });
  }
}

function landfall(sim, ev) {
  const world = sim.world, d = ev.data, p = ev.params;
  p.landfalls++;
  const near = world.largestCityWithin(d.lat, d.lon, 160);
  const entry = { lat: Math.round(d.lat * 10) / 10, lon: Math.round(d.lon * 10) / 10, category: p.category, windMs: Math.round(d.V) };
  if (near) entry.city = near.id;
  sim.events.log(ev, 'landfall', entry);
  // outer rain bands of a strong storm spin up weak tornadoes
  const rng = sim.rng(ID + '.landfall');
  if (d.V > 33 && rng.chance(0.18 + 0.004 * (d.V - 33))) {
    const h = d.lat >= 0 ? 1 : -1;
    const [la, lo] = destination(d.lat, d.lon, d.head + h * rng.range(20, 80), Math.min(260, d.gale * 0.6));
    if (world.isLand(world.grid.index(la, lo))) sim.spawn('tornado_outbreak', { maxEf: rng.int(0, 2), count: rng.int(2, 9) }, { lat: la, lon: lo, cause: ev });
  }
}

function advance(sim, ev) {
  const world = sim.world, grid = world.grid, L = world.layers, d = ev.data, rng = sim.rng(ID + '.track');
  const out = [0, 0], age = sim.tick - d.born;
  if (age % 6 === 0) {
    d.du = d.du * 0.9 + rng.normal(0, 0.42); d.dv = d.dv * 0.9 + rng.normal(0, 0.36);
    d.eff = clamp(d.eff + (d.eff0 - d.eff) * 0.06 + rng.normal(0, 0.035), 0.2, 1.08);
  }
  motion(sim, d, d.lat, d.lon, age, out);
  const k = 3.6 / KM_PER_DEG;
  const la = clamp(d.lat + out[1] * k, -75, 75);
  // a storm never crosses the equator: there is no rotation to hold it together
  d.lat = d.hem * Math.max(2, d.hem * la);
  d.lon = wrapLon(d.lon + (out[0] * k) / cosDeg(d.lat));
  d.head = bearingDeg(0, 0, out[1] / 10, out[0] / 10);
  ev.params.headingDeg = Math.round(d.head);
  const i = grid.index(d.lat, d.lon), lf = L.landFrac[i] / 255;
  const prev = d.V;
  d.V = clamp(intensify(sim, d.V, d.lat, sim.fields.temp[i], lf, d.eff), 5, 96);
  if (d.V > d.vMax) { d.vMax = d.V; }
  sizes(d);
  refresh(sim, ev);

  const onLand = lf > 0.5;
  if (onLand && !d.onLand && prev >= 17.5) landfall(sim, ev);
  if (onLand !== !!d.onLand) d.onLand = onLand ? 1 : 0;

  const cat = saffirSimpson(d.V);
  if (cat !== d.cat) {
    if (cat >= 0 && (cat > d.cat || cat >= 1)) sim.events.log(ev, 'category', { from: d.cat, to: cat, windMs: Math.round(d.V) });
    d.cat = cat;
  }
  impacts(sim, ev);

  // ---- life cycle
  const ph = ev.phase;
  if (ph === 'forecast' && d.V >= 17.5) sim.events.setPhase(ev, 'onset');
  else if (ph === 'onset' && (d.V < 0.985 * d.vMax || d.V >= 0.94 * potential(sim.fields.temp[i]) * d.eff && age > 24)) sim.events.setPhase(ev, 'peak');
  else if (ph === 'peak' && d.V < 0.8 * d.vMax) sim.events.setPhase(ev, 'decay');
  else if (ph === 'decay' && d.V > 0.97 * d.vMax) sim.events.setPhase(ev, 'peak');
  const wind = clamp(0.05 + (d.V - 17) / 170, 0.03, 0.45);
  const closeness = clamp(1 - L.coastDistKm[i] / 900, 0.35, 1);
  ev.severity = clamp(Math.max(wind * closeness, impactSeverity(ev)), 0.02, 0.97);

  if (age % 6 === 0) {
    d.track.push([sim.tick, Math.round(d.lat * 100) / 100, Math.round(d.lon * 100) / 100, Math.round(d.V)]);
    forecast(sim, ev);
  }
  d.weak = d.V < 15.5 && (ph !== 'forecast' || age > 60) ? d.weak + 1 : 0;
  if (d.weak >= 6 || Math.abs(d.lat) > 56 || age > 24 * 32) {
    sim.events.log(ev, 'dissipated', { maxWindMs: Math.round(d.vMax), landfalls: ev.params.landfalls });
    d.forecast = [];
    ev.radiusKm = Math.round(Math.max(60, d.gale));
    finish(sim, ev);
  }
}

function basinOf(lat, lon) {
  for (let b = 0; b < BASINS.length; b++) {
    const [s, n, w, e] = BASINS[b].box;
    const pad = 12;
    if (lat > 0 !== n > 0) continue;
    if (lat >= s - pad && lat <= n + pad && (lon >= w && lon <= e || lon + 360 >= w && lon + 360 <= e)) return b;
  }
  return lat >= 0 ? (lon > -100 && lon < 20 ? 2 : lon < -100 ? 1 : 0) : (lon > 20 && lon < 100 ? 4 : 6);
}

function create(sim, st, o) {
  const b = basinOf(o.lat, o.lon), B = BASINS[b], rng = o.rng;
  let name = o.name;
  if (!name) { name = B.names[st.nameIdx[b] % B.names.length]; st.nameIdx[b]++; }
  const d = {
    basin: B.id, hem: o.lat >= 0 ? 1 : -1, lat: o.lat, lon: o.lon, V: o.V, vMax: o.V, cat: saffirSimpson(o.V),
    eff0: o.eff, eff: o.eff, size: o.size, wet: rng.range(0.75, 1.35), rmw: 40, gale: 100, head: o.head,
    du: rng.normal(0, 0.8), dv: rng.normal(0, 0.6), hw: 0, hu: 0, hv: 0, born: sim.tick, onLand: 0, weak: 0, maxSurge: 0,
    track: [[sim.tick, Math.round(o.lat * 100) / 100, Math.round(o.lon * 100) / 100, Math.round(o.V)]], forecast: [],
  };
  if (o.speed) {
    d.hw = 1; d.hu = o.speed * dsin(o.head * DEG2RAD); d.hv = o.speed * dcos(o.head * DEG2RAD); d.du = 0; d.dv = 0;
  }
  sizes(d);
  const ev = sim.events.create('tropical_cyclone', {
    lat: o.lat, lon: o.lon, cause: o.cause, name, phase: o.V >= 17.5 ? 'onset' : 'forecast', severity: 0.05, radiusKm: d.gale,
    params: { ...(o.params || {}), category: Math.max(0, d.cat), maxWindMs: o.V, pressureHpa: pressureOf(o.V), radiusKm: d.gale, headingDeg: o.head, name, landfalls: 0 },
    data: d,
  });
  refresh(sim, ev);
  ev.severity = clamp(0.05 + (d.V - 17) / 170, 0.03, 0.45);
  forecast(sim, ev);
  return ev;
}

function genesis(sim, st) {
  const S = sim.world.derived[ID], grid = sim.world.grid, temp = sim.fields.temp, rng = sim.rng(ID);
  const rate = naturalRate(sim);
  const { a, b: mb, f } = monthPos(sim.yearFrac);
  const enso = sim.has(CLIMATE_ID) ? ensoIndex(sim) : 0;
  const live = sim.events.ofType('tropical_cyclone').filter(isLive);
  // a third of the basins' cells is looked at each day, enough for a daily rate
  for (let b = 0; b < BASINS.length; b++) {
    const B = BASINS[b], share = S.share[b][a] * (1 - f) + S.share[b][mb] * f;
    if (share <= 0) continue;
    const list = S.cells[b], par = Math.floor(sim.tick / 24) % 3;
    let sum = 0;
    for (let q = par; q < list.length; q += 3) sum += genesisIndex(temp[list[q]], grid.latOf(list[q]));
    const ratio = clamp((3 * sum) / (S.normal[b][a] * (1 - f) + S.normal[b][mb] * f), 0, 2.5);
    const lambda = ((B.perYear * share * 12) / 365.25) * ratio * clamp(1 + B.enso * enso, 0.3, 1.8) * rate;
    if (!rng.chance(1 - dexp(-lambda)) || sum <= 0) continue;
    let r = rng.next() * sum, cell = -1;
    for (let q = par; q < list.length; q += 3) { r -= genesisIndex(temp[list[q]], grid.latOf(list[q])); if (r < 0) { cell = list[q]; break; } }
    if (cell < 0) continue;
    const lat = grid.latOf(cell) + rng.range(-0.5, 0.5), lon = wrapLon(grid.lonOf(cell) + rng.range(-0.5, 0.5));
    // two storms cannot form next to each other
    if (live.some((e) => haversineKm(e.lat, e.lon, lat, lon) < 900)) continue;
    // most storms fight shear and dry air; a few get everything they need
    const u = rng.next(), eff = 0.42 + 0.62 * dpow(u, 0.75);
    live.push(create(sim, st, { lat, lon, V: rng.range(12.5, 15.5), eff, size: rng.range(0.7, 1.35), head: 290, rng }));
  }
}

export default {
  id: ID,
  version: 1,
  cadence: 1,
  eventTypes: ['tropical_cyclone'],
  buildStatic,

  init: () => ({ nameIdx: BASINS.map(() => 0) }),

  step(sim, st) {
    if (sim.tick % 24 === 0 && naturalRate(sim) > 0) genesis(sim, st);
    for (const ev of sim.events.ofType('tropical_cyclone')) if (isLive(ev) && ev.data.born < sim.tick) advance(sim, ev);
  },

  spawn(sim, st, params, opts) {
    const rng = sim.rng(ID + '.sandbox');
    let { lat, lon } = opts;
    if (lat === undefined || lon === undefined) {
      const S = sim.world.derived[ID], N = sim.dayOfYear > 120 && sim.dayOfYear < 330, list = S.cells[N ? 0 : 4];
      const c = list.length ? list[rng.int(list.length)] : -1;
      if (c < 0) return null;
      lat = sim.world.grid.latOf(c); lon = sim.world.grid.lonOf(c);
    }
    if (Math.abs(lat) > 50) return null;                 // no tropical cyclone in polar waters
    if (Math.abs(lat) < 3) lat = lat < 0 ? -3 : 3;
    const cat = params.category === undefined ? 3 : Math.round(params.category);
    const V = CATEGORY_WIND[cat];
    const head = params.headingDeg ?? (lat >= 0 ? 295 : 245);
    const i = sim.world.grid.index(lat, lon);
    // a storm called up at full strength is one of the well-ventilated ones
    const eff = clamp((V + 2) / Math.max(30, potential(sim.fields.temp[i])), 0.55, 1.05);
    let size = rng.range(0.95, 1.2);
    if (typeof params.sizeFactor === 'number') size = clamp(params.sizeFactor, 0.6, 2);
    return create(sim, st, {
      lat, lon, V, eff, size, head, speed: rng.range(5.2, 6.2), cause: opts.cause,
      name: opts.name || params.name || '', params, rng,
    });
  },

  queries: {
    /** Active storms with past track and forecast cone: [tick, lat, lon, wind m/s, cone radius km]. */
    tracks: (sim) => sim.events.ofType('tropical_cyclone').filter(isLive).map((e) => ({ id: e.id, name: e.name, basin: e.data.basin, track: e.data.track, forecast: e.data.forecast })),
  },
  metrics: {
    'cyclone.active': (sim) => { let k = 0; for (const e of sim.events.active) if (e.type === 'tropical_cyclone' && isLive(e)) k++; return k; },
  },
  archiveEvent: (sim, st, ev) => {
    const d = ev.data;
    return { track: d.track, basin: d.basin, peakWindMs: Math.round(d.vMax * 10) / 10, maxCategory: Math.max(0, saffirSimpson(d.vMax)), maxSurgeM: Math.round(d.maxSurge * 10) / 10 };
  },
};
