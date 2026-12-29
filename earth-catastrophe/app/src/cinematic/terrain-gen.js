// Procedural terrain model of one place (CPU side).
//
// The data pack only knows the planet at 1° (or ~10 km with the hi-res relief asset), so a
// 96 km patch needs synthesised detail. The model keeps what the data says — mean
// elevation, where the coast is, how rugged the cell is, which cities and volcanoes exist —
// and adds deterministic fractal structure consistent with it: ridges scaled by the cell's
// ruggedness, a shoreline with bays, a river through the main city, gentle ground under
// built-up areas, cones at listed volcanoes.
//
// Units: metres for elevation, kilometres for horizontal distances. Scene height is
// elevation × VEX / 1000.

import { fbm, ridged, gnoise, worley, smoothstep, clamp, saturate, lerp, hash01, toSrgb, KM_PER_DEG } from './mathx.js';

/** Vertical exaggeration of the terrain relief. */
export const VEX = 1.5;
/** Mesh quads per patch side. */
export const GRID_N = 192;
/** Baked texture size. */
export const TEX_N = 512;

const tmpRelief = { elev: 0, coastKm: 0, rugM: 0 };
const tmpMarble = { r: 0, g: 0, b: 0, w: 0 };
const tmpWorley = { d1: 0, d2: 0, id: 0 };

export class TerrainModel {
  /**
   * @param {object} place   from describePlace()
   * @param {object} relief  GridRelief | ImageRelief
   * @param {object} [marble] prepared MarbleTint
   */
  constructor(place, relief, marble = null) {
    this.place = place;
    /** MarbleTint or null: satellite colour of the land */
    this.marble = marble;
    this.relief = relief;
    this.seed = place.seed;
    this.size = place.sizeKm;
    this.half = place.half;
    // With the hi-res relief the base already carries structure down to ~20 km.
    this.coastAmpA = relief.hiRes ? 3.2 : 9;
    this.coastAmpB = relief.hiRes ? 1.5 : 2.2;
    this.rugScale = relief.hiRes ? 0.7 : 1;

    // River course: zero set of a low-frequency noise, shifted to pass by the main city.
    const s = this.seed;
    const main = place.cities[0];
    this.riverBias = 0;
    if (main) {
      const off = main.radius * 0.3;
      this.riverBias = this._riverNoise(main.x + main.inZ * off, main.z - main.inX * off);
    }
    /** Half width of the river: big cities sit on big rivers. */
    this.riverHalf = main ? clamp(0.08 + 0.035 * Math.log10(Math.max(1, main.pop / 2e5)) * 2, 0.09, 0.2) : 0.08;
    let grad = 0;
    for (let i = 0; i < 48; i++) {
      const x = (hash01(i, 1, s) - 0.5) * this.size, z = (hash01(i, 2, s) - 0.5) * this.size;
      const gx = this._riverNoise(x + 0.5, z) - this._riverNoise(x - 0.5, z);
      const gz = this._riverNoise(x, z + 0.5) - this._riverNoise(x, z - 0.5);
      grad += Math.hypot(gx, gz);
    }
    this.riverKm = 1 / Math.max(1e-4, grad / 48);

    // Volcano cones: height above the surrounding terrain and footprint.
    this.volcanoes = [];
    const o = this._o = { elev: 0, coast: 0, hand: 0, river: 0, cone: 0, rug: 0 };
    for (const v of place.volcanoes) {
      this.sample(v.x, v.z, o);
      const base = Math.max(0, o.elev);
      const heightM = clamp(v.summitM - base, 350, 4500);
      const radius = clamp((heightM / 1000) * 4.2 + 1.6, 3, 17);
      this.volcanoes.push({ ...v, baseM: base, heightM, radius, craterKm: clamp(radius * 0.06, 0.25, 0.8) });
    }
    this.built = false;
  }

