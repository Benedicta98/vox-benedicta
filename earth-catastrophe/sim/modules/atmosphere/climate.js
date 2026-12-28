// atmosphere.climate — the weather and climate fields everything else reads.
//
// A statistical weather generator, not a fluid model: seasonal normals (climatology.js) plus
// four anomaly fields on a coarse 5° grid that are advected, damped and refreshed with noise
// every day:
//   P  transient highs and lows (synoptic waves, travel with the westerlies / trade winds)
//   S  slow temperature regimes ("blocking"), the source of heatwaves and cold spells
//   N  moisture noise
//   Q  slow wetness regimes (weeks to months), the source of droughts and wet seasons
// Wind anomalies follow the pressure pattern, warm air rides on poleward wind, rain falls in
// lows. Soil moisture and snow are integrated from the resulting rain and temperature.
//
// Order inside a daily step: first the water balance of the day that has just ended (it
// includes the rain other modules added to `fields.precip`), then the weather of the new day.

import { clamp, smoothstep } from '../../core/geo.js';
import { dexp, dsin, dcos, TWO_PI } from '../../core/dmath.js';
import { CLIMATE_ID } from './common.js';
import { climatology, COARSE_H, COARSE_W, monthPos, pet, SOIL_CAP_MM, MM_PER_CM_SNOW } from './climatology.js';

const CW = COARSE_W, CH = COARSE_H, CN = CW * CH;

/** Memory per day, eastward drift (coarse cells/day) per latitude band, smoothing passes. */
const ANOMALIES = {
  P: { keep: 0.80, passes: 2 },
  S: { keep: 0.925, passes: 2 },
  N: { keep: 0.55, passes: 1 },
  Q: { keep: 0.985, passes: 2 },
};

/** Eastward drift of synoptic systems, coarse cells per day, per coarse row. */
function driftOf(row) {
  const a = Math.abs(90 - (row + 0.5) * 5);
  return 1.7 * smoothstep(22, 42, a) * (1 - 0.5 * smoothstep(60, 80, a)) - 0.8 * (1 - smoothstep(12, 28, a));
}

const mod = (x, m) => ((x % m) + m) % m;

/** White noise smoothed to synoptic scale, unit variance. */
function smoothNoise(rng, passes) {
  let a = new Float64Array(CN), b = new Float64Array(CN);
  for (let i = 0; i < CN; i++) a[i] = rng.next() - 0.5;
  for (let p = 0; p < passes; p++) {
    for (let r = 0; r < CH; r++) for (let c = 0; c < CW; c++) {
      const o = r * CW;
      b[o + c] = 0.25 * a[o + (c + CW - 1) % CW] + 0.5 * a[o + c] + 0.25 * a[o + (c + 1) % CW];
    }
    for (let r = 0; r < CH; r++) {
      const u = Math.max(0, r - 1) * CW, o = r * CW, d = Math.min(CH - 1, r + 1) * CW;
      for (let c = 0; c < CW; c++) a[o + c] = 0.25 * b[u + c] + 0.5 * b[o + c] + 0.25 * b[d + c];
    }
  }
  // uniform variance 1/12; each pass multiplies it by a known factor per dimension
  const k = Math.sqrt(12) / (passes === 1 ? 0.375 : 0.2734375);
  for (let i = 0; i < CN; i++) a[i] *= k;
  return a;
}

/** One day of an anomaly field: drift, decay, fresh noise. */
function evolve(field, rng, spec, moves) {
  const noise = smoothNoise(rng, spec.passes);
  const a = spec.keep;
  for (let r = 0; r < CH; r++) {
    const d = moves ? driftOf(r) : 0, sh = Math.floor(d), f = d - sh, o = r * CW;
    const row = field.slice(o, o + CW);
    // variance lost by the linear interpolation is given back through the noise term
    const kept = a * a * (1 - 1.1 * f * (1 - f) * (spec.passes === 2 ? 0.5 : 0.9));
    const b = Math.sqrt(Math.max(0.02, 1 - kept));
    for (let c = 0; c < CW; c++) {
      const x0 = row[mod(c - sh, CW)], x1 = row[mod(c - sh - 1, CW)];
      field[o + c] = clamp(a * (x0 * (1 - f) + x1 * f) + b * noise[o + c], -4, 4);
    }
  }
}

