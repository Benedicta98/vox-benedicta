// The compartment kernel: one day of one pathogen in every country. Pure arithmetic on typed
// arrays — no simulation object, so it can be unit-tested on its own.
//
// Every country has two groups, everybody (node 2k) and people at higher risk (node 2k + 1).
// Compartments (people):
//   S  never infected             W  protection has waned: can be infected again, usually mildly
//   E  infected, not infectious   I  infectious
//   H  needs a hospital bed       R  protected after infection      V  protected by vaccination
// S + W + E + I + H + R + V of both groups = population of the country. People only move
// between compartments; the only way out is death in H, reported to the caller.
//
// Daily flows of a node in country k:
//   λ         = β_k · I_k / (x_k · N_k)        x_k = share of the population that can be reached
//   S, W → E  = (S + ρ·W) reachable · (1 − e^−λ), plus infections brought in by travellers
//   E → I     = E / incubation
//   I → H | R = I / infectious, share needing a bed by group
//   H → † | R = H / stay, share dying by group, country and access to a bed
//   R → W, V → W  waning
// Expected flows below SMALL people a day are drawn at random (new infections in clusters), so
// introductions often die out and an outbreak can really end.

import { dexp } from '../../core/dmath.js';
import { gammaMean1 } from './shared.js';

export const SMALL = 12;
export const COMPARTMENTS = ['S', 'W', 'E', 'I', 'H', 'R', 'V'];

/** Zeroed compartments (plus `mild`, the recent share of repeat infections) for n countries. */
export function createCompartments(n) {
  const a = {};
  for (const c of COMPARTMENTS) a[c] = new Float64Array(2 * n);
  a.mild = new Float64Array(2 * n);
  return a;
}

/** People of country k in all compartments. */
export function countryTotal(a, k) {
  const i = 2 * k, j = i + 1;
  return a.S[i] + a.W[i] + a.E[i] + a.I[i] + a.H[i] + a.R[i] + a.V[i] + a.S[j] + a.W[j] + a.E[j] + a.I[j] + a.H[j] + a.R[j] + a.V[j];
}

/** Scales the compartments of every country to its current population (deaths from other causes strike all alike). */
export function reconcile(a, pop, riskShare) {
  for (let k = 0; k < pop.length; k++) {
    const N = pop[k], tot = countryTotal(a, k);
    if (tot === N) continue;
    if (!(tot > 0)) {
      if (N > 0) { a.S[2 * k] = N * (1 - riskShare[k]); a.S[2 * k + 1] = N * riskShare[k]; }
      continue;
    }
    const f = N > 0 ? N / tot : 0;
    for (let c = 0; c < COMPARTMENTS.length; c++) { const x = a[COMPARTMENTS[c]]; x[2 * k] *= f; x[2 * k + 1] *= f; }
  }
}

const draw = (rng, m) => (m < SMALL ? (m > 0 ? rng.poisson(m) : 0) : m);

/**
 * @param {object} a  compartments
 * @param {object} p  { pE, pI, pH, wane, vwane, resuscept, resevere, burst, hosp: [general, at risk] }
 * @param {object} c  per-country inputs: pop, beta, reach, ext (infections brought in), fate0 / fate1 (probability
 *                    that a patient of either group dies), sev (severity factor from vaccination, per node), rng;
 *                    outputs (overwritten): newC, newD, inf, exp, hosp, sus, loc (locally acquired cases)
 */
