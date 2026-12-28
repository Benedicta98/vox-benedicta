// infrastructure.industry — hazardous industrial sites, generating plants, contamination.
//
// Sites are the power plants of the data pack plus chemical complexes (large cities) and oil
// terminals (large ports). Each kind has its own design limits against shaking, water and fire;
// limits are higher where institutions are strong (sim.politics). When a hazard exceeds what a
// site has seen so far in this episode, the *additional* failure probability is drawn once.
// Plants also trip or are damaged: `generationLoss` feeds the national electricity balance.

import { haversineKm, KM_PER_DEG } from '../../core/geo.js';
import { clamp, dexp, dcos, dpow, sigmoid, DEG2RAD } from '../../core/dmath.js';
import { activeEvent, hash01 } from './common.js';

export const INDUSTRY_ID = 'infrastructure.industry';
const STEP_H = 6;

const NUCLEAR = 0, DAM = 1, FUEL = 2, CHEMICAL = 3, OIL = 4;
const KIND_OF_SITE = ['nuclear', 'dam_failure', 'explosion', 'chemical', 'oil_spill'];

/**
 * Design limits per site kind: [threshold at governance 0, additional at governance 1].
 * mmi = shaking intensity, water = m of standing water, fire = burning share of the cell,
 * dmg = damage ratio of the nearest city (stands for blast, slides and other direct hits).
 * pMax = probability of a serious accident when far beyond the limit.
 */
export const SITE_LIMITS = [
  { mmi: [8.0, 1.4], water: [1.6, 2.6], fire: [0.6, 0.3], dmg: [0.5, 0.3], pMax: 0.4 },
  { mmi: [8.4, 1.4], water: [4.0, 3.0], fire: [9, 0], dmg: [0.8, 0.2], pMax: 0.12 },
  { mmi: [7.9, 1.3], water: [1.8, 1.5], fire: [0.35, 0.2], dmg: [0.4, 0.3], pMax: 0.07 },
  { mmi: [7.7, 1.4], water: [1.2, 1.4], fire: [0.3, 0.2], dmg: [0.35, 0.3], pMax: 0.16 },
  { mmi: [8.0, 1.3], water: [1.5, 1.5], fire: [0.35, 0.2], dmg: [0.4, 0.3], pMax: 0.2 },
];
/** Shaking / water at which a plant shuts itself down or is put out of action, and days until it is back. */
const TRIP = [
  { mmi: 6.6, water: 0.8, days: 45 }, { mmi: 8.3, water: 3.5, days: 60 }, { mmi: 7.6, water: 1.0, days: 25 },
];
/** Naturally occurring accidents per year, world-wide. */
const BACKGROUND = [0.008, 0.25, 2.0, 2.5, 0.8];
const MAX_PER_STEP = 5;

function buildStatic(world) {
  const kind = [], lat = [], lon = [], city = [], country = [], mw = [], name = [];
  const add = (k, la, lo, ci, co, m, nm) => { kind.push(k); lat.push(la); lon.push(lo); city.push(ci); country.push(co); mw.push(m); name.push(nm); };
  const near = (la, lo) => { const c = world.nearestCity(la, lo, 80); return c ? c.id : -1; };
  for (const p of world.powerPlants) {
    const k = p.fuel === 'nuclear' ? NUCLEAR : p.fuel === 'hydro' ? DAM : p.fuel === 'gas' || p.fuel === 'oil' || p.fuel === 'coal' ? FUEL : -1;
    if (k < 0) continue;
    const co = p.country >= 0 ? p.country : world.nearestCountry(p.lat, p.lon, 300);
    if (co >= 0) add(k, p.lat, p.lon, near(p.lat, p.lon), co, p.mw, p.name);
  }
  for (let c = 0; c < world.cities.length; c++) {
    const x = world.cities[c], co = world.cityCountry[c];
    // industrialised big cities have a chemical complex on their outskirts
    if (co < 0 || x.pop < 6e5 || hash01(c, 11) > 0.35 + 0.5 * world.resilience[co]) continue;
    add(CHEMICAL, clamp(x.lat + (hash01(c, 12) - 0.5) * 0.3, -89, 89), x.lon, c, co, 0, x.name);
  }
  for (const p of world.ports) {
    if (p.rank > 3) continue;
    const ci = p.city >= 0 ? p.city : near(p.lat, p.lon);
    const co = ci >= 0 ? world.cityCountry[ci] : world.nearestCountry(p.lat, p.lon, 300);
    if (co >= 0) add(OIL, p.lat, p.lon, ci, co, 0, p.name);
  }
  const n = kind.length, cell = new Int32Array(n), mwK = new Float64Array(world.countries.length);
  const weights = [0, 1, 2, 3, 4].map(() => new Float64Array(n));
  for (let i = 0; i < n; i++) {
    cell[i] = world.grid.index(lat[i], lon[i]);
    mwK[country[i]] += mw[i];
    weights[kind[i]][i] = 1.6 - world.resilience[country[i]];
  }
  return {
    n, kind: Uint8Array.from(kind), lat: Float64Array.from(lat), lon: Float64Array.from(lon),
    city: Int32Array.from(city), country: Int32Array.from(country), mw: Float64Array.from(mw), name, cell, mwK, weights,
  };
}

