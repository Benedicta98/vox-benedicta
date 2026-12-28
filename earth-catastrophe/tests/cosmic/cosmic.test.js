import test from 'node:test';
import assert from 'node:assert/strict';
import { hasRealWorld, sum } from '../helpers.js';
import { allEvents, badNumbers, calm, chainDeaths, iso, make } from '../geology/helpers.js';
import { entry, overpressureKpa } from '../../sim/modules/cosmic/impactor.js';

const skip = !hasRealWorld() && 'real world pack not built';
const cityOf = (sim, name) => sim.world.cities.findIndex((c) => c.name === name);

test('entry physics: Chelyabinsk and Tunguska burst in the air, iron and large bodies reach the ground', () => {
  const chel = entry(19, 19, 18, 'stone', false, 0);
  assert.ok(chel.airburst && chel.burstM > 2e4 && chel.burstM < 4e4 && chel.energyMt > 0.3 && chel.energyMt < 0.7);
  const tung = entry(55, 15, 35, 'stone', false, 0);
  assert.ok(tung.airburst && tung.burstM > 4e3 && tung.burstM < 1.3e4);
  const iron = entry(50, 13, 80, 'iron', false, 0);
  assert.ok(!iron.airburst && iron.craterKm > 0.8 && iron.craterKm < 2.5, 'Meteor Crater is 1.2 km wide');
  const giant = entry(12000, 20, 60, 'stone', false, 0);
  assert.ok(giant.craterKm > 100 && giant.craterKm < 220);
  let last = Infinity;
  for (const r of [1, 5, 20, 80, 300]) { const p = overpressureKpa(100, 0, r); assert.ok(p < last); last = p; }
});

test('impact on land: blast, shaking, dust; damage grows with size and stays regional for small bodies', { skip }, () => {
  const run = (diameterM) => {
    const sim = calm(3);
    const ev = sim.spawn('meteor_impact', { diameterM, velocityKms: 20, angleDeg: 45, density: 'stone' }, { lat: 48, lon: 19 });
    sim.stepDays(30);
    assert.deepEqual(badNumbers(sim), []);
    return { sim, ev };
  };
  const a = run(40), b = run(300), c = run(1500);
  assert.ok(a.ev.impact.deaths < b.ev.impact.deaths && b.ev.impact.deaths < c.ev.impact.deaths);
  assert.equal(b.sim.countries.deaths[iso(b.sim, 'ESP')], 0);
  assert.ok(allEvents(c.sim, 'earthquake').some((e) => e.causeId === c.ev.id));
  assert.ok(a.sim.globals.aerosolCooling < 0.01 && c.sim.globals.aerosolCooling > 1);
  assert.ok(c.ev.params.craterKm > 10 && c.ev.severity > 0.7);
});

test('impact in the ocean with warning time: forecast, threatened coasts, tsunami, cooling', { skip }, () => {
  const sim = calm(66);
  const ev = sim.spawn('meteor_impact', { diameterM: 1200, velocityKms: 20, angleDeg: 45, density: 'stone', leadDays: 20 }, { lat: 32, lon: -160 });
  assert.equal(ev.phase, 'forecast');
  assert.ok(ev.threats.length > 10 && ev.threats.every((t) => t.eta >= sim.tick + 480));
  sim.stepDays(19);
  assert.equal(chainDeaths(sim, ev), 0);
  sim.stepDays(5);
  const wave = allEvents(sim, 'tsunami').filter((e) => e.causeId === ev.id);
  assert.equal(wave.length, 1);
  assert.ok(chainDeaths(sim, ev) > 1e4);
  sim.stepDays(30);
  assert.ok(sim.globals.aerosolCooling > 0.5);
});

test('planetary defence: a mission can deflect a small body with years of warning, not one next week', { skip }, () => {
  let saved = 0;
  for (let s = 0; s < 10; s++) {
    const sim = calm('def' + s);
    const ev = sim.spawn('meteor_impact', { diameterM: 120, leadDays: 1500 }, { lat: 47, lon: 19 });
    const res = sim.exec('impactor:deflect', { event: ev.id, method: 'kinetic' });
    assert.ok(res.ok && res.chance > 0.5);
    sim.stepDays(700);
    if (ev.phase === 'ended') { saved++; assert.equal(ev.impact.deaths, 0); }
  }
  assert.ok(saved >= 5, `${saved} of 10`);
  const sim = calm(1);
  const ev = sim.spawn('meteor_impact', { diameterM: 120, leadDays: 7 }, { lat: 47, lon: 19 });
  assert.equal(sim.exec('impactor:deflect', { event: ev.id }).ok, false);
  assert.equal(sim.exec('impactor:deflect', { event: 999 }).ok, false);
  assert.equal(sim.query('cosmic.impactor', 'commands')[0].type, 'impactor:deflect');
});

