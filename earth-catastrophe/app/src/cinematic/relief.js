// Relief sources for the local view.
//
//  * GridRelief  — always available: the 1° layers of the world data pack
//                  (elevation, landFrac, coastDistKm, ruggedness).
//  * ImageRelief — the hi-res render asset `relief_4096x2048.png` (docs/WORLD_DATA.md):
//                  16-bit elevation packed in R (high byte) and G (low byte) as elev + 11000 m,
//                  B = land mask. Used when the file is present.
//
// Both answer `sample(lat, lon, out)` with
//   out.elev     interpolated elevation in metres (negative = sea floor)
//   out.coastKm  approximate signed distance to the coast in km (positive inland)
//   out.rugM     sub-cell relief (standard deviation of elevation) in metres
// and expose `detailKm`, the size of the smallest feature the source resolves.

import { clamp, KM_PER_DEG, DEG } from './mathx.js';

function catmull(p0, p1, p2, p3, t) {
  return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
}

export class GridRelief {
  /** @param {import('../../../sim/world/world.js').World} world */
  constructor(world) {
    this.world = world;
    this.grid = world.grid;
    this.hiRes = false;
    this.detailKm = world.grid.cellDeg * KM_PER_DEG;
    const g = world.grid, L = world.layers;
    const cellKm = g.cellDeg * KM_PER_DEG;
    // Signed coast distance per cell, km (positive on land).
    const signed = new Float32Array(g.size);
    for (let i = 0; i < g.size; i++) {
      const lf = L.landFrac[i] / 255;
      const cd = L.coastDistKm ? L.coastDistKm[i] : 0;
      const frac = (lf - 0.5) * cellKm;
      if (cd > 0) signed[i] = lf >= 0.5 ? Math.max(cd, frac) : -Math.max(cd, -frac);
      else signed[i] = frac;
    }
    this.signed = signed;
  }

  prepare() {}

  _cell(r, c) {
    const g = this.grid;
    r = r < 0 ? 0 : r >= g.h ? g.h - 1 : r;
    c = ((c % g.w) + g.w) % g.w;
    return r * g.w + c;
  }

  sample(lat, lon, out) {
    const g = this.grid, L = this.world.layers;
    const fy = (90 - lat) / g.cellDeg - 0.5, fx = (lon + 180) / g.cellDeg - 0.5;
    const r0 = Math.floor(fy), c0 = Math.floor(fx);
    const ty = fy - r0, tx = fx - c0;
    // Elevation: bicubic, so that ranges do not show the cell lattice.
    const E = L.elevation;
    let rows0 = 0, rows1 = 0, rows2 = 0, rows3 = 0;
    for (let j = 0; j < 4; j++) {
      const r = r0 - 1 + j;
      const v = catmull(E[this._cell(r, c0 - 1)], E[this._cell(r, c0)], E[this._cell(r, c0 + 1)], E[this._cell(r, c0 + 2)], tx);
      if (j === 0) rows0 = v; else if (j === 1) rows1 = v; else if (j === 2) rows2 = v; else rows3 = v;
    }
    out.elev = catmull(rows0, rows1, rows2, rows3, ty);
    // Coast distance and ruggedness: smooth bilinear.
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const i00 = this._cell(r0, c0), i10 = this._cell(r0, c0 + 1), i01 = this._cell(r0 + 1, c0), i11 = this._cell(r0 + 1, c0 + 1);
    const S = this.signed, R = L.ruggedness;
    const a = S[i00] + (S[i10] - S[i00]) * sx, b = S[i01] + (S[i11] - S[i01]) * sx;
    out.coastKm = a + (b - a) * sy;
    const ra = R[i00] + (R[i10] - R[i00]) * sx, rb = R[i01] + (R[i11] - R[i01]) * sx;
    out.rugM = ((ra + (rb - ra) * sy) / 255) * 1500;
    return out;
  }
}

const MAX_COAST_PX = 9;

/**
 * Decodes a window of an equirectangular image (longitude wraps around) and returns its
 * pixels. Only the compressed blob is kept in memory between places.
 */
