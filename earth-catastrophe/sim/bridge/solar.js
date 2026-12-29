// Low-precision solar position (Astronomical Almanac "low precision" formulas, good to
// about 0.01° in declination and well under 0.1° in longitude between 1950 and 2050).
// Pure arithmetic on a UTC epoch-millisecond value — no Date object, no wall clock — so it
// can be used inside the simulation layer and gives the same result in every renderer.

import { dsin, dcos, dasin, datan2, DEG2RAD as DEG } from '../core/dmath.js';

const MS_PER_DAY = 86400000;
/** Julian date of the Unix epoch (1970-01-01T00:00Z) and of J2000.0 (2000-01-01T12:00 TT). */
const JD_UNIX_EPOCH = 2440587.5;
const JD_J2000 = 2451545.0;

function norm360(x) {
  x %= 360;
  return x < 0 ? x + 360 : x;
}

/** Wraps an angle into [-180, 180). */
function norm180(x) {
  return norm360(x + 180) - 180;
}

/**
 * Apparent position of the Sun for a UTC instant.
 * @param {number} epochMs milliseconds since 1970-01-01T00:00:00Z
 * @returns {{ declinationDeg: number, rightAscensionDeg: number, gmstDeg: number,
 *             subSolarLat: number, subSolarLon: number, equationOfTimeMin: number, distanceAu: number }}
 *   subSolarLat/Lon: the point on Earth where the Sun is in the zenith (lon in [-180, 180)).
 */
export function solarCoordinates(epochMs) {
  const n = epochMs / MS_PER_DAY + JD_UNIX_EPOCH - JD_J2000; // days since J2000.0
  const L = norm360(280.46 + 0.9856474 * n);                 // mean longitude, deg
  const g = norm360(357.528 + 0.9856003 * n) * DEG;          // mean anomaly, rad
  const lambda = (L + 1.915 * dsin(g) + 0.02 * dsin(2 * g)) * DEG; // ecliptic longitude
  const eps = (23.439 - 0.0000004 * n) * DEG;                // obliquity of the ecliptic
  const sinLambda = dsin(lambda);
  const decl = dasin(dsin(eps) * sinLambda);
  const ra = norm360(datan2(dcos(eps) * sinLambda, dcos(lambda)) / DEG);
  const gmst = norm360(280.46061837 + 360.98564736629 * n);  // Greenwich mean sidereal time, deg
  return {
    declinationDeg: decl / DEG,
    rightAscensionDeg: ra,
    gmstDeg: gmst,
    subSolarLat: decl / DEG,
    subSolarLon: norm180(ra - gmst),
    equationOfTimeMin: norm180(L - ra) * 4,
    distanceAu: 1.00014 - 0.01671 * dcos(g) - 0.00014 * dcos(2 * g),
  };
}

/** Sub-solar point { lat, lon } in degrees for a UTC instant. */
export function subSolarPoint(epochMs) {
  const s = solarCoordinates(epochMs);
  return { lat: s.subSolarLat, lon: s.subSolarLon };
}

/**
 * Sun as seen from a place on the ground.
 * @returns {{ elevationDeg: number, azimuthDeg: number, hourAngleDeg: number, localSolarHour: number }}
 *   elevationDeg: angle above the horizon (negative at night, no refraction correction);
 *   azimuthDeg: compass bearing of the Sun, clockwise from north, in [0, 360);
 *   hourAngleDeg: negative before local solar noon, positive after;
 *   localSolarHour: apparent solar time 0..24 (12 = Sun on the meridian).
 */
export function sunAngles(epochMs, lat, lon) {
  const s = solarCoordinates(epochMs);
  const hDeg = norm180(lon - s.subSolarLon);
  const H = hDeg * DEG, phi = lat * DEG, d = s.declinationDeg * DEG;
  const sinEl = dsin(phi) * dsin(d) + dcos(phi) * dcos(d) * dcos(H);
  const el = dasin(Math.max(-1, Math.min(1, sinEl)));
  const az = datan2(-dcos(d) * dsin(H), dsin(d) * dcos(phi) - dcos(d) * dsin(phi) * dcos(H));
  return {
    elevationDeg: el / DEG,
    azimuthDeg: norm360(az / DEG),
    hourAngleDeg: hDeg,
    localSolarHour: norm360(hDeg + 180) / 15,
  };
}