  _riverNoise(x, z) {
    return fbm(x / 41 + 5.5, z / 41 - 2.2, this.seed + 6, 3);
  }

  /**
   * Full terrain function at a point.
   * out: elev (m), coast (signed km, + inland), hand (m above the nearest river),
   *      river (0..1, 1 = in the channel), cone (0..1 inside a volcanic cone), rug (m)
   */
  sample(x, z, out) {
    const P = this.place, s = this.seed;
    const R = this.relief.sample(P.lat0 - z / KM_PER_DEG, P.lon0 + x / P.kmPerLon, tmpRelief);
    const cities = P.cities;

    // ---- coast -----------------------------------------------------------------------------
    let dC = R.coastKm + this.coastAmpA * fbm(x / 34 + 11.3, z / 34 - 4.1, s + 1, 4) + this.coastAmpB * fbm(x / 6.5, z / 6.5, s + 2, 3);
    for (let i = 0; i < cities.length; i++) {
      const c = cities[i];
      const dx = x - c.x, dz = z - c.z, d2 = dx * dx + dz * dz;
      if (c.coastal) {
        const w = Math.exp(-d2 / c.coastSig2);
        if (w > 0.004) {
          const plane = (x - c.shoreX) * c.inX + (z - c.shoreZ) * c.inZ;
          const along = (x - c.shoreX) * c.inZ - (z - c.shoreZ) * c.inX;
          const wob = 1.7 * fbm(along / 9 + c.seed % 97, plane / 14, s + 21, 3) + 0.45 * gnoise(along / 1.7, plane / 1.7, s + 22);
          dC += (plane + wob - dC) * w;
        }
      } else {
        const r = c.radius * 1.3 + 1.5;
        if (d2 < r * r) dC = Math.max(dC, 0.5 + 5 * (1 - d2 / (r * r)));
      }
    }
    let cone = 0, coneM = 0;
    for (let i = 0; i < this.volcanoes.length; i++) {
      const v = this.volcanoes[i];
      const dx = x - v.x, dz = z - v.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d >= v.radius) continue;
      const u = d / v.radius;
      const gully = 1 + 0.1 * fbm(Math.atan2(dz, dx) * 3.2 + v.x, u * 2.5, s + 31, 3) * smoothstep(0.05, 0.4, u);
      let h = v.heightM * (0.7 * (1 - u) * (1 - u) + 0.3 * (1 - u)) * gully;
      if (d < v.craterKm) h -= Math.min(160, v.heightM * 0.12) * (1 - (d / v.craterKm) * (d / v.craterKm));
      coneM += h;
      cone = Math.max(cone, 1 - u);
      dC = Math.max(dC, v.radius * 0.8 - d);   // a volcano in the sea makes an island
    }

    // ---- sea floor -------------------------------------------------------------------------
    if (dC <= 0) {
      const a = -dC;
      const shelf = 10 * a + 2.2 * a * a;
      const floor = Math.max(40, -R.elev);
      out.elev = -Math.min(shelf, floor) + Math.min(coneM, 0);
      out.coast = dC;
      out.hand = 0;
      out.river = 0;
      out.cone = cone;
      out.rug = R.rugM;
      return out;
    }

    // ---- land ------------------------------------------------------------------------------
    const t = smoothstep(0.3, 13, dC);
    const rug = R.rugM * this.rugScale;
    const rm = ridged(x / 23 + 3.1, z / 23 + 7.7, s + 3, 6);
    const mount = rug * 2.4 * (rm - 0.28);
    const roll = 22 * fbm(x / 7.3, z / 7.3, s + 4, 4) + 5 * fbm(x / 1.4, z / 1.4, s + 5, 3);
    let e = Math.max(R.elev, 12) + mount * (0.35 + 0.65 * t) + roll;
    if (e < 8) e = 3 + 5 * Math.exp((e - 8) / 5);
    const prof = 3.6 * dC + 0.22 * dC * dC;

