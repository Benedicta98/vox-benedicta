// Climate normals on the 1° grid, derived once from the geography of the data pack.
//
// The pack carries no climate data, so the normals are synthesised: zonal profiles for land
// and sea, altitude, distance from the coast, moisture carried inland by the prevailing
// wind, a seasonal rain belt, and a table of regional features (ocean currents, monsoons,
// deserts) that a zonal model cannot know. tests/atmosphere/climate.test.js checks the
// result against real climate figures of well-known places.

import { clamp, smoothstep } from '../../core/geo.js';
import { dexp, dsin, dcos, TWO_PI } from '../../core/dmath.js';
import { CLIMATE_ID } from './common.js';

/** Piecewise linear profile over latitude, knots every 10° from -90 to 90. */
function prof(table, lat) {
  const x = (lat + 90) / 10, k = clamp(Math.floor(x), 0, 17);
  return table[k] + (table[k + 1] - table[k]) * (x - k);
}
//                    -90  -80  -70  -60  -50  -40  -30  -20  -10    0   10   20   30   40   50   60   70   80   90
const SEA_MEAN =    [ -30, -24, -12, -0.8, 5.0, 13, 20.3, 24.4, 26.8, 27.3, 27.9, 26.3, 22.0, 14.5, 8.0, 3.2, -4, -13, -17];
const SEA_AMP =     [  14,  13,  10,  2.0, 2.0, 3.0, 3.3, 2.4, 1.3, 0.6, 0.9, 2.0, 4.0, 5.5, 4.5, 4.5,  8,  14,  16];
const LAND_MEAN =   [ -30, -27, -15, -3, 6.0, 12.5, 18.5, 23.5, 25.8, 26.4, 27.8, 26.8, 22.0, 14.0, 5.5, -3.0, -11, -17, -22];
const LAND_AMP =    [  17,  16,  14,  10, 6.0, 7.5, 7.0, 4.5, 1.8, 0.8, 2.2, 7.0, 11.0, 13.5, 15.0, 18.0, 18, 18, 19];
// Year-to-day variability (standard deviation of the daily mean), °C, over land.
const LAND_SD =     [   5,   5,   5,   4, 3.2, 3.2, 2.9, 1.9, 1.1, 0.9, 1.1, 1.9, 2.9, 3.7, 4.2, 4.8,  5,   5,   5];

/** Regional temperature features: [lat, lon, rLat, rLon, Δmean °C, Δhalf-range °C]. */
const T_BUMPS = [
  [55, 5, 12, 22, 5.0, -4.0],      // North Atlantic drift over Europe
  [66, 10, 9, 22, 6.0, -3.5],      // Norwegian Sea
  [58, -40, 9, 14, 0.5, -0.5],
  [56, -62, 9, 13, -4.0, 0],       // Labrador current
  [48, 150, 9, 14, -4.0, 1],       // Oyashio, Okhotsk
  [66, 130, 9, 24, -3.5, 10],      // Siberian cold pole
  [52, 118, 10, 18, -3.0, 4.5],    // Mongolia, Manchuria
  [40, 118, 9, 14, -2.0, 3.0],     // north China winters
  [62, -105, 10, 22, -4.0, 3.5],   // Canadian interior
  [52, -126, 9, 10, 3.0, -5.0],    // Pacific north-west
  [32, -122, 9, 8, -3.5, -3.0],    // California current
  [22, -112, 8, 9, -2.0, 0],
  [-12, -80, 11, 9, -5.0, 0.6],    // Humboldt current
  [-26, -72, 9, 6, -3.0, -1.5],
  [-20, 9, 10, 8, -5.0, 0],        // Benguela
  [22, -18, 9, 7, -3.5, 0],        // Canary current
  [4, 140, 16, 32, 1.3, 0],        // west Pacific warm pool
  [0, -105, 6, 24, -2.2, 0.6],     // equatorial cold tongue
  [25, -88, 7, 12, 1.8, 0.8],      // Gulf of Mexico
  [13, -102, 6, 12, 2.0, -0.3],    // Mexican warm pool
  [46, -28, 8, 18, 3.0, 0],        // Gulf Stream extension
  [65, -19, 4, 8, 4.0, -4.0],      // Iceland
  [-31, 24, 8, 12, 2.0, 0],        // southern Africa
  [-33, 148, 7, 9, 2.0, 0],
  [-35, -60, 7, 7, 1.5, 1.0],
  [16, -72, 7, 14, 0.6, 0],        // Caribbean
  [20, 122, 9, 13, 1.0, 0],        // Kuroshio, Philippine Sea
  [15, 65, 8, 22, 1.0, 0],
  [27, 46, 9, 13, 1.5, 1.0],       // Arabia, Mesopotamia
  [30, 72, 6, 9, 2.0, 1.0],        // Indus plain
  [20, 5, 9, 26, 2.0, -0.5],       // Sahara, Sahel
  [-24, 134, 8, 14, 1.0, 1.0],     // interior Australia
  [37, 18, 6, 20, 1.5, -1.0],      // Mediterranean
];

