// Geometry helpers of the globe view. The Earth is the unit sphere: +Y is the north pole,
// longitude 0 points to +X and east runs towards -Z (right-handed, north-up on screen).

export const R_KM = 6371.0088;
export const DEG = Math.PI / 180;

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
export function wrapLon(lon) {
  lon = (lon + 180) % 360;
  return (lon < 0 ? lon + 360 : lon) - 180;
}

/** Writes the unit vector of (lat, lon), scaled by r, into out at offset o. */
export function toXyz(lat, lon, out = [0, 0, 0], o = 0, r = 1) {
  const c = Math.cos(lat * DEG);
  out[o] = c * Math.cos(lon * DEG) * r;
  out[o + 1] = Math.sin(lat * DEG) * r;
  out[o + 2] = -c * Math.sin(lon * DEG) * r;
  return out;
}

export function toLatLon(x, y, z) {
  return { lat: Math.atan2(y, Math.hypot(x, z)) / DEG, lon: Math.atan2(-z, x) / DEG };
}

export function distKm(lat1, lon1, lat2, lon2) {
  const p1 = lat1 * DEG, p2 = lat2 * DEG, dp = p2 - p1, dl = (lon2 - lon1) * DEG;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function bearing(lat1, lon1, lat2, lon2) {
  const p1 = lat1 * DEG, p2 = lat2 * DEG, dl = (lon2 - lon1) * DEG;
  return Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / DEG;
}

/** Point reached from (lat, lon) along a bearing (degrees) after km. */
export function destination(lat, lon, brg, km) {
  const d = km / R_KM, b = brg * DEG, p = lat * DEG;
  const s = Math.sin(p) * Math.cos(d) + Math.cos(p) * Math.sin(d) * Math.cos(b);
  const la = Math.asin(clamp(s, -1, 1));
  const lo = lon * DEG + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p), Math.cos(d) - Math.sin(p) * s);
  return { lat: la / DEG, lon: wrapLon(lo / DEG) };
}

const pos360 = (x) => ((x % 360) + 360) % 360;

/** Sub-solar point and Greenwich sidereal angle for a UTC instant (about 0.01° accurate). */
export function solar(epochMs) {
  const n = epochMs / 86400000 + 2440587.5 - 2451545;
  const L = 280.46 + 0.9856474 * n;
  const g = (357.528 + 0.9856003 * n) * DEG;
  const lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
  const eps = (23.439 - 4e-7 * n) * DEG;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)) / DEG;
  const gmst = pos360(280.46061837 + 360.98564736629 * n);
  return { lat: Math.asin(Math.sin(eps) * Math.sin(lam)) / DEG, lon: wrapLon(ra - gmst), gmst };
}

/** '#rrggbb' → [r, g, b] in 0..1. */
export function hex(c) {
  const v = parseInt(c.slice(1), 16);
  return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}
