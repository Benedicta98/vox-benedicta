// Volcanic eruptions: activity of the real volcanoes, unrest → climax → waning, ash carried by
// the wind on the grid (coarse ash falls out near the vent, fine ash crosses continents),
// pyroclastic flows, stratospheric sulphate cooling, and the cascades into lahars, tsunamis
// and wildfires.

import { DEG, wrapLon, haversineKm } from '../../core/geo.js';
import { PI, clamp, dexp, dlog10, dpow, dsin, gauss, smoothstep } from '../../core/dmath.js';
import {
  cityRadiusKm, finishEvent, finishThreats, forLive, hasPoint, impactSeverity, isSea, nearestCell, pickCumulative,
} from './common.js';

export const VOLCANO_ID = 'geology.volcano';

//                    VEI  0  1  2    3     4     5      6      7       8
const RATE = [0, 0, 5, 2.6, 0.65, 0.085, 0.014, 0.0017, 0.00002]; // eruptions per year
const RATE_SUM = RATE.reduce((a, b) => a + b, 0);
const PLUME = [0.5, 2, 5, 10, 17, 25, 33, 41, 46];                // km
const REACH = [0, 0.5, 1, 3, 6, 10, 18, 45, 110];                 // pyroclastic flows, km
const ASH_ZONE = [0, 5, 15, 35, 70, 160, 320, 650, 1300];         // km with serious ash fall
const COOLING = [0, 0, 0, 0.002, 0.02, 0.09, 0.45, 1.3, 5];       // °C, global mean, at full aerosol load
const SEVERITY = [0.02, 0.04, 0.08, 0.15, 0.3, 0.48, 0.66, 0.84, 0.97];
const CLIMAX_SHARE = 0.65;   // share of the magma erupted during the climax
const COARSE = 0.45, FINE = 0.04; // shares of the bulk volume that travel on the grid
const STEP_H = 3;            // hours per ash transport step
const EPS = 2e-6;            // mm; thinner than this counts as clean air

function buildStatic(world) {
  const cum = [], cumBig = [];
  let s = 0, sb = 0;
  for (const v of world.volcanoes) {
    const cell = world.grid.index(v.lat, v.lon);
    const d = world.layers.boundaryDistKm[cell], t = world.layers.boundaryType[cell];
    const arc = t === 1 ? dexp(-d / 350) : t === 2 ? 0.25 * dexp(-d / 300) : t === 3 ? 0.5 * dexp(-d / 200) : 0.2 * dexp(-d / 200);
    let k = 0.05 + arc;
    if (v.kind === 'stratovolcano') k *= 2.2;
    else if (v.kind === 'shield volcano') k = k * 1.5 + 0.2;
    else if (v.kind === 'complex volcano' || v.kind === 'caldera' || v.kind === 'subglacial volcano') k *= 2;
    s += k;
    cum.push(s);
    sb += (0.05 + arc) * (v.kind === 'supervolcano' || v.kind === 'caldera' ? 12 : v.kind === 'shield volcano' ? 0.1 : 1);
    cumBig.push(sb);
  }
  const n = world.grid.size, h = world.grid.h;
  // High-altitude winds: westerly jets in the middle latitudes, easterlies in the tropics.
  const jet = new Float64Array(h);
  for (let r = 0; r < h; r++) {
    const a = Math.abs(world.grid.latOfRow(r));
    jet[r] = 17 * gauss(a - 43, 14) - 7 * gauss(a, 12);
  }
  return { cum, cumBig, jet, coarse2: new Float32Array(n), fine2: new Float32Array(n), wave: new Float64Array(world.grid.w), cache: {} };
}

// ---- occurrence ---------------------------------------------------------------------------------

