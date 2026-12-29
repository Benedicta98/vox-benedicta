// Procedural tiling textures shared by all local scenes (generated once, deterministic):
//   noise  RGBA8  R,G = two independent tileable fractal noises, B = billowy cell noise,
//                 A = white noise
//   waves  RGBA8  RG = slope of a tileable wave height field (0.5 = flat), B = height
//   lights RGBA8  city ground tile: R = street lamps and lit windows seen from above,
//                 G = roof mask (0 = street), B = per-block tint, A = avenue mask
//   puff   RGBA8  soft billow sprite: RGB = fake normal, A = density

import * as THREE from 'three';
import { ihash, hash01, saturate, smoothstep } from './mathx.js';

const GXY = new Float32Array(32);
for (let i = 0; i < 16; i++) {
  const a = ((i + 0.37) / 16) * Math.PI * 2;
  GXY[i * 2] = Math.cos(a);
  GXY[i * 2 + 1] = Math.sin(a);
}

/** Gradient noise that repeats every `period` lattice cells. */
function tileNoise(x, y, period, seed) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const xa = ((x0 % period) + period) % period, xb = (xa + 1) % period;
  const ya = ((y0 % period) + period) % period, yb = (ya + 1) % period;
  const g = (ix, iy, dx, dy) => {
    const h = (ihash(ix, iy, seed) & 15) * 2;
    return GXY[h] * dx + GXY[h + 1] * dy;
  };
  const a = g(xa, ya, fx, fy) + (g(xb, ya, fx - 1, fy) - g(xa, ya, fx, fy)) * u;
  const b = g(xa, yb, fx, fy - 1) + (g(xb, yb, fx - 1, fy - 1) - g(xa, yb, fx, fy - 1)) * u;
  return (a + (b - a) * v) * 1.5;
}

function tileFbm(u, v, basePeriod, octaves, seed) {
  let amp = 1, sum = 0, norm = 0, p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileNoise(u * p, v * p, p, seed + i * 131);
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function tileWorley(u, v, period, seed) {
  const x = u * period, y = v * period;
  const xi = Math.floor(x), yi = Math.floor(y);
  let best = 9;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = (((xi + i) % period) + period) % period, cy = (((yi + j) % period) + period) % period;
      const h = ihash(cx, cy, seed);
      const px = xi + i + (h & 0xffff) / 65536, py = yi + j + (h >>> 16) / 65536;
      const d = (px - x) * (px - x) + (py - y) * (py - y);
      if (d < best) best = d;
    }
  }
  return Math.sqrt(best);
}

function finish(tex, { repeat = true, mips = true, srgb = false } = {}) {
  tex.wrapS = tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.generateMipmaps = mips;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function stretch(arr) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < arr.length; i++) { if (arr[i] < lo) lo = arr[i]; if (arr[i] > hi) hi = arr[i]; }
  const k = 1 / Math.max(1e-6, hi - lo);
  for (let i = 0; i < arr.length; i++) arr[i] = (arr[i] - lo) * k;
  return arr;
}

export function makeNoiseTexture(N = 256) {
  const r = new Float32Array(N * N), g = new Float32Array(N * N), b = new Float32Array(N * N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const u = i / N, v = j / N, k = j * N + i;
      r[k] = tileFbm(u, v, 4, 6, 9001);
      g[k] = tileFbm(u, v, 5, 5, 4242);
      const w = 1 - Math.min(1, tileWorley(u, v, 9, 777) * 1.25);
      const w2 = 1 - Math.min(1, tileWorley(u, v, 22, 778) * 1.25);
      b[k] = w * 0.65 + w2 * 0.35 + 0.15 * tileFbm(u, v, 16, 3, 31);
    }
  }
  stretch(r); stretch(g); stretch(b);
  const data = new Uint8Array(N * N * 4);
  for (let k = 0; k < N * N; k++) {
    data[k * 4] = Math.round(r[k] * 255);
    data[k * 4 + 1] = Math.round(g[k] * 255);
    data[k * 4 + 2] = Math.round(b[k] * 255);
    data[k * 4 + 3] = ihash(k, 91, 5) & 255;
  }
  const tex = finish(new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType));
  tex.userData.r = r;   // kept for CPU-side sampling that must match the shaders
  tex.userData.g = g;
  tex.userData.b = b;
  tex.userData.size = N;
  return tex;
}

