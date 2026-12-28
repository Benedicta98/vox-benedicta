// A quiet year of all atmosphere modules on the real world.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allEvents, badNumbers, deathsOf, make, ofType, restore, skip } from './helpers.js';

let year = null;
function quietYear() {
  if (!year) {
    year = make({ seed: 21 });
    year.profile = {};
    year.stepDays(365);
  }
  return year;
}
const month = (sim, e) => new Date(sim.state.startEpochMs + e.startTick * 3600000).getUTCMonth();

test('determinism: same seed, same world — another seed, another one', { skip }, () => {
  const a = make({ seed: 3, date: '2030-08-01T00:00:00Z' }), b = make({ seed: 3, date: '2030-08-01T00:00:00Z' }), c = make({ seed: 4, date: '2030-08-01T00:00:00Z' });
  for (const s of [a, b, c]) s.stepDays(50);
  assert.equal(a.hash(), b.hash());
  assert.notEqual(a.hash(), c.hash());
});

test('save and restore continue exactly, with every kind of event running', { skip }, () => {
  const a = make({ seed: 8, date: '2030-07-10T00:00:00Z' });
  a.spawn('tropical_cyclone', { category: 4 }, { lat: 18, lon: 135 });
  a.spawn('heatwave', {}, { lat: 45, lon: 5 });
  a.spawn('drought', {}, { lat: 40, lon: -98 });
  a.spawn('wildfire', {}, { lat: 40, lon: -8 });
  a.spawn('flood', {}, { lat: 23, lon: 90 });
  a.spawn('thunderstorm', {}, { lat: 47, lon: 19 });
  a.spawn('tornado_outbreak', {}, { lat: 36, lon: -97 });
  a.spawn('cold_wave', {}, { lat: -33, lon: -60 });
  a.spawn('climate_shift', {}, {});
  a.step(61);                                    // not on a day boundary
  const b = restore(a.serialize());
  assert.equal(b.hash(), a.hash());
  a.stepDays(20); b.stepDays(20);
  assert.equal(b.hash(), a.hash());
});

test('tropical cyclones: number, basins, seasons and strength', { skip }, () => {
  const sim = quietYear(), tc = ofType(sim, 'tropical_cyclone');
  assert.ok(tc.length >= 55 && tc.length <= 115, `${tc.length} storms`);
  const basin = {};
  for (const e of tc) basin[e.data.basin] = (basin[e.data.basin] || 0) + 1;
  assert.ok(basin.WP > (basin.NI || 0), 'the north-west Pacific is busier than the north Indian Ocean');
  assert.ok(Object.keys(basin).length >= 6, JSON.stringify(basin));
  const nh = tc.filter((e) => e.lat > 0), sh = tc.filter((e) => e.lat < 0);
  assert.ok(nh.length > sh.length);
  const inSeason = nh.filter((e) => month(sim, e) >= 5 && month(sim, e) <= 10).length;
  assert.ok(inSeason / nh.length > 0.5, 'northern storms peak from June to November');
  assert.ok(sh.every((e) => { const m = month(sim, e); return m <= 5 || m >= 9; }), 'southern storms come in the southern summer half-year');
  const strong = tc.filter((e) => e.data.maxCategory >= 4).length;
  assert.ok(strong >= 2 && strong <= 30, `${strong} of category 4–5`);
  assert.ok(tc.every((e) => e.data.track.length > 1));
});

test('heat, cold, snow, water: right season and hemisphere, plausible numbers', { skip }, () => {
  const sim = quietYear();
  const hw = ofType(sim, 'heatwave'), cw = ofType(sim, 'cold_wave'), bz = ofType(sim, 'blizzard');
  assert.ok(hw.length >= 8 && hw.length <= 90, `${hw.length} heatwaves`);
  for (const e of hw) if (Math.abs(e.lat) > 32) {
    const m = month(sim, e);
    assert.ok(e.lat > 0 ? m >= 4 && m <= 8 : m >= 10 || m <= 2, `heatwave at ${e.lat.toFixed(0)}° in month ${m + 1}`);
  }
  assert.ok(cw.length >= 1 && cw.length <= 60, `${cw.length} cold waves`);
  for (const e of cw) if (Math.abs(e.lat) > 32) assert.ok(e.lat > 0 ? month(sim, e) >= 9 || month(sim, e) <= 3 : month(sim, e) >= 4 && month(sim, e) <= 9);
  assert.ok(bz.length >= 5 && bz.length <= 90, `${bz.length} blizzards`);
  const fl = ofType(sim, 'flood'), dr = ofType(sim, 'drought');
  assert.ok(fl.length >= 50 && fl.length <= 350, `${fl.length} floods`);
  assert.ok(fl.some((e) => e.params.kind === 'river') && fl.some((e) => e.params.kind === 'flash'));
  assert.ok(fl.some((e) => e.causeId >= 0), 'storms cause floods');
  assert.ok(dr.length >= 4 && dr.length <= 60, `${dr.length} droughts`);
  const wf = ofType(sim, 'wildfire');
  assert.ok(wf.length >= 80 && wf.length <= 900, `${wf.length} fires`);
});

test('losses stay plausible and local, no invalid numbers', { skip }, () => {
  const sim = quietYear();
  assert.deepEqual(badNumbers(sim), []);
  const deaths = deathsOf(allEvents(sim));
  assert.ok(deaths > 1000 && deaths < 3e5, `weather deaths ${Math.round(deaths)}`);
  for (let k = 0; k < sim.countries.pop.length; k++) {
    if (sim.world.countries[k].pop > 1e6) assert.ok(sim.countries.deaths[k] < 0.004 * sim.world.countries[k].pop, sim.world.countries[k].name);
  }
  for (const f of ['soil', 'fire', 'burned', 'smoke', 'cropStress']) assert.ok(sim.fields[f].every((x) => x >= 0 && x <= 1), f);
  assert.ok(sim.fields.flood.every((x) => x >= 0 && x < 20));
  for (const e of allEvents(sim)) assert.ok(e.severity >= 0 && e.severity <= 1 && Math.abs(e.lat) <= 90 && e.lon >= -180 && e.lon < 180.0001, `${e.type} ${e.lat} ${e.lon}`);
});

test('performance: the seven modules fit the budget', { skip }, () => {
  const sim = quietYear(), ms = Object.values(sim.profile).reduce((a, b) => a + b, 0) / (365 * 24);
  console.log(`    ${ms.toFixed(3)} ms per tick: ` + Object.entries(sim.profile).map(([k, v]) => `${k.split('.')[1]} ${(v / 8760).toFixed(3)}`).join(', '));
  // the target is 0.6 ms on a free machine; the assertion allows for busy ones
  assert.ok(ms < 1.8);
});

test('natural hazards follow the configuration', { skip }, () => {
  const off = make({ natural: false, date: '2030-07-01T00:00:00Z' });
  off.stepDays(60);
  assert.equal(allEvents(off).length, 0);
  const few = make({ config: { hazardRate: 0.25 }, date: '2030-07-01T00:00:00Z' }), many = make({ config: { hazardRate: 3 }, date: '2030-07-01T00:00:00Z' });
  few.stepDays(60); many.stepDays(60);
  assert.ok(allEvents(many).length > 3 * allEvents(few).length, `${allEvents(few).length} → ${allEvents(many).length}`);
});