/** Interpolates one row of a coarse field to the fine grid. */
function fineRow(S, F, r, out) {
  const a = S.row0[r] * CW, b = S.row1[r] * CW, f = S.rowF[r], w = out.length;
  const { col0, col1, colF } = S;
  for (let c = 0; c < w; c++) {
    const x0 = F[a + col0[c]] * (1 - f) + F[b + col0[c]] * f;
    const x1 = F[a + col1[c]] * (1 - f) + F[b + col1[c]] * f;
    out[c] = x0 + (x1 - x0) * colF[c];
  }
}

/** Soil, snow and runoff for the day that has just ended. */
function waterBalance(sim, st, S) {
  const { precip, temp, soil, snow } = sim.fields;
  const cells = S.cells, run = st.runoff;
  for (let k = 0; k < cells.length; k++) {
    const i = cells[k], t = temp[i], p = precip[i];
    let sn = snow[i] * MM_PER_CM_SNOW, water = p;
    if (t < 3) {
      const fs = t <= -1 ? 1 : (3 - t) / 4;
      sn += p * fs; water = p * (1 - fs);
    }
    if (sn > 0) {
      const melt = t > -1.5 ? Math.min(sn, 3.4 * (t + 1.5) + 0.012 * t * Math.max(0, water)) : 0;
      if (melt > 0) { sn -= melt; water += melt; }
      sn *= 0.998;
      if (sn > 900) sn = 900; else if (sn < 0.05) sn = 0;
    }
    snow[i] = sn / MM_PER_CM_SNOW;
    const s = soil[i];
    const inf = 0.05 + 0.85 * s * s;
    const r = water * (inf > 1 ? 1 : inf);
    let s1 = s + (water - r - pet(t) * s) / SOIL_CAP_MM;
    let r1 = r;
    if (s1 > 1) { r1 += (s1 - 1) * SOIL_CAP_MM; s1 = 1; } else if (s1 < 0.01) s1 = 0.01;
    soil[i] = s1;
    run[k] = r1;
  }
}