function daily(sim, st) {
  // sulphate forms over weeks; the climate module decays the total
  if (st.sulphur > 0) {
    const d = st.sulphur < 1e-5 ? st.sulphur : st.sulphur * 0.045;
    sim.globals.aerosolCooling += d;
    st.sulphur -= d;
  }
  // rain and wind remove fallen ash
  if (st.ashOnGround) {
    const A = sim.fields.ash;
    let any = false;
    for (let i = 0; i < A.length; i++) {
      if (A[i] === 0) continue;
      const v = A[i] * 0.994;
      if (v > 0.002) { A[i] = v; any = true; } else A[i] = 0;
    }
    st.ashOnGround = any;
  }
  if (!sim.config.naturalHazards || !(sim.config.hazardRate > 0)) return;
  const world = sim.world, S = world.derived[VOLCANO_ID];
  if (!S.cum.length) return;
  const rng = sim.rng(VOLCANO_ID);
  let n = rng.poisson((RATE_SUM / 365.25) * sim.config.hazardRate);
  while (n-- > 0) {
    const vei = rng.weighted(RATE);
    const cum = vei >= 6 ? S.cumBig : S.cum;
    const id = pickCumulative(cum, rng.next() * cum[cum.length - 1]);
    if (sim.tick < (st.rest[id] || 0)) continue; // recently erupted
    const unrestDays = rng.range(2, 6 + 5 * vei);
    start(sim, st, { vei, volcanoId: id }, {}, Math.round(unrestDays * 24));
  }
  // stress changes of great earthquakes can wake volcanoes that are close to erupting
  for (let i = 0; i < st.stirred.length; i++) {
    const q = st.stirred[i];
    if (sim.tick > q.until) { st.stirred.splice(i--, 1); continue; }
    if (!rng.chance(0.0006 * sim.config.hazardRate)) continue;
    let best = -1, bestD = 500;
    for (const v of world.volcanoes) {
      const d = haversineKm(q.lat, q.lon, v.lat, v.lon) * (0.4 + rng.next());
      if (d < bestD && sim.tick >= (st.rest[v.id] || 0)) { bestD = d; best = v.id; }
    }
    if (best >= 0) start(sim, st, { vei: rng.chance(0.2) ? 3 : 2, volcanoId: best }, { cause: sim.events.get(q.id) }, rng.int(48, 400));
  }
}

// ---- start of an eruption -----------------------------------------------------------------------

function spawn(sim, st, params, opts) {
  // `unrestDays` gives a scripted eruption the warning time real volcanoes usually give.
  return start(sim, st, params, opts, params.unrestDays > 0 ? Math.round(params.unrestDays * 24) : 0);
}

function start(sim, st, params, opts, unrestH) {
  const world = sim.world, S = world.derived[VOLCANO_ID], rng = sim.rng(VOLCANO_ID + '.source');
  let volcanoId = Number.isInteger(params.volcanoId) && world.volcanoes[params.volcanoId] ? params.volcanoId : -1;
  if (volcanoId < 0) {
    if (hasPoint(opts)) {
      let bestD = 100;
      for (const v of world.volcanoes) {
        if (Math.abs(v.lat - opts.lat) > 1) continue;
        const d = haversineKm(opts.lat, opts.lon, v.lat, v.lon);
        if (d < bestD) { bestD = d; volcanoId = v.id; }
      }
    } else if (S.cum.length) volcanoId = pickCumulative(S.cum, rng.next() * S.cum[S.cum.length - 1]);
    else return null;
  }
  const v = volcanoId >= 0 ? world.volcanoes[volcanoId] : null; // otherwise a new vent opens here
  const lat = v ? v.lat : opts.lat, lon = v ? v.lon : opts.lon;
  const vei = params.vei !== undefined ? clamp(Math.round(params.vei), 1, 8) : Math.max(2, rng.weighted(RATE));
  const durationDays = params.durationDays !== undefined ? Math.max(1, params.durationDays)
    : Math.round(clamp(rng.exp(1 / (12 + 6 * vei)), 2, 300) * 10) / 10;
  const D = Math.round(durationDays * 24);
  const p = { vei, durationDays, plumeKm: 0, volcanoName: v ? v.name : '' };
  if (v) p.volcanoId = volcanoId;

  const t0 = sim.tick + unrestH;
  const climaxAt = t0 + Math.max(3, Math.min(48, Math.round(0.12 * D)));
  const climaxH = Math.max(3, Math.min(vei >= 6 ? 20 : vei >= 4 ? 9 : 6, Math.round(0.5 * D)));
  const ev = sim.events.create('volcanic_eruption', {
    lat, lon, params: p, cause: opts.cause, name: opts.name || (v ? v.name : ''), phase: unrestH > 0 ? 'forecast' : 'onset',
    severity: unrestH > 0 ? 0.3 * SEVERITY[vei] : 0.6 * SEVERITY[vei], radiusKm: Math.max(5, REACH[vei]),
    data: { t0, end: t0 + D, climaxAt, climaxH, erupted: 0, volumeKm3: dpow(10, vei - 4.6), elev: v ? v.elev : Math.max(0, world.elevationAt(lat, lon)), climaxDone: false },
  });
  st.live.push(ev.id);
  if (v) st.rest[volcanoId] = ev.data.end + 24 * 365;
  forecast(sim, ev);
  sim.events.log(ev, unrestH > 0 ? 'unrest' : 'eruption_start', { vei });
  return ev;
}

