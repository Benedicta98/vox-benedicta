import test from 'node:test';
import assert from 'node:assert/strict';
import { solarCoordinates, subSolarPoint, sunAngles } from '../../sim/bridge/solar.js';

const at = (iso) => Date.parse(iso);

test('solar: sub-solar latitude follows the seasons', () => {
  const june = subSolarPoint(at('2030-06-21T07:31:00Z'));
  assert.ok(Math.abs(june.lat - 23.44) < 0.05, `June solstice declination ${june.lat}`);
  const december = subSolarPoint(at('2030-12-21T20:09:00Z'));
  assert.ok(Math.abs(december.lat + 23.44) < 0.05, `December solstice declination ${december.lat}`);
  const march = subSolarPoint(at('2030-03-20T13:52:00Z'));
  assert.ok(Math.abs(march.lat) < 0.05, `March equinox declination ${march.lat}`);
  const september = subSolarPoint(at('2030-09-22T23:27:00Z'));
  assert.ok(Math.abs(september.lat) < 0.05, `September equinox declination ${september.lat}`);
  // Never outside the tropics.
  for (let d = 0; d < 366; d += 3) {
    const p = subSolarPoint(at('2030-01-01T00:00:00Z') + d * 86400000);
    assert.ok(Math.abs(p.lat) <= 23.45);
  }
});

test('solar: sub-solar longitude is ≈ 0° at 12:00 UTC and moves 15° west per hour', () => {
  // Mid-April the equation of time is ≈ 0, so the Sun crosses Greenwich at 12:00 UTC.
  const noon = subSolarPoint(at('2030-04-15T12:00:00Z'));
  assert.ok(Math.abs(noon.lon) < 0.3, `lon at noon ${noon.lon}`);
  const six = subSolarPoint(at('2030-04-15T18:00:00Z'));
  assert.ok(Math.abs(six.lon + 90) < 0.3, `lon at 18:00 ${six.lon}`);
  const midnight = subSolarPoint(at('2030-04-15T00:00:00Z'));
  assert.ok(Math.abs(Math.abs(midnight.lon) - 180) < 0.3, `lon at 00:00 ${midnight.lon}`);
  // All year round the noon longitude stays within the equation of time (±16.5 min ≈ ±4.2°).
  for (let d = 0; d < 366; d += 5) {
    const p = subSolarPoint(at('2030-01-01T12:00:00Z') + d * 86400000);
    assert.ok(Math.abs(p.lon) < 4.3, `day ${d}: ${p.lon}`);
    assert.ok(p.lon >= -180 && p.lon < 180);
  }
  // Early November the Sun runs ≈ 16.4 min fast (it is already west of Greenwich at noon),
  // mid-February ≈ 14.2 min slow.
  const nov = solarCoordinates(at('2030-11-03T12:00:00Z'));
  assert.ok(Math.abs(nov.equationOfTimeMin - 16.4) < 0.3, `EoT November ${nov.equationOfTimeMin}`);
  assert.ok(Math.abs(nov.subSolarLon + 4.1) < 0.15);
  const feb = solarCoordinates(at('2030-02-11T12:00:00Z'));
  assert.ok(Math.abs(feb.equationOfTimeMin + 14.2) < 0.3, `EoT February ${feb.equationOfTimeMin}`);
});

test('solar: elevation and azimuth as seen from the ground', () => {
  // Budapest (47.5 N, 19.05 E) at local solar noon on the June solstice.
  const noon = sunAngles(at('2030-06-21T10:45:30Z'), 47.5, 19.05);
  assert.ok(Math.abs(noon.elevationDeg - (90 - 47.5 + 23.44)) < 0.1, `noon elevation ${noon.elevationDeg}`);
  assert.ok(Math.abs(noon.azimuthDeg - 180) < 1.5, `noon azimuth ${noon.azimuthDeg}`);
  assert.ok(Math.abs(noon.localSolarHour - 12) < 0.05);
  const morning = sunAngles(at('2030-06-21T05:00:00Z'), 47.5, 19.05);
  assert.ok(morning.elevationDeg > 0 && morning.elevationDeg < noon.elevationDeg);
  assert.ok(morning.azimuthDeg > 45 && morning.azimuthDeg < 135, `morning Sun in the east: ${morning.azimuthDeg}`);
  const evening = sunAngles(at('2030-06-21T17:00:00Z'), 47.5, 19.05);
  assert.ok(evening.azimuthDeg > 225 && evening.azimuthDeg < 315, `evening Sun in the west: ${evening.azimuthDeg}`);
  const night = sunAngles(at('2030-06-21T23:00:00Z'), 47.5, 19.05);
  assert.ok(night.elevationDeg < 0);
  // Southern hemisphere: the noon Sun stands in the north.
  const sydney = sunAngles(at('2030-06-21T02:00:00Z'), -33.87, 151.2);
  assert.ok(sydney.elevationDeg > 25 && sydney.elevationDeg < 35);
  assert.ok(sydney.azimuthDeg < 20 || sydney.azimuthDeg > 340, `Sydney noon azimuth ${sydney.azimuthDeg}`);
  // Zenith at the sub-solar point.
  const p = subSolarPoint(at('2030-08-01T09:00:00Z'));
  assert.ok(sunAngles(at('2030-08-01T09:00:00Z'), p.lat, p.lon).elevationDeg > 89.99);
  // Polar night / midnight sun.
  assert.ok(sunAngles(at('2030-12-21T12:00:00Z'), 80, 0).elevationDeg < 0);
  assert.ok(sunAngles(at('2030-06-21T00:00:00Z'), 80, 0).elevationDeg > 0);
});
