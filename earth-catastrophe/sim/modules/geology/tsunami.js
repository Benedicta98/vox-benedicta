// Tsunamis: the wave travels at shallow-water speed √(g·h) over the real bathymetry (shortest
// travel-time paths on the ocean grid), loses height by spreading, by bending around land and
// over wide shelves, is steered by the strike of the rupture, and floods coasts on arrival.
//
// The propagation is solved once, when the wave starts; the hourly step only applies the
// arrivals that are due, so a tsunami in transit costs next to nothing.

import { KM_PER_DEG, bearingDeg, destination, haversineKm, DEG } from '../../core/geo.js';
import { clamp, dexp, dlog, dlog10, dpow, dsin } from '../../core/dmath.js';
import { cityRadiusKm, exposed, finishEvent, finishThreats, forLive, hasPoint, impactSeverity, isSea, nearestCell } from './common.js';

export const TSUNAMI_ID = 'geology.tsunami';
const SHOALING = 2.5;      // run-up per metre of wave height offshore
const MIN_RUNUP = 0.4;     // m; below this a coast does not notice
const COAST_KM = 110;      // length of coast in one grid cell

/** How far inland a run-up of R metres floods flat land, km. */
const inundationKm = (R) => Math.min(12, 0.07 * dpow(R, 1.33));

function buildStatic(world) {
  const grid = world.grid, L = world.layers, n = grid.size;
  const sea = new Uint8Array(n);
  /** Hours to cross one km. */
  const slow = new Float64Array(n);
  const shelf = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (!isSea(world, i)) continue;
    sea[i] = 1;
    const depth = Math.max(25, -L.elevation[i]);
    slow[i] = 1 / (3.6 * Math.sqrt(9.81 * depth));
    if (depth < 70) shelf[i] = 1;
  }
  const seaNear = (cell) => {
    if (sea[cell]) return cell;
    let best = -1;
    grid.forNeighbors(cell, (j) => { if (sea[j] && (best < 0 || L.elevation[j] < L.elevation[best])) best = j; }, true);
    return best;
  };
  // Bays and inland seas are sheltered: share of open water around the coastal sea cell.
  const openness = (cell) => {
    const row = (cell / grid.w) | 0, col = cell % grid.w;
    let open = 0;
    for (let a = -2; a <= 2; a++) {
      const r = Math.min(grid.h - 1, Math.max(0, row + a));
      for (let b = -2; b <= 2; b++) open += sea[r * grid.w + ((col + b + grid.w) % grid.w)];
    }
    return 0.35 + 0.65 * Math.min(1, open / 16);
  };
  const cells = [], cellSea = [], cities = [], citySea = [], cityOpen = [];
  for (let i = 0; i < n; i++) {
    if (L.landFrac[i] === 0) continue;
    const s = seaNear(i);
    if (s >= 0) { cells.push(i); cellSea.push(s); }
  }
  for (const c of world.cities) {
    if (!c.coastal) continue;
    // the sea on the city's own side of the land
    const home = world.cityCell[c.id];
    let s = -1, bestD = Infinity;
    const look = (j) => {
      if (!sea[j]) return;
      const d = haversineKm(c.lat, c.lon, grid.latOf(j), grid.lonOf(j));
      if (d < bestD) { bestD = d; s = j; }
    };
    look(home);
    if (s < 0) grid.forNeighbors(home, look, true);
    // The grid cannot see a bay; the data pack's `seaOpen` (share of directions with open ocean) can.
    const bay = typeof c.seaOpen === 'number' ? clamp(0.12 + 2.2 * c.seaOpen, 0.12, 1) : 1;
    if (s >= 0) { cities.push(c.id); citySea.push(s); cityOpen.push(openness(s) * bay); }
  }
  return {
    sea, slow, shelf, cells, cellSea, cities, citySea, cityOpen,
    work: { hours: new Float64Array(n), dist: new Float32Array(n), shelfKm: new Float32Array(n), done: new Uint8Array(n) },
    cache: { id: -1, map: null },
  };
}

/** Wave height left after `d` km: line sources (faults) lose less than point sources. */
function spreading(d, src) {
  const x = src.radiusKm / (src.radiusKm + d);
  return src.line ? dpow(x, 0.75) : x;
}

