// health.system — hospital beds, the injured, and what happens when beds run out.
//
//   hospCap  = people × beds per 1000 × working share of the facilities + surge beds
//   hospLoad = everyday patients + injured who need a bed + epidemic patients
//
// Everyday demand is partly deferrable: from 85 % occupancy planned treatment is postponed.
// Every system opens some extra beds under pressure (more where `sim.politics().health` is
// high); `health:surge` adds field hospitals. Patients without a bed die more often: the
// injured and everyday patients are booked here through sim.impact, epidemic patients in
// epidemic.core, which reads the same occupancy.

import { clamp, clamp01, dexp, dlog10 } from '../../core/dmath.js';
import { HEALTH_ID, CORE_ID, L, activeEvent, countryArg, numArg, countryPoint } from './shared.js';

const EVERY = 6;                     // ticks
export const HEALTH = {
  occupancy: 0.68,                   // everyday demand as a share of nominal beds
  deferrable: 0.3,                   // share of everyday demand that can be postponed
  bedShare: 0.3,                     // injured who need a bed
  healSlow: 1 / 28, healCare: 1 / 13, // recovery per day without / with care
  dieCare: 0.0004, dieNoCare: 0.0035, // deaths among the injured per day with / without care
  excess: 0.0025,                    // deaths per day among everyday patients who find no bed
  surgeUpDays: 12, surgeDownDays: 45,
  openRatio: 1.05, closeRatio: 0.95,
  minPop: 1e5,
};
const TRAUMA_TYPES = ['earthquake', 'tsunami', 'tropical_cyclone', 'flood', 'volcanic_eruption', 'meteor_impact', 'tornado_outbreak',
  'landslide', 'wildfire', 'industrial_accident', 'heatwave', 'cold_wave', 'blackout', 'water_crisis'];

const costUsd = (sim, k, beds, days) => beds * (12000 + 250 * days) * clamp(sim.world.gdpPerCap[k] / 30000, 0.1, 1.6);

function capacity(sim, st) {
  const K = sim.countries, C = sim.cities, W = sim.world, S = W.derived[HEALTH_ID];
  const { fnNum, fnDen } = S;
  fnNum.fill(0); fnDen.fill(0);
  for (let c = 0; c < C.pop.length; c++) {
    const k = W.cityCountry[c];
    if (k < 0) continue;
    // healthInt covers runs without the infrastructure package
    fnNum[k] += C.pop[c] * Math.min(C.health[c], C.healthInt[c]);
    fnDen[k] += C.pop[c];
  }
  const extra = S.extra.fill(0);
  let w = 0;
  for (const u of st.units) {
    if (u.until <= sim.tick) continue;
    // field hospitals open within three days
    extra[u.country] += u.beds * clamp01((sim.tick - u.from + EVERY) / 72);
    st.units[w++] = u;
  }
  st.units.length = w;
  for (let k = 0; k < K.pop.length; k++) {
    const nominal = (K.pop[k] * W.countries[k].bedsPer1000) / 1000;
    const inCities = fnDen[k] > 0 ? S.cityBeds[k] : 0;
    const works = clamp01(inCities * (fnDen[k] > 0 ? fnNum[k] / fnDen[k] : 1) + (1 - inCities) * K.health[k]);
    st.works[k] = works;
    K.hospCap[k] = nominal * (works + st.surge[k] * (0.3 + 0.7 * works)) + extra[k];
  }
}

function step(sim, st) {
  const dt = EVERY / 24, K = sim.countries, C = sim.cities, W = sim.world, S = W.derived[HEALTH_ID];
  capacity(sim, st);
  const patients = sim.query(CORE_ID, 'patients');
  const nK = K.pop.length;
  const cover = S.cover;
  for (let k = 0; k < nK; k++) {
    const nominal = (K.pop[k] * W.countries[k].bedsPer1000) / 1000;
    const epi = patients ? patients[k] : 0, trauma = K.injured[k] * HEALTH.bedShare;
    const everyday = nominal * HEALTH.occupancy, cap = K.hospCap[k];
    const press = cap > 0 ? (everyday + epi + trauma) / cap : 0;
    const defer = HEALTH.deferrable * clamp01((press - 0.85) / 0.25);
    const base = everyday * (1 - defer), load = base + epi + trauma;
    K.hospLoad[k] = load;
    const cov = load > cap ? (load > 0 ? cap / load : 1) : 1;
    cover[k] = cov;
    // surge beds follow the pressure
    const room = 0.05 + 0.3 * sim.politics(k).health;
    const target = room * clamp01((press - 0.8) / 0.3);
    const tau = target > st.surge[k] ? HEALTH.surgeUpDays : HEALTH.surgeDownDays;
    st.surge[k] += (target - st.surge[k]) * (1 - dexp(-dt / tau));
    if (st.surge[k] < 1e-6) st.surge[k] = 0;
    manageOverload(sim, st, k, epi, trauma, base, load, cap);
    if (cov < 1 && base > 0) {
      const dead = Math.min(K.pop[k], base * (1 - cov) * HEALTH.excess * dt);
      if (dead > 0) {
        sim.impact.casualties(activeEvent(sim, st.event[k]), k, dead, { spread: true });
        st.excess[k] += dead;
      }
    }
  }
  treat(sim, st, dt, cover);
}

