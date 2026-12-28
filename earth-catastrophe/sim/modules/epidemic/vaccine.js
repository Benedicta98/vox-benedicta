// Vaccination programmes: preparation time, supply ramp-up, sharing between countries and the
// giving of doses. A dose is an abstract unit that protects one person with the profile's efficacy.

import { clamp, clamp01 } from '../../core/dmath.js';
import { activeEvent } from './shared.js';

export const VACCINE = {
  perDay: 0.006,        // world supply at full production, doses per person and day
  rampDays: 150,        // from the first dose to full production
  give: 0.009,          // most doses a well-organised country can give, per person and day
  repeatDays: 540,      // a vaccinated person counts as due again after this time
};

export function createVaccine(p, n) {
  return {
    progress: p.vaccine.ready ? 1 : 0, readyTick: -1, boost: 0, boostUntil: 0, ramp: 0, perDay: 0, doses: 0,
    cov: new Float64Array(2 * n),   // people vaccinated and not due again, per group
  };
}

export function developVaccine(sim, p, path) {
  const v = path.vac;
  if (path.known < 0) return;
  const boost = sim.tick < v.boostUntil ? v.boost : 0;
  if (v.readyTick >= 0) { v.ramp = Math.min(1, v.ramp + (1 + boost) / VACCINE.rampDays); return; }
  if (v.progress < 1) v.progress += (1 + 1.5 * boost) / p.vaccine.devDays;
  if (v.progress < 1) return;
  v.progress = 1; v.readyTick = sim.tick;
  let id = 0;
  for (let k = 0; k < path.owner.length; k++) id = Math.max(id, path.owner[k]);
  const ev = activeEvent(sim, id);
  if (ev) {
    sim.events.log(ev, 'vaccine_ready', {});
    sim.emit('epi:vaccine', { event: ev, pathogenId: p.id });
  }
}

export function allocateDoses(sim, X, p, path, prog) {
  const v = path.vac, K = sim.countries, n = X.n, cov = v.cov;
  const { demand, weight, given, need } = X.s.vac;
  v.perDay = 0;
  if (v.readyTick < 0) return;
  let world = 0, wanted = 0, sum = 0, donors = 0, gdp = 0;
  for (let k = 0; k < n; k++) {
    cov[2 * k] -= cov[2 * k] / VACCINE.repeatDays; cov[2 * k + 1] -= cov[2 * k + 1] / VACCINE.repeatDays;
    const N = K.pop[k];
    world += N; demand[k] = 0; given[k] = 0;
    // regional outbreaks: only affected countries vaccinate
    if (!(N > 0) || !(prog.vaccination[k] > 0) || path.active < 1 || (p.multi && !(path.owner[k] && path.evCum[k] > 50))) continue;
    const pol = sim.politics(k), accept = clamp(0.45 + 0.5 * (0.5 * K.trust[k] + 0.5 * pol.trust), 0, 0.95);
    const reach = p.multi ? 0.4 : path.endemic ? 0.6 : 1;   // targeted campaigns; repeat doses of an endemic illness
    const room = reach * accept * N - cov[2 * k] - cov[2 * k + 1];
    if (!(room > 0)) continue;
    demand[k] = Math.min(room, N * VACCINE.give * (0.25 + 0.75 * pol.health) * prog.vaccination[k] * K.health[k]);
    wanted += demand[k];
    const r = sim.world.resilience[k];
    weight[k] = demand[k] * (0.05 + r * r); need[k] = demand[k] * (1.3 - r);
    donors += prog.share[k] * K.gdp[k]; gdp += K.gdp[k];
  }
  if (!(wanted > 0)) return;
  const supply = world * VACCINE.perDay * v.ramp;
  // A shared part goes where the need is, the rest where the money is; leftovers go round again.
  const shared = gdp > 0 ? clamp01(donors / gdp) : 0;
  let left = Math.min(supply, wanted);
  for (let round = 0; round < 4 && left > 1; round++) {
    let sw = 0, sn = 0;
    for (let k = 0; k < n; k++) if (demand[k] > given[k]) { sw += weight[k]; sn += need[k]; }
    if (!(sw > 0) || !(sn > 0)) break;
    sum = 0;
    for (let k = 0; k < n; k++) {
      if (!(demand[k] > given[k])) continue;
      const g = Math.min(demand[k] - given[k], left * ((1 - shared) * weight[k] / sw + shared * need[k] / sn));
      given[k] += g; sum += g;
    }
    left -= sum;
  }
  const { S, W, E, I, H, R, V } = path.a, eff = p.vaccine.efficacy;
  for (let k = 0; k < n; k++) {
    if (!(given[k] > 0)) continue;
    const g0 = 2 * k, g1 = g0 + 1, N = K.pop[k];
    const N1 = N * X.riskShare[k], N0 = N - N1;
    const room0 = Math.max(0, 0.95 * N0 - cov[g0]), room1 = Math.max(0, 0.95 * N1 - cov[g1]);
    let d1 = prog.priority[k] === 0 ? Math.min(room1, 0.85 * given[k]) : Math.min(room1, given[k] * X.riskShare[k]);
    const d0 = Math.min(room0, given[k] - d1);
    d1 = Math.min(room1, given[k] - d0);
    for (let i = g0; i <= g1; i++) {
      const d = i === g0 ? d0 : d1;
      if (!(d > 0)) continue;
      const people = S[i] + W[i] + E[i] + I[i] + H[i] + R[i] + V[i];
      if (!(people > 0)) continue;
      const f = Math.min(1, d / Math.max(1, people - Math.min(cov[i], V[i])));
      const s = S[i] * f, w = W[i] * f * eff;
      // of those never infected, `eff` become protected; the others are at least ill less severely
      S[i] -= s; V[i] += s * eff + w; W[i] += s * (1 - eff) - w;
      cov[i] += d; v.perDay += d;
    }
  }
  v.doses += v.perDay;
}