export async function readWindow(blob, W, H, x0, y0, w, h) {
  const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
  ctx.imageSmoothingEnabled = false;
  const opts = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
  const sx = ((x0 % W) + W) % W;
  const first = Math.min(w, W - sx);
  const a = await createImageBitmap(blob, sx, y0, first, h, opts);
  ctx.drawImage(a, 0, 0);
  a.close();
  if (first < w) {
    const b = await createImageBitmap(blob, 0, y0, w - first, h, opts);
    ctx.drawImage(b, first, 0);
    b.close();
  }
  return ctx.getImageData(0, 0, w, h).data;
}

/** Fetches an image as a blob with its pixel size, or null when it is missing / undecodable. */
export async function loadImageBlob(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const bmp = await createImageBitmap(blob);
    const out = { blob, width: bmp.width, height: bmp.height };
    bmp.close();
    return out.width >= 256 ? out : null;
  } catch {
    return null;
  }
}

export class ImageRelief {
  /**
   * @param {import('../../../sim/world/world.js').World} world  (ruggedness still comes from the grid)
   * @param {{ blob: Blob, width: number, height: number }} image  from loadImageBlob()
   */
  constructor(world, image) {
    this.world = world;
    this.image = image;
    this.gridRelief = new GridRelief(world);
    this.hiRes = true;
    this.W = image.width;
    this.H = image.height;
    this.detailKm = (360 / this.W) * KM_PER_DEG;
    this.win = null;
    this._tmp = { elev: 0, coastKm: 0, rugM: 0 };
  }

  /** Extracts the pixels around a place (await before sampling). */
  async prepare(lat0, lon0, radiusKm) {
    const pxPerDeg = this.W / 360;
    const cosLat = Math.max(0.15, Math.cos(lat0 * DEG));
    const halfY = Math.ceil((radiusKm / KM_PER_DEG) * pxPerDeg) + MAX_COAST_PX + 3;
    const halfX = Math.ceil((radiusKm / (KM_PER_DEG * cosLat)) * pxPerDeg) + MAX_COAST_PX + 3;
    const cx = Math.floor(((lon0 + 180) / 360) * this.W), cy = Math.floor(((90 - lat0) / 180) * this.H);
    const x0 = cx - halfX, y0 = clamp(cy - halfY, 0, this.H - 1), y1 = clamp(cy + halfY, 0, this.H - 1);
    const w = Math.min(this.W, halfX * 2 + 1), h = y1 - y0 + 1;
    const px = await readWindow(this.image.blob, this.W, this.H, x0, y0, w, h);
    const elev = new Float32Array(w * h), land = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < w * h; i++, p += 4) {
      elev[i] = px[p] * 256 + px[p + 1] - 11000;
      land[i] = px[p + 2] >= 128 ? 1 : 0;
    }
    // Signed distance to the coast in km (brute force within a small radius).
    const kmY = KM_PER_DEG / pxPerDeg, kmX = kmY * cosLat;
    const coast = new Float32Array(w * h);
    const R = MAX_COAST_PX;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const me = land[y * w + x];
        let best = (R + 1) * kmY;
        for (let dy = -R; dy <= R; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= h) continue;
          for (let dx = -R; dx <= R; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= w) continue;
            if (land[yy * w + xx] === me) continue;
            const d = Math.hypot(dx * kmX, dy * kmY);
            if (d < best) best = d;
          }
        }
        // The boundary lies half a pixel before the first pixel of the other kind.
        best = Math.max(0, best - 0.5 * Math.min(kmX, kmY));
        coast[y * w + x] = me ? best : -best;
      }
    }
    this.win = { x0, y0, w, h, elev, coast };
  }

  sample(lat, lon, out) {
    const win = this.win;
    this.gridRelief.sample(lat, lon, this._tmp);
    out.rugM = this._tmp.rugM;
    if (!win) { out.elev = this._tmp.elev; out.coastKm = this._tmp.coastKm; return out; }
    let fx = ((lon + 180) / 360) * this.W - 0.5 - win.x0;
    if (fx < -1) fx += this.W; else if (fx > this.W) fx -= this.W;
    const fy = ((90 - lat) / 180) * this.H - 0.5 - win.y0;
    const xi = clamp(Math.floor(fx), 0, win.w - 2), yi = clamp(Math.floor(fy), 0, win.h - 2);
    const tx = clamp(fx - xi, 0, 1), ty = clamp(fy - yi, 0, 1);
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const i = yi * win.w + xi;
    const E = win.elev, C = win.coast;
    const e0 = E[i] + (E[i + 1] - E[i]) * sx, e1 = E[i + win.w] + (E[i + win.w + 1] - E[i + win.w]) * sx;
    out.elev = e0 + (e1 - e0) * sy;
    const c0 = C[i] + (C[i + 1] - C[i]) * sx, c1 = C[i + win.w] + (C[i + win.w + 1] - C[i + win.w]) * sx;
    out.coastKm = c0 + (c1 - c0) * sy;
    return out;
  }

}