/** Places that the climax is expected to reach. */
function forecast(sim, ev) {
  const vei = ev.params.vei, reach = REACH[vei], zone = ASH_ZONE[vei], list = [];
  if (vei >= 3) {
    sim.world.forCitiesWithin(ev.lat, ev.lon, zone, (city, d) => {
      const flow = d < 1.6 * reach;
      const level = flow ? clamp(1.1 - 0.45 * (d / reach), 0.4, 1) : clamp((0.1 + 0.07 * (vei - 2)) * (1.1 - d / zone), 0.03, 0.6);
      list.push({ city, eta: ev.data.climaxAt + (flow ? 0 : Math.ceil(d / 45)), level: Math.round(level * 100) / 100, hazard: flow ? 'pyroclastic' : 'ashfall' });
    });
  }
  ev.threats = finishThreats(list);
}

// ---- life of an eruption ------------------------------------------------------------------------

/** Share of the magma erupted by `tick`. */
function eruptedBy(D, tick) {
  if (tick <= D.t0) return 0;
  const slow = clamp((tick - D.t0) / (D.end - D.t0), 0, 1);
  return (1 - CLIMAX_SHARE) * slow + CLIMAX_SHARE * smoothstep(D.climaxAt, D.climaxAt + D.climaxH, tick);
}

function evolve(sim, st, ev) {
  const D = ev.data, vei = ev.params.vei, tick = sim.tick;
  if (ev.phase === 'forecast') {
    if (tick < D.t0) return true;
    sim.events.setPhase(ev, 'onset');
    sim.events.log(ev, 'eruption_start', { vei });
  }
  const inClimax = tick >= D.climaxAt && tick < D.climaxAt + D.climaxH;
  ev.params.plumeKm = Math.round(PLUME[vei] * (tick >= D.end ? 0 : inClimax ? 1 : tick < D.climaxAt ? 0.45 : 0.4) * 10) / 10;
  if (!D.climaxDone && tick >= D.climaxAt) { D.climaxDone = true; climax(sim, st, ev); }
  else if (D.climaxDone && ev.phase === 'peak' && tick >= D.climaxAt + D.climaxH) sim.events.setPhase(ev, 'decay');
  if (ev.threats.length && ev.threats[0].eta < tick) ev.threats = ev.threats.filter((t) => t.eta >= tick);
  if (tick % 6 === 0) ev.severity = Math.max(ev.severity, impactSeverity(ev));
  // keep the event alive until its ash has settled, so that late ash fall is still attributed to it
  if (tick >= D.end + 24 * Math.min(10, vei)) { finishEvent(sim, ev); return false; }
  return true;
}

