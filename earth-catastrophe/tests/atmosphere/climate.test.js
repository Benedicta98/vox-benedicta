import test from 'node:test';
import assert from 'node:assert/strict';
import { climatology, normalTemp } from '../../sim/modules/atmosphere/climatology.js';
import { hydrology } from '../../sim/modules/atmosphere/hydrology.js';
import { atmosphereBase } from '../../sim/modules/atmosphere/index.js';
import { realWorld } from '../helpers.js';
import { at, badNumbers, make, ofType, skip } from './helpers.js';

const areaMean = (world, f, keep = () => true) => {
  let s = 0, a = 0;
  for (let i = 0; i < world.grid.size; i++) if (keep(i)) { const w = world.grid.cellAreaKm2(i); s += f[i] * w; a += w; }
  return s / a;
};

test('normals: known places have roughly their real climate', { skip }, () => {
  const world = realWorld(), C = climatology(world), g = world.grid;
  // lat, lon, January °C, July °C, tolerance
  for (const [name, la, lo, jan, jul, tol] of [
    ['Budapest', 47.5, 19, 0, 22, 4], ['Moscow', 55.7, 37.6, -7, 19, 5], ['Yakutsk', 62, 129.7, -38, 19, 6], ['Delhi', 28.6, 77.2, 14, 31, 5],
    ['Dhaka', 23.7, 90.4, 19, 29, 4], ['Cairo', 30, 31.2, 14, 28, 5], ['Chicago', 41.9, -87.9, -4, 24, 4], ['Tokyo', 35.7, 139.5, 5, 26, 4],
    ['Manila', 14.6, 121, 26, 28, 4], ['Alice Springs', -23.7, 133.9, 29, 12, 6], ['Buenos Aires', -34.8, -58.6, 25, 11, 4],
  ]) {
    const i = g.index(la, lo);
    assert.ok(Math.abs(normalTemp(C, i, 0.05) - jan) <= tol, `${name} January ${normalTemp(C, i, 0.05).toFixed(1)} vs ${jan}`);
    assert.ok(Math.abs(normalTemp(C, i, 0.55) - jul) <= tol, `${name} July ${normalTemp(C, i, 0.55).toFixed(1)} vs ${jul}`);
  }
  const mm = (la, lo) => C.pMean[g.index(la, lo)] * 365;
  assert.ok(mm(23, 10) < 100, 'Sahara is dry');
  assert.ok(mm(-23, -69) < 150, 'Atacama is dry');
  assert.ok(mm(-3, -60) > 1200 && mm(23.7, 90.4) > 1500 && mm(-6.4, 106.8) > 1200, 'wet tropics are wet');
  const mumbai = g.index(19, 73.5), n = g.size;
  assert.ok(C.pMon[6 * n + mumbai] > 10 * C.pMon[0 * n + mumbai], 'the Indian monsoon is a summer monsoon');
});

test('drainage: the great rivers reach the sea with the right order of discharge', { skip }, () => {
  const world = realWorld(), H = hydrology(world), g = world.grid;
  const mouth = (la, lo, r) => { let q = 0; g.forCellsWithin(la, lo, r, (i) => { const k = H.idx[i]; if (k >= 0 && H.down[k] < 0) q = Math.max(q, H.qMean[k]); }); return q; };
  assert.ok(mouth(0, -50.5, 300) > 40000, 'Amazon');
  assert.ok(mouth(-6, 13, 300) > 12000, 'Congo');
  assert.ok(mouth(22.5, 90.5, 250) > 15000, 'Ganges–Brahmaputra');
  assert.ok(mouth(45, 29.5, 250) > 1500, 'Danube');
  assert.equal(H.count, H.cells.length, 'every land cell drains somewhere');
});

test('a year of weather: plausible global means, seasons and variability', { skip }, () => {
  const sim = make({ modules: atmosphereBase, seed: 11 }), world = sim.world, n = world.grid.size;
  const T = new Float64Array(n), P = new Float64Array(n), V = new Float64Array(n);
  let budapestJan = 0, budapestJul = 0;
  for (let d = 0; d < 365; d++) {
    sim.stepDays(1);
    for (let i = 0; i < n; i++) { T[i] += sim.fields.temp[i] / 365; P[i] += sim.fields.precip[i] / 365; V[i] += sim.fields.tempAnom[i] ** 2 / 365; }
    if (d < 31) budapestJan += at(sim, 'temp', 47.5, 19) / 31;
    if (d >= 181 && d < 212) budapestJul += at(sim, 'temp', 47.5, 19) / 31;
  }
  assert.deepEqual(badNumbers(sim), []);
  const tm = areaMean(world, T), pm = areaMean(world, P);
  assert.ok(tm > 13 && tm < 16, `global mean temperature ${tm.toFixed(2)}`);
  assert.ok(pm > 2.3 && pm < 3.2, `global mean precipitation ${pm.toFixed(2)} mm/day`);
  const band = (a, b) => (i) => Math.abs(world.grid.latOf(i)) >= a && Math.abs(world.grid.latOf(i)) < b;
  assert.ok(areaMean(world, T, band(0, 10)) > 24, 'warm equator');
  assert.ok(areaMean(world, T, band(75, 90)) < -10, 'cold poles');
  assert.ok(budapestJul - budapestJan > 14, 'seasons');
  const land = climatology(world).land;
  const sd = Math.sqrt(areaMean(world, V, (i) => land[i] && band(40, 60)(i)));
  assert.ok(sd > 2 && sd < 6, `day-to-day variability of mid-latitude land ${sd.toFixed(2)} °C`);
  assert.ok(sim.globals.seaLevelM > 0 && sim.globals.seaLevelM < 0.02);
  assert.equal(sim.globals.globalTempAnom, 0);
});

test('volcanic or impact aerosol cools the planet, dims the sun and washes out', { skip }, () => {
  const sim = make({ natural: false }), ref = make({ natural: false });
  sim.globals.aerosolCooling = 4;
  sim.stepDays(120); ref.stepDays(120);
  assert.ok(sim.globals.globalTempAnom < -0.5, `anomaly ${sim.globals.globalTempAnom}`);
  assert.ok(sim.globals.sunlight < 0.95 && sim.globals.sunlight > 0.5);
  assert.ok(sim.globals.aerosolCooling < 4 && sim.globals.aerosolCooling > 2);
  const stress = (s) => s.fields.cropStress.reduce((a, b) => a + b, 0);
  assert.ok(stress(sim) > 1.3 * stress(ref), 'crops feel the cold and the dark');
});

test('warming trend and climate_shift raise the temperature, land and Arctic most', { skip }, () => {
  const sim = make({ modules: atmosphereBase, natural: false, config: { warmingPerDecade: 10 } });
  sim.stepDays(365);
  assert.ok(Math.abs(sim.globals.globalTempAnom - 1) < 0.05);
  const s2 = make({ modules: atmosphereBase, natural: false });
  const ev = s2.spawn('climate_shift', { deltaC: -3, years: 1 }, {});
  assert.ok(ev);
  s2.stepDays(370);
  assert.ok(Math.abs(s2.globals.globalTempAnom + 3) < 0.1, `${s2.globals.globalTempAnom}`);
  assert.equal(ofType(s2, 'climate_shift')[0].phase, 'ended');
});