/** Dijkstra from the source cells; stops where the wave has become insignificant. */
function propagate(world, S, src) {
  const { hours, dist, shelfKm, done } = S.work;
  const grid = world.grid, w = grid.w, h = grid.h;
  hours.fill(Infinity); dist.fill(0); shelfKm.fill(0); done.fill(0);
  const heapT = [], heapI = [];
  const push = (t, i) => {
    let k = heapT.length;
    heapT.push(t); heapI.push(i);
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heapT[p] < t || (heapT[p] === t && heapI[p] <= i)) break;
      heapT[k] = heapT[p]; heapI[k] = heapI[p]; k = p;
    }
    heapT[k] = t; heapI[k] = i;
  };
  const pop = () => {
    const i = heapI[0], t = heapT.pop(), j = heapI.pop(), n = heapT.length;
    if (n > 0) {
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= n) break;
        if (c + 1 < n && (heapT[c + 1] < heapT[c] || (heapT[c + 1] === heapT[c] && heapI[c + 1] < heapI[c]))) c++;
        if (t < heapT[c] || (t === heapT[c] && j < heapI[c])) break;
        heapT[k] = heapT[c]; heapI[k] = heapI[c]; k = c;
      }
      heapT[k] = t; heapI[k] = j;
    }
    return i;
  };
  for (const c of src.cells) { hours[c] = 0; push(0, c); }
  const relax = (i, j, km) => {
    if (!S.sea[j] || done[j]) return;
    const t = hours[i] + km * 0.5 * (S.slow[i] + S.slow[j]);
    if (t >= hours[j]) return;
    hours[j] = t; dist[j] = dist[i] + km;
    shelfKm[j] = shelfKm[i] + (S.shelf[j] ? km : 0);
    push(t, j);
  };
  const limit = MIN_RUNUP / 2 / SHOALING;
  while (heapT.length) {
    const i = pop();
    if (done[i]) continue;
    done[i] = 1;
    if (src.amplitudeM * spreading(dist[i], src) * dexp(-shelfKm[i] / 700) < limit) continue;
    const r = (i / w) | 0, c = i % w;
    const ew = grid.rowCellWidthKm[r], ns = KM_PER_DEG * grid.cellDeg, dg = Math.sqrt(ew * ew + ns * ns);
    const cw = c === 0 ? w - 1 : c - 1, ce = c === w - 1 ? 0 : c + 1;
    relax(i, r * w + cw, ew); relax(i, r * w + ce, ew);
    if (r > 0) { relax(i, i - w, ns); relax(i, (r - 1) * w + cw, dg); relax(i, (r - 1) * w + ce, dg); }
    if (r < h - 1) { relax(i, i + w, ns); relax(i, (r + 1) * w + cw, dg); relax(i, (r + 1) * w + ce, dg); }
  }
}

/** Describes the source: cells, effective radius, line or point, strike. */
function describeSource(world, S, params, lat, lon, cell, cause) {
  const amplitudeM = params.sourceAmplitudeM;
  const src = { amplitudeM, lat, lon, cells: [cell], radiusKm: 30, line: false, strike: -1 };
  if (params.source === 'earthquake') {
    src.line = true;
    let len;
    const q = cause && cause.type === 'earthquake' ? cause.data : null;
    if (q && q.rupture) {
      len = q.lengthKm; src.strike = q.strike;
      const steps = Math.min(30, Math.ceil(len / 60));
      for (let k = 0; k <= steps; k++) {
        const p = destination(q.rupture.lat1, q.rupture.lon1, bearingDeg(q.rupture.lat1, q.rupture.lon1, q.rupture.lat2, q.rupture.lon2), (len * k) / steps);
        const c = world.grid.index(p[0], p[1]);
        if (S.sea[c] && !src.cells.includes(c)) src.cells.push(c);
      }
    } else {
      const m = clamp((dlog10(Math.min(amplitudeM, 12) / 0.33) + 4.8) / 0.69, 6.5, 9.5);
      len = dpow(10, 0.59 * m - 2.44);
    }
    src.radiusKm = clamp(0.35 * len, 25, 350);
  } else if (params.source === 'impact') {
    // distance at which the collapsing cavity's wave has the (capped) source amplitude
    src.radiusKm = cause && cause.data.waveRadiusKm > 0 ? cause.data.waveRadiusKm : clamp(0.03 * amplitudeM, 2, 60);
  } else src.radiusKm = clamp(3 + 0.12 * amplitudeM, 3, 25); // slides and caldera collapse: steep, short waves
  return src;
}