/** Weather of the new day. */
function newWeather(sim, st, S) {
  const world = sim.world, grid = world.grid, { w, h } = grid;
  const F = sim.fields, G = sim.globals;
  const { temp, tempAnom, precip, windU, windV, soil } = F;
  const { land, tMean, tCos, tSin, sd, pMon, uMean, uSeas, vMean, vSeas, ensoT, ensoP, warmPattern, soilMon, landIndex } = S;
  const n = grid.size, nl = S.cells.length;
  const cw = dcos(TWO_PI * sim.yearFrac), sw = dsin(TWO_PI * sim.yearFrac);
  const { a: ma, b: mb, f: mf } = monthPos(sim.yearFrac);
  const seasonN = dcos(TWO_PI * (sim.yearFrac - 0.58));     // +1 northern summer … −1 southern
  const { P, S: Sl, N, Q } = st.anom;
  const warmAll = G.ghgForcing;
  const coolLand = st.coolLand, coolSea = st.coolSea, enso = st.enso;
  const wetWorld = clamp(1 + 0.022 * (warmAll - 0.35 * coolLand - 0.65 * coolSea), 0.35, 1.4);

  // wind anomalies of the transient highs and lows, on the coarse grid
  const Ua = new Float64Array(CN), Va = new Float64Array(CN);
  for (let r = 0; r < CH; r++) {
    const lat = 90 - (r + 0.5) * 5, a = Math.abs(lat);
    const geo = (lat >= 0 ? 1 : -1) * Math.min(1, a / 18);
    const k = (1.6 + 5.0 * smoothstep(18, 42, a)) * geo * 1.05;
    const up = Math.max(0, r - 1) * CW, dn = Math.min(CH - 1, r + 1) * CW, o = r * CW;
    for (let c = 0; c < CW; c++) {
      Ua[o + c] = -k * (P[up + c] - P[dn + c]);
      Va[o + c] = k * (P[o + (c + 1) % CW] - P[o + (c + CW - 1) % CW]);
    }
  }

  const rP = new Float64Array(w), rS = new Float64Array(w), rN = new Float64Array(w), rQ = new Float64Array(w), rU = new Float64Array(w), rV = new Float64Array(w);
  let gSum = 0;
  for (let r = 0; r < h; r++) {
    const lat = grid.latOfRow(r), a = Math.abs(lat), hem = lat >= 0 ? 1 : -1;
    fineRow(S, P, r, rP); fineRow(S, Sl, r, rS); fineRow(S, N, r, rN); fineRow(S, Q, r, rQ); fineRow(S, Ua, r, rU); fineRow(S, Va, r, rV);
    const summer = seasonN * hem;                            // +1 local summer
    const swing = 1 - 0.28 * summer * smoothstep(15, 40, a); // winters are more variable
    const vScale = (hem * 0.62) / ((1.6 + 5.0 * smoothstep(18, 42, a)) * Math.min(1, a / 18) + 0.6);
    const drySum = 0.16 * Math.max(0, summer);
    let rowSum = 0;
    for (let c = 0; c < w; c++) {
      const i = r * w + c;
      // ---- wind
      windU[i] = uMean[i] + uSeas[i] * seasonN + rU[c];
      windV[i] = vMean[i] + vSeas[i] * seasonN + rV[c];
      // ---- temperature
      const normal = tMean[i] + tCos[i] * cw + tSin[i] * sw;
      let syn = 0.62 * rV[c] * vScale + 0.78 * rS[c];
      syn = syn > 3.6 ? 3.6 : syn < -3.6 ? -3.6 : syn;
      const isl = land[i];
      const forced = warmAll * warmPattern[i] - (isl ? coolLand * 1.15 : coolSea);
      let an = sd[i] * syn * swing + ensoT[i] * enso + forced;
      if (isl) {
        const k = landIndex[i];
        const sn = soilMon[ma * nl + k] * (1 - mf) + soilMon[mb * nl + k] * mf;
        an += (sn - soil[i]) * 5 * Math.max(0, summer);      // dry ground heats up, wet ground cools
      }
      temp[i] = normal + an;
      tempAnom[i] = an;
      rowSum += forced;
      // ---- rain: normal × slow regime × (rain falls in lows)
      const pn = pMon[ma * n + i] * (1 - mf) + pMon[mb * n + i] * mf;
      let regime = 1 + 0.42 * rQ[c] + ensoP[i] * enso - drySum * rS[c];
      regime = regime < 0.05 ? 0.05 : regime > 2.6 ? 2.6 : regime;
      const x = 0.72 * rN[c] - 0.62 * rP[c] + 0.25;
      precip[i] = x > 0 ? pn * regime * wetWorld * 1.62 * x * x : 0;
    }
    gSum += rowSum * grid.rowAreaKm2[r];
  }
  G.globalTempAnom = gSum / S.totalArea;

  applyPatches(sim, st, S);
  // the sea does not freeze solid, and no place leaves the physical range
  for (let i = 0; i < n; i++) {
    const t = temp[i];
    if (t > 46) { tempAnom[i] -= t - 46; temp[i] = 46; } else if (t < -88) { tempAnom[i] -= t + 88; temp[i] = -88; }
  }
}

// ---- weather patches: regional anomalies owned by other atmosphere modules ---------------
// { id, ev, kind, lat, lon, r, amp, t0, t1, rise, fall }
//   kind 'temp'  temperature anomaly forced towards `amp` °C
//        'warm'  `amp` °C added
//        'dry'   rain reduced by the fraction `amp`
//        'rain'  `amp` mm/day added
//        'wind'  wind speed raised to at least `amp` m/s
//        'chill' temperature held at or below `amp` °C (blizzards need freezing air)

/** Adds a regional weather anomaly (package-internal API). Times in ticks. */
export function addPatch(sim, patch) {
  const st = sim.mod(CLIMATE_ID);
  if (!st) return 0;
  const id = ++st.patchSeq;
  st.patches.push({ id, rise: 48, fall: 72, ...patch });
  return id;
}

export function removePatches(sim, eventId) {
  const st = sim.mod(CLIMATE_ID);
  if (st) st.patches = st.patches.filter((p) => p.ev !== eventId);
}