/** Heals the injured city by city, then the rural remainder of every country. */
function treat(sim, st, dt, cover) {
  const K = sim.countries, C = sim.cities, W = sim.world, S = W.derived[HEALTH_ID];
  const inCities = S.inCities.fill(0), before = S.before;
  for (let k = 0; k < before.length; k++) before[k] = K.injured[k];
  const outcome = (n, care, quality) => {
    const die = (HEALTH.dieNoCare + (HEALTH.dieCare - HEALTH.dieNoCare) * care) * (1.3 - 0.6 * quality);
    const heal = HEALTH.healSlow + (HEALTH.healCare - HEALTH.healSlow) * care;
    S.dead = n * (1 - dexp(-die * dt));
    S.left = (n - S.dead) * dexp(-heal * dt);
  };
  for (let c = 0; c < C.injured.length; c++) {
    const n = C.injured[c];
    if (!(n > 0)) continue;
    const k = W.cityCountry[c];
    if (k < 0) { C.injured[c] = 0; continue; }
    // Beds near the disaster limit care even when the country as a whole copes:
    // the city's own spare beds plus transfers over working roads.
    const works = Math.min(C.health[c], C.healthInt[c]);
    const own = (C.pop[c] * W.countries[k].bedsPer1000) / 1000 * 1.2 * (0.35 + st.surge[k]) * works;
    const moved = 0.05 * Math.max(0, K.hospCap[k]) * C.transport[c];
    const need = n * HEALTH.bedShare;
    const care = Math.min(cover[k], need > 0 ? clamp01((own + moved) / need) : 1);
    outcome(n, care, sim.politics(k).health);
    const dead = Math.min(C.pop[c], S.dead);
    if (dead > 0) sim.impact.casualties(activeEvent(sim, C.lastEvent[c]), k, dead, { city: c });
    st.lost[k] += dead;
    inCities[k] += n;
    C.injured[c] = S.left < 0.5 ? 0 : S.left;
    S.after[k] += C.injured[c];
  }
  for (let k = 0; k < before.length; k++) {
    if (!(before[k] > 0)) { S.after[k] = 0; continue; }
    const rural = Math.max(0, before[k] - inCities[k]);
    let left = 0;
    if (rural > 0.5) {
      outcome(rural, cover[k] * 0.85 * K.transport[k], sim.politics(k).health);
      const dead = Math.min(K.pop[k], S.dead);
      if (dead > 0) sim.impact.casualties(null, k, dead, { spread: true });
      st.lost[k] += dead;
      left = S.left < 0.5 ? 0 : S.left;
    }
    K.injured[k] = S.after[k] + left;
    S.after[k] = 0;
  }
}

function manageOverload(sim, st, k, epi, trauma, base, load, cap) {
  const ratio = cap > 0 ? load / cap : load > 0 ? 9.99 : 0;
  let ev = activeEvent(sim, st.event[k]);
  if (!ev) {
    st.event[k] = 0;
    st.over[k] = ratio > HEALTH.openRatio ? Math.min(255, st.over[k] + 1) : 0;
    if (sim.countries.pop[k] < HEALTH.minPop || st.over[k] < 2) return;
    const nominal = (sim.countries.pop[k] * sim.world.countries[k].bedsPer1000) / 1000;
    const kind = classify(epi, trauma, st.works[k], nominal);
    const at = countryPoint(sim.world, k);
    let cause = null;
    if (kind !== 'epidemic') cause = sim.events.nearestActive(at.lat, at.lon, TRAUMA_TYPES, 2500);
    if (!cause) cause = activeEvent(sim, sim.query(CORE_ID, 'eventOf', { country: k }));
    ev = sim.events.create('health_system_overload', {
      lat: at.lat, lon: at.lon, country: k, cause, phase: 'onset', severity: severity(sim, k, ratio),
      params: { country: k, loadRatio: ratio, cause: kind }, data: { peak: ratio },
    });
    st.event[k] = ev.id;
    return;
  }
  const d = ev.data;
  ev.params.loadRatio = Math.min(99, ratio);
  if (ratio > d.peak) d.peak = ratio;
  ev.severity = Math.max(ev.severity, severity(sim, k, ratio));
  if (ratio < HEALTH.closeRatio) sim.events.end(ev);
  else if (ratio < 0.8 * d.peak) sim.events.setPhase(ev, 'decay');
  else if (sim.tick - ev.startTick >= 72) sim.events.setPhase(ev, 'peak');
}