function spawn(sim, st, params, opts) {
  const world = sim.world, S = world.derived[TSUNAMI_ID];
  const rng = sim.rng(TSUNAMI_ID);
  if (!hasPoint(opts)) {
    if (!S.cells.length) return null;
    const c = S.cellSea[rng.int(S.cells.length)];
    opts = { ...opts, lat: world.grid.latOf(c), lon: world.grid.lonOf(c) };
  }
  const cell = nearestCell(world, opts.lat, opts.lon, 300, (c) => S.sea[c] === 1);
  if (cell < 0) return null; // no sea here
  const here = world.grid.index(opts.lat, opts.lon) === cell;
  const lat = here ? opts.lat : world.grid.latOf(cell), lon = here ? opts.lon : world.grid.lonOf(cell);
  const p = {
    sourceAmplitudeM: params.sourceAmplitudeM !== undefined ? params.sourceAmplitudeM : Math.round(rng.range(2, 8) * 10) / 10,
    source: params.source || 'earthquake', maxRunupM: 0, coastsHit: 0,
  };
  const src = describeSource(world, S, p, lat, lon, cell, opts.cause);
  propagate(world, S, src);

  // ---- expected arrivals -----------------------------------------------------------------------
  const { hours, dist, shelfKm } = S.work;
  const out = [];
  const consider = (kind, id, sc, shelter) => {
    const h = hours[sc];
    if (h === Infinity) return;
    const d = Math.max(30, dist[sc]);
    let a = p.sourceAmplitudeM * spreading(d, src) * dexp(-shelfKm[sc] / 700);
    if (a * SHOALING * 2 < MIN_RUNUP) return;
    const clat = world.grid.latOf(sc), clon = world.grid.lonOf(sc);
    const direct = haversineKm(lat, lon, clat, clon);
    if (d > 500 && direct < d) { const q = direct / d; a *= q * q; } // energy lost bending around land
    if (src.strike >= 0 && direct > src.radiusKm) {
      const off = Math.abs(dsin((bearingDeg(lat, lon, clat, clon) - src.strike) * DEG)); // 1 = broadside
      a *= 1 - 0.6 * (1 - off) * clamp(direct / (6 * src.radiusKm), 0, 1);
    }
    const R = Math.min(a * shelter * SHOALING * dexp(clamp(rng.normal(0, 0.35), -0.8, 0.8)), 2.5 * p.sourceAmplitudeM); // bays and headlands
    if (R < MIN_RUNUP) return;
    out.push([Math.max(1, Math.ceil(h)), kind, id, R]);
  };
  for (let i = 0; i < S.cities.length; i++) consider(0, S.cities[i], S.citySea[i], S.cityOpen[i]);
  for (let i = 0; i < S.cells.length; i++) consider(1, S.cells[i], S.cellSea[i], 1);
  out.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);

  const n = out.length;
  const data = { eta: new Int32Array(n), kind: new Uint8Array(n), id: new Int32Array(n), runup: new Float32Array(n), next: 0, firstLog: 0, peak: 0, cells: src.cells, radiusKm: src.radiusKm, line: src.line };
  let far = 0, peakR = 0;
  for (let i = 0; i < n; i++) {
    data.eta[i] = sim.tick + out[i][0]; data.kind[i] = out[i][1]; data.id[i] = out[i][2]; data.runup[i] = out[i][3];
    if (out[i][3] > peakR) { peakR = out[i][3]; data.peak = data.eta[i]; }
  }
  for (let i = 0; i < hours.length; i++) if (S.work.done[i] && dist[i] > far) far = dist[i];
  data.farKm = Math.round(far);
  data.expectedRunupM = Math.round(peakR * 10) / 10;

  const ev = sim.events.create('tsunami', {
    lat, lon, params: p, cause: opts.cause, name: opts.name, phase: 'forecast',
    severity: clamp(0.05 + 0.16 * dlog10(1 + peakR), 0.05, 0.35), radiusKm: Math.round(src.radiusKm), data,
  });
  st.live.push(ev.id);
  st.count++;
  refreshThreats(sim, ev);
  sim.events.log(ev, 'generated', { amplitudeM: p.sourceAmplitudeM });
  return ev;
}

/** Share of a city that lies within reach of the wave. */
function floodedShare(sim, city, R) {
  const c = sim.world.cities[city];
  const wall = 5 * sim.world.resilience[c.country]; // height of the coastal defences, m
  const inland = inundationKm(Math.max(0, R - wall)) / (2 * cityRadiusKm(c.pop));
  return clamp(inland, 0, 0.9) * dexp(-Math.max(0, c.elev - 2) / (3 + 0.8 * R));
}

function refreshThreats(sim, ev) {
  const D = ev.data, list = [];
  for (let i = D.next; i < D.eta.length; i++) {
    if (D.kind[i] !== 0) continue;
    const c = sim.world.cities[D.id[i]], R = D.runup[i];
    const share = floodedShare(sim, D.id[i], R);
    const level = share < 0.0005 ? 0 : clamp((dlog(1 + R) / 3.2) * Math.sqrt(dexp(-Math.max(0, c.elev - 2) / (3 + 0.8 * R))), 0, 1);
    if (level >= 0.05) list.push({ city: D.id[i], eta: D.eta[i], level: Math.round(level * 100) / 100, hazard: 'tsunami' });
  }
  ev.threats = finishThreats(list);
}

