// Low-precision solar and lunar ephemeris (good to a fraction of a degree — plenty for
// lighting). Directions are returned in the local scene frame: +X east, +Y up, +Z south.

import { DEG } from './mathx.js';

const J2000_MS = 946728000000; // 2000-01-01T12:00:00Z

function wrap360(a) {
  a %= 360;
  return a < 0 ? a + 360 : a;
}

/** Equatorial (ra, dec in degrees) → local scene direction at the given place and time. */
function toLocal(raDeg, decDeg, d, latDeg, lonDeg, out) {
  const gmst = wrap360(280.46061837 + 360.98564736629 * d);
  const H = (gmst + lonDeg - raDeg) * DEG; // hour angle, positive west of the meridian
  const dec = decDeg * DEG, lat = latDeg * DEG;
  const east = -Math.cos(dec) * Math.sin(H);
  const north = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.cos(H) * Math.sin(lat);
  const up = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(H) * Math.cos(lat);
  out.x = east;
  out.y = up;
  out.z = -north;
  return out;
}

/**
 * Sun and moon for a place and a moment.
 * @param {number} epochMs simulated time, UTC
 * @param {number} latDeg
 * @param {number} lonDeg
 * @param {object} out reused result: { sun:{x,y,z}, moon:{x,y,z}, sunElevDeg, moonElevDeg, moonPhase, siderealDeg }
 *   moonPhase is the illuminated fraction 0..1.
 */
export function skyBodies(epochMs, latDeg, lonDeg, out) {
  const d = (epochMs - J2000_MS) / 86400000;
  const T = d / 36525;
  const eps = (23.439 - 0.0000004 * d) * DEG;

  // Sun
  const g = (357.529 + 0.98560028 * d) * DEG;
  const q = 280.459 + 0.98564736 * d;
  const Ls = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
  const sunRa = Math.atan2(Math.cos(eps) * Math.sin(Ls), Math.cos(Ls)) / DEG;
  const sunDec = Math.asin(Math.sin(eps) * Math.sin(Ls)) / DEG;
  toLocal(sunRa, sunDec, d, latDeg, lonDeg, out.sun);

  // Moon (Astronomical Almanac low-precision series)
  const lm = (218.32 + 481267.881 * T
    + 6.29 * Math.sin((135.0 + 477198.87 * T) * DEG)
    - 1.27 * Math.sin((259.3 - 413335.36 * T) * DEG)
    + 0.66 * Math.sin((235.7 + 890534.22 * T) * DEG)
    + 0.21 * Math.sin((269.9 + 954397.74 * T) * DEG)
    - 0.19 * Math.sin((357.5 + 35999.05 * T) * DEG)
    - 0.11 * Math.sin((186.5 + 966404.03 * T) * DEG)) * DEG;
  const bm = (5.13 * Math.sin((93.3 + 483202.02 * T) * DEG)
    + 0.28 * Math.sin((228.2 + 960400.89 * T) * DEG)
    - 0.28 * Math.sin((318.3 + 6003.15 * T) * DEG)
    - 0.17 * Math.sin((217.6 - 407332.21 * T) * DEG)) * DEG;
  const cl = Math.cos(bm) * Math.cos(lm);
  const cm = Math.cos(eps) * Math.cos(bm) * Math.sin(lm) - Math.sin(eps) * Math.sin(bm);
  const cn = Math.sin(eps) * Math.cos(bm) * Math.sin(lm) + Math.cos(eps) * Math.sin(bm);
  const moonRa = Math.atan2(cm, cl) / DEG;
  const moonDec = Math.asin(cn) / DEG;
  toLocal(moonRa, moonDec, d, latDeg, lonDeg, out.moon);

  out.sunElevDeg = Math.asin(Math.max(-1, Math.min(1, out.sun.y))) / DEG;
  out.moonElevDeg = Math.asin(Math.max(-1, Math.min(1, out.moon.y))) / DEG;
  const cosElong = out.sun.x * out.moon.x + out.sun.y * out.moon.y + out.sun.z * out.moon.z;
  out.moonPhase = (1 - cosElong) / 2;
  out.siderealDeg = wrap360(280.46061837 + 360.98564736629 * d + lonDeg);
  return out;
}

export function makeSkyBodies() {
  return {
    sun: { x: 0, y: 1, z: 0 }, moon: { x: 0, y: -1, z: 0 },
    sunElevDeg: 90, moonElevDeg: -90, moonPhase: 0.5, siderealDeg: 0,
  };
}

/** Mean local solar time in hours 0..24 for a longitude. */
export function localSolarHours(epochMs, lonDeg) {
  const h = ((epochMs / 3600000) + lonDeg / 15) % 24;
  return h < 0 ? h + 24 : h;
}
