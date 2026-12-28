// Sandbox events: life cycle, forecasts, consequences, cascades.
import test from 'node:test';
import assert from 'node:assert/strict';
import { haversineKm } from '../../sim/core/geo.js';
import { eventTrack } from '../../sim/bridge/protocol.js';
import { allEvents, at, badNumbers, cityId, country, deathsOf, make, ofType, phasesOf, skip } from './helpers.js';

const ORDER = ['forecast', 'onset', 'peak', 'decay', 'recovery', 'ended'];
const inOrder = (seen) => seen.every((p, i) => i === 0 || ORDER.indexOf(p) > ORDER.indexOf(seen[i - 1]));

function checkThreats(sim, ev) {
  assert.ok(ev.threats.length <= 40);
  ev.threats.forEach((t, i) => {
    assert.ok(sim.world.cities[t.city] && t.level >= 0 && t.level <= 1 && Number.isInteger(t.eta) && t.eta >= sim.tick - 24 && t.hazard);
    if (i) assert.ok(t.eta >= ev.threats[i - 1].eta, 'sorted by eta');
  });
}

test('cyclone: a category 5 east of Luzon tracks west-north-west and threatens the Philippines', { skip }, () => {
  for (const seed of [55, 56, 57]) {
    const sim = make({ natural: false, seed });
    sim.stepDays(2);
    const ev = sim.spawn('tropical_cyclone', { category: 5, headingDeg: 290 }, { lat: 15.5, lon: 128 });
    assert.equal(ev.params.category, 5);
    assert.ok(ev.name && ev.params.maxWindMs >= 70 && ev.params.pressureHpa < 940);
    checkThreats(sim, ev);
    const phl = country(sim, 'PHL');
    const th = ev.threats.filter((t) => sim.world.cityCountry[t.city] === phl);
    assert.ok(th.length >= 1, 'Philippine cities are named by the forecast');
    assert.ok(th[0].eta - sim.tick >= 6, 'with lead time');
    sim.step(36);
    assert.ok(ev.lon < 124.5 && ev.lat > 16 && ev.lat < 20, `after 36 h at ${ev.lat}, ${ev.lon}`);
    assert.ok(ev.params.headingDeg > 270 && ev.params.headingDeg < 315);
    sim.stepDays(20);
    assert.ok(ev.params.landfalls >= 1 && ev.log.some((l) => l.k === 'landfall'));
    assert.ok(deathsOf(allEvents(sim)) > 10 && deathsOf(allEvents(sim)) < 1e5);
    assert.ok(['recovery', 'ended'].includes(ev.phase));
    const cities = Object.keys(ev.hits || {});
    if (ev.phase === 'recovery') assert.ok(cities.includes('wind') && cities.includes('surge'));
  }
});

test('cyclone: forecast is close to what happens, water follows, the track is archived', { skip }, () => {
  const sim = make({ natural: false, seed: 7, date: '2030-09-01T00:00:00Z' });
  const ev = sim.spawn('tropical_cyclone', { category: 4, headingDeg: 285 }, { lat: 14, lon: 130 });
  const fc = ev.data.forecast.find((p) => p[0] === sim.tick + 48);
  let rain = 0, water = 0;
  const t = sim.tick;
  for (let h = 0; h < 24 * 14; h++) {
    sim.step(1);
    if (sim.tick === t + 48) assert.ok(haversineKm(ev.lat, ev.lon, fc[1], fc[2]) < 450, '48 h track error');
    if (sim.tick % 24 === 23) for (let i = 0; i < 64800; i++) { rain = Math.max(rain, sim.fields.precip[i]); water = Math.max(water, sim.fields.flood[i]); }
  }
  assert.ok(rain > 120, `rain ${rain.toFixed(0)} mm/day`);
  assert.ok(water > 0.8, `flood depth ${water.toFixed(1)} m`);
  const floods = ofType(sim, 'flood');
  assert.ok(floods.length >= 1 && floods.every((f) => f.rootId === ev.id), 'floods name the storm as their cause');
  sim.events.end(ev);
  assert.ok(eventTrack(ev).length > 5 && ev.data.peakWindMs > 50);
});

test('cyclone: dies over cold water and is refused at the pole', { skip }, () => {
  const sim = make({ natural: false });
  assert.equal(sim.spawn('tropical_cyclone', {}, { lat: 75, lon: 0 }), null);
  const ev = sim.spawn('tropical_cyclone', { category: 5, headingDeg: 20 }, { lat: 38, lon: -45 });
  sim.stepDays(5);
  assert.ok(ev.phase === 'ended' || ev.data.V < 35);
});

