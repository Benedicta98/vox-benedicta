// Whole-system tests: every module together on the real world pack.
// They check the properties the game depends on end to end: determinism, save/restore
// continuity, numerical health of the shared state, and that the cross-package cascades of
// ARCHITECTURE §8 actually happen (emergent, not scripted).

import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulation, restoreSimulation, defaultModules, TICKS_PER_DAY } from '../../sim/index.js';
import { hasRealWorld, realWorld, sum } from '../helpers.js';

const skip = !hasRealWorld() && 'real world pack not built';
const MODULE_IDS = [
  'atmosphere.climate', 'geology.earthquake', 'geology.volcano', 'geology.tsunami', 'geology.landslide',
  'cosmic.impactor', 'cosmic.solar', 'cosmic.astro', 'atmosphere.cyclone', 'atmosphere.convective',
  'atmosphere.extremes', 'atmosphere.drought', 'atmosphere.wildfire', 'atmosphere.flood',
  'infrastructure.grid', 'infrastructure.transport', 'infrastructure.industry', 'health.system',
  'epidemic.core', 'epidemic.policy', 'society.economy', 'society.recovery', 'crisis.response',
];

function make(seed, config) {
  return createSimulation({ world: realWorld(), seed, config });
}

/** Scans every typed array of the shared state for NaN / Infinity. */
function findBadNumbers(sim) {
  const bad = [];
  const scan = (group, obj) => {
    for (const k of Object.keys(obj)) {
      const a = obj[k];
      if (a && a.BYTES_PER_ELEMENT) {
        for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { bad.push(`${group}.${k}[${i}]=${a[i]}`); break; }
      } else if (typeof a === 'number' && !Number.isFinite(a)) bad.push(`${group}.${k}=${a}`);
    }
  };
  scan('cities', sim.cities);
  scan('countries', sim.countries);
  scan('fields', sim.fields);
  scan('globals', sim.globals);
  return bad;
}

function activeOfType(sim, type) {
  return sim.events.active.filter((e) => e.type === type);
}

function allOfType(sim, type) {
  return [...sim.events.active, ...sim.events.archive].filter((e) => e.type === type);
}

test('the default module set is complete and in the documented order', { skip }, () => {
  const ids = defaultModules().map((m) => m.id);
  assert.deepEqual(ids, MODULE_IDS);
});

test('a year of the living world: deterministic, numerically healthy, plausible', { skip }, () => {
  const a = make(4242);
  const b = make(4242);
  const pop0 = sum(a.countries.pop);
  a.stepDays(365);
  b.stepDays(365);
  assert.equal(a.hash(), b.hash(), 'same seed must give the same world');
  assert.deepEqual(findBadNumbers(a), []);

  const c = make(4243);
  c.stepDays(60);
  assert.notEqual(c.hash(), (() => { const d = make(4242); d.stepDays(60); return d.hash(); })(), 'another seed gives another world');

  const pop1 = sum(a.countries.pop);
  const deaths = sum(a.countries.deaths) + sum(a.countries.deathsEpi);
  assert.ok(pop1 > pop0 * 0.97 && pop1 < pop0 * 1.03, `population stays plausible without interventions (${pop0} → ${pop1})`);
  assert.ok(deaths < 3e6, `a background year must not be apocalyptic (deaths ${deaths})`);
  const total = a.events.active.length + a.events.archive.length;
  assert.ok(total >= 40, `natural hazards occur by themselves (${total} events in a year)`);
  assert.ok(total <= 6000, `event count stays bounded (${total})`);
  const categories = new Set([...a.events.active, ...a.events.archive].map((e) => e.category));
  for (const cat of ['geological', 'atmospheric']) assert.ok(categories.has(cat), `expected ${cat} events in a year`);
  for (const ev of a.events.active) assert.notEqual(ev.phase, 'ended');
});

test('save and restore continue exactly where the run left off', { skip }, () => {
  const a = make(77);
  a.spawn('earthquake', { magnitude: 7.6 }, { lat: 35.0, lon: 139.5 });
  a.stepDays(45);
  const save = JSON.parse(JSON.stringify(a.serialize()));
  const b = restoreSimulation(save, { world: realWorld() });
  assert.equal(b.hash(), a.hash());
  a.stepDays(45);
  b.stepDays(45);
  assert.equal(b.hash(), a.hash(), 'restored run must stay identical to the uninterrupted one');
});

test('cascade: great submarine earthquake → tsunami → infrastructure and health consequences', { skip }, () => {
  const sim = make(9, { naturalHazards: false });
  sim.stepDays(2);
  const quake = sim.spawn('earthquake', { magnitude: 9.1, depthKm: 25, faultType: 'thrust' }, { lat: 3.3, lon: 95.8 });
  assert.ok(quake, 'earthquake module must accept the event');
  sim.stepDays(3);
  const tsunamis = allOfType(sim, 'tsunami').filter((e) => e.rootId === quake.id);
  assert.ok(tsunamis.length >= 1, 'a M9.1 shallow submarine thrust must raise a tsunami');
  sim.stepDays(12);
  const chain = [...sim.events.active, ...sim.events.archive].filter((e) => e.rootId === quake.id);
  const chainDeaths = chain.reduce((t, e) => t + e.impact.deaths, 0);
  assert.ok(chainDeaths > 5000, `the catastrophe must cost lives (${Math.round(chainDeaths)})`);
  assert.ok(chainDeaths < 5e6, `…but within plausible bounds (${Math.round(chainDeaths)})`);
  const types = new Set(chain.map((e) => e.type));
  const infra = ['blackout', 'comms_outage', 'water_crisis', 'transport_disruption', 'industrial_accident'].filter((t) => types.has(t));
  assert.ok(infra.length >= 1, `infrastructure events must follow (chain: ${[...types].join(', ')})`);
  const idn = sim.world.countries.findIndex((c) => c.iso3 === 'IDN');
  assert.ok(sim.countries.hospLoad[idn] > 0, 'the injured must reach the health system');
  // consequences differ in space: far-away countries are not hit directly
  const che = sim.world.countries.findIndex((c) => c.iso3 === 'CHE');
  assert.equal(Math.round(sim.countries.deaths[che]), 0);
});