function climax(sim, st, ev) {
  const world = sim.world, L = world.layers, D = ev.data, vei = ev.params.vei;
  const rng = sim.rng(VOLCANO_ID + '.cascade');
  sim.events.setPhase(ev, 'peak');
  sim.events.log(ev, 'climax', { vei, plumeKm: PLUME[vei] });
  ev.severity = Math.max(ev.severity, SEVERITY[vei]);
  // Tropical eruptions spread their sulphate over both hemispheres.
  st.sulphur += COOLING[vei] * (Math.abs(ev.lat) < 30 ? 1 : 0.65) * rng.range(0.8, 1.2);

  const reach = REACH[vei];
  if (vei >= 3) {
    world.forCitiesWithin(ev.lat, ev.lon, reach, (city, d) => {
      const I = clamp(1.25 * (1 - d / reach), 0, 1);
      const R = cityRadiusKm(world.cities[city].pop);
      const covered = clamp((reach * reach) / ((R + 0.5 * d) * (R + 0.5 * d)), 0, 1) * (d < R ? 0.6 : 1);
      sim.impact.city(ev, 'pyroclastic', city, I, { exposure: covered, lethality: 0.45 });
    });
    // Rural people: the share of each cell inside the flows. The upper flanks are thinly settled,
    // and a mountain that has rumbled for days empties its surroundings even without an order —
    // more completely where the authorities are trusted and organised.
    const leadH = sim.tick - ev.startTick;
    world.grid.forCellsWithin(ev.lat, ev.lon, Math.max(reach, 80), (cell, d) => {
      if (!(world.cellRuralPop[cell] > 0)) return;
      const own = cell === world.grid.index(ev.lat, ev.lon);
      const area = world.grid.cellAreaKm2(cell);
      const share = own ? Math.min(1, (0.5 * PI * reach * reach) / area) : d < reach ? 0.5 * (1 - d / reach) : 0;
      if (!(share > 0)) return;
      const k = world.layers.country[cell];
      const stay = 1 - clamp(leadH / 72, 0, 1) * (0.8 + 0.19 * sim.politics(k).governance);
      sim.impact.cell(ev, 'pyroclastic', cell, 1, { exposure: share, lethality: (vei >= 6 ? 0.18 : 0.12) * (1.2 - world.resilience[k]) * stay });
    });
  }

  const cell = world.grid.index(ev.lat, ev.lon);
  // Lahars: loose ash, steep slopes, and snow or rain.
  if (vei >= 4 || (vei === 3 && D.elev > 3500)) {
    const wet = clamp((sim.fields.snow[cell] > 5 || D.elev > 4000 ? 0.5 : 0) + 0.5 * sim.fields.soil[cell], 0, 1);
    if (D.elev > 900 && rng.chance(0.35 + 0.5 * wet)) {
      sim.spawn('landslide', { trigger: 'volcano', volumeMm3: rng.range(4, 25) * dpow(3, vei - 4) }, {
        lat: ev.lat + rng.range(-0.25, 0.25), lon: wrapLon(ev.lon + rng.range(-0.25, 0.25)), cause: ev,
      });
    }
  }
  // Flank or caldera collapse into the sea.
  if (nearestCell(world, ev.lat, ev.lon, 60, (c) => isSea(world, c)) >= 0) {
    const island = L.landFrac[cell] < 128;
    const chance = (vei >= 6 ? 0.75 : vei === 5 ? 0.2 : 0.02) * (island ? 1 : 0.35);
    if (rng.chance(chance)) {
      sim.spawn('tsunami', { source: 'volcano', sourceAmplitudeM: Math.min(150, rng.range(5, 12) * dpow(2, vei - 4)) }, { lat: ev.lat, lon: ev.lon, cause: ev });
    }
  }
  if (vei >= 3 && L.landFrac[cell] > 100 && Math.abs(ev.lat) < 62 && rng.chance(0.12 * (vei - 2))) {
    sim.spawn('wildfire', { ignition: 'volcanic', startSizeKm2: 2 * reach }, { lat: ev.lat, lon: ev.lon, cause: ev });
  }
}

// ---- ash on the wind ----------------------------------------------------------------------------

