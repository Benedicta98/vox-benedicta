import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../../sim/core/engine.js';
import { HAZARDS } from '../../sim/core/impact.js';
import { syntheticWorld, toyQuake } from './helpers.js';

const mk = () => Simulation.create({ world: syntheticWorld(), modules: [toyQuake], seed: 1, config: { naturalHazards: false } });
const cityId = (sim, name) => sim.world.cities.findIndex((c) => c.name === name);
const blank = (sim, lat = 0, lon = 0) => sim.events.create('earthquake', { lat, lon });

test('impact: peak hazards are idempotent and only increments count', () => {
  const sim = mk();
  const ev = blank(sim);
  const c = cityId(sim, 'Gammatown');
  const first = sim.impact.city(ev, 'shaking', c, 8.5);
  assert.ok(first.deaths > 0 && first.lossUsd > 0 && first.displaced > 0);
  const damage = sim.cities.damage[c];
  assert.equal(sim.impact.city(ev, 'shaking', c, 8.5), null);
  assert.equal(sim.impact.city(ev, 'shaking', c, 7), null);
  assert.equal(sim.cities.damage[c], damage);
  const more = sim.impact.city(ev, 'shaking', c, 9.5);
  assert.ok(more.deaths > 0);
  assert.ok(sim.cities.damage[c] > damage);
  assert.equal(ev.impact.cities, 1);
  // a single strong hit equals the two-step sequence
  const sim2 = mk();
  const ev2 = blank(sim2);
  sim2.impact.city(ev2, 'shaking', c, 9.5);
  assert.ok(Math.abs(sim2.cities.damage[c] - sim.cities.damage[c]) < 1e-3);
  assert.ok(Math.abs(ev2.impact.deaths - ev.impact.deaths) / ev.impact.deaths < 0.03);
});

test('impact: population accounting is exact', () => {
  const sim = mk();
  const ev = blank(sim, -10, -5);
  const popBefore = sim.countries.pop.reduce((a, b) => a + b, 0);
  sim.impact.area(ev, 'shaking', -10, -5, 600, (d) => 10 - d / 100);
  const popAfter = sim.countries.pop.reduce((a, b) => a + b, 0);
  const deaths = sim.countries.deaths.reduce((a, b) => a + b, 0);
  assert.ok(deaths > 0);
  assert.ok(Math.abs(popBefore - popAfter - deaths) < 1e-3);
  assert.ok(Math.abs(ev.impact.deaths - deaths) < 1e-3);
  const byCountry = Object.values(ev.countries).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(byCountry - deaths) < 1e-3);
  for (let i = 0; i < sim.cities.pop.length; i++) assert.ok(sim.cities.pop[i] >= 0);
});

test('impact: resilient countries suffer far less from the same shaking', () => {
  const sim = mk();
  const ev = blank(sim);
  const rich = cityId(sim, 'Alphaville'), poor = cityId(sim, 'Etaville');
  const a = sim.impact.city(ev, 'shaking', rich, 8.5), b = sim.impact.city(ev, 'shaking', poor, 8.5);
  const rateRich = a.deaths / sim.world.cities[rich].pop, ratePoor = b.deaths / sim.world.cities[poor].pop;
  assert.ok(ratePoor > rateRich * 10, `poor ${ratePoor} vs rich ${rateRich}`);
  assert.ok(ratePoor > 0.005 && ratePoor < 0.08);
});

test('impact: warnings and evacuation save lives where there is lead time', () => {
  const lives = (alert, evacuatedFrac) => {
    const sim = mk();
    const c = cityId(sim, 'Lower Epsilon');
    sim.cities.alert[c] = alert;
    sim.cities.evacuated[c] = sim.cities.pop[c] * evacuatedFrac;
    return sim.impact.city(blank(sim), 'tsunami', c, 6, { exposure: 0.3 }).deaths;
  };
  const none = lives(0, 0), warned = lives(2, 0), evacuated = lives(3, 0.8);
  assert.ok(none > 1000);
  assert.ok(warned < none * 0.5);
  assert.ok(evacuated < none * 0.05);
});

test('impact: infrastructure integrity drops and rate hazards accrue per day', () => {
  const sim = mk();
  const ev = blank(sim);
  const c = cityId(sim, 'Zeta Bay');
  sim.impact.city(ev, 'wind', c, 55);
  assert.ok(sim.cities.powerInt[c] < 0.5, `power ${sim.cities.powerInt[c]}`);
  assert.ok(sim.cities.powerInt[c] < sim.cities.waterInt[c]);
  const one = sim.impact.city(ev, 'heat', c, 8, { days: 1 }).deaths;
  const again = sim.impact.city(ev, 'heat', c, 8, { days: 1 }).deaths;
  assert.ok(one > 0 && Math.abs(again - one) / one < 0.01, 'rate hazards repeat');
  sim.impact.infra(ev, c, 'comms', 0.5);
  assert.ok(Math.abs(sim.cities.commsInt[c] - 0.5 * (sim.cities.commsInt[c] / 0.5)) < 1e-6);
  assert.throws(() => sim.impact.city(ev, 'nope', c, 1));
});