test('heatwave: deadly in summer, harmless in winter, forecast before it starts', { skip }, () => {
  const run = (date) => {
    const sim = make({ natural: false, date });
    const ev = sim.spawn('heatwave', { peakAnomC: 11, durationDays: 12, radiusKm: 1000 }, { lat: 46.5, lon: 3.5 });
    const seen = phasesOf(sim, ev), warned = ev.threats.length;
    checkThreats(sim, ev);
    let peak = -99;
    for (let d = 0; d < 20; d++) { sim.stepDays(1); peak = Math.max(peak, at(sim, 'tempAnom', 46.5, 3.5)); }
    return { sim, ev, seen, warned, peak };
  };
  const s = run('2030-07-20T00:00:00Z'), w = run('2030-01-10T00:00:00Z');
  assert.ok(inOrder(s.seen) && s.seen[0] === 'forecast' && s.seen.includes('peak'), s.seen.join());
  assert.ok(s.warned > 10 && w.warned === 0);
  assert.ok(Math.abs(s.peak - 11) < 1.5, `anomaly ${s.peak}`);
  assert.ok(s.ev.impact.deaths > 1000 && s.ev.impact.deaths < 1e5, `${s.ev.impact.deaths}`);
  assert.equal(w.ev.impact.deaths, 0);
  // injuries reach the health system through the shared columns; distant countries feel nothing
  assert.ok(s.sim.countries.injured[country(s.sim, 'FRA')] > 0);
  assert.equal(s.sim.countries.deaths[country(s.sim, 'JPN')], 0);
});

test('cold wave and blizzard', { skip }, () => {
  const sim = make({ natural: false, date: '2030-01-10T00:00:00Z' });
  const cw = sim.spawn('cold_wave', { peakAnomC: -16 }, { lat: 53, lon: 25 });
  const bz = sim.spawn('blizzard', { snowCm: 90, windMs: 28 }, { lat: 42.5, lon: -73 });
  assert.equal(sim.spawn('blizzard', {}, { lat: 5, lon: 20 }), null, 'no blizzard in the tropics');
  checkThreats(sim, bz);
  const snow0 = at(sim, 'snow', 42.5, -73);
  sim.stepDays(6);
  assert.ok(at(sim, 'snow', 42.5, -73) > snow0 + 15, 'snow lies on the ground');
  assert.ok(sim.cities.transportInt[cityId(sim, 'Boston')] < 0.98, 'traffic suffers');
  sim.stepDays(10);
  assert.ok(cw.impact.deaths > 100 && cw.impact.deaths < 1e5);
  assert.ok(cw.params.minTempC < -10);
});

test('drought: dries the soil, stresses crops, raises fire danger, ends with the rain', { skip }, () => {
  const run = (spawn) => {
    const sim = make({ natural: false, date: '2030-05-01T00:00:00Z', seed: 14 });
    const ev = spawn ? sim.spawn('drought', { intensity: 0.9, durationDays: 120, radiusKm: 900 }, { lat: 46.5, lon: 20 }) : null;
    let danger = 0;
    for (let d = 0; d < 110; d++) { sim.stepDays(1); danger += sim.query('atmosphere.wildfire', 'danger', { lat: 46.5, lon: 20 }) / 110; }
    return { sim, ev, danger, soil: at(sim, 'soil', 46.5, 20), crop: at(sim, 'cropStress', 46.5, 20) };
  };
  const dry = run(true), ref = run(false);
  assert.ok(dry.soil < 0.6 * ref.soil, `soil ${dry.soil} vs ${ref.soil}`);
  assert.ok(dry.crop > ref.crop + 0.15, `crop stress ${dry.crop} vs ${ref.crop}`);
  assert.ok(dry.danger > 1.3 * ref.danger, `fire danger ${dry.danger} vs ${ref.danger}`);
  assert.ok(dry.ev.params.soilDeficit > 0.3 && dry.ev.impact.lossUsd > 0);
  dry.sim.stepDays(220);
  assert.ok(['recovery', 'ended'].includes(dry.ev.phase), dry.ev.phase);
});

test('drought: a long severe one triggers a water crisis through its owner', { skip }, () => {
  const calls = [];
  const grid = {
    id: 'infrastructure.grid', eventTypes: ['water_crisis'], init: () => ({}),
    spawn: (sim, st, params, opts) => { calls.push({ params, cause: opts.cause }); return sim.events.create('water_crisis', { lat: opts.lat, lon: opts.lon, params, cause: opts.cause }); },
  };
  const base = make({ natural: false });
  const sim = make({ natural: false, date: '2030-03-01T00:00:00Z', modules: [...base.modules, grid] });
  const ev = sim.spawn('drought', { intensity: 1, durationDays: 300, radiusKm: 1000 }, { lat: 46, lon: 10 });
  sim.stepDays(200);
  assert.ok(calls.length >= 1 && calls[0].cause === ev && calls[0].params.cause === 'drought');
});