/** Rain features: [lat, lon, rLat, rLon, multiplier, add mm/day, peak month 0..11 (−1 = all year)]. */
const P_BUMPS = [
  // deserts and dry lands
  [23, 8, 8, 28, 0.06, 0, -1], [22, 28, 8, 9, 0.05, 0, -1], [23, 48, 8, 11, 0.12, 0, -1], [31, 56, 6, 10, 0.35, 0, -1],
  [28, 69, 4, 6, 0.4, 0, -1], [40, 80, 6, 16, 0.2, 0, -1], [42, 103, 5, 12, 0.35, 0, -1], [42, 60, 6, 9, 0.4, 0, -1],
  [33, -112, 6, 8, 0.35, 0, -1], [25, -114, 5, 5, 0.3, 0, -1], [40, -114, 6, 6, 0.6, 0, -1],
  [-23, -71, 9, 4.5, 0.03, 0, -1], [-10, -80, 7, 4, 0.08, 0, -1], [-24, 14, 7, 6, 0.12, 0, -1], [-26, 21, 6, 6, 0.5, 0, -1],
  [-26, 131, 7, 14, 0.38, 0, -1], [-44, -68, 8, 4, 0.35, 0, -1], [-8, -39, 6, 5, 0.55, 0, -1],
  [8, 47, 7, 6, 0.3, 0, -1], [-2, 39, 6, 4, 0.6, 0, -1], [-20, -100, 9, 22, 0.35, 0, -1], [-18, -5, 9, 14, 0.3, 0, -1],
  [24, -30, 7, 18, 0.45, 0, -1], [28, -130, 8, 16, 0.45, 0, -1], [-28, 95, 7, 13, 0.6, 0, -1],
  // dry summers (multiplier acts in the peak month)
  [37, 15, 5, 22, 0.25, 0, 6.5], [37, -121, 6, 5, 0.3, 0, 6.5], [-33, -71, 5, 4, 0.3, 0, 0.5], [-33, 18, 3, 3, 0.4, 0, 0.5], [-32, 117, 4, 4, 0.35, 0, 0.5], [36, 45, 6, 12, 0.3, 0, 6.8],
  // monsoons and wet coasts
  [22, 90, 5, 6, 1, 13, 6.5], [15, 74, 7, 3, 1, 14, 6.3], [22, 80, 5, 7, 1, 7.5, 6.7], [27, 84, 3, 8, 1, 6, 6.7],
  [18, 97, 6, 5, 1, 11, 6.8], [15, 105, 7, 6, 1, 5, 7.5], [28, 115, 6, 8, 1, 5.5, 5.0], [36, 117, 5, 8, 1, 4, 6.6],
  [36, 137, 5, 6, 1, 4, 6.3], [36, 128, 4, 4, 1, 5.5, 6.7], [16, 121, 6, 5, 1, 7, 7.2], [12, 125, 6, 4, 1, 6, 10.8],
  [-3, 112, 8, 18, 1, 5, 0], [10, 0, 5, 18, 1, 3, 7.4], [6, -10, 4, 6, 1, 8, 6.8], [4, 9, 4, 5, 1, 5, 7.8],
  [10, 38, 4, 4, 1, 5, 6.8], [-13, 132, 5, 13, 1, 6, 0.8], [-18, 47, 7, 4, 1, 5, 0.6], [-15, 30, 7, 9, 1, 3.5, 0.3],
  [-4, -62, 7, 12, 1, 4, 2.2], [-15, -52, 8, 9, 1, 5, 0.2], [-27, -53, 6, 6, 1, 3.2, -1], [6, -76, 5, 4, 1, 6, -1],
  [34, -85, 8, 10, 1, 2.0, -1], [42, -78, 5, 9, 1, 1.0, -1], [41, -90, 5, 8, 1, 2.0, 5.5], [-25, 30, 6, 5, 1, 4, 0], [-34, -59, 5, 5, 1, 1.4, 1], [15, 135, 8, 22, 1, 7, 7.3], [36, 140, 4, 4, 1, 2.2, 8.5], [27, -81, 3, 3, 1, 4, 7], [17, -92, 6, 6, 1, 6, 7.3], [-30, 152, 8, 4, 1, 3, 1],
  [48, -125, 6, 4, 1, 6, 11.7], [38, -122, 4, 3, 1, 2.6, 0], [-45, -74, 7, 3, 1, 6, -1], [61, 5, 6, 4, 1, 3.5, 10.5],
  [55, -5, 6, 5, 1, 0.7, 11], [-43, 170, 4, 3, 1, 4, -1], [44, 8, 7, 18, 1, 0.8, 10.6], [57, -135, 5, 5, 1, 5, 9.5],
];

