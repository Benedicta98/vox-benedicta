// Spherical geometry helpers and the global lat/lon grid.

export const EARTH_RADIUS_KM = 6371.0088;
export const DEG = Math.PI / 180;
export const KM_PER_DEG = EARTH_RADIUS_KM * DEG; // ≈ 111.195 km per degree of latitude

export function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Smooth 0→1 step between edge0 and edge1. */
export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Wraps a longitude into [-180, 180). */
export function wrapLon(lon) {
  lon = (lon + 180) % 360;
  if (lon < 0) lon += 360;
  return lon - 180;
}

/** Great-circle distance in km. */
export function haversineKm(lat1, lon1, lat2, lon2) {
  const p1 = lat1 * DEG, p2 = lat2 * DEG;
  const dp = p2 - p1, dl = (lon2 - lon1) * DEG;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Initial bearing from point 1 to point 2, degrees clockwise from north in [0, 360). */
export function bearingDeg(lat1, lon1, lat2, lon2) {
  const p1 = lat1 * DEG, p2 = lat2 * DEG, dl = (lon2 - lon1) * DEG;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return (Math.atan2(y, x) / DEG + 360) % 360;
}

/** Point reached from (lat, lon) travelling distKm along the given bearing. Returns [lat, lon]. */
export function destination(lat, lon, bearing, distKm) {
  const d = distKm / EARTH_RADIUS_KM, b = bearing * DEG, p1 = lat * DEG, l1 = lon * DEG;
  const sinP2 = Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b);
  const p2 = Math.asin(clamp(sinP2, -1, 1));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * sinP2);
  return [p2 / DEG, wrapLon(l2 / DEG)];
}

/**
 * Equirectangular grid covering the globe. Row 0 is the northernmost row, column 0 the
 * westernmost. Cell (row, col) is centred on lat = 90 - (row + 0.5)·cellDeg,
 * lon = -180 + (col + 0.5)·cellDeg.
 */
export class Grid {
  constructor(w, h, cellDeg) {
    this.w = w;
    this.h = h;
    this.cellDeg = cellDeg;
    this.size = w * h;
    /** Area of one cell in km², per row. */
    this.rowAreaKm2 = new Float64Array(h);
    /** East–west extent of one cell in km, per row. */
    this.rowCellWidthKm = new Float64Array(h);
    for (let r = 0; r < h; r++) {
      const latN = (90 - r * cellDeg) * DEG, latS = (90 - (r + 1) * cellDeg) * DEG;
      this.rowAreaKm2[r] = EARTH_RADIUS_KM * EARTH_RADIUS_KM * (cellDeg * DEG) * (Math.sin(latN) - Math.sin(latS));
      this.rowCellWidthKm[r] = KM_PER_DEG * cellDeg * Math.cos(this.latOfRow(r) * DEG);
    }
  }

  rowOf(lat) {
    return clamp(Math.floor((90 - lat) / this.cellDeg), 0, this.h - 1);
  }

  colOf(lon) {
    return clamp(Math.floor((wrapLon(lon) + 180) / this.cellDeg), 0, this.w - 1);
  }

  /** Cell index containing the point. */
  index(lat, lon) {
    return this.rowOf(lat) * this.w + this.colOf(lon);
  }

  latOfRow(row) {
    return 90 - (row + 0.5) * this.cellDeg;
  }

  lonOfCol(col) {
    return -180 + (col + 0.5) * this.cellDeg;
  }

  latOf(i) {
    return this.latOfRow((i / this.w) | 0);
  }

  lonOf(i) {
    return this.lonOfCol(i % this.w);
  }

  cellAreaKm2(i) {
    return this.rowAreaKm2[(i / this.w) | 0];
  }

  /**
   * Calls fn(neighbourIndex) for the 4 (or 8) neighbours of cell i. Longitude wraps,
   * the poles do not.
   */
  forNeighbors(i, fn, diagonal = false) {
    const w = this.w, h = this.h;
    const r = (i / w) | 0, c = i % w;
    const cw = c === 0 ? w - 1 : c - 1, ce = c === w - 1 ? 0 : c + 1;
    fn(r * w + cw);
    fn(r * w + ce);
    if (r > 0) {
      fn((r - 1) * w + c);
      if (diagonal) { fn((r - 1) * w + cw); fn((r - 1) * w + ce); }
    }
    if (r < h - 1) {
      fn((r + 1) * w + c);
      if (diagonal) { fn((r + 1) * w + cw); fn((r + 1) * w + ce); }
    }
  }

  /**
   * Calls fn(cellIndex, distKm) for every cell whose centre lies within radiusKm of the
   * point, in a fixed (row-major) order.
   */
  forCellsWithin(lat, lon, radiusKm, fn) {
    const dLat = radiusKm / KM_PER_DEG;
    const r0 = this.rowOf(Math.min(90, lat + dLat)), r1 = this.rowOf(Math.max(-90, lat - dLat));
    const w = this.w;
    for (let r = r0; r <= r1; r++) {
      const clat = this.latOfRow(r);
      const cosLat = Math.cos(clat * DEG);
      // Longitude half-span that can contain points within the radius on this row.
      let span;
      if (cosLat < 1e-6 || Math.abs(clat) + dLat >= 89.5) span = w; // near a pole: scan the whole row
      else span = Math.min(w, Math.ceil(dLat / cosLat / this.cellDeg) + 1);
      const c0 = this.colOf(lon);
      if (span >= w / 2) {
        for (let c = 0; c < w; c++) {
          const d = haversineKm(lat, lon, clat, this.lonOfCol(c));
          if (d <= radiusKm) fn(r * w + c, d);
        }
      } else {
        for (let k = -span; k <= span; k++) {
          let c = c0 + k;
          if (c < 0) c += w; else if (c >= w) c -= w;
          const d = haversineKm(lat, lon, clat, this.lonOfCol(c));
          if (d <= radiusKm) fn(r * w + c, d);
        }
      }
    }
  }
}