/**
 * Satellite colour of the land around a place (Blue Marble, ~10 km per pixel): a smooth
 * land-only average so that sea pixels do not bleed into the coast.
 */
export class MarbleTint {
  constructor(image) {
    this.image = image;
    this.win = null;
  }

  async prepare(lat0, lon0, radiusKm) {
    const { width: W, height: H, blob } = this.image;
    const ppd = W / 360, cosLat = Math.max(0.15, Math.cos(lat0 * DEG));
    const halfY = Math.ceil((radiusKm / KM_PER_DEG) * ppd) + 4, halfX = Math.ceil((radiusKm / (KM_PER_DEG * cosLat)) * ppd) + 4;
    const cx = Math.floor(((lon0 + 180) / 360) * W), cy = Math.floor(((90 - lat0) / 180) * H);
    const x0 = cx - halfX, y0 = clamp(cy - halfY, 0, H - 1), y1 = clamp(cy + halfY, 0, H - 1);
    const w = Math.min(W, halfX * 2 + 1), h = y1 - y0 + 1;
    const px = await readWindow(blob, W, H, x0, y0, w, h);
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const src = new Float32Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const r = lin(px[i * 4]), g = lin(px[i * 4 + 1]), b = lin(px[i * 4 + 2]);
      const sea = b > g * 1.12 && b > r * 1.25;                     // open water
      const snow = Math.min(r, g, b) > 0.45;                         // seasonal snow in the imagery
      src[i * 4] = r; src[i * 4 + 1] = g; src[i * 4 + 2] = b;
      src[i * 4 + 3] = sea || snow ? 0 : 1;
    }
    const out = new Float32Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0, sw = 0;
        for (let dy = -3; dy <= 3; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= h) continue;
          for (let dx = -3; dx <= 3; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= w) continue;
            const k = (yy * w + xx) * 4;
            const wt = src[k + 3] * Math.exp(-(dx * dx + dy * dy) * 0.55);
            r += src[k] * wt; g += src[k + 1] * wt; b += src[k + 2] * wt; sw += wt;
          }
        }
        const k = (y * w + x) * 4, inv = 1 / Math.max(sw, 1e-6);
        out[k] = r * inv; out[k + 1] = g * inv; out[k + 2] = b * inv;
        out[k + 3] = clamp(sw * 2, 0, 1);
      }
    }
    this.win = { x0, y0, w, h, W, H, data: out };
  }

  /** out: r, g, b (linear), w = confidence 0..1 */
  sample(lat, lon, out) {
    const win = this.win;
    if (!win) { out.w = 0; return out; }
    let fx = ((lon + 180) / 360) * win.W - 0.5 - win.x0;
    if (fx < -1) fx += win.W; else if (fx > win.W) fx -= win.W;
    const fy = ((90 - lat) / 180) * win.H - 0.5 - win.y0;
    const xi = clamp(Math.floor(fx), 0, win.w - 2), yi = clamp(Math.floor(fy), 0, win.h - 2);
    const tx = clamp(fx - xi, 0, 1), ty = clamp(fy - yi, 0, 1);
    const k = (yi * win.w + xi) * 4, d = win.data, row = win.w * 4;
    const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
    let w = 0, r = 0, g = 0, b = 0;
    for (let n = 0; n < 4; n++) {
      const kk = k + (n & 1 ? 4 : 0) + (n & 2 ? row : 0);
      const wt = (n === 0 ? w00 : n === 1 ? w10 : n === 2 ? w01 : w11) * (d[kk + 3] + 1e-5);
      r += d[kk] * wt; g += d[kk + 1] * wt; b += d[kk + 2] * wt; w += wt;
    }
    out.r = r / w; out.g = g / w; out.b = b / w; out.w = clamp(w, 0, 1);
    return out;
  }
}
