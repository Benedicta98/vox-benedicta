import test from 'node:test';
import assert from 'node:assert/strict';
import { hasRealWorld } from '../helpers.js';
import { mk, restore, events, country, city, quake, badNumbers, outOfRange } from '../society/helpers.js';

const skip = !hasRealWorld() && 'real world pack not built';
const GRID = 'infrastructure.grid';

test('grid: losing electricity drags water, communications and hospitals down once back-up runs out', { skip }, () => {
  const sim = mk(1);
  const c = city(sim, 'Budapest');
  const C = sim.cities;
  sim.impact.infra(null, c, 'power', 0.95);
  sim.step(2);
  assert.ok(C.power[c] < 0.1);
  assert.ok(C.water[c] > 0.95 && C.comms[c] > 0.95, 'tanks and batteries bridge the first hours');
  sim.step(30);
  assert.ok(C.water[c] < 0.7 && C.comms[c] < 0.7, `dependants fail (water ${C.water[c]}, comms ${C.comms[c]})`);
  assert.equal(C.waterInt[c], 1, 'nothing is broken there: the pumps only lack electricity');
  assert.ok(C.health[c] < 0.95);
  const hun = country(sim, 'HUN');
  assert.ok(sim.countries.power[hun] < 1 && sim.countries.water[hun] < 1);
  assert.equal(sim.countries.power[country(sim, 'BRA')], 1);
  sim.stepDays(60);
  for (const s of ['power', 'comms', 'water', 'transport', 'health']) assert.equal(C[s][c], 1, `${s} is restored`);
  assert.equal(sim.countries.power[hun], 1);
});

test('grid: the same damage is repaired faster where governance is strong', { skip }, () => {
  const sim = mk(1, { aiGovernments: false });
  const a = city(sim, 'Munich'), b = city(sim, 'Kinshasa');
  for (const c of [a, b]) sim.impact.infra(null, c, 'power', 0.8);
  sim.stepDays(6);
  assert.ok(sim.cities.powerInt[a] > sim.cities.powerInt[b] + 0.1, `${sim.cities.powerInt[a]} vs ${sim.cities.powerInt[b]}`);
});

test('grid: a political snapshot changes how fast a country repairs', { skip }, () => {
  const run = (governance, war) => {
    const sim = mk(1, { aiGovernments: false }), k = country(sim, 'POL'), gps = sim.world.countries[k].gpsId;
    sim.command('link:political', { countries: { [gps]: { governance, trust: 0.5, stability: 0.6, health: 0.5, infra: governance, war } } });
    sim.step(1);
    const c = city(sim, 'Warsaw');
    sim.impact.infra(null, c, 'power', 0.8);
    sim.stepDays(5);
    return sim.cities.powerInt[c];
  };
  const good = run(0.95, 0), poor = run(0.15, 0), war = run(0.95, 0.9);
  assert.ok(good > poor + 0.1 && good > war + 0.1, `${good} ${poor} ${war}`);
});

test('grid: a great earthquake causes an attributed blackout that runs its life cycle and ends', { skip }, () => {
  const sim = mk(3);
  const ev = quake(sim, 35.4, 139.6, 9);
  sim.stepDays(2);
  const jp = country(sim, 'JPN');
  const outs = events(sim, 'blackout').filter((e) => e.rootId === ev.id);
  assert.ok(outs.length >= 1, 'blackout in the causal chain of the quake');
  assert.ok(outs.some((e) => e.params.cause === 'earthquake' && e.params.peopleAffected > 100000 && e.severity > 0.1));
  assert.ok(sim.countries.health[jp] < 0.95, 'hospital function drops');
  assert.ok(events(sim, 'transport_disruption').some((e) => e.rootId === ev.id));
  sim.fields.shake.fill(0);
  sim.stepDays(60);
  for (const e of outs) assert.equal(e.phase, 'ended');
  assert.ok(sim.countries.power[jp] > 0.99);
});

