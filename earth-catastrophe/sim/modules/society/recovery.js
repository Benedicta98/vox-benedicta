// society.recovery — rebuilding after a catastrophe.
//
// * Destroyed capital (`countries.lossUsd` increments) is a stock that is worked off by
//   investment: ordinary reconstruction capacity (a few per cent of output a year), plus money
//   assigned from the emergency budget and foreign aid through `recovery:fund`.
// * City damage falls with the reconstruction of the country, places with priority first.
// * Displaced people return as homes are rebuilt or replaced; the ones whose homes are still
//   ruins, and those from contaminated ground, have to wait.
// Speed depends on governance and infrastructure (sim.politics), on public order and on how well
// transport and electricity work — so the same quake is a matter of months in one place and of
// many years in another.

import { clamp, clamp01 } from '../../core/dmath.js';
import { payloadId, payloadNum } from '../infrastructure/common.js';

export const RECOVERY_ID = 'society.recovery';

export const RECOVERY_PARAMS = {
  /** Fastest possible reconstruction time constant (planning, permits, logistics), days. */
  minTauDays: 200,
  /** Ordinary reconstruction investment, share of annual output (at full organisational speed). */
  capacityPerYear: 0.05,
  /** Time constant for finding other housing for people whose home is gone, days. */
  rehouseDays: 75,
  /** Share of the people from destroyed homes who stay displaced until those homes are rebuilt. */
  waitForHome: 0.45,
  /** Capital stock in multiples of annual output (as in sim/core/impact.js). */
  capitalPerGdp: 3.2,
};
const P = RECOVERY_PARAMS;

/** How fast a country gets things done, 0.05..1.1. */
function speedOf(sim, k) {
  const p = sim.politics(k), K = sim.countries;
  const institutions = 0.25 + 0.5 * p.governance + 0.3 * p.infra;
  const logistics = 0.3 + 0.5 * K.transport[k] + 0.2 * K.power[k];
  const order = 0.4 + 0.6 * clamp01(K.stability[k] / 0.7);
  return institutions * logistics * order * (1 - 0.7 * p.war);
}