function init(sim) {
  const S = sim.world.derived[INDUSTRY_ID];
  return {
    seen: new Float32Array(S.n),                 // failure probability already "used up" in this episode
    down: new Float32Array(S.n),                 // share of a plant's output that is out
    dmgSeen: new Float32Array(S.n),              // city damage that has already put the plant out of action
    nDown: 0, nSeen: 0,
    genLoss: new Float32Array(sim.countries.pop.length),
    plumes: [],                                  // [{ ev, hl (days), cells: [], amt: [] }]
    evs: [],                                     // active accidents
  };
}

const over = (x, lim, gov, width) => sigmoid((x - (lim[0] + lim[1] * gov)) / width);

function assess(sim, st, S) {
  const F = sim.fields, C = sim.cities, rng = sim.rng(INDUSTRY_ID + '.hazard');
  let accidents = 0, changed = false, nSeen = 0;
  for (let i = 0; i < S.n; i++) {
    const cell = S.cell[i], c = S.city[i];
    const mmi = F.shake[cell], water = F.flood[cell], fire = F.fire[cell];
    const dmg = c >= 0 ? C.damage[c] : 0;
    const quiet = mmi < 6 && water < 0.5 && fire < 0.1 && dmg < 0.08;
    if (quiet) {
      if (st.dmgSeen[i] > dmg) st.dmgSeen[i] = dmg;
      if (st.seen[i] > 0) { st.seen[i] = st.seen[i] > 0.002 ? st.seen[i] * 0.97 : 0; if (st.seen[i] > 0) nSeen++; }
      continue;
    }
    const kind = S.kind[i], L = SITE_LIMITS[kind], gov = sim.politics(S.country[i]).governance;
    if (kind <= FUEL) {
      const T = TRIP[kind];
      const hit = Math.max(clamp((mmi - T.mmi) / 1.2, 0, 1), clamp((water - T.water) / (T.water + 0.5), 0, 1), dmg > 0.25 && dmg > st.dmgSeen[i] + 0.1 ? clamp(dmg * 1.3, 0, 1) : 0);
      if (dmg > st.dmgSeen[i] + 0.1 || dmg < st.dmgSeen[i]) st.dmgSeen[i] = dmg;   // old damage does not trip a repaired plant again
      const want = hit > 0.02 ? (kind === NUCLEAR ? 1 : clamp(0.3 + hit, 0, 1)) : 0;
      if (want > st.down[i] + 0.05) { st.down[i] = want; changed = true; }
    }
    const p = L.pMax * Math.max(mmi > 6 ? over(mmi, L.mmi, gov, 0.35) : 0, water > 0.5 ? over(water, L.water, gov, 0.4) : 0,
      fire > 0.1 ? over(fire, L.fire, gov, 0.06) : 0, dmg > 0.1 ? over(dmg, L.dmg, gov, 0.07) : 0);
    if (p > st.seen[i] + 0.002) {
      const inc = (p - st.seen[i]) / (1 - st.seen[i]);
      st.seen[i] = p;
      if (rng.next() < inc && accidents < MAX_PER_STEP) {
        accidents++;
        const cause = findCause(sim, S, i, mmi, water, fire);
        const severity = clamp(rng.powerLaw(0.12, 1, 1.1) * (1.25 - 0.4 * gov), 0.05, 1);
        accident(sim, st, S, KIND_OF_SITE[kind], severity, S.lat[i], S.lon[i], { site: i, cause });
      }
    }
    nSeen++;
  }
  st.nSeen = nSeen;
  return changed;
}