test('wildfire: spreads in a dry summer, smokes, burns out; refuses ocean and desert', { skip }, () => {
  const sim = make({ natural: false, date: '2030-07-20T00:00:00Z' });
  assert.equal(sim.spawn('wildfire', {}, { lat: 30, lon: -40 }), null);
  assert.equal(sim.spawn('wildfire', {}, { lat: 23, lon: 12 }), null);
  const ev = sim.spawn('wildfire', { startSizeKm2: 40 }, { lat: 40, lon: -7.8 });
  const seen = phasesOf(sim, ev);
  sim.stepDays(3);
  assert.ok(sim.fields.fire.some((x) => x > 0) && sim.fields.smoke.some((x) => x > 0.01));
  checkThreats(sim, ev);
  sim.stepDays(160);
  assert.ok(ev.params.areaKm2 > 80 && ev.params.areaKm2 < 60000, `${ev.params.areaKm2} km²`);
  assert.ok(seen.includes('peak') && ['recovery', 'ended'].includes(ev.phase));
  assert.ok(sim.fields.burned.some((x) => x > 0));
  assert.ok(sim.fields.fire.every((x) => x === 0), 'the fire is out');
});

test('floods of every kind: forecast, crest, drain', { skip }, () => {
  for (const [params, lat, lon] of [
    [{ kind: 'river', depthM: 4 }, 47.6, 18.9], [{ kind: 'flash' }, 50.5, 7], [{ kind: 'coastal', depthM: 3 }, 51.9, 4.4], [{ kind: 'dam', depthM: 8 }, 30.8, 111],
  ]) {
    const sim = make({ natural: false, date: '2030-06-01T00:00:00Z' });
    const ev = sim.spawn('flood', params, { lat, lon });
    const seen = phasesOf(sim, ev);
    checkThreats(sim, ev);
    assert.ok(ev.threats.length >= 1, params.kind);
    let max = 0;
    for (let d = 0; d < 40; d++) { sim.stepDays(1); max = Math.max(max, ...sim.fields.flood); }
    assert.ok(max > 0.5 * ev.params.depthM && max <= ev.params.depthM + 0.01, `${params.kind}: ${max} m`);
    assert.ok(inOrder(seen) && seen.includes('peak') && seen.includes('decay'), `${params.kind}: ${seen}`);
    assert.ok(ev.params.areaKm2 > 0 && ev.impact.displaced > 0);
    assert.ok(sim.fields.flood.every((x) => x < 0.05), 'the water is gone');
    assert.deepEqual(badNumbers(sim), []);
  }
});

test('standing water put into the field by others drains away', { skip }, () => {
  const sim = make({ natural: false });
  const i = sim.world.grid.index(38.3, 141);
  sim.fields.flood[i] = 6;
  sim.stepDays(3);
  assert.ok(sim.fields.flood[i] < 3 && sim.fields.flood[i] > 0);
  sim.stepDays(20);
  assert.equal(sim.fields.flood[i], 0);
  assert.equal(ofType(sim, 'flood').length, 0, 'no storm, no flood event');
});

test('thunderstorm, tornadoes and lightning; lightning sets dry fuel on fire', { skip }, () => {
  const sim = make({ natural: false, date: '2030-07-20T00:00:00Z' });
  const ts = sim.spawn('thunderstorm', { gustMs: 45, hailCm: 7, rainMmH: 100, radiusKm: 200 }, { lat: 47, lon: 18 });
  const to = sim.spawn('tornado_outbreak', { maxEf: 5, count: 60 }, { lat: 35.4, lon: -97.5 });
  const li = sim.spawn('lightning_strike', { effect: 'ignition' }, { lat: 40, lon: -7.8 });
  const seen = phasesOf(sim, ts);
  checkThreats(sim, ts); checkThreats(sim, to);
  assert.ok(ts.threats.length > 0);
  const fire = ofType(sim, 'wildfire');
  assert.ok(fire.length === 1 && fire[0].causeId === li.id && fire[0].params.ignition === 'lightning');
  sim.stepDays(2);
  assert.ok(inOrder(seen) && seen.includes('peak'), seen.join());
  assert.ok(ts.params.strikes > 1000);
  assert.ok(to.impact.deaths > 1 && to.impact.deaths < 5000, `${to.impact.deaths}`);
});

test('every type can be spawned without any parameter or place', { skip }, () => {
  const sim = make({ natural: false, date: '2030-07-01T00:00:00Z' });
  for (const type of ['tropical_cyclone', 'tornado_outbreak', 'thunderstorm', 'lightning_strike', 'heatwave', 'cold_wave', 'blizzard', 'drought', 'wildfire', 'flood', 'climate_shift']) {
    const ev = sim.spawn(type, {}, {});
    if (type !== 'blizzard') assert.ok(ev, type);
    if (ev) assert.ok(Number.isFinite(ev.lat) && Number.isFinite(ev.lon));
  }
  sim.stepDays(5);
  sim.serialize();
});