test('grid: losing generation starves the whole country; a failure of a big node can cascade', { skip }, () => {
  const sim = mk(4);
  const fr = country(sim, 'FRA');
  sim.exec('grid:derate', { country: fr, fraction: 0.6, days: 5 });
  sim.step(3);
  assert.ok(sim.countries.power[fr] < 0.75, `power ${sim.countries.power[fr]}`);
  assert.equal(events(sim, 'blackout').length, 1, 'one national event, not one per city');
  sim.stepDays(8);
  assert.ok(sim.countries.power[fr] > 0.99);
  let trips = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const s = mk(seed);
    s.spawn('blackout', { radiusKm: 60, severity: 0.95, durationHours: 24 }, { lat: 28.66, lon: 77.23 });
    s.step(12);
    trips += s.query(GRID, 'stats').cascadeTrips;
    for (const e of events(s, 'blackout')) if (e.params.cause === 'cascade') assert.ok(e.params.peopleAffected > 0 && e.causeId > 0);
  }
  assert.ok(trips > 0, 'neighbours trip in some of the runs');
});

test('grid: an extreme geomagnetic storm blacks out high latitudes, not the tropics', { skip }, () => {
  const sim = mk(5);
  sim.globals.kp = 9;
  sim.step(24);
  assert.ok(events(sim, 'blackout').some((e) => e.params.cause === 'geomagnetic' && Math.abs(e.lat) > 35));
  assert.ok(sim.countries.power[country(sim, 'CAN')] < 0.99);
  for (const iso of ['IDN', 'KEN', 'COL']) assert.equal(sim.countries.power[country(sim, iso)], 1);
  assert.ok(sim.globals.airTrafficIndex < 0.99);
});

test('sandbox: every infrastructure type can be spawned, with and without parameters', { skip }, () => {
  const sim = mk(6);
  for (const type of ['blackout', 'comms_outage', 'water_crisis', 'transport_disruption', 'industrial_accident']) {
    const a = sim.spawn(type, {}, { lat: 48.85, lon: 2.35 }), b = sim.spawn(type, {}, {});
    assert.ok(a && b, type);
    assert.equal(a.type, type);
    assert.ok(a.severity > 0 && a.severity <= 1);
  }
  const water = sim.spawn('water_crisis', { radiusKm: 80, severity: 0.8, durationHours: 100, cause: 'drought' }, { lat: -33.9, lon: 18.4 });
  sim.step(2);
  assert.equal(water.params.cause, 'drought');
  assert.ok(sim.cities.water[city(sim, 'Cape Town')] < 0.5);
  sim.stepDays(120);
  assert.deepEqual(badNumbers(sim), []);
  for (const e of sim.events.active) assert.ok(e.type === 'industrial_accident', `${e.type} should be over`);
});

test('transport: airborne ash grounds aviation; far countries lose flights through the network only', { skip }, () => {
  const sim = mk(7);
  const ev = sim.events.create('volcanic_eruption', { lat: 63.6, lon: -19, severity: 0.8, params: { vei: 7 } });
  sim.world.grid.forCellsWithin(57, -5, 1800, (c) => { sim.fields.ashAir[c] = 0.6; });
  sim.stepDays(1);
  const K = sim.countries, gb = country(sim, 'GBR'), us = country(sim, 'USA');
  assert.ok(K.airTraffic[gb] < 0.1);
  assert.ok(K.airTraffic[us] > 0.8 && K.airTraffic[us] < 1);
  assert.equal(K.airTraffic[country(sim, 'NZL')], 1);
  assert.ok(sim.globals.airTrafficIndex < 0.95);
  const d = events(sim, 'transport_disruption');
  assert.equal(d.length, 1, 'one closure, one event');
  assert.equal(d[0].causeId, ev.id);
  assert.equal(d[0].params.cause, 'ash');
  sim.fields.ashAir.fill(0);
  sim.stepDays(3);
  assert.equal(sim.globals.airTrafficIndex, 1);
  assert.equal(d[0].phase, 'ended');
});

test('transport: storms and floods close airports and ports only while they last', { skip }, () => {
  const sim = mk(8);
  const hk = city(sim, 'Hong Kong'), cc = sim.world.cities[hk];
  const ev = sim.events.create('tropical_cyclone', { lat: cc.lat, lon: cc.lon, phase: 'peak', radiusKm: 300, params: { category: 4, maxWindMs: 60, radiusKm: 300 } });
  sim.step(6);
  assert.ok(sim.query('infrastructure.transport', 'closures', { mode: 'air' }).length > 0);
  assert.ok(sim.query('infrastructure.transport', 'closures', { mode: 'sea' }).length > 0);
  sim.events.end(ev);
  sim.step(6);
  assert.equal(sim.query('infrastructure.transport', 'closures').length, 0);
  sim.fields.flood[sim.world.cityCell[hk]] = 1.6;
  sim.step(6);
  assert.ok(sim.cities.transport[hk] < 0.6 && sim.cities.transportInt[hk] === 1);
});