function findCause(sim, S, i, mmi, water, fire) {
  const lat = S.lat[i], lon = S.lon[i];
  let types = null;
  if (mmi > 6) types = ['earthquake', 'meteor_impact'];
  else if (water > 0.5) types = ['tsunami', 'flood', 'tropical_cyclone'];
  else if (fire > 0.1) types = ['wildfire'];
  const ev = types ? sim.events.nearestActive(lat, lon, types, 2000) : null;
  if (ev) return ev;
  const id = S.city[i] >= 0 ? sim.cities.lastEvent[S.city[i]] : -1;
  return id > 0 ? sim.events.get(id) : null;
}

/** Plants come back: linear restoration, faster where institutions are strong. */
function restore(sim, st, S, days) {
  let changed = false, n = 0;
  for (let i = 0; i < S.n; i++) {
    if (!(st.down[i] > 0)) continue;
    const p = sim.politics(S.country[i]);
    const v = st.down[i] - (days / TRIP[S.kind[i]].days) * (0.4 + 0.8 * p.governance) * (1 - 0.5 * p.war);
    st.down[i] = v > 0.01 ? v : 0;
    if (st.down[i] > 0) n++;
    changed = true;
  }
  st.nDown = n;
  return changed;
}

function balance(sim, st, S) {
  const g = st.genLoss;
  g.fill(0);
  for (let i = 0; i < S.n; i++) if (st.down[i] > 0) g[S.country[i]] += st.down[i] * S.mw[i];
  // the plant list is not complete and neighbours lend a hand: at most 85 % of the listed share is felt
  for (let k = 0; k < g.length; k++) if (g[k] > 0) g[k] = Math.min(0.9, (0.85 * g[k]) / Math.max(1, S.mwK[k]));
  sim.emit('industry:generation', {});
}

/** Spreads a release over the grid: a plume along the wind that fades with distance. */
function plume(sim, st, ev, lat, lon, amount, radiusKm, hl) {
  const grid = sim.world.grid, F = sim.fields, here = grid.index(lat, lon);
  const u = F.windU[here], v = F.windV[here], speed = Math.sqrt(u * u + v * v);
  const cells = [], amt = [];
  const coslat = Math.max(0.1, dcos(lat * DEG2RAD));
  grid.forCellsWithin(lat, lon, radiusKm * 1.6 + 60, (cell, d) => {
    let f = dexp(-d / Math.max(20, radiusKm * 0.6));
    if (speed > 1 && d > 40) {
      let dLon = grid.lonOf(cell) - lon;
      if (dLon > 180) dLon -= 360; else if (dLon < -180) dLon += 360;
      const x = dLon * coslat * KM_PER_DEG, y = (grid.latOf(cell) - lat) * KM_PER_DEG;
      const along = (x * u + y * v) / (d * speed + 1e-6);            // −1 upwind … 1 downwind
      f *= clamp(0.35 + 0.9 * along, 0.05, 1.25);
    }
    const a = clamp(amount * f, 0, 1);
    if (a > 0.015 || cell === here) { cells.push(cell); amt.push(cell === here ? Math.max(a, amount * 0.8) : a); }
  });
  if (cells.length) st.plumes.push({ ev: ev.id, hl, cells, amt });
  paint(sim, st);
}

/** contam field = strongest of the plumes in each touched cell. */
function paint(sim, st) {
  const f = sim.fields.contam;
  for (const p of st.plumes) for (let i = 0; i < p.cells.length; i++) f[p.cells[i]] = 0;
  for (const p of st.plumes) for (let i = 0; i < p.cells.length; i++) if (p.amt[i] > f[p.cells[i]]) f[p.cells[i]] = p.amt[i];
}

function decayPlumes(sim, st, days) {
  if (!st.plumes.length) return;
  for (const p of st.plumes) {
    const k = dpow(0.5, days / p.hl);
    let top = 0;
    for (let i = 0; i < p.amt.length; i++) { p.amt[i] *= k; if (p.amt[i] > top) top = p.amt[i]; }
    if (top < 0.01) p.amt.fill(0);
  }
  paint(sim, st);
  st.plumes = st.plumes.filter((p) => p.amt.some((a) => a > 0));
}