/** Normal wind (steering flow), m/s. s = +1 northern summer … −1 southern summer. */
const HIGHS = [
  // lat, lon, rLat, rLon, strength at s=+1, strength at s=−1
  [30, -42, 12, 27, 6, 3.5], [27, 152, 11, 22, 5.5, 2.5], [35, -145, 12, 25, 6, 3],
  [-28, -100, 11, 25, 4, 5.5], [-28, -10, 11, 20, 4, 5], [-29, 82, 11, 24, 4, 4.5], [-27, -170, 11, 24, 3, 4.5],
];
function windNormal(lat, lon, s, out) {
  const g = (x) => dexp(-x * x);
  const L = lat - 4.5 * s, a = Math.abs(L);
  let u = -5.2 * g((a - 13) / 10) + (lat >= 0 ? 8.5 - 3 * s : 12) * g((a - 47) / 13) - 2 * g((Math.abs(lat) - 76) / 9);
  let v = 0;
  for (const [la, lo, ra, ro, sN, sS] of HIGHS) {
    const y = (lat - la - 2.5 * s) / ra;
    let dl = lon - lo;
    if (dl > 180) dl -= 360; else if (dl < -180) dl += 360;
    const x = dl / ro;
    if (y > 3 || y < -3 || x > 3 || x < -3) continue;
    const A = (sN + sS) / 2 + ((sN - sS) / 2) * s, k = A * dexp(-0.5 * (x * x + y * y));
    const h = la >= 0 ? 1 : -1;
    u += h * k * y;
    v -= h * k * x;
  }
  // south-west monsoon over the Arabian Sea, Bay of Bengal and South China Sea
  if (lat > -5 && lat < 30 && lon > 45 && lon < 120) {
    const m = Math.max(0, s) * g((lat - 12) / 9) * smoothstep(45, 58, lon) * (1 - smoothstep(98, 118, lon));
    u += 7 * m; v += 2.5 * m;
  }
  out[0] = u; out[1] = v;
}

/** One day of the soil / snow water budget; shared by the spin-up of the normals and the live model. */
export const SOIL_CAP_MM = 160;
export const MM_PER_CM_SNOW = 2.2;
/** Potential evaporation, mm/day, from the daily mean temperature. */
export const pet = (t) => (t <= -3 ? 0 : t < 30 ? 0.19 * (t + 3) : 6.27 + 0.32 * (t - 30));

/** Coarse grid of the weather anomalies (5° cells on the 1° world). */
export const COARSE_W = 72, COARSE_H = 36;

/** Bilinear interpolation tables from the coarse to the fine grid. */
function coarseTables(w, h) {
  const col0 = new Uint8Array(w), col1 = new Uint8Array(w), colF = new Float32Array(w);
  for (let c = 0; c < w; c++) {
    const x = ((c + 0.5) * COARSE_W) / w - 0.5, k = Math.floor(x);
    col0[c] = (k + COARSE_W) % COARSE_W; col1[c] = (k + 1) % COARSE_W; colF[c] = x - k;
  }
  const row0 = new Uint8Array(h), row1 = new Uint8Array(h), rowF = new Float32Array(h);
  for (let r = 0; r < h; r++) {
    const x = ((r + 0.5) * COARSE_H) / h - 0.5, k = Math.floor(x);
    row0[r] = clamp(k, 0, COARSE_H - 1); row1[r] = clamp(k + 1, 0, COARSE_H - 1); rowF[r] = x - k;
  }
  return { col0, col1, colF, row0, row1, rowF };
}