function arrive(sim, ev, i) {
  const D = ev.data, R = D.runup[i], id = D.id[i];
  const flow = 0.6 * R; // typical depth in the flooded strip
  if (D.kind[i] === 0) {
    const share = floodedShare(sim, id, R);
    if (share < 0.0005) return;
    const res = sim.impact.city(ev, 'tsunami', id, flow, exposed('tsunami', share));
    if (res && (R >= 3 || res.deaths >= 10)) sim.events.log(ev, 'arrival', { city: id, runupM: Math.round(R * 10) / 10 });
    return;
  }
  const world = sim.world;
  const land = world.grid.cellAreaKm2(id) * (world.layers.landFrac[id] / 255);
  const share = clamp((inundationKm(R) * COAST_KM * 0.6) / Math.max(land, 200), 0, 0.35);
  // Villages have no alert level of their own: where people are prepared and the wave takes long, most get away.
  const told = world.resilience[Math.max(0, world.layers.country[id])] * clamp(0.3 + 0.35 * (sim.tick - ev.startTick), 0, 1);
  sim.impact.cell(ev, 'tsunami', id, flow, exposed('tsunami', share, 1 - 0.85 * told));
  const F = sim.fields.flood;
  F[id] = Math.max(F[id], Math.min(4, 0.25 * R)); // the flood module drains it
  ev.params.coastsHit++;
}

function step(sim, st) {
  if (!st.live.length) return;
  forLive(sim, st.live, (ev) => {
    const D = ev.data, n = D.eta.length, from = D.next;
    while (D.next < n && D.eta[D.next] <= sim.tick) {
      const i = D.next++;
      arrive(sim, ev, i);
      if (D.runup[i] > ev.params.maxRunupM) ev.params.maxRunupM = Math.round(D.runup[i] * 10) / 10;
    }
    const age = sim.tick - ev.startTick;
    ev.radiusKm = Math.round(Math.max(D.radiusKm, Math.min(D.farKm, 680 * age)));
    if (D.next > from) {
      if (ev.phase === 'forecast') sim.events.setPhase(ev, 'onset');
      ev.severity = clamp(Math.max(ev.severity, impactSeverity(ev)), 0, 1);
      refreshThreats(sim, ev);
    }
    if (ev.phase === 'onset' && sim.tick > ev.phaseTick && sim.tick >= D.peak) sim.events.setPhase(ev, 'peak');
    else if (ev.phase === 'peak' && sim.tick >= D.peak + 4) sim.events.setPhase(ev, 'decay');
    // Oscillations go on for half a day after the last front.
    const last = n ? D.eta[n - 1] : ev.startTick;
    if (D.next >= n && sim.tick >= last + 12) { finishEvent(sim, ev); return false; }
    return true;
  });
}

export default {
  id: TSUNAMI_ID,
  version: 1,
  cadence: 1,
  eventTypes: ['tsunami'],
  buildStatic,
  init: () => ({ live: [], count: 0 }),
  step,
  spawn,
  archiveEvent: (sim, st, ev) => ({ cells: ev.data.cells, radiusKm: ev.data.radiusKm, line: ev.data.line }),
  queries: {
    /** Expected and past arrivals of one tsunami: [{ city | cell, eta, runupM, arrived }], earliest first. */
    arrivals(sim, st, { event }) {
      const ev = sim.events.get(event);
      if (!ev || ev.type !== 'tsunami' || !ev.data.eta) return [];
      const D = ev.data, out = [];
      for (let i = 0; i < D.eta.length; i++) {
        out.push({ [D.kind[i] === 0 ? 'city' : 'cell']: D.id[i], eta: D.eta[i], runupM: D.runup[i], arrived: i < D.next });
      }
      return out;
    },
    /** Travel-time map of one tsunami: hours after its start per grid cell, -1 where it does not go (cached). */
    travelTime(sim, st, { event }) {
      const ev = sim.events.get(event);
      if (!ev || ev.type !== 'tsunami' || !ev.data.cells) return null;
      const S = sim.world.derived[TSUNAMI_ID];
      if (S.cache.id === ev.id && S.cache.sim === sim) return S.cache.map;
      propagate(sim.world, S, { amplitudeM: ev.params.sourceAmplitudeM, cells: ev.data.cells, radiusKm: ev.data.radiusKm, line: ev.data.line });
      const map = new Float32Array(sim.world.grid.size);
      for (let i = 0; i < map.length; i++) map[i] = S.work.hours[i] === Infinity ? -1 : S.work.hours[i];
      S.cache = { id: ev.id, sim, map };
      return map;
    },
  },
};
