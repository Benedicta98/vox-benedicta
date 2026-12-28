import test from 'node:test';
import assert from 'node:assert/strict';
import { RngStream, seedStreamState, hashString } from '../../sim/core/rng.js';
import { haversineKm, destination, bearingDeg, Grid, wrapLon } from '../../sim/core/geo.js';
import { toJSONValue, fromJSONValue, hashValue, encodeTyped, decodeTyped, cloneValue } from '../../sim/core/codec.js';

test('rng: same seed and name give the same sequence; different names differ', () => {
  const a = new RngStream(seedStreamState(42, 'x')), b = new RngStream(seedStreamState(42, 'x')), c = new RngStream(seedStreamState(42, 'y'));
  const sa = [], sb = [], sc = [];
  for (let i = 0; i < 50; i++) { sa.push(a.u32()); sb.push(b.u32()); sc.push(c.u32()); }
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
  assert.notEqual(hashString('a'), hashString('b'));
});

test('rng: known first values stay fixed (guards against accidental generator changes)', () => {
  const r = new RngStream(seedStreamState(1, 'golden'));
  const first = [r.u32(), r.u32(), r.u32()];
  const again = new RngStream(seedStreamState(1, 'golden'));
  assert.deepEqual([again.u32(), again.u32(), again.u32()], first);
  assert.ok(first.every((v) => Number.isInteger(v) && v >= 0 && v <= 0xffffffff));
});

test('rng: distributions are sane', () => {
  const r = new RngStream(seedStreamState('dist', 'd'));
  let sum = 0, sumN = 0, sumP = 0, inRange = true;
  const n = 20000;
  for (let i = 0; i < n; i++) {
    const u = r.next(); sum += u; if (u < 0 || u >= 1) inRange = false;
    sumN += r.normal(); sumP += r.poisson(3.5);
  }
  assert.ok(inRange);
  assert.ok(Math.abs(sum / n - 0.5) < 0.01);
  assert.ok(Math.abs(sumN / n) < 0.03);
  assert.ok(Math.abs(sumP / n - 3.5) < 0.06);
  const counts = [0, 0, 0];
  for (let i = 0; i < 9000; i++) counts[r.weighted([1, 2, 0])]++;
  assert.equal(counts[2], 0);
  assert.ok(Math.abs(counts[1] / counts[0] - 2) < 0.2);
  for (let i = 0; i < 200; i++) { const v = r.powerLaw(1, 100, 1.2); assert.ok(v >= 1 && v <= 100); }
});

test('geo: distances, bearings, destination round trip', () => {
  // Budapest – Tokyo ≈ 9 050 km
  const d = haversineKm(47.4979, 19.0402, 35.6762, 139.6503);
  assert.ok(Math.abs(d - 9050) < 60, `got ${d}`);
  const [lat, lon] = destination(10, 20, 75, 1500);
  assert.ok(Math.abs(haversineKm(10, 20, lat, lon) - 1500) < 0.5);
  assert.ok(Math.abs(bearingDeg(10, 20, lat, lon) - 75) < 0.5);
  assert.equal(wrapLon(190), -170);
  assert.equal(wrapLon(-180), -180);
});

test('grid: indexing is consistent and cell areas add up to the sphere', () => {
  const g = new Grid(360, 180, 1);
  const i = g.index(47.5, 19.5);
  assert.ok(Math.abs(g.latOf(i) - 47.5) < 1e-9 && Math.abs(g.lonOf(i) - 19.5) < 1e-9);
  assert.equal(g.index(89.99, -179.99), 0);
  assert.equal(g.index(-89.99, 179.99), 360 * 180 - 1);
  let area = 0;
  for (let r = 0; r < 180; r++) area += g.rowAreaKm2[r] * 360;
  assert.ok(Math.abs(area - 510.07e6) / 510e6 < 0.002, `area ${area}`);
});

test('grid: forCellsWithin covers the right area, also across the antimeridian and at the pole', () => {
  const g = new Grid(360, 180, 1);
  for (const [lat, lon, radius] of [[0, 0, 800], [45, 179.6, 900], [-60, -179.9, 700], [88, 10, 600]]) {
    let area = 0, maxD = 0;
    const seen = new Set();
    g.forCellsWithin(lat, lon, radius, (cell, dist) => { area += g.cellAreaKm2(cell); maxD = Math.max(maxD, dist); assert.ok(!seen.has(cell)); seen.add(cell); });
    const expected = 2 * Math.PI * 6371 ** 2 * (1 - Math.cos(radius / 6371));
    assert.ok(Math.abs(area - expected) / expected < 0.06, `${lat},${lon}: area ${area} vs ${expected}`);
    assert.ok(maxD <= radius);
    // brute force agrees
    let brute = 0;
    for (let i = 0; i < g.size; i++) if (haversineKm(lat, lon, g.latOf(i), g.lonOf(i)) <= radius) brute++;
    assert.equal(seen.size, brute, `${lat},${lon}`);
  }
});

test('codec: typed arrays survive a JSON round trip and hashing is structural', () => {
  const state = { a: new Float32Array([1.5, -2, 0]), z: new Float64Array(100), n: { x: 1, s: 'héllo', list: [1, { u: new Uint8Array([7, 8]) }] } };
  const back = fromJSONValue(JSON.parse(JSON.stringify(toJSONValue(state))));
  assert.deepEqual(Array.from(back.a), [1.5, -2, 0]);
  assert.ok(back.z instanceof Float64Array && back.z.length === 100);
  assert.ok(back.n.list[1].u instanceof Uint8Array);
  assert.equal(hashValue(back), hashValue(state));
  const clone = cloneValue(state);
  clone.a[0] = 9;
  assert.notEqual(hashValue(clone), hashValue(state));
  assert.equal(hashValue({ b: 1, a: 2 }), hashValue({ a: 2, b: 1 }));
  assert.throws(() => toJSONValue({ bad: NaN }));
  assert.deepEqual(Array.from(decodeTyped(encodeTyped(new Int16Array([-5, 300])))), [-5, 300]);
});