    // Built-up ground is gentle.
    let built = 0;
    for (let i = 0; i < cities.length; i++) {
      const c = cities[i];
      const dx = x - c.x, dz = z - c.z;
      const rf = c.radius * 1.55;
      const d2 = dx * dx + dz * dz;
      if (d2 >= rf * rf) continue;
      const w = 1 - smoothstep(c.radius * 0.8, rf, Math.sqrt(d2));
      const target = (c.coastal ? Math.min(c.elevM, 2 + prof) : c.elevM) + roll * 0.12;
      e += (target - e) * w;
      if (w > built) built = w;
    }

    // Rivers: carve a valley along the course; HAND grows away from the channel.
    const rk = Math.abs(this._riverNoise(x, z) - this.riverBias) * this.riverKm;
    const chan = this.riverHalf * (1 + 0.8 * (1 - t));
    const valley = 1 - smoothstep(0, 1.5, rk);
    let cut = Math.min(0.42 * e, 14 + rug * 0.9);              // a valley, not a canyon, on high plains
    if (e < 60) cut = 0.42 * e;
    cut += (Math.min(cut, 7) - cut) * built;
    e = e - cut * valley * valley - 2.5 * (1 - smoothstep(chan * 0.5, chan * 1.8, rk));
    const river = 1 - smoothstep(chan * 0.7, chan * 1.15, rk);
    let hand = rk <= chan ? 0 : Math.min(60, 4.5 * Math.pow((rk - chan) / 0.9, 1.35) * (1 + rug / 250));

    // Coastal taper: a plain rising gently from the shore.
    e = prof + (e - prof) * t;
    if (e < 0.15) e = 0.15;
    e += coneM;
    if (cone > 0) hand += 40 * cone;