/** An accident happens now: creates the event and applies its consequences. */
function accident(sim, st, S, kind, severity, lat, lon, o) {
  const world = sim.world, i = o.site ?? -1;
  const radiusKm = kind === 'nuclear' ? 8 + 90 * severity * severity : kind === 'chemical' ? 2 + 22 * severity
    : kind === 'explosion' ? 1 + 7 * severity : kind === 'dam_failure' ? 15 + 120 * severity : 20 + 250 * severity;
  const scale = kind === 'nuclear' ? 0.25 + 0.6 * severity : kind === 'dam_failure' ? 0.15 + 0.5 * severity : 0.06 + 0.4 * severity;
  const ev = sim.events.create('industrial_accident', {
    lat, lon, cause: o.cause, name: o.name, severity: scale, radiusKm, phase: 'onset',
    country: i >= 0 ? S.country[i] : undefined,
    params: { kind, severity, facility: i >= 0 ? S.name[i] : '', radiusKm },
    data: { kind, releaseEnd: sim.tick + Math.round(kind === 'nuclear' ? 48 + 240 * severity : kind === 'oil_spill' ? 24 + 400 * severity : 6 + 48 * severity) },
  });
  st.evs.push(ev.id);
  const k = ev.country;
  const gdpPc = k >= 0 ? world.gdpPerCap[k] : 0;
  const near = [];
  world.forCitiesWithin(lat, lon, Math.max(radiusKm, 25), (c, d) => near.push([c, d]));

  if (kind === 'nuclear' || kind === 'chemical') {
    plume(sim, st, ev, lat, lon, kind === 'nuclear' ? 0.25 + 0.7 * severity : 0.15 + 0.4 * severity, radiusKm, kind === 'nuclear' ? 500 : 9);
    for (const [c, d] of near) {
      const reach = clamp(1 - d / (radiusKm * 1.3 + 10), 0, 1);
      if (!(reach > 0)) continue;
      const exposure = (kind === 'nuclear' ? 0.35 : 0.04) * severity * reach;
      sim.impact.city(ev, 'contamination', c, clamp(0.1 + 0.9 * severity * reach, 0, 1), { exposure });
      // people who left or were told to stay indoors are spared
      const C = sim.cities, present = Math.max(0, C.pop[c] - C.evacuated[c]);
      const shelter = [1, 0.6, 0.3, 0.1][C.alert[c]];
      const deaths = present * exposure * (kind === 'nuclear' ? 0.0002 : 0.004) * severity * shelter;
      sim.impact.casualties(ev, world.cityCountry[c], deaths, { city: c, injured: deaths * 12 });
    }
  } else if (kind === 'explosion') {
    for (const [c, d] of near) {
      const e = 0.012 * severity * clamp(1 - d / 40, 0, 1);
      if (e > 0) sim.impact.city(ev, 'blast', c, 12 + 40 * severity, { exposure: e });
    }
    plume(sim, st, ev, lat, lon, 0.05 + 0.15 * severity, radiusKm, 3);
    if (severity > 0.4 && sim.fields.soil[world.grid.index(lat, lon)] < 0.25) {
      sim.spawn('wildfire', { ignition: 'infrastructure', startSizeKm2: 1 + 10 * severity }, { lat, lon, cause: ev });
    }
  } else if (kind === 'dam_failure') {
    const depthM = 2 + 7 * severity, durationDays = 2 + 8 * severity;
    const flood = sim.spawn('flood', { kind: 'dam', depthM, radiusKm: Math.max(20, radiusKm), durationDays }, { lat, lon, cause: ev });
    if (!flood) {
      // no flood model loaded: apply the wave to the places downstream directly
      const here = world.elevationAt(lat, lon);
      sim.impact.area(ev, 'flood', lat, lon, radiusKm, (d, la, lo) => (world.elevationAt(la, lo) <= here + 50 ? depthM * dexp(-d / (radiusKm * 0.5)) : 0), { exposure: 0.25 });
    }
  } else if (kind === 'oil_spill') {
    plume(sim, st, ev, lat, lon, 0.15 + 0.5 * severity, radiusKm * 0.6, 40);
    for (const [c, d] of near) if (d < 40) sim.impact.infra(ev, c, 'transport', 0.08 * severity);
  }
  if (k >= 0) sim.impact.loss(ev, k, Math.max(2e6, gdpPc * (kind === 'nuclear' ? 2e6 * severity * severity : kind === 'oil_spill' ? 6e4 : 3e4) * severity));
  if (i >= 0 && S.mw[i] > 0) { st.down[i] = 1; st.nDown++; balance(sim, st, S); }
  sim.emit('industry:accident', { event: ev, site: i });
  return ev;
}