function emit(sim, st, ev) {
  const D = ev.data, grid = sim.world.grid;
  const f = eruptedBy(D, sim.tick);
  const dV = (f - D.erupted) * D.volumeKm3;
  D.erupted = f;
  if (!(dV > 0)) return;
  if (!st.air) {
    const n = grid.size;
    st.air = { coarse: new Float32Array(n), fine: new Float32Array(n), fall: new Float32Array(n) };
  }
  const vei = ev.params.vei;
  const own = grid.index(ev.lat, ev.lon);
  // Umbrella cloud of the great eruptions
  const r = vei >= 6 ? [130, 230, 420][vei - 6] : 0;
  const cells = [];
  if (r) grid.forCellsWithin(ev.lat, ev.lon, r, (c) => { cells.push(c); });
  if (!cells.length) cells.push(own);
  for (const c of cells) {
    const mm = ((dV / cells.length) * 1e6) / grid.cellAreaKm2(c);
    st.air.coarse[c] += mm * COARSE;
    st.air.fine[c] += mm * FINE;
  }
}

const KEEP_COARSE = dexp(-STEP_H / 8), KEEP_FINE = dexp(-STEP_H / 60);

/** Moves the airborne ash with the wind (mass-conserving forward step) and lets it settle. */
function transport(sim, st, S) {
  const grid = sim.world.grid, w = grid.w, h = grid.h;
  const { coarse, fine, fall } = st.air;
  const C2 = S.coarse2, F2 = S.fine2, wave = S.wave;
  const U = sim.fields.windU, V = sim.fields.windV, ash = sim.fields.ash;
  C2.fill(0); F2.fill(0);
  const kmStep = 3.6 * STEP_H, ns = 111.195 * grid.cellDeg;
  for (let c = 0; c < w; c++) wave[c] = dsin(3 * grid.lonOfCol(c) * DEG - sim.tick * 0.021); // meandering jet
  let mass = 0;
  for (let r = 0; r < h; r++) {
    const ew = Math.max(grid.rowCellWidthKm[r], 25), jet = S.jet[r];
    for (let c = 0; c < w; c++) {
      const i = r * w + c;
      const a = coarse[i], b = fine[i];
      if (a + b < EPS) continue;
      const x = c + (U[i] * 0.8 + jet) * kmStep / ew;
      const y = clamp(r - (V[i] * 0.8 + 6 * wave[c]) * kmStep / ns, 0, h - 1);
      const x0 = Math.floor(x), y0 = Math.floor(y);
      // Turbulence keeps at least a tenth of the mass in the neighbouring cell.
      const fx = 0.1 + 0.8 * (x - x0), fy = 0.1 + 0.8 * (y - y0);
      const c0 = ((x0 % w) + w) % w, c1 = c0 + 1 === w ? 0 : c0 + 1, r1 = Math.min(h - 1, y0 + 1);
      const j0 = y0 * w, j1 = r1 * w;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      C2[j0 + c0] += a * w00; C2[j0 + c1] += a * w10; C2[j1 + c0] += a * w01; C2[j1 + c1] += a * w11;
      F2[j0 + c0] += b * w00; F2[j0 + c1] += b * w10; F2[j1 + c0] += b * w01; F2[j1 + c1] += b * w11;
    }
  }
  const air = sim.fields.ashAir;
  for (let i = 0; i < C2.length; i++) {
    const a = C2[i], b = F2[i];
    if (a + b < EPS) { coarse[i] = 0; fine[i] = 0; if (air[i] !== 0) air[i] = 0; continue; }
    coarse[i] = a * KEEP_COARSE; fine[i] = b * KEEP_FINE;
    const drop = a - coarse[i] + b - fine[i];
    ash[i] += drop; fall[i] += drop;
    air[i] = 1 - dexp(-(fine[i] + 0.1 * coarse[i]) / 0.002);
    mass += coarse[i] + fine[i];
  }
  st.ashOnGround = true;
  return mass;
}