function applyPatches(sim, st, S) {
  if (!st.patches.length) return;
  const t = sim.tick, F = sim.fields, grid = sim.world.grid;
  st.patches = st.patches.filter((p) => p.t1 > t);
  for (const p of st.patches) {
    if (t < p.t0 - 24) continue;
    // value for the middle of the coming day
    const tm = t + 12;
    const k = clamp(Math.min((tm - p.t0) / p.rise, (p.t1 - t) / p.fall), 0, 1);
    if (k <= 0) continue;
    grid.forCellsWithin(p.lat, p.lon, p.r * 1.35, (i, d) => {
      const g = k * (1 - smoothstep(0.7, 1.35, d / p.r));
      if (g <= 0) return;
      if (p.kind === 'temp') {
        const da = (p.amp * (S.land[i] ? 1 : 0.25) - F.tempAnom[i]) * g;
        F.tempAnom[i] += da; F.temp[i] += da;
      } else if (p.kind === 'chill') {
        const da = Math.min(0, p.amp - F.temp[i]) * g;
        F.tempAnom[i] += da; F.temp[i] += da;
      } else if (p.kind === 'warm') { F.tempAnom[i] += p.amp * g; F.temp[i] += p.amp * g; } else if (p.kind === 'dry') F.precip[i] *= 1 - p.amp * g;
      else if (p.kind === 'rain') F.precip[i] += p.amp * g;
      else if (p.kind === 'wind') {
        const sp = Math.sqrt(F.windU[i] * F.windU[i] + F.windV[i] * F.windV[i]);
        const f = sp > 0.1 ? 1 + (Math.max(sp, p.amp) / sp - 1) * g : 1;
        F.windU[i] *= f; F.windV[i] *= f;
      }
    });
  }
}

// ---- slow drivers ------------------------------------------------------------------------

function slowDrivers(sim, st) {
  const G = sim.globals, cfg = sim.config;
  // greenhouse trend + long-term shifts started from the sandbox
  const trend = typeof cfg.warmingPerDecade === 'number' ? cfg.warmingPerDecade : 0;
  G.ghgForcing += trend / 3652.5;
  for (const ev of sim.events.ofType('climate_shift')) {
    const d = ev.data, total = Math.max(1, Math.round(ev.params.years * 365.25));
    if (d.day < total) {
      d.day++;
      G.ghgForcing += ev.params.deltaC / total;
      const f = d.day / total;
      ev.severity = clamp(0.12 * Math.abs(ev.params.deltaC) * (0.3 + 0.7 * f), 0.05, 0.95);
      if (f >= 0.1 && ev.phase === 'onset') sim.events.setPhase(ev, 'peak');
      const q = Math.floor(f * 4);
      if (q > d.quarter) { d.quarter = q; sim.events.log(ev, 'progress', { share: q / 4, tempAnomC: G.globalTempAnom }); }
    } else sim.events.end(ev);
  }
  // stratospheric aerosol leaves with an e-folding time of about a year; land cools fast, the sea slowly
  const A = (G.aerosolCooling = G.aerosolCooling > 1e-5 ? G.aerosolCooling * 0.99737 : 0);
  G.sunlight = A > 0 ? dexp(-0.045 * A) : 1;
  st.coolLand += (A - st.coolLand) / 45;
  st.coolSea += (0.75 * A - st.coolSea) / 420;
  if (A === 0 && st.coolLand < 1e-6) st.coolLand = 0;
  if (A === 0 && st.coolSea < 1e-6) st.coolSea = 0;
  // thermal expansion and ice melt: the committed rise plus the response to warming
  G.seaLevelM += (0.003 + 0.0042 * G.globalTempAnom) / 365.25;
  // El Niño / La Niña: noise-driven damped oscillator with a period near four years
  const rng = sim.rng(CLIMATE_ID + '.enso');
  const om = TWO_PI / 1450;
  st.ensoV += -om * om * st.enso - st.ensoV / 500 + rng.normal(0, 0.00036);
  st.enso = clamp(st.enso + st.ensoV, -2.6, 2.6);
}