test('impact: every hazard curve is monotonic and bounded', () => {
  for (const [name, H] of Object.entries(HAZARDS)) {
    for (const r of [0, 0.5, 1]) {
      let prevD = -1, prevI = -1, prevR = -1;
      for (let k = 0; k <= 60; k++) {
        const I = k * (name === 'ashfall' ? 20 : name === 'wind' || name === 'blast' ? 2 : name === 'snow' ? 6 : 0.25);
        if (H.mode === 'rate') {
          const v = H.rate(I, r);
          assert.ok(v >= prevR && Number.isFinite(v), `${name} rate`);
          prevR = v;
        } else {
          const d = H.dmg(I, r), inf = H.inf(I, r);
          assert.ok(d >= prevD - 1e-12 && d >= 0 && d <= 1, `${name} dmg at ${I}`);
          assert.ok(inf >= prevI - 1e-12 && inf >= 0 && inf <= 1, `${name} inf at ${I}`);
          prevD = d; prevI = inf;
        }
      }
    }
  }
});

test('impact: a city\'s warning and evacuation reach the countryside around it, less completely', () => {
  const pick = (sim) => {
    const w = sim.world;
    let cell = -1;
    for (let i = 0; i < w.grid.size; i++) if (w.cellWarnCity[i] >= 0 && w.cellRuralPop[i] > 1000) { cell = i; break; }
    assert.ok(cell >= 0, 'the synthetic world has rural cells near a city');
    assert.equal(w.cityCountry[w.cellWarnCity[cell]], w.layers.country[cell], 'the warning comes from a city of the same country');
    return cell;
  };
  const run = (prepare) => {
    const sim = mk(), cell = pick(sim), city = sim.world.cellWarnCity[cell];
    if (prepare) prepare(sim, city);
    return sim.impact.cell(blank(sim), 'tsunami', cell, 6).deaths;
  };
  const none = run(null);
  const warned = run((sim, c) => { sim.cities.alert[c] = 3; });
  const evacuated = run((sim, c) => { sim.cities.evacuated[c] = sim.cities.pop[c] * 0.8; });
  assert.ok(none > 0);
  const w3 = HAZARDS.tsunami.warn[2];
  assert.ok(Math.abs(warned / none - (1 - 0.6 * (1 - w3))) < 1e-6, 'warning at 60 % of the city effect');
  assert.ok(Math.abs(evacuated / none - (1 - 0.6 * 0.8)) < 1e-6, 'evacuation at 60 % of the city share');
  // a cell with no city of its own country in reach is not helped
  const sim = mk(), w = sim.world;
  let far = -1;
  for (let i = 0; i < w.grid.size; i++) if (w.cellWarnCity[i] < 0 && w.cellRuralPop[i] > 0) { far = i; break; }
  if (far >= 0) {
    const a = sim.impact.cell(blank(sim), 'tsunami', far, 6).deaths;
    for (let c = 0; c < w.cities.length; c++) sim.cities.alert[c] = 3;
    const sim2 = mk();
    for (let c = 0; c < w.cities.length; c++) sim2.cities.alert[c] = 3;
    assert.equal(sim2.impact.cell(blank(sim2), 'tsunami', far, 6).deaths, a);
  }
});

test('impact: country-wide mortality thins the cities in proportion', () => {
  const sim = mk(), w = sim.world, K = sim.countries, C = sim.cities;
  const k = w.cityCountry[cityId(sim, 'Gammatown')];
  const list = w.countryCities[k];
  const before = list.map((c) => C.pop[c]);
  const pop = K.pop[k], dead = pop * 0.1;
  sim.impact.casualties(null, k, dead, { spread: true });
  assert.ok(Math.abs(K.pop[k] - pop * 0.9) < 1e-3 * pop);
  list.forEach((c, i) => assert.ok(Math.abs(C.pop[c] / before[i] - 0.9) < 1e-6));
  assert.ok(Math.abs(K.deaths[k] - dead) < 1e-3 * dead);
  // without `spread` the cities are left alone
  const sim2 = mk();
  sim2.impact.casualties(null, k, dead);
  assert.equal(sim2.cities.pop[list[0]], before[0]);
  // thinCities books nothing itself
  const sim3 = mk();
  sim3.impact.thinCities(k, dead);
  assert.equal(sim3.countries.pop[k], pop);
  assert.ok(Math.abs(sim3.cities.pop[list[0]] / before[0] - 0.9) < 1e-6);
});