function classify(epi, trauma, works, nominal) {
  const lost = (1 - works) * nominal;
  if (epi >= 2 * (trauma + lost)) return 'epidemic';
  if (trauma >= 2 * (epi + lost)) return 'trauma';
  if (lost >= 2 * (epi + trauma)) return 'capacity_loss';
  return 'mixed';
}

const severity = (sim, k, ratio) =>
  clamp(0.1 + 0.16 * clamp(ratio - 1, 0, 2) + 0.07 * dlog10(1 + sim.countries.pop[k] / 1e6), 0.1, 0.7);

export default {
  id: HEALTH_ID,
  version: 1,
  cadence: EVERY,
  offset: 0,
  eventTypes: ['health_system_overload'],

  buildStatic(world) {
    const n = world.countries.length, f = () => new Float64Array(n);
    const cityBeds = f();
    // Hospitals concentrate in cities: more than their share of the population.
    for (let k = 0; k < n; k++) {
      let p = 0;
      for (const c of world.countryCities[k]) p += world.cities[c].pop;
      const pop = world.countries[k].pop;
      cityBeds[k] = pop > 0 ? Math.min(0.9, (1.4 * p) / pop) : 0;
    }
    // The rest is scratch space, rewritten in every step.
    return { cityBeds, fnNum: f(), fnDen: f(), extra: f(), cover: f(), inCities: f(), before: f(), after: f(), dead: 0, left: 0 };
  },

  init(sim) {
    const n = sim.world.countries.length;
    const st = {
      surge: new Float64Array(n), works: new Float32Array(n).fill(1),
      units: [],                                       // field hospitals: { country, beds, from, until }
      event: new Int32Array(n), over: new Uint8Array(n),
      lost: new Float64Array(n), excess: new Float64Array(n), // cumulative deaths: injured / everyday patients
    };
    const K = sim.countries;
    for (let k = 0; k < n; k++) K.hospLoad[k] = K.hospCap[k] * HEALTH.occupancy;
    return st;
  },

  step,

  commands: {
    'health:surge': (sim, st, p) => {
      const k = countryArg(sim, p);
      if (k < 0) return { ok: false, error: 'bad_country' };
      const beds = numArg(p.beds, 0, Math.max(50, sim.countries.pop[k] * 0.005));
      const days = numArg(p.days === undefined ? 60 : p.days, 1, 720);
      if (!(beds >= 1) || days === undefined) return { ok: false, error: 'bad_amount' };
      if (st.units.length >= 2000) return { ok: false, error: 'too_many_units' };
      st.units.push({ country: k, beds, from: sim.tick, until: sim.tick + Math.round(days * 24) });
      return { ok: true, beds, days, costUsd: Math.round(costUsd(sim, k, beds, days)) };
    },
  },

  queries: {
    commands: () => [{
      type: 'health:surge', target: 'country',
      label: L('Kórházi kapacitás bővítése', 'Expand hospital capacity'),
      describe: L('Tábori kórházak és egészségügyi segítség: ideiglenes ágyak, amelyek három napon belül állnak munkába.',
        'Field hospitals and medical aid: temporary beds that open within three days.'),
      params: {
        beds: { kind: 'number', label: L('Ágyak', 'Beds'), min: 50, max: 100000, step: 50, default: 2000, unit: '' },
        days: { kind: 'number', label: L('Időtartam', 'Duration'), min: 7, max: 720, step: 1, default: 90, unit: 'd' },
      },
      costUsd: null,                                   // depends on the country: see the command result or query 'surgeCost'
    }],
    surgeCost: (sim, st, a) => (countryArg(sim, a) < 0 ? 0 : costUsd(sim, a.country, a.beds || 0, a.days || 0)),
    /** Health picture of one country: { country }. */
    country: (sim, st, a) => {
      const k = countryArg(sim, a);
      if (k < 0) return null;
      const K = sim.countries, epi = sim.query(CORE_ID, 'patients');
      return {
        country: k, beds: K.hospCap[k], needed: K.hospLoad[k], ratio: K.hospCap[k] > 0 ? K.hospLoad[k] / K.hospCap[k] : 0,
        facilities: st.works[k], surge: st.surge[k],
        fieldBeds: st.units.reduce((t, u) => t + (u.country === k ? u.beds : 0), 0),
        injuredBeds: K.injured[k] * HEALTH.bedShare, epidemicBeds: epi ? epi[k] : 0,
        injuredDeaths: st.lost[k], excessDeaths: st.excess[k], eventId: st.event[k],
      };
    },
  },

  metrics: {
    'health.excessDeaths': (sim, st) => { let t = 0; for (let k = 0; k < st.excess.length; k++) t += st.excess[k] + st.lost[k]; return t; },
  },

  archiveEvent: (sim, st, ev) => ({ peak: Math.round((ev.data.peak || 0) * 100) / 100 }),
};