function evolveAll(sim, st) {
  const rng = sim.rng(CLIMATE_ID);
  evolve(st.anom.P, rng, ANOMALIES.P, true);
  evolve(st.anom.S, rng, ANOMALIES.S, false);
  evolve(st.anom.N, rng, ANOMALIES.N, true);
  evolve(st.anom.Q, rng, ANOMALIES.Q, false);
}

export default {
  id: CLIMATE_ID,
  version: 1,
  cadence: 24,
  eventTypes: ['climate_shift'],
  buildStatic: climatology,

  init(sim) {
    const S = climatology(sim.world), rng = sim.rng(CLIMATE_ID);
    const anom = {};
    for (const k of Object.keys(ANOMALIES)) anom[k] = Float32Array.from(smoothNoise(rng, ANOMALIES[k].passes));
    const ph = sim.rng(CLIMATE_ID + '.enso').range(0, TWO_PI);
    const st = {
      anom, runoff: new Float32Array(S.cells.length), patches: [], patchSeq: 0,
      enso: 0.8 * dsin(ph), ensoV: (0.8 * dcos(ph) * TWO_PI) / 1450, coolLand: 0, coolSea: 0,
    };
    // start from the season's normal soil moisture and snow cover, shifted by the wetness regime
    const { a, b, f } = monthPos(sim.yearFrac), nl = S.cells.length;
    const { soil, snow } = sim.fields;
    const row = new Float64Array(sim.world.grid.w);
    let last = -1;
    for (let k = 0; k < nl; k++) {
      const i = S.cells[k], r = (i / sim.world.grid.w) | 0;
      if (r !== last) { fineRow(S, anom.Q, r, row); last = r; }
      const s0 = S.soilMon[a * nl + k] * (1 - f) + S.soilMon[b * nl + k] * f;
      soil[i] = clamp(s0 * (1 + 0.16 * row[i % sim.world.grid.w]), 0.01, 1);
      snow[i] = S.snowMon[a * nl + k] * (1 - f) + S.snowMon[b * nl + k] * f;
      st.runoff[k] = S.runMon[a * nl + k] * (1 - f) + S.runMon[b * nl + k] * f;
    }
    newWeather(sim, st, S);
    return st;
  },

  step(sim, st) {
    const S = climatology(sim.world);
    waterBalance(sim, st, S);
    slowDrivers(sim, st);
    evolveAll(sim, st);
    newWeather(sim, st, S);
  },

  spawn(sim, st, params, opts) {
    const p = { deltaC: params.deltaC ?? 2, years: params.years ?? 50 };
    if (!p.deltaC) return null;
    return sim.events.create('climate_shift', {
      lat: 0, lon: 0, params: p, cause: opts.cause, name: opts.name, phase: 'onset',
      severity: clamp(0.04 * Math.abs(p.deltaC), 0.05, 0.5), data: { day: 0, quarter: 0 },
    });
  },

  queries: {
    /** El Niño index: above +0.5 El Niño, below −0.5 La Niña. */
    enso: (sim, st) => st.enso,
    /** Seasonal normals at a point: { tempC, precipMmDay }. */
    normal: (sim, st, { lat = 0, lon = 0 }) => {
      const S = climatology(sim.world), i = sim.world.grid.index(lat, lon), { a, b, f } = monthPos(sim.yearFrac), n = sim.world.grid.size;
      return {
        tempC: S.tMean[i] + S.tCos[i] * dcos(TWO_PI * sim.yearFrac) + S.tSin[i] * dsin(TWO_PI * sim.yearFrac),
        precipMmDay: S.pMon[a * n + i] * (1 - f) + S.pMon[b * n + i] * f,
      };
    },
  },
  metrics: {
    'climate.tempAnom': (sim) => sim.globals.globalTempAnom,
    'climate.enso': (sim, st) => st.enso,
  },

  archiveEvent: (sim, st, ev) => ({ day: ev.data.day }),
};

/** Runoff of the past day per land cell (index = position in climatology(world).cells), mm. */
export const dailyRunoff = (sim) => sim.mod(CLIMATE_ID).runoff;
/** El Niño index. */
export const ensoIndex = (sim) => sim.mod(CLIMATE_ID).enso;