function build(world) {
  const grid = world.grid, L = world.layers, n = grid.size, w = grid.w, h = grid.h;
  const f32 = (k = n) => new Float32Array(k);
  const land = new Uint8Array(n);
  for (let i = 0; i < n; i++) land[i] = L.landFrac[i] >= 128 ? 1 : 0;

  // ---- temperature: mean + annual harmonic
  const tMean = f32(), tCos = f32(), tSin = f32(), sd = f32(), warm = f32(), cold = f32(), warmPattern = f32();
  const bump = (list, lat, lon, fn) => {
    for (const b of list) {
      const y = (lat - b[0]) / b[2];
      if (y > 2.6 || y < -2.6) continue;
      let dl = lon - b[1];
      if (dl > 180) dl -= 360; else if (dl < -180) dl += 360;
      const x = dl / b[3];
      if (x > 2.6 || x < -2.6) continue;
      fn(b, dexp(-0.5 * (x * x + y * y)));
    }
  };
  let wpSum = 0, wpArea = 0;
  for (let i = 0; i < n; i++) {
    const lat = grid.latOf(i), lon = grid.lonOf(i);
    const lf = L.landFrac[i] / 255, isl = land[i];
    const inland = isl ? 0.3 + 0.7 * (1 - dexp(-L.coastDistKm[i] / 450)) : 0;
    let dm = 0, da = 0;
    bump(T_BUMPS, lat, lon, (b, g) => { dm += b[4] * g; da += b[5] * g; });
    let mean = prof(SEA_MEAN, lat), amp = prof(SEA_AMP, lat);
    if (isl) {
      const k = 0.35 + 0.65 * inland;
      mean += (prof(LAND_MEAN, lat) - mean) * k;
      amp += (prof(LAND_AMP, lat) - amp) * k;
      mean -= 0.0055 * Math.max(0, L.elevation[i]);
    }
    mean += dm;
    amp = Math.max(0.3, amp + da * (isl ? 1 : 0.35));
    const hem = lat >= 0 ? 1 : -1;
    const peak = isl ? 0.553 - 0.012 * inland : 0.63;   // warmest time of the northern year, fraction
    const ang = TWO_PI * peak;
    tMean[i] = mean; tCos[i] = hem * amp * dcos(ang); tSin[i] = hem * amp * dsin(ang);
    sd[i] = isl ? prof(LAND_SD, lat) * (0.7 + 0.3 * inland) : 0.35 + 0.012 * Math.abs(lat);
    warm[i] = mean + amp; cold[i] = mean - amp;
    // warming pattern: land and the Arctic warm more than the sea
    const wp = (isl ? 1.35 : 0.85) * (lat > 60 ? 1 + 0.9 * smoothstep(60, 80, lat) : 1);
    warmPattern[i] = wp;
    wpSum += wp * grid.cellAreaKm2(i); wpArea += grid.cellAreaKm2(i);
  }
  for (let i = 0; i < n; i++) warmPattern[i] /= wpSum / wpArea;

  // ---- moisture carried inland by the prevailing wind
  const moist = f32();
  for (let r = 0; r < h; r++) {
    const lat = grid.latOfRow(r), dx = grid.rowCellWidthKm[r];
    const east = smoothstep(26, 36, Math.abs(lat));      // 1 = westerlies, 0 = trade winds
    for (const dir of [1, -1]) {
      const share = dir === 1 ? east : 1 - east;
      if (share <= 0) continue;
      let m = 0.7;
      for (let k = 0; k < 2 * w; k++) {
        const c = dir === 1 ? k % w : w - 1 - (k % w), i = r * w + c;
        if (land[i]) {
          const e = Math.max(0, L.elevation[i]);
          m *= 1 - Math.min(0.5, dx / 2600 + (dx / 111) * smoothstep(900, 3000, e) * 0.16);
        } else m += (1 - m) * Math.min(1, dx / 700);
        if (k >= w) moist[i] += share * m;
      }
    }
  }

  // ---- precipitation: 12 monthly normals, mm/day
  const pMon = f32(12 * n);
  const month = new Float64Array(12);
  for (let m = 0; m < 12; m++) month[m] = dcos(TWO_PI * ((m + 0.5) / 12 - 0.58)); // +1 in late July
  const g2 = (x) => dexp(-0.5 * x * x);
  for (let r = 0; r < h; r++) {
    const lat = grid.latOfRow(r), a = Math.abs(lat), hem = lat >= 0 ? 1 : -1;
    for (let m = 0; m < 12; m++) {
      const s = month[m];
      const beltSea = 8.5 * g2((lat - 6.5 - 3 * s) / 4.2) + (3.6 - 2.6 * s) * g2((lat + 8.5 - 2.5 * s) / 6);
      const beltLand = 6.6 * g2((lat - 1 - 10.5 * s) / 7.5);
      const winter = -s * hem;
      const track = 2.9 * g2((a - 47 + 5 * winter) / 11);
      const polar = 0.3 + 0.9 * g2((a - 62) / 9);
      const base = 0.35;
      for (let c = 0; c < w; c++) {
        const i = r * w + c;
        let p;
        if (land[i]) {
          const inl = 1 - dexp(-L.coastDistKm[i] / 500);
          // continental interiors get their rain in summer, coasts in winter
          const seas = 1 + winter * (0.22 - 0.75 * inl) * smoothstep(20, 40, a);
          p = beltLand * (0.45 + 0.55 * moist[i]) + (track + polar) * seas * (0.1 + 0.9 * moist[i]) + base * (0.3 + moist[i]);
          p *= 1 + 0.35 * (L.ruggedness[i] / 255) * moist[i];
          if (tMean[i] < -12) p *= 0.35;
        } else {
          p = beltSea + (track * 1.25 + polar) * (1 + 0.2 * winter) + base + 0.5;
        }
        pMon[m * n + i] = p;
      }
    }
  }
  for (let i = 0; i < n; i++) {
    let mul = 1;
    const adds = [], dry = [];
    bump(P_BUMPS, grid.latOf(i), grid.lonOf(i), (b, g) => {
      if (b[4] !== 1 && b[6] >= 0) dry.push((1 - b[4]) * Math.min(1, g * 1.35), b[6]);
      else if (b[4] !== 1) mul *= 1 - (1 - b[4]) * Math.min(1, g * 1.35);
      if (b[5]) adds.push(b[5] * g * (land[i] ? 1 : 0.55), b[6]);
    });
    for (let m = 0; m < 12; m++) {
      let add = 0;
      for (let k = 0; k < adds.length; k += 2) {
        const pk = adds[k + 1];
        if (pk < 0) add += adds[k];
        else { const x = 0.5 + 0.5 * dcos((TWO_PI * (m - pk)) / 12); add += adds[k] * x * x * x; }
      }
      let seasMul = mul;
      for (let k = 0; k < dry.length; k += 2) seasMul *= 1 - dry[k] * (0.5 + 0.5 * dcos((TWO_PI * (m - dry[k + 1])) / 12));
      pMon[m * n + i] = pMon[m * n + i] * seasMul + add * Math.sqrt(mul);
    }
  }
  // scale to the observed global mean of 2.7 mm/day
  let ps = 0;
  for (let m = 0; m < 12; m++) for (let i = 0; i < n; i++) ps += pMon[m * n + i] * grid.cellAreaKm2(i);
  const scale = 2.7 / (ps / 12 / wpArea);
  for (let k = 0; k < pMon.length; k++) pMon[k] *= scale;
  const pMean = f32();
  for (let i = 0; i < n; i++) { let s = 0; for (let m = 0; m < 12; m++) s += pMon[m * n + i]; pMean[i] = s / 12; }

  // ---- wind: mean + seasonal part
  const uMean = f32(), uSeas = f32(), vMean = f32(), vSeas = f32(), o1 = [0, 0], o2 = [0, 0];
  for (let i = 0; i < n; i++) {
    const lat = grid.latOf(i), lon = grid.lonOf(i);
    windNormal(lat, lon, 1, o1); windNormal(lat, lon, -1, o2);
    uMean[i] = (o1[0] + o2[0]) / 2; uSeas[i] = (o1[0] - o2[0]) / 2;
    vMean[i] = (o1[1] + o2[1]) / 2; vSeas[i] = (o1[1] - o2[1]) / 2;
  }

  // ---- El Niño patterns (per unit of the index)
  const ensoT = f32(), ensoP = f32();
  for (let i = 0; i < n; i++) {
    const lat = grid.latOf(i), lon = grid.lonOf(i);
    bump([[0, -120, 6, 32, 1.1], [10, 90, 14, 40, 0.15], [-25, 25, 9, 12, 0.3], [55, -110, 9, 18, 0.7]], lat, lon, (b, g) => { ensoT[i] += b[4] * g; });
    bump([[-3, 120, 9, 17, -0.3], [-24, 138, 11, 16, -0.25], [20, 80, 8, 10, -0.13], [-22, 26, 8, 10, -0.22], [12, 10, 5, 22, -0.1], [-4, -52, 7, 10, -0.24],
      [-5, -80, 6, 5, 0.9], [0, -150, 6, 25, 0.6], [33, -112, 6, 14, 0.2], [-28, -56, 7, 8, 0.25], [2, 40, 7, 6, 0.28]], lat, lon, (b, g) => { ensoP[i] += b[4] * g; });
  }

  // ---- land cells and spun-up soil moisture, snow and runoff normals
  const landCells = [];
  for (let i = 0; i < n; i++) if (land[i]) landCells.push(i);
  const cells = Int32Array.from(landCells), nl = cells.length;
  const landIndex = new Int32Array(n).fill(-1);
  for (let k = 0; k < nl; k++) landIndex[cells[k]] = k;
  const soilMon = f32(12 * nl), snowMon = f32(12 * nl), runMon = f32(12 * nl);
  const STEP = 73, dt = 5, cw = [], sw = [];
  for (let k = 0; k < STEP; k++) { cw.push(dcos((TWO_PI * (k + 0.5)) / STEP)); sw.push(dsin((TWO_PI * (k + 0.5)) / STEP)); }
  for (let k = 0; k < nl; k++) {
    const i = cells[k];
    let S = 0.5, sn = 0;
    const cnt = new Uint8Array(12);
    for (let q = 0; q < 3 * STEP; q++) {
      const j = q % STEP, t = tMean[i] + tCos[i] * cw[j] + tSin[i] * sw[j];
      const m = Math.floor((j * 12) / STEP), p = pMon[m * n + i];
      const fs = 1 - smoothstep(-3, 4, t);               // day-to-day swings mix rain and snow
      sn += p * fs * dt;
      const melt = Math.min(sn, 3.4 * Math.max(0, t + 1.5) * dt);
      sn = Math.min(900, (sn - melt) * 0.99);
      const water = p * (1 - fs) + melt / dt;
      const run = water * Math.min(1, 0.05 + 0.85 * S * S);
      S = clamp(S + (dt * (water - run - pet(t) * S)) / SOIL_CAP_MM, 0.01, 1);
      if (q >= 2 * STEP) { soilMon[m * nl + k] += S; snowMon[m * nl + k] += sn / MM_PER_CM_SNOW; runMon[m * nl + k] += run; cnt[m]++; }
    }
    for (let m = 0; m < 12; m++) { soilMon[m * nl + k] /= cnt[m]; snowMon[m * nl + k] /= cnt[m]; runMon[m * nl + k] /= cnt[m]; }
  }

  // ---- thresholds for dangerous heat and cold (what people are used to)
  const heatThr = f32(), coldThr = f32();
  for (let i = 0; i < n; i++) {
    const trop = 1 - smoothstep(12, 30, Math.abs(grid.latOf(i)));
    heatThr[i] = Math.max(23, warm[i] + 0.8 * sd[i] + 1.9 * trop);
    coldThr[i] = Math.min(4, cold[i] - 1.35 * sd[i]);
  }

  return {
    land, cells, landIndex, tMean, tCos, tSin, sd, warm, cold, warmPattern, moist, pMon, pMean,
    uMean, uSeas, vMean, vSeas, ensoT, ensoP, soilMon, snowMon, runMon, heatThr, coldThr,
    totalArea: wpArea, ...coarseTables(w, h),
  };
}

/** Climate normals of a world (built on first use, cached in world.derived). */
export function climatology(world) {
  return world.derived[CLIMATE_ID] || (world.derived[CLIMATE_ID] = build(world));
}

/** Interpolation between monthly normals: { a, b, f } = month before, month after, weight of b. */
export function monthPos(yearFrac) {
  const x = yearFrac * 12 - 0.5, m = Math.floor(x);
  return { a: (m + 12) % 12, b: (m + 13) % 12, f: x - m };
}

/** Seasonal normal temperature of a cell. */
export function normalTemp(S, i, yearFrac) {
  return S.tMean[i] + S.tCos[i] * dcos(TWO_PI * yearFrac) + S.tSin[i] * dsin(TWO_PI * yearFrac);
}