test('industry: a nuclear accident contaminates the area and the plume decays', { skip }, () => {
  const sim = mk(9);
  const ev = sim.spawn('industrial_accident', { kind: 'nuclear', severity: 0.9 }, { lat: 46.5, lon: 18.9 });
  assert.equal(ev.params.facility.length > 0, true);
  assert.equal(ev.params.kind, 'nuclear');
  const cell = sim.world.grid.index(ev.lat, ev.lon);
  const c0 = sim.fields.contam[cell];
  assert.ok(c0 > 0.4);
  assert.ok(sim.query('infrastructure.industry', 'generationLoss')[ev.country] > 0);
  sim.stepDays(400);
  assert.ok(sim.fields.contam[cell] < c0 * 0.7 && sim.fields.contam[cell] > 0.05);
  const chem = sim.spawn('industrial_accident', { kind: 'chemical', severity: 0.6 }, { lat: 19.4, lon: -99.1 });
  const cc = sim.world.grid.index(chem.lat, chem.lon);
  assert.ok(sim.fields.contam[cc] > 0.1);
  sim.stepDays(90);
  assert.equal(sim.fields.contam[cc], 0, 'chemical releases are gone within weeks');
  assert.equal(sim.spawn('industrial_accident', { kind: 'dam_failure' }, { lat: -45, lon: -130 }), null, 'no dam in the open ocean');
});

test('industry: strong shaking trips plants and can cause accidents, more often under weak institutions', { skip }, () => {
  // the same shaking (MMI 8.8) over a whole country, twelve seeds: accidents per site
  const rate = (iso) => {
    let n = 0, sites = 0, down = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const sim = mk(seed), k = country(sim, iso), c = sim.world.countries[k];
      const ev = sim.events.create('earthquake', { lat: c.lat, lon: c.lon, severity: 0.8, radiusKm: 1500 });
      for (const cell of sim.world.countryCells[k]) sim.fields.shake[cell] = 8.8;
      sim.stepDays(1);
      const acc = events(sim, 'industrial_accident');
      for (const e of acc) assert.equal(e.causeId, ev.id);
      const list = sim.query('infrastructure.industry', 'sites', { country: k });
      n += acc.length; sites += list.length; down += list.filter((x) => x.down > 0).length;
      assert.ok(sim.query('infrastructure.industry', 'generationLoss')[k] > 0.3);
    }
    assert.ok(n > 0 && down > 0);
    return n / sites;
  };
  const weak = rate('PAK'), strong = rate('DEU');
  assert.ok(weak > 1.2 * strong, `${weak} vs ${strong}`);
  assert.ok(weak < 0.4);
});

test('infrastructure: deterministic, restorable, in range under a world full of trouble', { skip }, () => {
  const make = () => {
    const sim = mk(77, { naturalHazards: true, hazardRate: 20 });
    quake(sim, 35.4, 139.6, 9); quake(sim, 28.6, 77.2, 8.2);
    sim.globals.kp = 8.5;
    return sim;
  };
  const a = make(), b = make();
  a.stepDays(12); b.stepDays(12);
  assert.equal(a.hash(), b.hash());
  assert.ok(events(a, 'blackout').length > 0);
  const r = restore(a.serialize());
  assert.equal(r.hash(), a.hash());
  a.stepDays(20); r.stepDays(20);
  assert.equal(r.hash(), a.hash());
  assert.deepEqual(badNumbers(a), []);
  assert.deepEqual(outOfRange(a), []);
});

test('player: repair priority shortens the outage and is listed in the command catalogue', { skip }, () => {
  const run = (act) => {
    const sim = mk(1, { aiGovernments: false }), c = city(sim, 'Lagos');
    sim.impact.infra(null, c, 'power', 0.9);
    if (act) sim.command('grid:priority', { city: c, system: 'power', boost: 1, hours: 336 });
    sim.stepDays(6);
    return sim.cities.powerInt[c];
  };
  assert.ok(run(true) > run(false) + 0.1);
  const cat = mk().query(GRID, 'commands');
  assert.equal(cat[0].type, 'grid:priority');
  const sim = mk();
  assert.equal(sim.exec('grid:priority', { city: 1e9 }).ok, false);
  assert.equal(sim.exec('grid:priority', { city: 1, system: 'nope' }).ok, false);
});
