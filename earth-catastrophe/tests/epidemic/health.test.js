import test from 'node:test';
import assert from 'node:assert/strict';
import { make, restore, id, skip, sum, badNumbers, HEALTH } from './helpers.js';

const overloads = (sim, k) => [...sim.events.active, ...sim.events.archive].filter((e) => e.type === 'health_system_overload' && e.params.country === k);

/** Injures people in the cities of a country through the impact service. */
function injure(sim, k, people) {
  const cities = sim.world.countryCities[k], total = cities.reduce((t, c) => t + sim.cities.pop[c], 0);
  for (const c of cities) sim.impact.casualties(null, k, 0, { city: c, injured: (people * sim.cities.pop[c]) / total });
}

test('health: a quiet world copes everywhere', { skip }, () => {
  const sim = make(1);
  sim.stepDays(60);
  for (let k = 0; k < sim.countries.pop.length; k++) if (sim.countries.pop[k] > 0) {
    const r = sim.countries.hospLoad[k] / sim.countries.hospCap[k];
    assert.ok(r > 0.5 && r < 0.8, `${sim.world.countries[k].iso3} ${r}`);
  }
  assert.equal(sum(sim.countries.deaths), 0);
  assert.equal(sim.events.active.length, 0);
});

test('health: an injury surge overloads hospitals, costs lives and passes', { skip }, () => {
  const sim = make(2), k = id('NPL');
  sim.stepDays(1);
  injure(sim, k, 120000);
  sim.stepDays(3);
  assert.ok(sim.countries.hospLoad[k] > sim.countries.hospCap[k]);
  const [ev] = overloads(sim, k);
  assert.ok(ev, 'overload event');
  assert.equal(ev.params.cause, 'trauma');
  assert.ok(ev.params.loadRatio > 1);
  sim.stepDays(200);
  assert.equal(sim.countries.injured[k], 0, 'everybody has been treated');
  assert.ok(sim.countries.deaths[k] > 500 && sim.countries.deaths[k] < 12000, `deaths ${sim.countries.deaths[k]}`);
  assert.equal(ev.phase, 'ended');
  assert.equal(overloads(sim, id('CHE')).length, 0);
  assert.deepEqual(badNumbers(sim), []);
});

test('health: field hospitals (health:surge) save lives and close again', { skip }, () => {
  const run = (beds) => {
    const sim = make(3), k = id('NPL');
    sim.stepDays(1);
    if (beds) assert.equal(sim.exec('health:surge', { country: k, beds, days: 60 }).ok, true);
    injure(sim, k, 120000);
    sim.stepDays(5);
    const cap = sim.countries.hospCap[k];
    sim.stepDays(115);
    return { cap, deaths: sim.countries.deaths[k], field: sim.query(HEALTH, 'country', { country: k }).fieldBeds };
  };
  const without = run(0), withBeds = run(40000);
  assert.ok(withBeds.cap > without.cap + 30000);
  assert.ok(withBeds.deaths < 0.85 * without.deaths, `${withBeds.deaths} vs ${without.deaths}`);
  assert.equal(withBeds.field, 0);
});

test('health: destroyed facilities reduce the beds and are named as the cause', { skip }, () => {
  const sim = make(4), k = id('SGP');
  sim.stepDays(1);
  const before = sim.countries.hospCap[k];
  for (const c of sim.world.countryCities[k]) sim.impact.infra(null, c, 'health', 0.9);
  sim.stepDays(3);
  assert.ok(sim.countries.hospCap[k] < 0.8 * before);
  assert.equal(overloads(sim, k)[0].params.cause, 'capacity_loss');
});

test('health: bad commands are refused; save and restore continue identically mid-crisis', { skip }, () => {
  const sim = make(5), k = id('HTI');
  for (const p of [{}, { country: -1, beds: 5 }, { country: k, beds: NaN }, { country: k, beds: 'x' }, { country: k, beds: 100, days: 'x' }]) assert.equal(sim.exec('health:surge', p).ok, false);
  injure(sim, k, 60000);
  sim.exec('health:surge', { country: k, beds: 1000, days: 20 });
  sim.step(100);
  const b = restore(sim.serialize());
  assert.equal(b.hash(), sim.hash());
  sim.stepDays(30); b.stepDays(30);
  assert.equal(b.hash(), sim.hash());
});