/** CPU bilinear sample of a channel of the noise texture (same convention as the GPU). */
export function sampleNoise(tex, channel, u, v) {
  const N = tex.userData.size, arr = tex.userData[channel];
  let x = u * N - 0.5, y = v * N - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const tx = x - x0, ty = y - y0;
  const xa = ((x0 % N) + N) % N, xb = (xa + 1) % N, ya = ((y0 % N) + N) % N, yb = (ya + 1) % N;
  const a = arr[ya * N + xa] + (arr[ya * N + xb] - arr[ya * N + xa]) * tx;
  const b = arr[yb * N + xa] + (arr[yb * N + xb] - arr[yb * N + xa]) * tx;
  return a + (b - a) * ty;
}

export function makeWaveTexture(N = 256) {
  const h = new Float32Array(N * N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const u = i / N, v = j / N;
      // sharpened crests
      const a = tileFbm(u, v, 6, 5, 1234), b = tileFbm(u, v, 9, 4, 987);
      h[j * N + i] = 1 - Math.abs(a) * 1.6 + 0.5 * b;
    }
  }
  stretch(h);
  const data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const dx = h[j * N + ((i + 1) % N)] - h[j * N + ((i + N - 1) % N)];
      const dy = h[((j + 1) % N) * N + i] - h[((j + N - 1) % N) * N + i];
      data[k * 4] = Math.round(saturate(0.5 + dx * 4) * 255);
      data[k * 4 + 1] = Math.round(saturate(0.5 + dy * 4) * 255);
      data[k * 4 + 2] = Math.round(h[k] * 255);
      data[k * 4 + 3] = 255;
    }
  }
  return finish(new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType));
}

/** City ground tile: 16 blocks per side (one tile ≈ 1.6 km → 100 m blocks). */
export function makeCityLightsTexture(N = 256) {
  const data = new Uint8Array(N * N * 4);
  const B = 16, cell = N / B;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const bx = Math.floor(i / cell), by = Math.floor(j / cell);
      const lx = i - bx * cell, ly = j - by * cell;
      const avenueX = bx % 4 === 0, avenueY = by % 4 === 0;
      const sw = 2;                                       // street half width in texels
      const onStreetX = lx < sw + (avenueX ? 1 : 0), onStreetY = ly < sw + (avenueY ? 1 : 0);
      const street = onStreetX || onStreetY;
      const blockRnd = hash01(bx, by, 4711);
      let light = 0;
      if (street) {
        // lamps along the street axis
        const along = onStreetX ? j : i;
        const lamp = along % 4 === 1 ? 1 : 0.18;
        const avenue = (onStreetX && avenueX) || (onStreetY && avenueY);
        light = lamp * (avenue ? 1 : 0.55);
      } else {
        // scattered lit roofs / windows glow inside blocks
        const h = hash01(i, j, 99);
        light = h > 0.9 ? 0.25 + 0.6 * hash01(i, j, 100) * blockRnd : 0.03 * blockRnd;
      }
      const k = (j * N + i) * 4;
      data[k] = Math.round(saturate(light) * 255);
      data[k + 1] = street ? 0 : 255;
      data[k + 2] = Math.round(blockRnd * 255);
      data[k + 3] = (onStreetX && avenueX) || (onStreetY && avenueY) ? 255 : 0;
    }
  }
  return finish(new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType));
}

/** Soft billow sprite for smoke, ash, dust and cloud puffs. */
export function makePuffTexture(N = 128) {
  const data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = (i + 0.5) / N * 2 - 1, y = (j + 0.5) / N * 2 - 1;
      const r = Math.hypot(x, y);
      const lump = 0.5 + 0.5 * tileFbm((i + 0.5) / N, (j + 0.5) / N, 3, 4, 606);
      const edge = 1 - smoothstep(0.38 + 0.36 * lump, 0.98, r);
      const dens = saturate(edge * (0.55 + 0.6 * lump));
      // normal of a lumpy sphere
      const z = Math.sqrt(Math.max(0, 1 - Math.min(1, r * r)));
      const k = (j * N + i) * 4;
      data[k] = Math.round(saturate(0.5 + 0.5 * x) * 255);
      data[k + 1] = Math.round(saturate(0.5 + 0.5 * y) * 255);
      data[k + 2] = Math.round(saturate(0.5 + 0.5 * z) * 255);
      data[k + 3] = Math.round(dens * 255);
    }
  }
  return finish(new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType), { repeat: false });
}