export function stepDay(a, p, c) {
  const { S, W, E, I, H, R, V, mild } = a;
  const { pop, beta, reach, ext, sev, rng, newC, newD, inf, exp, hosp, loc } = c;
  const { pE, pI, pH, wane, vwane, resuscept, resevere, burst } = p;
  for (let k = 0; k < pop.length; k++) {
    newC[k] = 0; newD[k] = 0; loc[k] = 0;
    const N = pop[k];
    if (!(N > 0)) { inf[k] = exp[k] = hosp[k] = 0; continue; }
    const g0 = 2 * k, g1 = g0 + 1;
    const Ik = I[g0] + I[g1], open = S[g0] + S[g1] + W[g0] + W[g1];
    // infections
    let pS = 0, pW = 0, scaleLoc = 1, imported = 0;
    const x = reach ? reach[k] : 1;
    const free = open > 0 ? Math.max(0, open - (1 - x) * N) / open : 0;
    if (free > 0) {
      if (Ik > 0) {
        const lam = (beta[k] * Ik) / (x * N);
        pS = free * (lam < 1e-6 ? lam : 1 - dexp(-lam));
        pW = free * (lam < 1e-6 ? lam * resuscept : 1 - dexp(-lam * resuscept));
        if (Ik < 60 && burst < 4) scaleLoc = gammaMean1(rng, burst * (Ik > 1 ? Ik : 1));
      }
      if (ext[k] > 0) imported = Math.min(draw(rng, (ext[k] * open) / N), 0.01 * open * free);
    }
    let sumE = 0, sumI = 0, sumH = 0;
    for (let i = g0; i <= g1; i++) {
      let s = S[i], w = W[i], e = E[i], q = I[i], h = H[i], r = R[i], v = V[i];
      // S, W → E
      let fromS = 0, fromW = 0;
      if (pS > 0) {
        const mS = s * pS, mW = w * pW, m = (mS + mW) * scaleLoc;
        if (m > 0) {
          const got = draw(rng, m), f = got / (mS + mW);
          fromS = Math.min(s * free, mS * f); fromW = Math.min(w * free, mW * f);
          loc[k] += fromS + fromW;
        }
      }
      if (imported > 0) {
        const f = imported / open;
        fromS = Math.min(s, fromS + s * f); fromW = Math.min(w, fromW + w * f);
      }
      const cases = fromS + fromW;
      // E → I → H | R
      const eOut = e > 0 ? Math.min(e, draw(rng, e * pE)) : 0;
      let toH = 0, toR = 0;
      if (q > 0) {
        const out = q * pI, share = p.hosp[i - g0] * sev[i] * (1 - (1 - resevere) * mild[i]);
        toH = draw(rng, out * share); toR = draw(rng, out * (1 - share));
        const t = toH + toR;
        if (t > q) { toH *= q / t; toR = q - toH; }
      }
      // H → death | R
      let dead = 0, well = 0;
      if (h > 0) {
        const out = h * pH, fate = i === g0 ? c.fate0[k] : c.fate1[k];
        dead = draw(rng, out * fate); well = draw(rng, out * (1 - fate));
        const t = dead + well;
        if (t > h) { dead *= h / t; well = h - dead; }
      }
      const rw = r * wane, vw = v * vwane;
      s -= fromS; w += rw + vw - fromW;
      e += cases - eOut; q += eOut - toH - toR; h += toH - dead - well;
      r += toR + well - rw; v -= vw;
      // Remainders too small to be people are returned to R, so nobody is lost.
      if (e < 1e-6) { r += e; e = 0; }
      if (q < 1e-6) { r += q; q = 0; }
      if (h < 1e-6) { r += h; h = 0; }
      S[i] = s > 0 ? s : 0; W[i] = w > 0 ? w : 0; E[i] = e; I[i] = q; H[i] = h; R[i] = r > 0 ? r : 0; V[i] = v;
      if (cases > 0) mild[i] += 0.12 * (fromW / cases - mild[i]);
      newC[k] += cases; newD[k] += dead;
      sumE += e; sumI += q; sumH += h;
    }
    exp[k] = sumE; inf[k] = sumI; hosp[k] = sumH;
  }
}

/** Final size of a simple epidemic in a closed population that starts with susceptible share s0 (tests). */
export function finalSize(r0, s0 = 1) {
  if (r0 * s0 <= 1) return 0;
  let z = s0;
  for (let i = 0; i < 300; i++) z = s0 * (1 - dexp(-r0 * z));
  return z;
}
