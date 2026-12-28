// epidemic.core — several fictional pathogens at once in an abstract compartment model.
//
// One set of compartments per pathogen that has appeared (`st.path[id]`), two groups per
// country (seir.js). Each infected country is attributed to one `epidemic` event through
// `owner[country]`; a newly reached country inherits the event of the country that sent most
// of the infections. Events only describe the epidemic; the compartments drive it, and go on
// after the event has ended if the illness has become endemic.

import { clamp, clamp01, dexp, dlog10, dcos, TWO_PI } from '../../core/dmath.js';
import { haversineKm } from '../../core/geo.js';
import { CORE_ID, POLICY_ID, L, activeEvent, countryArg, numArg, sumArray } from './shared.js';
import { PATHOGENS, ROUTES, pathogen, selectPathogen, describePathogen } from './pathogens.js';
import { buildMobility } from './mobility.js';
import { buildClimateSamples, coldIndices } from './env.js';
import { COMPARTMENTS, createCompartments, reconcile, stepDay } from './seir.js';
import { allocateDoses, developVaccine, createVaccine } from './vaccine.js';

const HISTORY_DAYS = 120;
const MAX_THREATS = 20;
const DISASTERS = ['flood', 'tsunami', 'earthquake', 'tropical_cyclone', 'water_crisis', 'drought', 'volcanic_eruption', 'industrial_accident', 'blackout'];

// ---- static data -------------------------------------------------------------------------------

function buildStatic(world) {
  const n = world.countries.length, W = world.countries;
  const riskShare = new Float64Array(n), mixing = new Float64Array(n), sanitation = new Float64Array(n);
  let maxPop = 0;
  for (let k = 0; k < n; k++) {
    const c = W[k];
    riskShare[k] = clamp(0.08 + (0.18 * ((c.lifeExpectancy || 72) - 55)) / 28, 0.05, 0.3);
    mixing[k] = 0.88 + 0.2 * ((c.urbanPct === null || c.urbanPct === undefined ? 55 : c.urbanPct) / 100);
    sanitation[k] = clamp01(1.1 - 1.4 * world.resilience[k]);
    maxPop = Math.max(maxPop, c.pop);
  }
  const f = () => new Float64Array(n);
  return {
    n, riskShare, mixing, sanitation, maxPop,
    net: buildMobility(world), climate: buildClimateSamples(world),
    noProgrammes: {
      compliance: new Float32Array(n).fill(0.7), response: new Float32Array(n), vaccination: new Float32Array(n),
      share: new Float32Array(n), priority: new Uint8Array(n), supply: 0,
    },
    // scratch, rewritten every day
    s: {
      cold: f(), beta: f(), reach: f(), ext: f(), fate0: f(), fate1: f(), sev: new Float64Array(2 * n), openAir: f(), openLand: f(),
      need: f(), newC: f(), newD: f(), inf: f(), exp: f(), hosp: f(), loc: f(), caution: f(), water: f(), dead: f(), bestCare: f(), prev: f(),
      cases: f(), burden: f(), vac: { demand: f(), given: f(), weight: f(), need: f() },
    },
  };
}
const staticOf = (sim) => sim.world.derived[CORE_ID];

// ---- state -------------------------------------------------------------------------------------

function createPath(sim, p) {
  const { n, riskShare } = staticOf(sim), K = sim.countries;
  const a = createCompartments(n);
  for (let k = 0; k < n; k++) {
    for (let g = 0; g < 2; g++) {
      const N = K.pop[k] * (g ? riskShare[k] : 1 - riskShare[k]);
      a.R[2 * k + g] = N * p.prior; a.S[2 * k + g] = N - N * p.prior;
    }
  }
  return {
    a,
    owner: new Int32Array(n),          // event the country's outbreak belongs to, 0 = none
    cum: new Float64Array(n), dth: new Float64Array(n),       // cumulative cases / deaths per country
    evCum: new Float64Array(n), evDth: new Float64Array(n),   // the same since the country joined its event
    known: -1,                         // tick at which the world became aware of it
    endemic: 0, total: 0, deaths: 0, active: 0, rEff: 0,
    maxDaily: 0,                       // highest smoothed daily deaths so far (to judge a resurgence)
    dDay: 0,                           // smoothed daily deaths
    vac: p.vaccine ? createVaccine(p, n) : null,
  };
}

function init(sim) {
  const n = sim.world.countries.length;
  const st = {
    path: {},
    patients: new Float64Array(n),       // people needing a bed, all pathogens
    dpm: new Float64Array(n),            // smoothed daily deaths per million, without the seasonal illness
    fear: new Float32Array(n), fatigue: new Float32Array(n),
    crisisDays: new Float32Array(n), quietUntil: new Int32Array(n), // water-borne risk after disasters
    histCases: new Float32Array(HISTORY_DAYS * n), histDeaths: new Float32Array(HISTORY_DAYS * n), histDay: 0,
    newCases: 0, newDeaths: 0,
  };
  startSeasonal(sim, st);
  return st;
}

