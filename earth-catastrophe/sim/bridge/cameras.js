// The six camera modes as ready-to-use rigs for one place. All positions are local:
// [km east, km north, metres above mean sea level] of the scene origin, so the renderer
// needs no camera maths of its own. Pure.

import { CHANNEL } from '../foundation/contract.js';
import { clamp } from '../core/geo.js';
import { dsin, dcos, dhypot, datan2, DEG2RAD, RAD2DEG } from '../core/dmath.js';
import { roundTo } from './util.js';
import { DISCLAIMER } from './source.js';

export const CAMERA_MODES = ['satellite', 'aerial', 'street', 'radar', 'news', 'free'];

const LABELS = {
  satellite: { hu: 'Műhold', en: 'Satellite' },
  aerial: { hu: 'Légi felvétel', en: 'Aerial' },
  street: { hu: 'Utcaszint', en: 'Street level' },
  radar: { hu: 'Időjárási radar', en: 'Weather radar' },
  news: { hu: 'Híradó', en: 'News broadcast' },
  free: { hu: 'Szabad kamera', en: 'Free camera' },
};

/** Point at a compass bearing and distance from a point. */
export function offset(eastKm, northKm, bearing, distKm) {
  const b = bearing * DEG2RAD;
  return [eastKm + dsin(b) * distKm, northKm + dcos(b) * distKm];
}

/** Compass bearing of a local direction. */
export function bearingOf(east, north) {
  return (datan2(east, north) * RAD2DEG + 360) % 360;
}

/**
 * @param {object} o
 * @param {number} o.radiusKm                       half-size of the scene
 * @param {{ eastKm, northKm, radiusKm }} o.hazard  where the hazard is (or the origin)
 * @param {{ id, eastKm, northKm }|null} o.city     subject of the street and news cameras
 * @param {{ elevationDeg, azimuthDeg }} o.sun
 * @param {(eastKm, northKm) => number} o.groundM   ground height
 * @returns {object[]} one rig per mode, in CAMERA_MODES order
 */
export function cameraRigs({ radiusKm, hazard, city, sun, groundM }) {
  const wide = Math.max(radiusKm, hazard.radiusKm || 0);
  let hx = hazard.eastKm, hy = hazard.northKm;
  const cx = city ? city.eastKm : 0, cy = city ? city.northKm : 0;
  const v = (x, y, z) => [roundTo(x, 3), roundTo(y, 3), roundTo(z, 1)];
  const rig = (mode, pos, lookAt, focalLengthMm, extra) => ({ mode, label: LABELS[mode], pos, lookAt, focalLengthMm, ...extra });
  const lit = sun.elevationDeg > 0 ? sun.azimuthDeg : 180; // subject front-lit; from the south at night

  const satKm = clamp(2.2 * wide, 40, 6000), radKm = clamp(1.6 * wide, 30, 4000);
  // A hair south of the nadir keeps north at the top of the frame.
  const satellite = rig('satellite', v(hx, hy - 0.03 * satKm, satKm * 1000), v(hx, hy, 0), 35, { move: 'push_in' });
  const radar = rig('radar', v(hx, hy - 0.001 * radKm, radKm * 1000), v(hx, hy, 0), 50, {
    move: 'static', projection: 'orthographic', orthoWidthKm: roundTo(2.4 * wide, 1), overlay: ['precip', 'windSpeed'], disclaimer: DISCLAIMER,
  });

  const look = dhypot(hx - cx, hy - cy) > 0.5 ? bearingOf(hx - cx, hy - cy) : (lit + 180) % 360;
  if (dhypot(hx, hy) > radiusKm) { hx = cx; hy = cy; } // the hazard centre is outside the set: circle the city
  const orbitKm = clamp(0.25 * radiusKm, 1.5, 60);
  const gH = groundM(hx, hy);
  const [ax, ay] = offset(hx, hy, lit, orbitKm);
  const upM = gH + clamp(0.3 * orbitKm, 0.25, 12) * 1000;
  const aerial = rig('aerial', v(ax, ay, upM), v(hx, hy, gH), 24, { move: 'orbit', orbitRadiusKm: roundTo(orbitKm, 3) });

  const gC = groundM(cx, cy);
  const [lx, ly] = offset(cx, cy, look, 0.4);
  const street = rig('street', v(cx, cy, gC + 1.7), v(lx, ly, gC + 12), 24, {
    move: 'walk', cityId: city ? city.id : -1, snapToGround: true, heightAboveGroundM: 1.7, lookBearingDeg: roundTo(look, 1),
  });

  const newsKm = clamp(0.12 * radiusKm, 1.2, 8);
  const [nx, ny] = offset(cx, cy, lit, newsKm);
  const news = rig('news', v(nx, ny, gC + 300 + 60 * newsKm), v(cx, cy, gC + 20), 85, {
    move: 'slow_orbit', orbitRadiusKm: roundTo(newsKm, 3), cityId: city ? city.id : -1, channel: CHANNEL, disclaimer: DISCLAIMER,
  });
  const free = rig('free', v(ax, ay, upM), v(hx, hy, gH), 35, { move: 'free', minHeightAboveGroundM: 1.7, maxAltitudeKm: 6000 });
  return [satellite, aerial, street, radar, news, free];
}