test('cascade: large eruption → ash grounds aviation and cools the climate', { skip }, () => {
  const sim = make(11, { naturalHazards: false });
  sim.stepDays(2);
  const air0 = sim.globals.airTrafficIndex;
  const ev = sim.spawn('volcanic_eruption', { vei: 7, durationDays: 10 }, { lat: 63.63, lon: -19.05 });
  assert.ok(ev, 'volcano module must accept the event');
  sim.stepDays(20);
  assert.ok(sum(sim.fields.ashAir) > 0 || sum(sim.fields.ash) > 0, 'ash must spread');
  const disruption = allOfType(sim, 'transport_disruption');
  assert.ok(disruption.length >= 1 || sim.globals.airTrafficIndex < air0 - 0.01, 'air traffic must suffer from the ash');
  sim.stepDays(120);
  assert.ok(sim.globals.aerosolCooling > 0 || sim.globals.globalTempAnom < 0, 'a VEI 7 eruption must cool the planet');
});

test('cascade: pandemic → health overload, measures, labour and trade', { skip }, () => {
  const sim = make(21, { naturalHazards: false });
  sim.stepDays(2);
  const gdp0 = sum(sim.countries.gdp);
  const pathogens = sim.query('epidemic.core', 'pathogens') || [];
  assert.ok(pathogens.length >= 3, 'predefined fictional pathogen profiles must exist');
  const ev = sim.spawn('epidemic', { seedCases: 500 }, { lat: 23.1, lon: 113.3 });
  assert.ok(ev, 'epidemic module must accept the event');
  sim.stepDays(240);
  let infected = 0;
  for (let i = 0; i < sim.countries.epiCases.length; i++) if (sim.countries.epiCases[i] > 100) infected++;
  assert.ok(infected >= 15, `an unchecked respiratory pathogen must spread internationally (${infected} countries)`);
  const deathsEpi = sum(sim.countries.deathsEpi);
  assert.ok(deathsEpi > 1000, `epidemic deaths expected (${Math.round(deathsEpi)})`);
  assert.ok(deathsEpi < sum(sim.countries.pop) * 0.2, 'the abstract model must stay within bounds');
  let measures = 0;
  for (let i = 0; i < sim.countries.npi.length; i++) if (sim.countries.npi[i] > 0.05) measures++;
  assert.ok(measures >= 5, `AI governments must react with measures (${measures} countries)`);
  const series = sim.metrics.series('gdp');
  const minGdp = Math.min(...series.values.slice(3));
  assert.ok(minGdp < gdp0 * 0.995, `the economy must feel the pandemic (GDP ${gdp0} → min ${minGdp})`);
});

test('cascade: geomagnetic superstorm → high-latitude blackouts', { skip }, () => {
  const sim = make(31, { naturalHazards: false });
  sim.stepDays(2);
  const ev = sim.spawn('solar_storm', { flareClass: 45, cmeSpeedKms: 2800, earthDirected: true }, {});
  assert.ok(ev, 'solar module must accept the event');
  sim.stepDays(8);
  const geo = allOfType(sim, 'geomagnetic_storm');
  assert.ok(geo.length >= 1, 'the CME must arrive as a geomagnetic storm');
  const blackouts = allOfType(sim, 'blackout');
  assert.ok(blackouts.length >= 1, 'a Carrington-class storm must cause blackouts');
});

test('crisis management changes the outcome (same seed, with and without evacuation)', { skip }, () => {
  const run = (act) => {
    const sim = make(55, { naturalHazards: false, aiGovernments: false });
    sim.stepDays(2);
    const ev = sim.spawn('tropical_cyclone', { category: 5, headingDeg: 290 }, { lat: 15.5, lon: 128.0 });
    assert.ok(ev, 'cyclone module must accept the event');
    if (act) {
      // Evacuate every city the storm threatens as soon as the forecast names it.
      for (let d = 0; d < 12; d++) {
        for (const th of ev.threats || []) sim.command('crisis:evacuate', { city: th.city, fraction: 0.8 });
        sim.stepDays(1);
      }
    } else sim.stepDays(12);
    sim.stepDays(10);
    const chain = [...sim.events.active, ...sim.events.archive].filter((e) => e.rootId === ev.id);
    return chain.reduce((t, e) => t + e.impact.deaths, 0);
  };
  const passive = run(false);
  const active = run(true);
  assert.ok(passive > 0, 'an unanswered category 5 landfall must cost lives');
  assert.ok(active < passive, `evacuation must save lives (${Math.round(active)} vs ${Math.round(passive)})`);
});

test('performance: the whole module set stays inside the tick budget', { skip }, () => {
  const sim = make(1234);
  sim.stepDays(20); // warm-up
  const t0 = process.hrtime.bigint();
  const days = 200;
  sim.stepDays(days);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  const perTick = ms / (days * TICKS_PER_DAY);
  console.log(`    ${perTick.toFixed(3)} ms per tick (${(ms / days).toFixed(1)} ms per simulated day)`);
  // Design target is 1.5 ms; the assertion leaves headroom for slow or busy CI machines.
  assert.ok(perTick < 4, `average tick cost ${perTick.toFixed(2)} ms`);
});