/** The seasonal illness belongs to the living world: it circulates whenever natural hazards are on. */
function startSeasonal(sim, st) {
  if (!sim.config.naturalHazards || !(sim.config.hazardRate > 0)) return;
  const { climate } = staticOf(sim), K = sim.countries;
  for (const p of PATHOGENS) {
    if (!p.background || st.path[p.id]) continue;
    const s = (st.path[p.id] = createPath(sim, p));
    s.known = sim.tick;
    // Fewer people are protected before the cold season than after it.
    const winter = dcos(TWO_PI * (sim.yearFrac - 0.04));
    for (let k = 0; k < K.pop.length; k++) {
      const side = climate.lat[k] > 15 ? 1 : climate.lat[k] < -15 ? -1 : 0;
      for (let i = 2 * k; i <= 2 * k + 1; i++) {
        const N = s.a.S[i] + s.a.R[i], e = N * (side ? 1.5e-4 * (1 + 0.8 * side * winter) : 3e-4);
        s.a.E[i] = e; s.a.I[i] = 2 * e; s.a.S[i] -= 3 * e;
      }
    }
  }
}

// ---- drivers of the day --------------------------------------------------------------------------

function drivers(sim, st, X) {
  const K = sim.countries, C = sim.cities, W = sim.world, s = X.s, n = X.n;
  coldIndices(sim, X.climate, s.cold);
  // People without safe water: city by city, plus displaced people.
  s.water.fill(0);
  for (let c = 0; c < C.pop.length; c++) {
    const k = W.cityCountry[c];
    if (k < 0) continue;
    const loss = 1 - Math.min(C.water[c], C.waterInt[c]);
    if (loss > 0.25) s.water[k] += C.pop[c] * (loss - 0.25) * 1.33;
  }
  for (let k = 0; k < n; k++) {
    const N = K.pop[k];
    if (!(N > 0)) { s.water[k] = 0; s.openAir[k] = 0; s.openLand[k] = 0; s.caution[k] = 0; continue; }
    s.water[k] = clamp01((s.water[k] * (0.3 + 0.7 * X.sanitation[k]) + 0.4 * K.displaced[k]) / N);
    // airTraffic may already reflect travel limits, so the stronger of the two applies, not both.
    // Even closed borders leak a little.
    const travel = 0.02 + 0.98 * K.travel[k];
    s.openAir[k] = Math.min(travel, 0.02 + 0.98 * K.airTraffic[k]);
    s.openLand[k] = (0.05 + 0.95 * travel) * (0.2 + 0.8 * K.transport[k]);
    // Caution: people avoid contacts when deaths rise, get used to it, and relax when deaths fall.
    const want = st.dpm[k] / (st.dpm[k] + 2.5) * (1 - 0.6 * st.fatigue[k]);
    st.fear[k] += (want - st.fear[k]) * (want > st.fear[k] ? 0.12 : 0.025);
    st.fatigue[k] = clamp01(st.fatigue[k] + st.fear[k] / 220 - (1 - st.fear[k]) / 260);
    s.caution[k] = st.fear[k];
    // Care: `cover` = share of patients who get a bed.
    const load = K.hospLoad[k], cap = K.hospCap[k];
    s.bestCare[k] = load > cap && load > 0 ? cap / load : 1;
  }
}

/** Fills β, reach, fate and severity of one pathogen for today. */
function prepare(sim, X, p, path, prog) {
  const K = sim.countries, s = X.s, n = X.n, route = ROUTES[p.route];
  const base = p.r0 / p.infectiousDays;
  // Group fatality and bed need that average to the profile's values at an 18 % at-risk share.
  const low = 1 / (0.82 + 0.18 * p.riskSkew), high = p.riskSkew * low;
  const hosp0 = Math.min(0.95, p.hospRate * Math.sqrt(low)), hosp1 = Math.min(0.95, p.hospRate * Math.sqrt(high));
  const fate0 = (p.ifr * low) / hosp0, fate1 = (p.ifr * high) / hosp1;
  const { V } = path.a, vac = path.vac;
  for (let k = 0; k < n; k++) {
    const N = K.pop[k];
    if (!(N > 0)) { s.beta[k] = 0; s.reach[k] = 1; continue; }
    const health = sim.politics(k).health;
    const measures = p.background ? K.npi[k] * 0.6 : K.npi[k];
    let b = base * X.mixing[k];
    b *= 1 - route.npi * measures * prog.compliance[k];
    b *= 1 - route.caution * s.caution[k];
    b *= 1 - p.contain * prog.response[k] * (0.5 + 0.5 * health);
    b *= 1 + route.crowding * Math.min(0.3, K.displaced[k] / N);
    s.reach[k] = 1;
    if (p.route === 'waterborne') {
      const acute = s.water[k], chronic = 0.02 * X.sanitation[k];
      const x = Math.max(0.0005, acute + chronic);
      s.reach[k] = x;
      b *= (acute + (0.3 + 0.5 * X.sanitation[k]) * chronic) / x * (1 - p.seasonAmp * s.cold[k]) / X.mixing[k];
    } else if (p.seasonAmp > 0) b *= 1 + p.seasonAmp * s.cold[k];
    s.beta[k] = b;
    // Fatality of patients: bed access, routine care, treatment programme.
    const treat = 1 - p.treat * clamp01(0.35 * health + 0.65 * prog.response[k] * prog.supply);
    const cover = s.bestCare[k];
    const m = (cover + (1 - cover) * p.untreated) * (1.45 - 0.55 * health) * treat;
    s.fate0[k] = Math.min(0.92, fate0 * m); s.fate1[k] = Math.min(0.92, fate1 * m);
    // Vaccinated people who are infected all the same are ill less severely.
    for (let g = 0; g < 2; g++) {
      const i = 2 * k + g;
      let sev = 1;
      if (vac && vac.cov[i] > 0) {
        const Ng = N * (g ? X.riskShare[k] : 1 - X.riskShare[k]);
        const open = Math.max(1, Ng - V[i]), through = clamp01(Math.max(0, vac.cov[i] - V[i]) / open);
        sev = 1 - 0.65 * through;
      }
      s.sev[i] = sev;
    }
  }
  return [hosp0, hosp1];
}

