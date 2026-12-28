import test from 'node:test';
import assert from 'node:assert/strict';
import { make, id, skip, sum, badNumbers, CORE } from './helpers.js';

const all = (sim, type = 'epidemic') => [...sim.events.active, ...sim.events.archive].filter((e) => e.type === type);

test('seasonal illness: comes back every winter, on both hemispheres in turn, without catastrophe', { skip }, () => {
  // a rate close to zero keeps other natural outbreaks away
  const sim = make(12, { naturalHazards: true, hazardRate: 1e-6 }), K = sim.countries;
  const pop0 = sum(K.pop), monthly = { DEU: [], AUS: [] };
  for (let y = 0, before = 0; y < 3; y++) {
    for (let m = 0; m < 12; m++) {
      const a = K.epiCases[id('DEU')], b = K.epiCases[id('AUS')];
      sim.stepDays(365 / 12);
      monthly.DEU.push(K.epiCases[id('DEU')] - a); monthly.AUS.push(K.epiCases[id('AUS')] - b);
    }
    const dead = sum(K.deathsEpi) - before;
    before += dead;
    assert.ok(dead > 2e4 && dead < 1.5e6, `year ${y + 1}: ${Math.round(dead)} deaths`);
  }
  assert.ok(sum(K.pop) > 0.999 * pop0);
  const share = (s, months) => s.reduce((t, v, i) => t + (months.includes(i % 12) ? v : 0), 0) / s.reduce((t, v) => t + v, 0);
  assert.ok(share(monthly.DEU, [10, 11, 0, 1, 2, 3, 4]) > 0.8, `north ${share(monthly.DEU, [10, 11, 0, 1, 2, 3, 4])}`);
  assert.ok(share(monthly.AUS, [5, 6, 7, 8, 9]) > 0.6, `south ${share(monthly.AUS, [5, 6, 7, 8, 9])}`);
  assert.equal(K.npi.filter((x) => x > 0.02).length, 0, 'an ordinary season triggers no emergency measures');
  assert.equal(all(sim, 'health_system_overload').length, 0);
  const seasons = all(sim);
  assert.ok(seasons.length >= 4 && seasons.length <= 8, `${seasons.length} season events`);
  assert.ok(seasons.every((e) => e.severity < 0.4 && e.params.scope !== 'pandemic'));
  assert.deepEqual(badNumbers(sim), []);
});

test('naturalHazards off: nothing happens by itself', { skip }, () => {
  const sim = make(13);
  sim.stepDays(120);
  assert.equal(sum(sim.countries.epiCases), 0);
  assert.equal(all(sim).length, 0);
});

test('hazardRate raises the number of natural outbreaks', { skip }, () => {
  const count = (hazardRate) => { const s = make(14, { naturalHazards: true, hazardRate }); s.stepDays(365); return all(s).filter((e) => !e.data.zone && e.params.pathogenId !== 'mistral').length; };
  const few = count(0.1), many = count(12);
  assert.ok(many > few + 3, `${few} → ${many}`);
});

test('spawn: selectors, seed cases, repeated and impossible spawns', { skip }, () => {
  const sim = make(15);
  const a = sim.spawn('epidemic', { role: 'severe-pandemic', agent: 'virus', seedCases: 300 }, { lat: 39.1, lon: -94.6 });
  assert.equal(a.params.pathogenId, 'pall');
  assert.ok(Math.abs(sim.countries.epiCases[id('USA')] - 300) < 1e-6);
  assert.equal(sim.spawn('epidemic', { pathogenId: 'pall' }, { lat: 48, lon: 2 }), a, 'one worldwide epidemic, one event');
  const b = sim.spawn('epidemic', { role: 'outbreak' }, { lat: 8, lon: -11 }), c = sim.spawn('epidemic', { role: 'outbreak' }, { lat: -15, lon: 28 });
  assert.ok(b && c && b.id !== c.id, 'separate regional outbreaks are separate events');
  assert.equal(sim.spawn('epidemic', { pathogenId: 'nonsense' }, { lat: 8, lon: -11 }), null);
  assert.equal(sim.spawn('epidemic', {}, { lat: -45, lon: -130 }), null, 'mid-ocean');
  assert.ok(sim.spawn('epidemic', { pathogenId: 'slate' }, {}), 'without a place one is chosen');
  sim.stepDays(30);
  assert.deepEqual(badNumbers(sim), []);
});

test('regional outbreak stays regional and a response programme helps', { skip }, () => {
  const run = (aiGovernments) => {
    const sim = make(16, { aiGovernments });
    sim.spawn('epidemic', { role: 'outbreak', agent: 'virus', seedCases: 200 }, { lat: 8, lon: -11 });
    sim.stepDays(400);
    return sim;
  };
  const acted = run(true), idle = run(false);
  assert.ok(sum(acted.countries.epiCases) > 200);
  assert.ok(sum(acted.countries.epiCases) < 1e6, `${sum(acted.countries.epiCases)} cases`);
  assert.ok(sum(acted.countries.deathsEpi) < 0.6 * sum(idle.countries.deathsEpi), `${sum(acted.countries.deathsEpi)} vs ${sum(idle.countries.deathsEpi)}`);
});

test('cascade: a disaster that cuts off water is followed, after days, by a water-borne outbreak', { skip }, () => {
  const run = (hit) => {
    const sim = make(17), k = id('BGD'), cities = sim.world.countryCities[k];
    sim.stepDays(3);
    const at = sim.world.cities[cities[0]];
    const flood = hit ? sim.events.create('flood', { lat: at.lat, lon: at.lon, severity: 0.6, radiusKm: 300 }) : null;
    let first = -1;
    for (let d = 0; d < 120; d++) {
      // hold the water supply down for two months, as a flood would
      if (hit && d < 60) for (const c of cities) { sim.impact.infra(flood, c, 'water', 0.9); if (d === 0) sim.impact.casualties(flood, k, 0, { city: c, displaced: sim.cities.pop[c] * 0.2 }); }
      sim.stepDays(1);
      if (first < 0 && all(sim).length) first = d;
    }
    return { sim, first, k, flood };
  };
  const { sim, first, k, flood } = run(true);
  assert.ok(first >= 4 && first < 90, `outbreak after ${first} days`);
  const ev = all(sim)[0];
  assert.equal(ev.params.agent, 'bacterium');
  assert.equal(ev.causeId, flood.id);
  assert.ok(sim.countries.epiCases[k] > 1000, `${sim.countries.epiCases[k]} cases`);
  assert.ok(sim.countries.epiCases[k] < 0.2 * sim.countries.pop[k]);
  assert.equal(all(run(false).sim).length, 0);
});

test('crowding of displaced people speeds up a respiratory epidemic', { skip }, () => {
  const run = (share) => {
    const sim = make(18, { aiGovernments: false }), k = id('LBN');
    if (share) sim.impact.casualties(null, k, 0, { displaced: sim.countries.pop[k] * share });
    const p = sim.world.countries[k];
    sim.spawn('epidemic', { seedCases: 2000 }, { lat: p.lat, lon: p.lon });
    sim.stepDays(40);
    return sim.query(CORE, 'country', { country: k }).pathogens[0].cases;
  };
  assert.ok(run(0.3) > 1.3 * run(0));
});
