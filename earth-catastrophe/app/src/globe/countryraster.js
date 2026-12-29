// Country id image (one byte per pixel, 255 = none) rasterised from the 1:50m polygons.
// Used for country fills, outlines of the selection, and picking. No anti-aliasing: the
// shader blends the looked-up colours instead.

export const ID_W = 4096, ID_H = 2048, NONE = 255;

const pause = () => new Promise((r) => setTimeout(r, 0));

/** @returns {Promise<Uint8Array>} row 0 = north edge, column 0 = 180° W */
export async function rasterizeCountries(countries, world, out = new Uint8Array(ID_W * ID_H).fill(NONE)) {
  let t0 = performance.now();
  const sx = ID_W / 360, sy = ID_H / 180;
  for (const c of countries) {
    if (!(c.id >= 0 && c.id < NONE)) continue;
    // `polygons` is a flat list of rings (holes included): fill the country by the even-odd rule
    const rings = c.polygons;
    if (rings.length) {
      let lo = Infinity, hi = -Infinity;
      for (const ring of rings) for (const p of ring) { const y = (90 - p[0]) * sy; if (y < lo) lo = y; if (y > hi) hi = y; }
      const y0 = Math.max(0, Math.ceil(lo - 0.5)), y1 = Math.min(ID_H - 1, Math.floor(hi - 0.5));
      if (y1 < y0) continue;
      const rows = new Array(y1 - y0 + 1);
      for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const ay = (90 - ring[j][0]) * sy - 0.5, by = (90 - ring[i][0]) * sy - 0.5;
        if (ay === by) continue;
        const ax = (ring[j][1] + 180) * sx - 0.5, bx = (ring[i][1] + 180) * sx - 0.5;
        const s = Math.max(y0, Math.ceil(Math.min(ay, by))), top = Math.max(ay, by);
        for (let y = s; y < top && y <= y1; y++) (rows[y - y0] || (rows[y - y0] = [])).push(ax + (bx - ax) * (y - ay) / (by - ay));
      }
      for (let k = 0; k < rows.length; k++) {
        const xs = rows[k];
        if (!xs) continue;
        xs.sort((a, b) => a - b);
        const o = (y0 + k) * ID_W;
        for (let q = 0; q + 1 < xs.length; q += 2) out.fill(c.id, o + Math.max(0, Math.ceil(xs[q])), o + Math.min(ID_W - 1, Math.floor(xs[q + 1])) + 1);
      }
    }
    if (performance.now() - t0 > 12) { await pause(); t0 = performance.now(); }
  }
  // Countries smaller than a pixel still get one at their label point.
  const seen = new Uint8Array(256);
  for (let i = 0; i < out.length; i++) seen[out[i]] = 1;
  world.countries.forEach((c, id) => {
    if (id < NONE && !seen[id]) out[idIndex(c.lat, c.lon)] = id;
  });
  return out;
}

/** Coarse fallback from the 1° grid, for when the polygon file is missing. */
export function rasterFromGrid(world) {
  const out = new Uint8Array(ID_W * ID_H).fill(NONE), g = world.grid, layer = world.layers.country;
  for (let y = 0; y < ID_H; y++) for (let x = 0; x < ID_W; x++) {
    const k = layer[Math.floor(y * g.h / ID_H) * g.w + Math.floor(x * g.w / ID_W)];
    if (k >= 0 && k < NONE) out[y * ID_W + x] = k;
  }
  return out;
}

export function idIndex(lat, lon) {
  const x = Math.floor((((lon + 180) % 360 + 360) % 360) / 360 * ID_W), y = Math.min(ID_H - 1, Math.max(0, Math.floor((90 - lat) / 180 * ID_H)));
  return y * ID_W + Math.min(ID_W - 1, x);
}