/** Infections brought into every country by travellers today (expected values). */
function imports(sim, X, p, path) {
  const K = sim.countries, s = X.s, n = X.n, { air, from, to, flow } = X.net, { E, I } = path.a, ext = s.ext, prev = s.prev;
  ext.fill(0);
  let any = false;
  for (let j = 0; j < n; j++) {
    const N = K.pop[j];
    prev[j] = N > 0 ? (p.travel * (0.6 * (I[2 * j] + I[2 * j + 1]) + 0.4 * (E[2 * j] + E[2 * j + 1]))) / N : 0;
    const x = prev[j] * s.openAir[j];
    if (!(x > 1e-12)) continue;
    any = true;
    for (let k = 0, m = j * n; k < n; k++, m++) ext[k] += air[m] * x;
  }
  if (any) {
    for (let k = 0; k < n; k++) ext[k] *= s.openAir[k];
    for (let l = 0; l < from.length; l++) if (prev[from[l]] > 0) ext[to[l]] += flow[l] * prev[from[l]] * s.openLand[from[l]] * s.openLand[to[l]];
  }
  // The seasonal illness never dies out worldwide.
  if (p.background) for (let k = 0; k < n; k++) ext[k] += K.pop[k] * 2e-7;
}

/** The country that sent most of today's infections to k and belongs to an event, or -1. */
function mainSource(X, path, k) {
  const { air, from, to, flow } = X.net, n = X.n, s = X.s;
  let best = -1, bestV = 0;
  for (let j = 0; j < n; j++) {
    if (!path.owner[j] || j === k) continue;
    const v = air[j * n + k] * s.prev[j] * s.openAir[j] * s.openAir[k];
    if (v > bestV) { bestV = v; best = j; }
  }
  for (let l = 0; l < from.length; l++) {
    if (to[l] !== k || !path.owner[from[l]]) continue;
    const v = flow[l] * s.prev[from[l]] * s.openLand[from[l]] * s.openLand[k];
    if (v > bestV) { bestV = v; best = from[l]; }
  }
  return best;
}

// ---- the day ---------------------------------------------------------------------------------------

/** Programme levels set by epidemic.policy; without that module nobody acts. */
const programmes = (sim, X) => sim.query(POLICY_ID, 'programmes') || X.noProgrammes;

function step(sim, st) {
  const X = staticOf(sim), s = X.s, K = sim.countries, n = X.n, rng = sim.rng('epidemic.core');
  startSeasonal(sim, st);
  const prog = programmes(sim, X);
  drivers(sim, st, X);
  emerge(sim, st, X);
  afterDisasters(sim, st, X);

  s.dead.fill(0); s.cases.fill(0); s.burden.fill(0);
  const patients = st.patients.fill(0);
  const infectious = K.epiPrev.fill(0);
  let totalCases = 0, totalDeaths = 0;
  for (const p of PATHOGENS) {
    const path = st.path[p.id];
    if (!path) continue;
    reconcile(path.a, K.pop, X.riskShare);
    if (p.drift && path.active > 1000 && path.total > 1e7 && rng.chance((p.drift.perYear) / 365)) drift(sim, p, path);
    const hosp = prepare(sim, X, p, path, prog);
    imports(sim, X, p, path);
    stepDay(path.a, {
      pE: 1 / p.incubationDays, pI: 1 / p.infectiousDays, pH: 1 / p.hospDays, wane: 1 / p.waningDays, vwane: 1 / p.vaxWaningDays,
      resuscept: p.resuscept, resevere: p.resevere, burst: p.burst, hosp,
    }, {
      pop: K.pop, beta: s.beta, reach: p.route === 'waterborne' ? s.reach : null, ext: s.ext, fate0: s.fate0, fate1: s.fate1, sev: s.sev, rng,
      newC: s.newC, newD: s.newD, inf: s.inf, exp: s.exp, hosp: s.hosp, loc: s.loc,
    });
    let active = 0, loc = 0, inf = 0, dead = 0;
    for (let k = 0; k < n; k++) {
      const c = s.newC[k], d = s.newD[k];
      if (c > 0) {
        path.cum[k] += c; path.evCum[k] += c; path.total += c; totalCases += c; s.cases[k] += c;
        K.epiCases[k] += c;
        if (!path.owner[k] && !p.background) attribute(sim, X, p, path, k);
      }
      if (d > 0) {
        path.dth[k] += d; path.evDth[k] += d; dead += d; s.dead[k] += d;
        if (!p.background) s.burden[k] += d;
      }
      active += s.exp[k] + s.inf[k] + s.hosp[k]; loc += s.loc[k]; inf += s.inf[k];
      patients[k] += s.hosp[k];
      if (K.pop[k] > 0) infectious[k] += s.inf[k] / K.pop[k];
    }
    path.active = active; path.deaths += dead; totalDeaths += dead;
    path.dDay += (dead - path.dDay) / 14;
    if (path.dDay > path.maxDaily) path.maxDaily = path.dDay;
    const r = inf > 50 ? (loc * p.infectiousDays) / inf : 0;
    path.rEff += (r - path.rEff) * 0.2;
    if (path.known < 0 && path.total > 300 && path.active > 0) path.known = sim.tick;
    if (path.vac) {
      developVaccine(sim, p, path);
      allocateDoses(sim, X, p, path, prog);
    }
    trackEvents(sim, st, X, p, path);
  }
  // Deaths leave the population once, after all pathogens have been stepped.
  const at = (st.histDay % HISTORY_DAYS) * n;
  for (let k = 0; k < n; k++) {
    const d = Math.min(s.dead[k], K.pop[k]);
    if (d > 0) { sim.impact.thinCities(k, d); K.pop[k] -= d; K.deathsEpi[k] += d; }
    st.histCases[at + k] = s.cases[k]; st.histDeaths[at + k] = d;
    const dpm = K.pop[k] > 0 ? (s.burden[k] / K.pop[k]) * 1e6 : 0;
    st.dpm[k] += (Math.min(dpm, 1000) - st.dpm[k]) / 7;
    if (st.dpm[k] < 1e-6) st.dpm[k] = 0;
  }
  st.histDay++;
  st.newCases = totalCases; st.newDeaths = totalDeaths;
  for (const p of PATHOGENS) if (st.path[p.id]) reconcile(st.path[p.id].a, K.pop, X.riskShare);
  summarise(sim, st, X);
}