function stepEvents(sim, st) {
  let w = 0;
  for (const id of st.evs) {
    const ev = activeEvent(sim, id);
    if (!ev || ev.phase === 'recovery') continue;
    const age = sim.tick - ev.startTick;
    if (ev.phase === 'onset' && age >= 6) sim.events.setPhase(ev, 'peak');
    else if (ev.phase === 'peak' && sim.tick >= ev.data.releaseEnd) sim.events.setPhase(ev, 'decay');
    else if (ev.phase === 'decay' && sim.tick >= ev.data.releaseEnd + 72) { sim.events.setPhase(ev, 'recovery'); continue; }
    st.evs[w++] = id;
  }
  st.evs.length = w;
}

function background(sim, st, S) {
  if (!sim.config.naturalHazards) return;
  const rate = sim.config.hazardRate ?? 1, rng = sim.rng(INDUSTRY_ID + '.background');
  for (let kind = 0; kind < BACKGROUND.length; kind++) {
    const n = rng.poisson((BACKGROUND[kind] / 365) * rate);
    for (let q = 0; q < n; q++) {
      const i = rng.weighted(S.weights[kind]);
      if (i < 0) break;
      accident(sim, st, S, KIND_OF_SITE[kind], rng.powerLaw(0.05, 0.9, 1.5), S.lat[i], S.lon[i], { site: i, cause: null });
    }
  }
}

export default {
  id: INDUSTRY_ID,
  version: 1,
  cadence: STEP_H,
  eventTypes: ['industrial_accident'],
  buildStatic,
  init,

  step(sim, st) {
    const S = sim.world.derived[INDUSTRY_ID];
    let changed = assess(sim, st, S);
    if (st.evs.length) stepEvents(sim, st);
    if (sim.tick % 24 === 18) {
      if (st.nDown || changed) changed = restore(sim, st, S, 1) || changed;
      decayPlumes(sim, st, 1);
      background(sim, st, S);
    }
    if (changed) balance(sim, st, S);
  },

  /** Sandbox / cascade: params { kind, severity }; uses the nearest matching facility. */
  spawn(sim, st, params, opts) {
    const S = sim.world.derived[INDUSTRY_ID], rng = sim.rng(INDUSTRY_ID + '.spawn');
    const kind = params.kind || rng.pick(['chemical', 'explosion', 'oil_spill']);
    const want = KIND_OF_SITE.indexOf(kind);
    const severity = params.severity ?? clamp(rng.powerLaw(0.15, 1, 1), 0.05, 1);
    let site = -1, best = Infinity;
    if (opts.lat === undefined || opts.lon === undefined) site = rng.weighted(S.weights[want]);
    else {
      const maxKm = want === NUCLEAR || want === DAM ? 1500 : 250;
      for (let i = 0; i < S.n; i++) {
        if (S.kind[i] !== want) continue;
        const d = haversineKm(opts.lat, opts.lon, S.lat[i], S.lon[i]);
        if (d < best && d <= maxKm) { best = d; site = i; }
      }
    }
    if (site < 0 && (want === NUCLEAR || want === DAM || opts.lat === undefined)) return null; // needs a real facility
    const lat = site >= 0 ? S.lat[site] : opts.lat, lon = site >= 0 ? S.lon[site] : opts.lon;
    return accident(sim, st, S, kind, severity, lat, lon, { site, cause: opts.cause, name: opts.name });
  },

  queries: {
    /** Share of generating capacity out of service per country (live array). Read by infrastructure.grid. */
    generationLoss: (sim, st) => st.genLoss,
    /** Hazardous sites near a point: { lat, lon, radiusKm } → [{ id, kind, name, lat, lon, country, city, mw, down }]. */
    sites: (sim, st, a) => {
      const S = sim.world.derived[INDUSTRY_ID], out = [];
      for (let i = 0; i < S.n; i++) {
        if (a.country !== undefined && S.country[i] !== a.country) continue;
        if (a.lat !== undefined && haversineKm(a.lat, a.lon, S.lat[i], S.lon[i]) > (a.radiusKm || 300)) continue;
        out.push({ id: i, kind: KIND_OF_SITE[S.kind[i]], name: S.name[i], lat: S.lat[i], lon: S.lon[i], country: S.country[i], city: S.city[i], mw: S.mw[i], down: st.down[i] });
      }
      return out;
    },
  },

  metrics: {
    'industry.plantsDown': (sim, st) => { let n = 0; for (let i = 0; i < st.down.length; i++) if (st.down[i] > 0.05) n++; return n; },
  },

  archiveEvent: (sim, st, ev) => ({ kind: ev.data.kind }),
};
