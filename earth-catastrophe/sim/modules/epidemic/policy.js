// epidemic.policy — what governments do about epidemics.
//
// Five levers per country, each 0..1:
//   npi          stringency of public-health measures (column countries.npi)
//   travel       openness to international travel (column countries.travel)
//   vaccination  effort of the vaccination campaign
//   response     outbreak response: tracing, isolation of patients, treatment programmes
//   share        part of the country's vaccine doses given to the international pool
// plus `priority`: whether people at risk are vaccinated first.
//
// Where `sim.aiControls(country)` the government sets targets from its picture of the
// situation (deaths, hospital load, outbreaks elsewhere) with a delay that depends on
// governance. Everywhere the levers move gradually towards their targets. Player commands
// override the AI. The cost of measures falls on society.economy, which reads npi and travel.
//
// Compliance follows trust and wears off while measures last.

import { clamp, clamp01 } from '../../core/dmath.js';
import { POLICY_ID, CORE_ID, L, countryArg, numArg } from './shared.js';

const LEVERS = ['npi', 'travel', 'vaccination', 'response', 'share'];
const REST = { npi: 0, travel: 1, vaccination: 0, response: 0, share: 0 };
/** Largest change per day. */
const RATE = { npi: 0.08, travel: 0.12, vaccination: 0.05, response: 0.04, share: 0.05 };

function init(sim) {
  const n = sim.world.countries.length, st = {
    target: {}, level: {},
    manual: new Float64Array(n),       // tick until which player orders hold (−1 = for good, 0 = none)
    priority: new Uint8Array(n),       // 0 people at risk first, 1 everybody alike
    alarm: new Float32Array(n),        // the government's picture of the situation 0..1
    abroad: 0,                         // how threatening the situation is worldwide 0..1
    fatigue: new Float32Array(n), compliance: new Float32Array(n),
    supply: 0,                         // world supply of treatment 0..1, ramps up with demand
  };
  for (const l of LEVERS) { st.target[l] = new Float32Array(n).fill(REST[l]); st.level[l] = new Float32Array(n).fill(REST[l]); }
  for (let k = 0; k < n; k++) st.compliance[k] = complianceOf(sim, st, k);
  return st;
}

function complianceOf(sim, st, k) {
  const trust = 0.5 * sim.countries.trust[k] + 0.5 * sim.politics(k).trust;
  return clamp((0.3 + 0.8 * trust) * (1 - 0.5 * st.fatigue[k]), 0.1, 1);
}

/** Situation abroad and need for treatment, from the pathogens in circulation. */
function outlook(sim, st) {
  const list = sim.query(CORE_ID, 'status') || [];
  let threat = 0, patients = 0;
  for (const p of list) {
    if (p.role === 'seasonal' || p.endemic || p.active < 1) continue;
    const grave = p.role === 'severe-pandemic' ? 1 : p.role === 'pandemic' ? 0.7 : 0.25;
    threat = Math.max(threat, grave * clamp01((p.countries - 2) / 30));
    patients += p.active;
  }
  st.abroad += (threat - st.abroad) * 0.1;
  st.supply += ((patients > 100 ? 1 : 0) - st.supply) / (patients > 100 ? 120 : 300);
}

function decide(sim, st, k, dpm, patients) {
  const K = sim.countries, pol = sim.politics(k), T = st.target;
  const cap = K.hospCap[k], load = cap > 0 ? K.hospLoad[k] / cap : 0;
  const epiShare = K.hospLoad[k] > 0 ? patients / K.hospLoad[k] : 0;
  const strain = clamp01((load - 0.75) / 0.6) * clamp01(4 * epiShare);
  const deaths = dpm / (dpm + 4);
  const seen = clamp01(0.75 * deaths + 0.55 * strain + 0.12 * st.abroad);
  // A capable government sees trouble within days, a weak one within weeks.
  st.alarm[k] += (seen - st.alarm[k]) / (seen > st.alarm[k] ? 5 + 16 * (1 - pol.governance) : 25);
  const alarm = st.alarm[k], will = (0.55 + 0.45 * pol.governance) * (0.75 + 0.35 * pol.trust);
  T.npi[k] = alarm < 0.03 ? 0 : clamp(1.05 * alarm * will * (1 - 0.45 * st.fatigue[k]), 0, 0.85);
  // Borders close while the threat is mostly abroad; once it is at home that helps little.
  T.travel[k] = clamp(1 - will * (0.65 * st.abroad * (1 - 0.5 * deaths) + 0.3 * alarm), 0.15, 1);
  const outbreak = st.abroad > 0.02 || patients > 1;
  T.vaccination[k] = outbreak ? clamp01(0.4 + 0.4 * pol.governance + 0.4 * Math.max(alarm, st.abroad)) : 0;
  T.response[k] = outbreak ? clamp01(0.3 + 0.5 * pol.governance + 0.4 * alarm) : 0;
  T.share[k] = sim.world.resilience[k] > 0.75 ? 0.3 * pol.governance : 0;
  st.priority[k] = 0;
}