/** immunity / vaccinated describe the pathogen that matters most in each country. */
function summarise(sim, st, X) {
  const K = sim.countries;
  for (let k = 0; k < X.n; k++) {
    let best = null, bestV = -1;
    for (const p of PATHOGENS) {
      const path = st.path[p.id];
      if (!path) continue;
      const a = path.a, i = 2 * k, v = p.ifr * (a.E[i] + a.E[i + 1] + a.I[i] + a.I[i + 1] + a.H[i] + a.H[i + 1] + 0.02 * path.cum[k]);
      if (v > bestV) { bestV = v; best = path; }
    }
    const N = K.pop[k], i = 2 * k;
    K.immunity[k] = best && N > 0 ? clamp01((best.a.R[i] + best.a.R[i + 1] + best.a.V[i] + best.a.V[i + 1]) / N) : 0;
    K.vaccinated[k] = best && best.vac && N > 0 ? clamp01((best.vac.cov[i] + best.vac.cov[i + 1]) / N) : 0;
  }
}

/** Protection built up earlier suddenly counts for less: the start of many later waves. */
function drift(sim, p, path) {
  const { R, V, W } = path.a, f = p.drift.fraction;
  for (let i = 0; i < R.length; i++) { const x = R[i] * f, y = V[i] * f; R[i] -= x; V[i] -= y; W[i] += x + y; }
  const ev = newestEvent(sim, path);
  if (ev) sim.events.log(ev, 'immunity_drift', { fraction: f });
}

// ---- where outbreaks come from ----------------------------------------------------------------------

/** Moves up to `cases` people of country k from S and W to E and I. Returns how many were infected. */
function seed(sim, path, k, cases) {
  const a = path.a, i = 2 * k;
  const open = a.S[i] + a.S[i + 1] + a.W[i] + a.W[i + 1];
  const n = Math.min(cases, open * 0.02);
  if (!(n > 0)) return 0;
  for (let g = i; g <= i + 1; g++) {
    const fromS = (n * a.S[g]) / open, fromW = (n * a.W[g]) / open;
    a.S[g] -= fromS; a.W[g] -= fromW;
    a.E[g] += 0.5 * (fromS + fromW); a.I[g] += 0.5 * (fromS + fromW);
  }
  path.cum[k] += n; path.evCum[k] += n; path.total += n; path.active += n;
  sim.countries.epiCases[k] += n;
  return n;
}

/** Draws a country for an outbreak. `water` = today's water-loss shares, only known inside the daily step. */
function pickCountry(sim, X, where, water) {
  const K = sim.countries, w = X.s.need;
  for (let k = 0; k < X.n; k++) {
    const r = sim.world.resilience[k], warm = clamp01(1.2 - Math.abs(X.climate.lat[k]) / 45);
    w[k] = K.pop[k] < 2e5 ? 0 : where === 'spillover' ? Math.sqrt(K.pop[k]) * (0.15 + warm) * (1.2 - r)
      : where === 'water' ? Math.sqrt(K.pop[k]) * (X.sanitation[k] * X.sanitation[k] + (water ? 20 * water[k] : 0)) : Math.sqrt(K.pop[k]) * (1.2 - r);
  }
  return sim.rng('epidemic.emergence').weighted(w);
}