export default {
  id: RECOVERY_ID,
  version: 1,
  cadence: 24,

  init(sim) {
    const nC = sim.countries.pop.length;
    return {
      prevLoss: Float64Array.from(sim.countries.lossUsd),
      lost: new Float64Array(nC),        // destroyed capital not yet replaced, USD
      fund: new Float64Array(nC),        // earmarked money waiting to be spent, USD
      spend: new Float64Array(nC),       // reconstruction spending of the last day, USD
      spentTotal: new Float64Array(nC),
      gap: new Float32Array(nC),         // lost / capital stock
      prio: new Float32Array(sim.cities.pop.length).fill(1),
    };
  },

  step(sim, st) {
    const K = sim.countries, C = sim.cities, world = sim.world;
    const nC = K.pop.length;
    for (let k = 0; k < nC; k++) {
      const d = K.lossUsd[k] - st.prevLoss[k];
      if (d > 0) st.lost[k] += d;
      st.prevLoss[k] = K.lossUsd[k];
      const lost = st.lost[k];
      let share = 0;                                          // part of the ruins cleared and rebuilt today
      const cities = world.countryCities[k];
      const speed = lost > 0 || K.displaced[k] > 0 || st.fund[k] > 0 ? speedOf(sim, k) : 0;
      if (lost > 1) {
        const fastest = (lost / P.minTauDays) * speed;
        const own = ((P.capacityPerYear * K.gdp[k]) / 365) * speed;
        const need = fastest + own * 0.02;                    // small constant term so the tail ends
        const fromFund = Math.min(st.fund[k], Math.max(0, need - own * 0.6));
        const s = Math.min(lost, need, own + fromFund);
        st.fund[k] -= fromFund;
        st.lost[k] = lost - s;
        st.spend[k] = s; st.spentTotal[k] += s;
        share = s / lost;
      } else {
        st.lost[k] = 0;
        st.spend[k] = 0;
        // nothing left to rebuild: unused money goes back to the treasury (see crisis.response)
        share = speed / P.minTauDays;
      }
      st.gap[k] = clamp(st.lost[k] / Math.max(1, P.capitalPerGdp * world.countries[k].gdpUsd), 0, 1);
      if (speed === 0) continue;

      // cities
      let before = 0, after = 0;
      for (let i = 0; i < cities.length; i++) {
        const c = cities[i];
        const dmg = C.damage[c], out = C.displaced[c];
        if (dmg > 0) {
          const v = dmg - (dmg + 0.02) * Math.min(0.2, share * st.prio[c]) * (0.5 + 0.5 * C.transport[c]);
          C.damage[c] = v > 0.002 ? v : 0;
        } else if (st.prio[c] !== 1) st.prio[c] = 1;
        if (!(out > 0)) continue;
        before += out;
        const contam = sim.fields.contam[world.cityCell[c]];
        const wait = C.pop[c] * Math.min(0.85, P.waitForHome * 0.85 * C.damage[c] + (contam > 0.2 ? 0.2 * contam : 0));
        const rate = Math.min(0.2, (speed * st.prio[c]) / P.rehouseDays);
        let v = out > wait ? wait + (out - wait) * (1 - rate) : out;
        v = Math.min(v, C.pop[c]);
        if (v < 5) v = 0;
        C.displaced[c] = v;
        after += v;
      }
      // people from outside the listed cities
      const rural0 = Math.max(0, K.displaced[k] - before);
      let rural = rural0 * (1 - Math.min(0.2, (0.8 * speed) / P.rehouseDays));
      if (rural < 20) rural = 0;
      K.displaced[k] = Math.min(K.pop[k], after + rural);
    }
  },

  commands: {
    /** Assigns money to reconstruction: { country, usd }. The caller has already paid for it. */
    'recovery:fund': (sim, st, p) => {
      const k = payloadId(p.country, sim.countries.pop.length), usd = payloadNum(p.usd, 0, 0, 1e14);
      if (k < 0 || !(usd > 0)) return { ok: false, error: 'bad_payload' };
      st.fund[k] += usd;
      return { ok: true };
    },
    /** Order of rebuilding inside a country: { city, weight: 0.25..3 } (1 = normal). */
    'recovery:priority': (sim, st, p) => {
      const c = payloadId(p.city, sim.cities.pop.length);
      if (c < 0) return { ok: false, error: 'bad_payload' };
      st.prio[c] = payloadNum(p.weight, 1, 0.25, 3);
      return { ok: true };
    },
  },

  queries: {
    commands: () => COMMANDS,
    /** Destroyed capital not yet replaced as a share of the capital stock, per country (live array). */
    capitalGap: (sim, st) => st.gap,
    /** Reconstruction spending per country yesterday, USD (live array). */
    spending: (sim, st) => st.spend,
    /** Unspent earmarked money per country, USD (live array). */
    funds: (sim, st) => st.fund,
    /** { country } → { lostUsd, fundUsd, spendPerDayUsd, spentUsd, gap, etaDays }. */
    status: (sim, st, a) => {
      const k = payloadId(a.country, st.lost.length);
      if (k < 0) return null;
      const s = st.spend[k];
      return { country: k, lostUsd: st.lost[k], fundUsd: st.fund[k], spendPerDayUsd: s, spentUsd: st.spentTotal[k], gap: st.gap[k], etaDays: s > 0 ? Math.round((st.lost[k] / s) * 2) : 0 };
    },
  },

  metrics: {
    'recovery.lostCapital': (sim, st) => { let t = 0; for (let k = 0; k < st.lost.length; k++) t += st.lost[k]; return t; },
  },
};

const COMMANDS = [{
  type: 'recovery:priority', target: 'city',
  label: { hu: 'Újjáépítési sorrend', en: 'Rebuilding order' },
  describe: { hu: 'Megadja, mennyire kerüljön előre a város az ország újjáépítésében.', en: 'Decides how far up the list this city is when the country rebuilds.' },
  params: { weight: { kind: 'number', label: { hu: 'Súly', en: 'Weight' }, min: 0.25, max: 3, step: 0.25, default: 2, unit: '×' } },
  costUsd: 0,
}];