function step(sim, st) {
  const K = sim.countries, n = K.pop.length;
  const dpm = sim.query(CORE_ID, 'burden'), patients = sim.query(CORE_ID, 'patients');
  outlook(sim, st);
  for (let k = 0; k < n; k++) {
    const held = st.manual[k] < 0 || st.manual[k] > sim.tick;
    if (!held) {
      st.manual[k] = 0;
      if (sim.aiControls(k)) decide(sim, st, k, dpm ? dpm[k] : 0, patients ? patients[k] : 0);
      else for (const l of LEVERS) st.target[l][k] = REST[l];
    }
    for (const l of LEVERS) {
      const a = st.level[l], d = st.target[l][k] - a[k];
      a[k] += clamp(d, -RATE[l], RATE[l]);
      if (Math.abs(a[k] - REST[l]) < 1e-3 && st.target[l][k] === REST[l]) a[k] = REST[l];
    }
    K.npi[k] = clamp01(st.level.npi[k]); K.travel[k] = clamp01(st.level.travel[k]);
    // People tire of long measures, and recover when they are lifted.
    st.fatigue[k] = clamp01(st.fatigue[k] + (st.level.npi[k] > 0.1 ? st.level.npi[k] / 200 : -1 / 180));
    st.compliance[k] = complianceOf(sim, st, k);
  }
}

function setPolicy(sim, st, p) {
  const k = countryArg(sim, p);
  if (k < 0) return { ok: false, error: 'bad_country' };
  if (p.auto === true) { st.manual[k] = 0; return { ok: true, auto: true }; }
  const next = {};
  for (const l of LEVERS) {
    if (p[l] === undefined || p[l] === null) continue;
    const v = numArg(p[l], 0, 1);
    if (v === undefined) return { ok: false, error: `bad_${l}` };
    next[l] = v;
  }
  if (p.priority !== undefined && p.priority !== 'risk' && p.priority !== 'even') return { ok: false, error: 'bad_priority' };
  if (!Object.keys(next).length && p.priority === undefined) return { ok: false, error: 'nothing_to_set' };
  const days = p.days === undefined ? undefined : numArg(p.days, 1, 3650);
  if (p.days !== undefined && days === undefined) return { ok: false, error: 'bad_days' };
  for (const l of Object.keys(next)) st.target[l][k] = next[l];
  if (p.priority) st.priority[k] = p.priority === 'even' ? 1 : 0;
  // Orders to a country run by the AI (international advice) hold for a while, one's own for good.
  st.manual[k] = days !== undefined ? sim.tick + Math.round(days * 24) : sim.aiControls(k) ? sim.tick + 90 * 24 : -1;
  return { ok: true, country: k, set: next, untilTick: st.manual[k] };
}

const slider = (hu, en, def) => ({ kind: 'number', label: L(hu, en), min: 0, max: 1, step: 0.05, default: def, unit: '0–1' });

export default {
  id: POLICY_ID,
  version: 1,
  cadence: 24,
  offset: 0,
  init,
  step,
  commands: { 'epi:setPolicy': setPolicy },
  queries: {
    /** Live levels for epidemic.core: { vaccination, response, share, priority, compliance, supply }. */
    programmes: (sim, st) => (st ? {
      vaccination: st.level.vaccination, response: st.level.response, share: st.level.share, priority: st.priority, compliance: st.compliance, supply: st.supply,
    } : null),
    /** Policy of one country: { country }. */
    country: (sim, st, a) => {
      const k = countryArg(sim, a);
      if (k < 0) return null;
      const now = {}, target = {};
      for (const l of LEVERS) { now[l] = st.level[l][k]; target[l] = st.target[l][k]; }
      return {
        country: k, now, target, priority: st.priority[k] ? 'even' : 'risk', compliance: st.compliance[k], fatigue: st.fatigue[k], alarm: st.alarm[k],
        control: st.manual[k] !== 0 ? 'manual' : sim.aiControls(k) ? 'ai' : 'none', untilTick: st.manual[k],
      };
    },
    commands: () => [{
      type: 'epi:setPolicy', target: 'country',
      label: L('Járványügyi intézkedések', 'Public-health measures'),
      describe: L('Az intézkedések szigora, a nemzetközi utazás, az oltási kampány és a helyi járványelhárítás beállítása. A szigor lassítja a terjedést, de terheli a gazdaságot, és idővel egyre kevesebben tartják be.',
        'Sets the strictness of measures, international travel, the vaccination campaign and the outbreak response. Strictness slows the spread but burdens the economy, and compliance wears off with time.'),
      params: {
        npi: slider('Intézkedések szigora', 'Strictness of measures', 0.5),
        travel: slider('Nemzetközi utazás nyitottsága', 'Openness to international travel', 0.5),
        vaccination: slider('Oltási kampány', 'Vaccination campaign', 1),
        response: slider('Helyi járványelhárítás és kezelés', 'Outbreak response and treatment', 1),
        share: slider('Megosztott oltóanyag aránya', 'Share of doses given to others', 0.1),
        priority: { kind: 'enum', label: L('Oltási sorrend', 'Vaccination order'), options: ['risk', 'even'], default: 'risk' },
      },
      costUsd: null,
    }],
  },
  metrics: {
    'epidemic.meanNpi': (sim) => {
      const K = sim.countries;
      let a = 0, b = 0;
      for (let k = 0; k < K.pop.length; k++) { a += K.npi[k] * K.pop[k]; b += K.pop[k]; }
      return b > 0 ? a / b : 0;
    },
  },
};