/** Natural, unprompted outbreaks. */
function emerge(sim, st, X) {
  const cfg = sim.config;
  if (!cfg.naturalHazards || !(cfg.hazardRate > 0)) return;
  const rng = sim.rng('epidemic.emergence');
  for (const p of PATHOGENS) {
    if (!(p.emergence.perYear > 0) || !rng.chance(Math.min(1, (p.emergence.perYear * cfg.hazardRate) / 365))) continue;
    if (!p.multi && st.path[p.id] && (st.path[p.id].active > 0 || st.path[p.id].endemic)) continue;
    const k = pickCountry(sim, X, p.emergence.where, X.s.water);
    if (k >= 0) begin(sim, st, p, k, 5 + rng.poisson(25), {});
  }
}

/** Water-borne outbreaks some days after a disaster has cut off water and displaced people. */
function afterDisasters(sim, st, X) {
  const K = sim.countries, water = X.s.water, rng = sim.rng('epidemic.water');
  for (let k = 0; k < X.n; k++) {
    const people = water[k] * K.pop[k];
    if (people < 5000) { if (st.crisisDays[k] > 0) st.crisisDays[k] = Math.max(0, st.crisisDays[k] - 1); continue; }
    st.crisisDays[k] = Math.min(60, st.crisisDays[k] + 1);
    if (st.crisisDays[k] < 5 || sim.tick < st.quietUntil[k]) continue;
    if (!rng.chance(0.08 * Math.min(1, people / 2e5) * (0.1 + 0.9 * X.sanitation[k]))) continue;
    st.quietUntil[k] = sim.tick + 150 * 24;
    const p = selectPathogen({ role: 'waterborne' }), path = st.path[p.id];
    if (path && path.owner[k]) continue;
    // Name the disaster behind it: the event that last hit the country's worst supplied city.
    let city = -1, worst = 0;
    for (const c of sim.world.countryCities[k]) {
      const v = (1 - sim.cities.water[c] + (1 - sim.cities.waterInt[c])) * sim.cities.pop[c] + sim.cities.displaced[c];
      if (v > worst) { worst = v; city = c; }
    }
    const at = city >= 0 ? sim.world.cities[city] : sim.world.countries[k];
    const cause = (city >= 0 && activeEvent(sim, sim.cities.lastEvent[city])) || sim.events.nearestActive(at.lat, at.lon, DISASTERS, 1500);
    begin(sim, st, p, k, 10 + rng.poisson(30), { cause, lat: at.lat, lon: at.lon });
  }
}

/** Starts an outbreak in country k: seeds it and creates its event (or joins the one already running). */
function begin(sim, st, p, k, cases, opts) {
  const path = st.path[p.id] || (st.path[p.id] = createPath(sim, p));
  let ev = activeEvent(sim, path.owner[k]);
  if (!ev && !p.multi) ev = newestEvent(sim, path);
  const lat = opts.lat, lon = opts.lon;
  if (ev) {
    if (!path.owner[k]) join(path, k, ev.id);
    const n = seed(sim, path, k, cases);
    sim.events.log(ev, 'seeded', { country: k, cases: Math.round(n) });
    return ev;
  }
  join(path, k, 0);
  const n = seed(sim, path, k, cases);
  if (!(n > 0)) return null;
  ev = openEvent(sim, p, path, k, { ...opts, lat, lon, cases: n });
  path.owner[k] = ev.id;
  path.endemic = 0;
  return ev;
}

function join(path, k, id) {
  path.owner[k] = id; path.evCum[k] = 0; path.evDth[k] = 0;
}

/** A country reached by infections joins the event of the country that sent them. */
function attribute(sim, X, p, path, k) {
  if (path.endemic) return;
  const j = mainSource(X, path, k);
  if (j < 0) return;
  join(path, k, path.owner[j]);
  path.evCum[k] = X.s.newC[k];
  const ev = activeEvent(sim, path.owner[k]);
  if (ev && ev.data.routes.length < 80) ev.data.routes.push([sim.tick, j, k]);
}

// ---- events -----------------------------------------------------------------------------------------

function openEvent(sim, p, path, k, o) {
  const c = sim.world.countries[k];
  const big = sim.world.countryCities[k].length ? sim.world.cities[sim.world.countryCities[k][0]] : c;
  const lat = o.lat !== undefined ? o.lat : big.lat, lon = o.lon !== undefined ? o.lon : big.lon;
  return sim.events.create('epidemic', {
    lat, lon, country: k, cause: o.cause, name: o.name || '', severity: 0.05, radiusKm: 100,
    params: {
      pathogenId: p.id, seedCases: Math.round(o.cases || 0), pathogenName: p.name.en, agent: p.agent, scope: o.scope || 'local', wave: 1,
      countriesAffected: 1, activeCases: Math.round(o.cases || 0), totalCases: Math.round(o.cases || 0), totalDeaths: 0, rEff: 0,
    },
    data: {
      zone: o.zone || 0,                       // seasonal events: 1 north, -1 south
      ema: 0, dEma: 0, dMax: 0, peak: 0, top: 0, trough: 0, rising: 1, quiet: 0, calm: 0, cases: 0, deaths: 0, rEff: 0,
      routes: [], curve: [], week: 0,          // curve: new cases per week
    },
  });
}

