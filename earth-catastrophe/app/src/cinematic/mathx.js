// Deterministic maths helpers for the local cinematic view: integer hashing, seeded random
// streams and gradient noise. Nothing here uses Math.random — the same place always
// produces the same terrain, city layout and effect timing.

export const DEG = Math.PI / 180;
export const KM_PER_DEG = 111.19492664455873;

export function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

export function saturate(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(e0, e1, x) {
  const t = saturate((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

/** Frame-rate independent exponential approach factor. */
export function damp(rate, dt) {
  return 1 - Math.exp(-rate * dt);
}

/** FNV-1a hash of a string → uint32. */
export function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Hash of two integers and a seed → uint32. */
export function ihash(x, y, seed) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ (seed | 0);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

/** Hash of two integers and a seed → float in [0, 1). */
export function hash01(x, y, seed) {
  return ihash(x, y, seed) / 4294967296;
}

/** Seed for a place: stable for a given latitude / longitude (rounded to ~100 m) and optional id. */
export function placeSeed(lat, lon, id = 0) {
  return ihash(Math.round(lat * 1000), Math.round(lon * 1000), (id * 2654435761) | 0);
}

/** Small seeded generator (mulberry32). */
export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (lo, hi) => lo + (hi - lo) * next();
  next.int = (n) => Math.floor(next() * n);
  return next;
}

// 2D gradient noise -----------------------------------------------------------------------

const GX = new Float32Array(16), GY = new Float32Array(16);
for (let i = 0; i < 16; i++) {
  const a = ((i + 0.37) / 16) * Math.PI * 2;
  GX[i] = Math.cos(a);
  GY[i] = Math.sin(a);
}

/** Gradient (Perlin-style) noise, roughly in [-1, 1]. */
export function gnoise(x, y, seed) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const h00 = ihash(x0, y0, seed) & 15, h10 = ihash(x0 + 1, y0, seed) & 15;
  const h01 = ihash(x0, y0 + 1, seed) & 15, h11 = ihash(x0 + 1, y0 + 1, seed) & 15;
  const n00 = GX[h00] * fx + GY[h00] * fy;
  const n10 = GX[h10] * (fx - 1) + GY[h10] * fy;
  const n01 = GX[h01] * fx + GY[h01] * (fy - 1);
  const n11 = GX[h11] * (fx - 1) + GY[h11] * (fy - 1);
  const a = n00 + (n10 - n00) * u;
  const b = n01 + (n11 - n01) * u;
  return (a + (b - a) * v) * 1.5;
}

// Rotation between octaves hides the lattice.
const RC = Math.cos(0.6435), RS = Math.sin(0.6435);

/** Fractal sum of gradient noise, roughly in [-1, 1]. */
export function fbm(x, y, seed, octaves = 5, gain = 0.5, lacunarity = 2.03) {
  let amp = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * gnoise(x, y, seed + i * 1013);
    norm += amp;
    const nx = (x * RC - y * RS) * lacunarity, ny = (x * RS + y * RC) * lacunarity;
    x = nx + 17.3;
    y = ny - 9.1;
    amp *= gain;
  }
  return sum / norm;
}

/** Ridged multifractal in [0, 1]: sharp crests, broad valleys. */
export function ridged(x, y, seed, octaves = 6, gain = 0.5, lacunarity = 2.07) {
  let amp = 1, sum = 0, norm = 0, weight = 1;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(gnoise(x, y, seed + i * 733));
    n *= n;
    n *= weight;
    weight = saturate(n * 1.6);
    sum += amp * n;
    norm += amp;
    const nx = (x * RC - y * RS) * lacunarity, ny = (x * RS + y * RC) * lacunarity;
    x = nx - 5.7;
    y = ny + 23.9;
    amp *= gain;
  }
  return sum / norm;
}

/** Cellular (Worley) noise: returns distance to the nearest feature point and its cell hash. */
export function worley(x, y, seed, out) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let best = 9, second = 9, id = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const h = ihash(xi + i, yi + j, seed);
      const px = xi + i + (h & 0xffff) / 65536, py = yi + j + (h >>> 16) / 65536;
      const d = (px - x) * (px - x) + (py - y) * (py - y);
      if (d < best) { second = best; best = d; id = h; } else if (d < second) second = d;
    }
  }
  out.d1 = Math.sqrt(best);
  out.d2 = Math.sqrt(second);
  out.id = id;
  return out;
}

/** Linear → sRGB transfer for one channel (0..1). */
export function toSrgb(c) {
  c = saturate(c);
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}