/** Consequences of the ash that has fallen so far in this episode. */
function ashImpacts(sim, st, erupting) {
  const world = sim.world, grid = world.grid, fall = st.air.fall, crop = sim.fields.cropStress;
  if (!erupting.length) return;
  for (let i = 0; i < fall.length; i++) {
    const mm = fall[i];
    if (mm < 0.7) continue;
    const cities = world.cellCities[i], rural = world.cellRuralPop[i] > 0;
    if (!cities && !rural) continue;
    let ev = erupting[0];
    if (erupting.length > 1) {
      let bestD = Infinity;
      for (const e of erupting) {
        const d = haversineKm(grid.latOf(i), grid.lonOf(i), e.lat, e.lon) / (1 + e.params.vei * e.params.vei);
        if (d < bestD) { bestD = d; ev = e; }
      }
    }
    if (cities) for (const c of cities) sim.impact.city(ev, 'ashfall', c, mm);
    if (rural) {
      if (mm > 20) sim.impact.cell(ev, 'ashfall', i, mm);
      if (mm > 3) crop[i] = Math.max(crop[i], clamp(0.35 * dlog10(mm / 2), 0, 0.95));
    }
  }
}

function step(sim, st) {
  const S = sim.world.derived[VOLCANO_ID];
  if (sim.tick % 24 === 0) daily(sim, st);
  if (st.live.length) forLive(sim, st.live, (ev) => evolve(sim, st, ev));
  if (sim.tick % STEP_H !== 0 || (!st.live.length && !st.air)) return;
  const erupting = [];
  for (const id of st.live) {
    const ev = sim.events.get(id);
    if (ev.phase === 'forecast') continue;
    erupting.push(ev);
    emit(sim, st, ev);
  }
  if (!st.air) return;
  const mass = transport(sim, st, S);
  if (sim.tick % 12 === 0) ashImpacts(sim, st, erupting);
  if (mass < 1e-4 && !erupting.length) {
    st.air = null;
    sim.fields.ashAir.fill(0);
  }
}

export default {
  id: VOLCANO_ID,
  version: 1,
  cadence: 1,
  eventTypes: ['volcanic_eruption'],
  buildStatic,
  // rest: { volcanoId: tick before which it does not erupt again }; stirred: recent great earthquakes
  init: () => ({ live: [], rest: {}, stirred: [], sulphur: 0, air: null, ashOnGround: false }),
  step,
  spawn,
  signals: {
    'event:created': (sim, st, { event }) => {
      if (event.type !== 'earthquake' || event.params.magnitude < 8) return;
      st.stirred.push({ id: event.id, lat: event.lat, lon: event.lon, until: sim.tick + 24 * 300 });
      if (st.stirred.length > 12) st.stirred.shift();
    },
  },
  archiveEvent: (sim, st, ev) => ({ volumeKm3: ev.data.volumeKm3, climaxAt: ev.data.climaxAt }),
  queries: {
    /** Volcanoes that are restless or erupting: [{ volcanoId, eventId, phase, vei, plumeKm, climaxAt }]. */
    activity: (sim, st) => st.live.map((id) => sim.events.get(id)).filter((e) => e && e.endTick < 0).map((e) => ({
      volcanoId: e.params.volcanoId !== undefined ? e.params.volcanoId : -1, eventId: e.id, phase: e.phase, vei: e.params.vei, plumeKm: e.params.plumeKm, climaxAt: e.data.climaxAt,
    })),
    /** Relative long-term activity of every volcano, 0..1, indexed by volcano id (static, cached). */
    hazard(sim) {
      const S = sim.world.derived[VOLCANO_ID];
      if (S.cache.hazard) return S.cache.hazard;
      const out = new Float32Array(S.cum.length);
      let max = 0;
      for (let i = 0; i < out.length; i++) { out[i] = S.cum[i] - (i ? S.cum[i - 1] : 0); if (out[i] > max) max = out[i]; }
      for (let i = 0; i < out.length; i++) out[i] /= max;
      return (S.cache.hazard = out);
    },
  },
  metrics: { 'geology.eruptions': (sim, st) => st.live.length },
};