function newestEvent(sim, path) {
  let id = 0;
  for (let k = 0; k < path.owner.length; k++) if (path.owner[k] > id && activeEvent(sim, path.owner[k])) id = path.owner[k];
  return activeEvent(sim, id);
}

/** Daily update of all events of one pathogen from the countries attributed to them. */
function trackEvents(sim, st, X, p, path) {
  if (p.background) openSeasons(sim, X, p, path);
  else if (path.endemic && path.dDay > 0.4 * path.maxDaily && path.dDay > 20) resurge(sim, X, p, path);
  const ids = [];
  for (let k = 0; k < X.n; k++) { const o = path.owner[k]; if (o && !ids.includes(o)) ids.push(o); }
  ids.sort((a, b) => a - b);
  for (const id of ids) {
    const ev = activeEvent(sim, id);
    if (!ev) { release(path, id); continue; }
    updateEvent(sim, X, p, path, ev);
  }
}

function release(path, id) {
  for (let k = 0; k < path.owner.length; k++) if (path.owner[k] === id) path.owner[k] = 0;
}

function updateEvent(sim, X, p, path, ev) {
  const s = X.s, d = ev.data, a = path.a, n = X.n, age = (sim.tick - ev.startTick) / 24, W = sim.world.countries;
  let cases = 0, deaths = 0, active = 0, loc = 0, inf = 0, total = 0, totalD = 0, countries = 0, far = 0;
  for (let k = 0; k < n; k++) {
    if (path.owner[k] !== ev.id) continue;
    cases += s.newC[k]; deaths += s.newD[k]; loc += s.loc[k]; inf += s.inf[k];
    active += s.exp[k] + s.inf[k] + s.hosp[k];
    total += path.evCum[k]; totalD += path.evDth[k];
    if (path.evDth[k] >= 0.5) ev.countries[k] = path.evDth[k];
    if (path.evCum[k] >= 10) {
      countries++;
      if (n > 1 && k !== ev.country) far = Math.max(far, haversineKm(ev.lat, ev.lon, W[k].lat, W[k].lon));
    }
  }
  d.ema += (cases - d.ema) / 7; d.dEma += (deaths - d.dEma) / 14;
  if (d.dEma > d.dMax) d.dMax = d.dEma;
  d.rEff += ((inf > 20 ? (loc * p.infectiousDays) / inf : 0) - d.rEff) * 0.2;
  d.week += cases;
  if (Math.floor(age) % 7 === 6 && d.curve.length < 400) { d.curve.push(Math.round(d.week)); d.week = 0; }

  const q = ev.params;
  q.activeCases = Math.round(active); q.totalCases = Math.round(total); q.totalDeaths = Math.round(totalD);
  q.countriesAffected = Math.max(1, countries); q.rEff = Math.round(d.rEff * 100) / 100;
  // epidemic deaths do not pass through sim.impact; mirror them so that every reader of `impact` sees them
  ev.impact.deaths = totalD; ev.impact.affected = total;
  const scope = countries >= 25 && total > 1e5 && !d.zone ? 'pandemic' : countries >= 3 ? 'regional' : 'local';
  const rank = { local: 0, regional: 1, pandemic: 2 };
  if (rank[scope] > rank[q.scope]) {
    q.scope = scope;
    if (!d.zone) sim.events.log(ev, 'scope', { scope, countries });
    sim.emit('epi:scope', { event: ev, scope });
  }
  ev.radiusKm = Math.round(clamp(far, q.scope === 'local' ? 100 + 40 * dlog10(1 + total) : 500, 9000));
  const sev = 0.04 + 0.085 * dlog10(1 + totalD / 10) + 0.03 * dlog10(1 + active / 1000) + (scope === 'pandemic' ? 0.12 : 0);
  ev.severity = Math.max(ev.severity * 0.995, clamp(sev * p.scale, 0.02, 0.97));

  // waves
  const floor = Math.max(20, 0.05 * d.top);
  if (d.rising) {
    if (d.ema > d.peak) d.peak = d.ema;
    if (d.peak > d.top) d.top = d.peak;
    if (d.ema < 0.6 * d.peak && d.peak > 5) {
      d.rising = 0; d.trough = d.ema;
      sim.events.setPhase(ev, 'decay');
    } else if (d.rEff < 1.12 && d.ema > 0.8 * d.peak && age > 14 && d.ema > 20) {
      if (ev.phase !== 'peak') sim.events.log(ev, 'peak', { wave: q.wave, dailyCases: Math.round(d.ema) });
      sim.events.setPhase(ev, 'peak');
    } else if (d.rEff > 1.25) sim.events.setPhase(ev, 'onset');
  } else {
    if (d.ema < d.trough) d.trough = d.ema;
    if (d.ema > 1.5 * d.trough && d.ema > floor) {
      d.rising = 1; d.peak = d.ema; q.wave++;
      sim.events.setPhase(ev, 'onset');
      sim.events.log(ev, 'wave', { wave: q.wave });
    }
  }
  if (Math.floor(age) % 3 === 0) threats(sim, X, p, path, ev);

  // the end
  d.quiet = active < 0.5 ? d.quiet + 1 : 0;
  if (d.zone) {
    if (!d.rising && d.ema < 0.35 * d.peak) finish(sim, path, ev, 'season_over');
    return;
  }
  d.calm = !p.multi && age > 540 && d.dEma < 0.3 * d.dMax && d.ema < 0.6 * d.top ? d.calm + 1 : 0;
  if (d.quiet >= 14) finish(sim, path, ev, 'ended');
  else if (d.calm >= 90 || age > 1460) { path.endemic = 1; finish(sim, path, ev, 'endemic'); }
}