test('cascade: superstorm → geomagnetic storm after the transit → grid damage at high latitudes only', { skip }, () => {
  const sim = calm(31);
  const ev = sim.spawn('solar_storm', { flareClass: 45, cmeSpeedKms: 2800, earthDirected: true }, {});
  assert.equal(ev.phase, 'forecast');
  assert.ok(ev.params.arrivalHours >= 14 && ev.params.arrivalHours <= 24);
  assert.ok(ev.threats.length > 0 && ev.threats[0].hazard === 'geomagnetic');
  sim.step(ev.params.arrivalHours - 2);
  assert.equal(allEvents(sim, 'geomagnetic_storm').length, 0);
  assert.ok(sim.globals.kp < 5);
  let kpMax = 0;
  for (let h = 0; h < 30; h++) { sim.step(1); kpMax = Math.max(kpMax, sim.globals.kp); }
  const storm = allEvents(sim, 'geomagnetic_storm')[0];
  assert.ok(storm && storm.causeId === ev.id && storm.params.dstNt < -700);
  assert.ok(kpMax > 8.5);
  const P = sim.cities.powerInt;
  assert.ok(P[cityOf(sim, 'Stockholm')] < 0.9);
  assert.equal(P[cityOf(sim, 'Lagos')], 1);
  assert.equal(P[cityOf(sim, 'Singapore')], 1);
  assert.equal(sum(sim.countries.deaths), 0);
  sim.stepDays(5);
  assert.ok(sim.globals.kp < 5, 'the storm passes');
  assert.deepEqual(badNumbers(sim), []);
});

test('a flare that is not aimed at the Earth, or a slow CME, does no harm', { skip }, () => {
  const sim = calm(2);
  sim.spawn('solar_storm', { flareClass: 30, cmeSpeedKms: 3000, earthDirected: false }, {});
  sim.spawn('solar_storm', { flareClass: 2, cmeSpeedKms: 700, earthDirected: true }, {});
  sim.stepDays(8);
  assert.ok(sim.cities.powerInt.every((v) => v === 1));
  assert.equal(allEvents(sim, 'solar_storm').every((e) => e.phase === 'ended'), true);
});

test('gamma-ray burst: ozone loss, crop stress, comms failures on the facing side, slow recovery', { skip }, () => {
  const sim = calm(4);
  const ev = sim.spawn('cosmic_event', { kind: 'gamma_ray_burst', intensity: 0.8 }, { lat: 50, lon: 10 });
  assert.ok(sim.cities.commsInt[cityOf(sim, 'Budapest')] < 0.95);
  assert.equal(sim.cities.commsInt[cityOf(sim, 'Auckland')], 1);
  sim.stepDays(60);
  const peak = sim.globals.ozoneLoss;
  assert.ok(peak > 0.3 && peak < 0.8);
  assert.ok(Math.max(...sim.fields.cropStress) > 0.1);
  assert.ok(ev.impact.deaths > 0 && ev.impact.deaths < 1e6);
  sim.stepDays(700);
  assert.ok(sim.globals.ozoneLoss < 0.75 * peak && sim.globals.ozoneLoss > 0.1);
});

test('comet shower: raises impacts with the shower as their cause', { skip }, () => {
  const sim = calm(5);
  const ev = sim.spawn('cosmic_event', { kind: 'comet_shower', intensity: 0.7 }, {});
  sim.stepDays(600);
  const hits = allEvents(sim, 'meteor_impact');
  assert.ok(hits.length >= 3 && hits.length <= 30 && hits.every((h) => h.causeId === ev.id), `${hits.length} impacts`);
  assert.equal(ev.phase, 'ended');
});

test('space weather is quiet most of the time', { skip }, () => {
  const sim = make(14);
  let storm = 0, total = 0;
  for (let h = 0; h < 24 * 200; h++) { sim.step(1); total += sim.globals.kp; if (sim.globals.kp >= 7) storm++; }
  assert.ok(total / 4800 > 0.8 && total / 4800 < 3);
  assert.ok(storm < 200);
});