    out.elev = e;
    out.coast = dC;
    out.hand = hand;
    out.river = river;
    out.cone = cone;
    out.rug = rug;
    return out;
  }

  /** Static built-up density 0..1 at a point (city footprints with district structure). */
  urbanAt(x, z) {
    const cities = this.place.cities;
    let u = 0;
    for (let i = 0; i < cities.length; i++) {
      const c = cities[i];
      const dx = x - c.x, dz = z - c.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      const rr = c.radius * 1.5;
      if (d >= rr) continue;
      // Sprawl along a few seeded radial corridors, compact core.
      const ang = Math.atan2(dz, dx);
      const lobes = 0.78 + 0.22 * Math.sin(ang * 3 + (c.seed % 628) / 100) + 0.12 * Math.sin(ang * 5 + (c.seed % 311) / 50);
      const f = 1 - smoothstep(c.radius * 0.25 * lobes, rr * lobes, d);
      const tex = 0.75 + 0.35 * fbm(x / 2.1 + 9, z / 2.1 - 3, c.seed, 3);
      u = Math.max(u, saturate(f * tex * 1.25));
    }
    return u;
  }

  /** Evaluates everything at once (tests); the view runs buildSteps() in slices. */
  build() {
    for (const _ of this.buildSteps()) { /* run to completion */ }
  }

  /** Evaluates the mesh grid and bakes the textures; yields progress 0..1 between rows. */
  * buildSteps() {
    const N = GRID_N, V = N + 1, size = this.size, half = this.half;
    const o = this._o;
    const gElev = this.gridElev = new Float32Array(V * V);
    const gCoast = this.gridCoast = new Float32Array(V * V);
    const gHand = this.gridHand = new Float32Array(V * V);
    const gRiver = this.gridRiver = new Float32Array(V * V);
    for (let j = 0; j < V; j++) {
      const z = -half + (j / N) * size;
      for (let i = 0; i < V; i++) {
        const x = -half + (i / N) * size;
        this.sample(x, z, o);
        const k = j * V + i;
        gElev[k] = o.elev;
        gCoast[k] = o.coast;
        gHand[k] = o.hand;
        gRiver[k] = o.river;
      }
      if (j % 6 === 0) yield 0.1 * j / V;
    }

    // ---- textures --------------------------------------------------------------------------
    const T = TEX_N, n = T * T;
    const elev = new Float32Array(n);
    /** R = scene height (km), G = signed coast distance (km), B = HAND (m), A = river 0..1 */
    const info = this.infoData = new Float32Array(n * 4);
    const cone = new Float32Array(n);
    for (let j = 0; j < T; j++) {
      const z = -half + ((j + 0.5) / T) * size;
      for (let i = 0; i < T; i++) {
        const x = -half + ((i + 0.5) / T) * size;
        this.sample(x, z, o);
        const k = j * T + i;
        elev[k] = o.elev;
        cone[k] = o.cone;
        info[k * 4] = (o.elev * VEX) / 1000;
        info[k * 4 + 1] = clamp(o.coast, -60, 60);
        info[k * 4 + 2] = o.hand;
        info[k * 4 + 3] = o.river;
      }
      if (j % 3 === 0) yield 0.1 + 0.45 * j / T;
    }
    /** RGB = world normal (x, y, z packed), A = ambient occlusion */
    const normal = this.normalData = new Uint8Array(n * 4);
    /** sRGB ground colour without vegetation */
    const albedo = this.albedoData = new Uint8Array(n * 4);
    /** R = grass / crops, G = forest, B = tint variation, A = built-up density */
    const cover = this.coverData = new Uint8Array(n * 4);
    const cellKm = size / T;
    const sh = { r: 0, g: 0, b: 0, veg: 0, forest: 0, tint: 0, urban: 0 };
    let minE = Infinity, maxE = -Infinity;
    for (let j = 0; j < T; j++) {
      const z = -half + ((j + 0.5) / T) * size;
      const jm = j > 0 ? j - 1 : j, jp = j < T - 1 ? j + 1 : j;
      for (let i = 0; i < T; i++) {
        const x = -half + ((i + 0.5) / T) * size;
        const im = i > 0 ? i - 1 : i, ip = i < T - 1 ? i + 1 : i;
        const k = j * T + i;
        const e = elev[k];
        if (e < minE) minE = e;
        if (e > maxE) maxE = e;
        // Slope from the land surface (the sea is flat).
        const eL = Math.max(elev[j * T + im], 0), eR = Math.max(elev[j * T + ip], 0);
        const eU = Math.max(elev[jm * T + i], 0), eD = Math.max(elev[jp * T + i], 0);
        const dex = (eR - eL) / ((ip - im) * cellKm * 1000), dez = (eD - eU) / ((jp - jm) * cellKm * 1000);
        // Normal of the exaggerated surface.
        let nx = -dex * VEX, nz = -dez * VEX, ny = 1;
        const nl = Math.hypot(nx, ny, nz);
        nx /= nl; ny /= nl; nz /= nl;
        // Cheap occlusion: how much the point sits below its surroundings.
        const avg = (eL + eR + eU + eD) * 0.25;
        const ao = saturate(1 - Math.max(0, avg - Math.max(e, 0)) / (cellKm * 220));
        normal[k * 4] = Math.round((nx * 0.5 + 0.5) * 255);
        normal[k * 4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        normal[k * 4 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        normal[k * 4 + 3] = Math.round(ao * 255);
        const slopeDeg = Math.atan(Math.hypot(dex, dez)) * 57.29578;
        this.shade(x, z, e, slopeDeg, info[k * 4 + 1], info[k * 4 + 3], cone[k], sh);
        albedo[k * 4] = Math.round(toSrgb(sh.r) * 255);
        albedo[k * 4 + 1] = Math.round(toSrgb(sh.g) * 255);
        albedo[k * 4 + 2] = Math.round(toSrgb(sh.b) * 255);
        albedo[k * 4 + 3] = 255;
        cover[k * 4] = Math.round(sh.veg * 255);
        cover[k * 4 + 1] = Math.round(sh.forest * 255);
        cover[k * 4 + 2] = Math.round(sh.tint * 255);
        cover[k * 4 + 3] = Math.round(sh.urban * 255);
      }
      if (j % 3 === 0) yield 0.55 + 0.45 * j / T;
    }
    this.minElev = minE;
    this.maxElev = maxE;
    this.built = true;
  }

  /**
   * Static land cover at a point. Ground colours are linear RGB.
   * out: r, g, b (bare ground), veg, forest, tint, urban
   */
  shade(x, z, e, slopeDeg, coast, river, cone, out) {
    const P = this.place, s = this.seed;
    const lat = P.lat0 - z / KM_PER_DEG, aLat = Math.abs(lat);
    const n1 = fbm(x / 9 + 40, z / 9 + 13, s + 51, 4);         // broad variation
    const n2 = fbm(x / 1.9 - 7, z / 1.9 + 31, s + 52, 3);      // patch scale
    const land = e > 0;
    const elevLand = Math.max(e, 0);
    const t0 = 27.5 - 0.012 * Math.max(0, aLat - 10) * Math.max(0, aLat - 10);
    const tempC = t0 - (6.5 * elevLand) / 1000;
    // Subtropical dry belt far from the sea (a heuristic baseline; soil moisture from the
    // simulation recolours the vegetation dynamically).
    let arid = Math.exp(-((aLat - 24) / 8) * ((aLat - 24) / 8)) * smoothstep(60, 420, coast + 30 * n1);
    // The satellite image knows better where the deserts are.
    const M = tmpMarble;
    M.w = 0;
    if (this.marble) {
      this.marble.sample(lat, P.lon0 + x / P.kmPerLon, M);
      arid = lerp(arid, smoothstep(0.09, 0.3, M.r - M.b + 0.05 * n1), M.w);
    }
    const rock = smoothstep(20, 36, slopeDeg + 6 * n2);
    const perma = smoothstep(-3, -9, tempC + 2.5 * n1);
    const alpine = smoothstep(4.5, -2, tempC + 2 * n2);
    const beach = land ? (1 - smoothstep(0.08, 0.3, coast + 0.08 * n2)) * (1 - smoothstep(2, 9, e)) : 0;

    // bare ground
    let r = lerp(0.19, 0.34, arid), g = lerp(0.145, 0.245, arid), b = lerp(0.1, 0.145, arid);
    if (M.w > 0) {
      const k = 0.6 * M.w * arid;
      r = lerp(r, M.r, k); g = lerp(g, M.g, k); b = lerp(b, M.b, k);
    }
    const soilVar = 1 + 0.25 * n2;
    r *= soilVar; g *= soilVar; b *= soilVar;
    // tundra / scree above the tree line
    r = lerp(r, 0.25, alpine * 0.7); g = lerp(g, 0.235, alpine * 0.7); b = lerp(b, 0.19, alpine * 0.7);
    // rock on steep slopes
    const rk = 0.2 + 0.06 * n1;
    r = lerp(r, rk * 1.08, rock); g = lerp(g, rk, rock); b = lerp(b, rk * 0.95, rock);
    // volcanic cone: dark basaltic ash
    if (cone > 0) {
      const w = smoothstep(0.0, 0.5, cone) * 0.8;
      r = lerp(r, 0.085, w); g = lerp(g, 0.075, w); b = lerp(b, 0.07, w);
    }
    // beach
    r = lerp(r, 0.62, beach); g = lerp(g, 0.55, beach); b = lerp(b, 0.42, beach);
    // permanent snow and ice
    r = lerp(r, 0.86, perma); g = lerp(g, 0.89, perma); b = lerp(b, 0.94, perma);
    if (!land) {
      // sea floor seen through shallow water
      const d = saturate(-e / 30);
      r = lerp(0.42, 0.1, d); g = lerp(0.4, 0.13, d); b = lerp(0.3, 0.13, d);
    }

    let veg = 0, forest = 0, urban = 0, tint = 0.5 + 0.5 * n2;
    if (land) {
      const fertile = (1 - arid * 0.92) * (1 - perma) * (1 - beach);
      veg = saturate(fertile * (1 - rock * 0.9) * (1 - alpine * 0.75) * (1 - 0.8 * smoothstep(0.25, 0.7, cone)));
      const flat = 1 - smoothstep(2.5, 9, slopeDeg);
      urban = this.urbanAt(x, z) * (1 - river);
      // Farmland: flat fertile lowland, more of it near towns; a patchwork of fields.
      let nearTown = 0;
      for (let i = 0; i < P.cities.length; i++) {
        const c = P.cities[i];
        const d = Math.hypot(x - c.x, z - c.z);
        nearTown = Math.max(nearTown, 1 - smoothstep(c.radius, c.radius * 4 + 14, d));
      }
      const farm = flat * smoothstep(-0.25, 0.25, n1 + 0.5 * nearTown - 0.15) * (1 - alpine) * (1 - smoothstep(26, 28.5, t0) * 0.6);
      // Forest: hills, cool or wet ground, whatever is not farmed.
      const fn = fbm(x / 4.3 + 71, z / 4.3 - 19, s + 53, 4);
      forest = saturate(veg * smoothstep(-0.12, 0.2, fn + 0.25 * (1 - flat) - 0.55 * farm + 0.08) * (1 - alpine) * (1 - arid));
      if (farm > 0.05) {
        worley(x / 0.55, z / 0.55, s + 54, tmpWorley);
        const cellTint = ((tmpWorley.id >>> 8) & 255) / 255;
        const hedge = smoothstep(0.02, 0.09, tmpWorley.d2 - tmpWorley.d1);
        tint = lerp(tint, cellTint * hedge, farm * (1 - forest));
        veg *= lerp(1, 0.45 + 0.55 * cellTint, farm * 0.8 * (1 - forest));   // some fields lie fallow
      }
      veg *= 1 - river;
      forest *= (1 - river) * (1 - urban * 0.85);
    }
    out.r = saturate(r); out.g = saturate(g); out.b = saturate(b);
    out.veg = veg; out.forest = forest; out.tint = saturate(tint); out.urban = saturate(urban);
    return out;
  }

  // ---- queries on the built mesh grid ---------------------------------------------------------

  _grid(arr, x, z) {
    const N = GRID_N, V = N + 1;
    const fx = clamp(((x + this.half) / this.size) * N, 0, N - 1e-4), fz = clamp(((z + this.half) / this.size) * N, 0, N - 1e-4);
    const i = Math.floor(fx), j = Math.floor(fz);
    const tx = fx - i, tz = fz - j;
    const k = j * V + i;
    const a = arr[k] + (arr[k + 1] - arr[k]) * tx, b = arr[k + V] + (arr[k + V + 1] - arr[k + V]) * tx;
    return a + (b - a) * tz;
  }

  inside(x, z) {
    return Math.abs(x) <= this.half && Math.abs(z) <= this.half;
  }

  /** Elevation in metres (mesh-consistent inside the patch). */
  elevAt(x, z) {
    if (this.built && this.inside(x, z)) return this._grid(this.gridElev, x, z);
    return this.sample(x, z, this._o).elev;
  }

  /** Scene height (km) of the dry ground or the calm sea surface, whichever is higher. */
  groundY(x, z) {
    return (Math.max(0, this.elevAt(x, z)) * VEX) / 1000;
  }

  coastAt(x, z) {
    if (this.built && this.inside(x, z)) return this._grid(this.gridCoast, x, z);
    return this.sample(x, z, this._o).coast;
  }

  handAt(x, z) {
    if (this.built && this.inside(x, z)) return this._grid(this.gridHand, x, z);
    return this.sample(x, z, this._o).hand;
  }
}