function finish(sim, path, ev, outcome) {
  ev.data.outcome = outcome;
  ev.params.outcome = outcome;
  ev.threats = [];
  sim.events.log(ev, outcome === 'ended' ? 'contained' : outcome, { cases: ev.params.totalCases, deaths: ev.params.totalDeaths });
  release(path, ev.id);
  sim.events.end(ev);
}

/** Countries most likely to be reached next, as their largest city and an expected arrival. */
function threats(sim, X, p, path, ev) {
  if (ev.data.zone) return;
  const list = [];
  for (let k = 0; k < X.n; k++) {
    const x = X.s.ext[k];
    if (!(x > 0.004) || path.evCum[k] >= 10 || sim.countries.pop[k] < 1e5) continue;
    const j = path.owner[k] || -1;
    if (j !== -1 && j !== ev.id) continue;
    const cities = sim.world.countryCities[k];
    if (!cities.length) continue;
    // Some introductions die out before one takes hold.
    list.push({ city: cities[0], eta: sim.tick + Math.round(24 * Math.min(180, 2 / x + 7)), level: clamp(0.08 + 12 * p.ifr, 0.08, 0.35), hazard: 'epidemic' });
  }
  list.sort((a, b) => a.eta - b.eta || a.city - b.city);
  ev.threats = list.slice(0, MAX_THREATS);
}

const zoneOf = (lat) => (lat > 15 ? 1 : lat < -15 ? -1 : 0);

/** Opens an event when the seasonal illness surges in a hemisphere. */
function openSeasons(sim, X, p, path) {
  const K = sim.countries, s = X.s;
  for (const zone of [1, -1]) {
    let cases = 0, pop = 0, open = false, top = -1, topC = 0;
    for (let k = 0; k < X.n; k++) {
      if (zoneOf(X.climate.lat[k]) !== zone) continue;
      if (path.owner[k]) { open = true; break; }
      cases += s.newC[k]; pop += K.pop[k];
      if (s.newC[k] > topC) { topC = s.newC[k]; top = k; }
    }
    if (open || top < 0 || cases < 0.0009 * pop || path.rEff < 1) continue;
    const ev = openEvent(sim, p, path, top, { zone, cases, scope: 'regional' });
    for (let k = 0; k < X.n; k++) if (zoneOf(X.climate.lat[k]) === zone) join(path, k, ev.id);
  }
}

/** An endemic illness that turns deadly again gets a new event. */
function resurge(sim, X, p, path) {
  let top = 0;
  for (let k = 1; k < X.n; k++) if (X.s.newD[k] > X.s.newD[top]) top = k;
  path.endemic = 0;
  const ev = openEvent(sim, p, path, top, { cases: X.s.newC[top], scope: 'regional' });
  for (let k = 0; k < X.n; k++) if (X.s.exp[k] + X.s.inf[k] > 1 && !path.owner[k]) join(path, k, ev.id);
}

function spawn(sim, st, params, opts) {
  const X = staticOf(sim), rng = sim.rng('epidemic.emergence');
  if (params.pathogenId && !pathogen(params.pathogenId)) return null;
  const p = pathogen(params.pathogenId) || selectPathogen(params) || selectPathogen({ role: 'pandemic' });
  let k;
  const located = Number.isFinite(opts.lat) && Number.isFinite(opts.lon);
  if (located) k = sim.world.nearestCountry(opts.lat, opts.lon, 1200);
  else k = pickCountry(sim, X, p.emergence.where || 'spillover');
  if (!(k >= 0) || !(sim.countries.pop[k] > 0)) return null;
  const cases = numArg(params.seedCases, 1, 100000) || 20 + rng.int(60);
  return begin(sim, st, p, k, cases, { cause: opts.cause, name: opts.name, lat: located ? opts.lat : undefined, lon: located ? opts.lon : undefined });
}

// ---- queries ------------------------------------------------------------------------------------------

function pathInCountry(p, path, k) {
  const out = { pathogenId: p.id, eventId: path.owner[k], cases: path.cum[k], deaths: path.dth[k] };
  for (const c of COMPARTMENTS) out[c] = path.a[c][2 * k] + path.a[c][2 * k + 1];
  out.vaccinated = path.vac ? path.vac.cov[2 * k] + path.vac.cov[2 * k + 1] : 0;
  return out;
}

const queries = {
  /** The predefined fictional profiles. */
  pathogens: () => PATHOGENS.map(describePathogen),
  /** People needing a hospital bed per country (live array, do not modify). */
  patients: (sim, st) => (st ? st.patients : null),
  /** Smoothed daily deaths per million per country, without the seasonal illness (live array). */
  burden: (sim, st) => (st ? st.dpm : null),
  /** Event id behind the largest non-seasonal outbreak in { country }, 0 if none. */
  eventOf: (sim, st, a) => {
    const k = countryArg(sim, a);
    let id = 0, most = 0;
    if (k >= 0 && st) for (const p of PATHOGENS) {
      const path = st.path[p.id];
      if (!path || !path.owner[k]) continue;
      const v = path.a.H[2 * k] + path.a.H[2 * k + 1];
      if (v > most) { most = v; id = path.owner[k]; }
    }
    return id;
  },
  /** Everything about one country: { country } → { fear, dailyDeathsPerMillion, pathogens: [...] }. */
  country: (sim, st, a) => {
    const k = countryArg(sim, a);
    if (k < 0) return null;
    const list = [];
    for (const p of PATHOGENS) if (st.path[p.id] && (st.path[p.id].cum[k] > 0 || st.path[p.id].vac && st.path[p.id].vac.cov[2 * k] > 0)) list.push(pathInCountry(p, st.path[p.id], k));
    return { country: k, caution: st.fear[k], fatigue: st.fatigue[k], dailyDeathsPerMillion: st.dpm[k], pathogens: list };
  },
  /** World status per pathogen that has appeared. */
  status: (sim, st) => PATHOGENS.filter((p) => st.path[p.id]).map((p) => {
    const path = st.path[p.id];
    let countries = 0;
    for (let k = 0; k < path.cum.length; k++) if (path.cum[k] >= 10) countries++;
    return {
      pathogenId: p.id, role: p.role, active: path.active, totalCases: path.total, totalDeaths: path.deaths, countries, rEff: path.rEff,
      endemic: !!path.endemic, dailyDeaths: path.dDay,
      vaccine: path.vac ? { ready: path.vac.readyTick >= 0, progress: path.vac.progress, readyTick: path.vac.readyTick, dosesPerDay: path.vac.perDay, doses: path.vac.doses } : null,
    };
  }),
  /** Cumulative cases per country of one pathogen: { pathogenId } (live array) or null. */
  casesByCountry: (sim, st, a) => (pathogen(a.pathogenId) && st.path[a.pathogenId] ? st.path[a.pathogenId].cum : null),
  /** New infections and deaths of the last days (all pathogens) in { country }: { firstDay, cases, deaths }. */
  history: (sim, st, a) => {
    const k = countryArg(sim, a);
    if (k < 0) return null;
    const n = sim.world.countries.length, m = Math.min(st.histDay, HISTORY_DAYS), cases = [], deaths = [];
    for (let d = st.histDay - m; d < st.histDay; d++) { const i = (d % HISTORY_DAYS) * n + k; cases.push(st.histCases[i]); deaths.push(st.histDeaths[i]); }
    return { firstDay: st.histDay - m, cases, deaths };
  },
  /** How an outbreak travelled: { event: id } → [{ tick, from, to }] (country ids, first 80). */
  routes: (sim, st, a) => {
    const ev = sim.events.get(a.event);
    return ev && ev.data && ev.data.routes ? ev.data.routes.map((r) => ({ tick: r[0], from: r[1], to: r[2] })) : [];
  },
  commands: () => [{
    type: 'epi:fundVaccine', target: 'global',
    label: L('Oltóanyag-program finanszírozása', 'Fund the vaccine programme'),
    describe: L('Nemzetközi pénz az oltóanyag elkészítésére és gyártására: hamarabb kész, és gyorsabban nő a kínálat.',
      'International money for preparing and producing a vaccine: it is ready sooner and supply grows faster.'),
    params: {
      boost: { kind: 'number', label: L('Támogatás mértéke', 'Level of support'), min: 0, max: 1, step: 0.1, default: 1, unit: '0–1' },
      days: { kind: 'number', label: L('Időtartam', 'Duration'), min: 30, max: 720, step: 10, default: 360, unit: 'd' },
    },
    costUsd: 1.2e10,
  }],
};

export default {
  id: CORE_ID,
  version: 1,
  cadence: 24,
  offset: 0,
  eventTypes: ['epidemic'],
  buildStatic,
  init,
  step,
  spawn,
  queries,
  commands: {
    'epi:fundVaccine': (sim, st, p) => {
      const boost = numArg(p.boost === undefined ? 1 : p.boost, 0, 1), days = numArg(p.days === undefined ? 360 : p.days, 1, 1460);
      if (boost === undefined || days === undefined) return { ok: false, error: 'bad_amount' };
      let n = 0;
      for (const q of PATHOGENS) {
        const path = st.path[q.id];
        if (!path || !path.vac || path.known < 0 || (p.pathogenId && p.pathogenId !== q.id)) continue;
        path.vac.boost = boost; path.vac.boostUntil = sim.tick + Math.round(days * 24); n++;
      }
      return n ? { ok: true, programmes: n } : { ok: false, error: 'no_programme' };
    },
  },
  metrics: {
    'epidemic.newCases': (sim, st) => st.newCases,
    'epidemic.newDeaths': (sim, st) => st.newDeaths,
    'epidemic.patients': (sim, st) => sumArray(st.patients),
  },
  archiveEvent: (sim, st, ev) => ({ outcome: ev.data.outcome || 'ended', routes: ev.data.routes, curve: ev.data.curve }),
};
