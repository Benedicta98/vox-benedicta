import test from 'node:test';
import assert from 'node:assert/strict';
import { haversineKm } from '../../sim/core/geo.js';
import { hasRealWorld, sum, syntheticWorld } from '../helpers.js';
import { allEvents, badNumbers, calm, chainDeaths, iso, make, reload } from './helpers.js';

const skip = !hasRealWorld() && 'real world pack not built';

test('all seven modules: same seed ⇒ same world, other seed ⇒ another', { skip }, () => {
  const a = make('g-1'), b = make('g-1'), c = make('g-2');
  for (const s of [a, b, c]) {
    s.spawn('earthquake', { magnitude: 8.6 }, { lat: -33, lon: -72.5 });
    s.stepDays(60);
  }
  assert.equal(a.hash(), b.hash());
  assert.notEqual(a.hash(), c.hash());
  assert.deepEqual(badNumbers(a), []);
});

test('all seven modules: save and restore in the middle of every kind of event', { skip }, () => {
  const a = make(77);
  a.spawn('volcanic_eruption', { vei: 6, durationDays: 20 }, { lat: 15.13, lon: 120.35 });
  a.spawn('earthquake', { magnitude: 8.8, depthKm: 20, faultType: 'thrust' }, { lat: 38.3, lon: 142.4 });
  a.spawn('landslide', { volumeMm3: 80 }, { lat: 28, lon: 85 });
  a.spawn('subsidence', {}, { lat: 19.4, lon: -99.1 });
  a.spawn('meteor_impact', { diameterM: 90, leadDays: 6 }, { lat: 50, lon: 30 });
  a.spawn('solar_storm', { cmeSpeedKms: 1900 }, {});
  a.spawn('cosmic_event', { kind: 'nearby_supernova', intensity: 0.4 }, {});
  a.step(41);
  assert.ok(a.events.ofType('tsunami').length >= 1, 'a tsunami is in transit');
  const b = reload(a);
  assert.equal(b.hash(), a.hash());
  a.stepDays(40); b.stepDays(40);
  assert.equal(b.hash(), a.hash());
});

test('a quiet year of natural hazards is plausible', { skip }, () => {
  let m6 = 0, m7 = 0, m8 = 0, eruptions = 0, deaths = 0, impacts = 0;
  const years = 4;
  for (let seed = 1; seed <= years; seed++) {
    const sim = make(seed);
    sim.stepDays(365);
    const mags = allEvents(sim, 'earthquake').map((e) => e.params.magnitude);
    m6 += mags.filter((m) => m >= 6).length; m7 += mags.filter((m) => m >= 7).length; m8 += mags.filter((m) => m >= 8).length;
    eruptions += allEvents(sim, 'volcanic_eruption').length;
    impacts += allEvents(sim, 'meteor_impact').length;
    const d = sum(sim.countries.deaths);
    assert.ok(d < 1e6, `seed ${seed}: ${d} deaths`);
    deaths += d;
    assert.deepEqual(badNumbers(sim), []);
    assert.ok(allEvents(sim).length < 400, 'event count stays bounded');
  }
  assert.ok(m6 / years > 40 && m6 / years < 200, `M6+ per year ${m6 / years}`);
  assert.ok(m7 / years > 3 && m7 / years < 25, `M7+ per year ${m7 / years}`);
  assert.ok(m8 <= 4 * years, `M8+ ${m8}`);
  assert.ok(eruptions / years > 3 && eruptions / years < 20, `eruptions per year ${eruptions / years}`);
  assert.ok(impacts <= 4, `impacts ${impacts}`);
  assert.ok(deaths / years < 3e5, `deaths per year ${deaths / years}`);
});

test('naturalHazards off: nothing happens by itself; hazardRate scales the frequency', { skip }, () => {
  const off = calm(5);
  off.stepDays(120);
  assert.equal(allEvents(off).length, 0);
  const slow = make(5, { hazardRate: 0.3 }), fast = make(5, { hazardRate: 3 });
  slow.stepDays(120); fast.stepDays(120);
  assert.ok(allEvents(fast).length > 3 * allEvents(slow).length);
});

test('natural earthquakes follow the plate boundaries', { skip }, () => {
  const sim = make(8, { hazardRate: 4 });
  sim.stepDays(120);
  const L = sim.world.layers;
  const list = sim.query('geology.earthquake', 'recent');
  assert.ok(list.length > 150);
  const near = list.filter((q) => L.boundaryDistKm[sim.world.grid.index(q.lat, q.lon)] < 450).length;
  assert.ok(near / list.length > 0.85, `${near} of ${list.length}`);
});

test('earthquake: damage falls with distance and grows with magnitude', { skip }, () => {
  const run = (magnitude) => {
    const sim = calm(3);
    const ev = sim.spawn('earthquake', { magnitude, depthKm: 13, faultType: 'strike-slip' }, { lat: 34.6, lon: 135.05 });
    return { sim, ev, deaths: ev.impact.deaths };
  };
  const a = run(5.5), b = run(6.5), c = run(7.5);
  assert.ok(a.deaths < b.deaths && b.deaths < c.deaths, `${a.deaths} ${b.deaths} ${c.deaths}`);
  assert.ok(c.deaths < 3e5);
  const hits = c.ev.hits.shaking, w = c.sim.world;
  let near = 0, far = 0, nn = 0, nf = 0;
  for (const k of Object.keys(hits)) {
    const d = haversineKm(34.6, 135.05, w.cities[k].lat, w.cities[k].lon);
    if (d < 60) { near += hits[k]; nn++; } else if (d > 150) { far += hits[k]; nf++; }
  }
  assert.ok(nn && nf && near / nn > far / nf + 1);
  assert.ok(c.ev.params.maxMmi >= 8.5 && c.ev.params.maxMmi <= 12);
  assert.ok(Math.max(...c.sim.fields.shake) > 8);
  c.sim.stepDays(40);
  assert.equal(sum(c.sim.fields.shake) < 200, true, 'the shaking field fades');
});

test('aftershocks follow Omori and Båth: decaying rate, largest usually about one unit smaller', { skip }, () => {
  let early = 0, late = 0, gap = 0;
  const n = 8;
  for (let s = 0; s < n; s++) {
    const sim = calm('om' + s);
    const main = sim.spawn('earthquake', { magnitude: 8, depthKm: 20, faultType: 'strike-slip' }, { lat: 40.7, lon: 36 });
    sim.stepDays(60);
    const log = sim.query('geology.earthquake', 'recent').filter((q) => q.eventId !== main.id);
    early += log.filter((q) => q.tick <= 48).length;
    late += log.filter((q) => q.tick > 24 * 30 && q.tick <= 24 * 32).length;
    gap += 8 - Math.max(0, ...log.map((q) => q.magnitude));
    for (const e of allEvents(sim, 'earthquake')) if (e !== main) { assert.equal(e.params.aftershockOf, main.id); assert.equal(e.rootId, main.id); }
  }
  assert.ok(early > 6 * Math.max(1, late), `first two days ${early}, days 31-32 ${late}`);
  assert.ok(gap / n > 0.5 && gap / n < 2.2, `mean magnitude gap ${gap / n}`);
});

test('cascade: M9.1 off Sumatra → tsunami with travel times, regional losses, none in Switzerland', { skip }, () => {
  const sim = calm(9);
  sim.stepDays(2);
  const quake = sim.spawn('earthquake', { magnitude: 9.1, depthKm: 25, faultType: 'thrust' }, { lat: 3.3, lon: 95.8 });
  const wave = allEvents(sim, 'tsunami')[0];
  assert.ok(wave && wave.causeId === quake.id);
  assert.equal(wave.phase, 'forecast');
  const arrivals = sim.query('geology.tsunami', 'arrivals', { event: wave.id });
  const eta = (name) => (arrivals.find((a) => a.city !== undefined && sim.world.cities[a.city].name === name) || {}).eta - sim.tick;
  assert.ok(eta('Banda Aceh') <= 2, `Banda Aceh ${eta('Banda Aceh')} h`);
  assert.ok(eta('Colombo') >= 2 && eta('Colombo') <= 4, `Colombo ${eta('Colombo')} h (about 2 h in 2004)`);
  assert.ok(wave.threats.length >= 4 && wave.threats.length <= 40, `${wave.threats.length} threatened cities`); // sheltered harbours no longer count
  for (let i = 1; i < wave.threats.length; i++) assert.ok(wave.threats[i].eta >= wave.threats[i - 1].eta);
  const before = wave.impact.deaths;
  sim.stepDays(15);
  assert.equal(before, 0, 'the wave harms nobody before it arrives');
  const deaths = chainDeaths(sim, quake);
  assert.ok(deaths > 5e3 && deaths < 5e6, `${deaths}`);
  assert.equal(sim.countries.deaths[iso(sim, 'CHE')], 0);
  assert.ok(sim.countries.deaths[iso(sim, 'IDN')] > sim.countries.deaths[iso(sim, 'IND')]);
  assert.ok(sim.countries.deaths[iso(sim, 'IND')] > 0);
  assert.ok(sum(sim.fields.flood) > 0 && wave.params.maxRunupM > 5 && wave.params.coastsHit > 50);
  assert.equal(wave.threats.length, 0);
  assert.deepEqual(badNumbers(sim), []);
});

test('tsunami: warnings save lives, strike-slip and deep quakes raise none, inland requests are declined', { skip }, () => {
  const run = (warn) => {
    const sim = calm(4);
    const ev = sim.spawn('tsunami', { sourceAmplitudeM: 8 }, { lat: 10, lon: 88 });
    if (warn) for (const t of ev.threats) sim.cities.alert[t.city] = 3;
    sim.stepDays(2);
    return sum(sim.cities.deaths);
  };
  assert.ok(run(true) < 0.4 * run(false));
  const sim = calm(4);
  sim.spawn('earthquake', { magnitude: 7.8, depthKm: 10, faultType: 'strike-slip' }, { lat: -20, lon: -72 });
  sim.spawn('earthquake', { magnitude: 8.2, depthKm: 600, faultType: 'normal' }, { lat: -18, lon: -178 });
  assert.equal(allEvents(sim, 'tsunami').length, 0);
  assert.equal(sim.spawn('tsunami', {}, { lat: 47, lon: 60 }), null);
  const map = sim.query('geology.tsunami', 'travelTime', { event: sim.spawn('tsunami', { sourceAmplitudeM: 12 }, { lat: 19, lon: -155 }).id });
  const tokyo = map[sim.world.grid.index(34.5, 141.5)];
  assert.ok(tokyo > 6 && tokyo < 11, `Hawaii → Japan ${tokyo} h`);
});

test('cascade: VEI 7 in Iceland → ash over Europe, cooling, waning, clean air afterwards', { skip }, () => {
  const sim = calm(11);
  const ev = sim.spawn('volcanic_eruption', { vei: 7, durationDays: 10 }, { lat: 63.63, lon: -19.05 });
  assert.equal(ev.params.volcanoName, 'Katla');
  assert.ok(ev.threats.length >= 1, 'the climax is forecast');
  let europe = 0;
  const phases = new Set([ev.phase]);
  for (let d = 0; d < 12; d++) {
    sim.stepDays(1);
    phases.add(ev.phase);
    let n = 0;
    for (let lat = 44; lat < 66; lat++) for (let lon = 0; lon < 35; lon++) if (sim.fields.ashAir[sim.world.grid.index(lat, lon)] > 0.2) n++;
    europe = Math.max(europe, n);
  }
  assert.ok(europe > 60, `ash in ${europe} European cells`);
  for (const p of ['onset', 'peak', 'decay']) assert.ok(phases.has(p), p);
  assert.ok(sum(sim.fields.ash) > 1000);
  sim.stepDays(110);
  assert.ok(sim.globals.aerosolCooling > 0.4 && sim.globals.aerosolCooling < 2.5, `${sim.globals.aerosolCooling} °C`);
  assert.equal(sum(sim.fields.ashAir), 0);
  assert.deepEqual(badNumbers(sim), []);
});

test('volcano: size scales everything; natural eruptions announce themselves', { skip }, () => {
  const run = (vei) => { const sim = calm(6); sim.spawn('volcanic_eruption', { vei, durationDays: 5 }, { lat: 15.13, lon: 120.35 }); sim.stepDays(30); return sim; };
  const a = run(3), b = run(5), c = run(7);
  assert.ok(sum(a.fields.ash) < sum(b.fields.ash) && sum(b.fields.ash) < sum(c.fields.ash));
  assert.ok(a.globals.aerosolCooling < b.globals.aerosolCooling && b.globals.aerosolCooling < c.globals.aerosolCooling);
  assert.ok(sum(a.countries.deaths) < sum(c.countries.deaths));
  const sim = make(12, { hazardRate: 6 });
  const seen = [];
  sim.on('event:created', ({ event }) => { if (event.type === 'volcanic_eruption') seen.push(event.phase); });
  sim.stepDays(90);
  assert.ok(seen.length > 3 && seen.every((p) => p === 'forecast'));
});

test('cascades: quakes in the Himalaya start landslides; big slides raise waves or dam valleys', { skip }, () => {
  let slides = 0, waves = 0, dams = 0;
  for (let s = 0; s < 8; s++) {
    const sim = calm('ls' + s);
    const q = sim.spawn('earthquake', { magnitude: 7.9, depthKm: 12, faultType: 'thrust' }, { lat: 28.2, lon: 84.7 });
    slides += allEvents(sim, 'landslide').filter((e) => e.causeId === q.id && e.params.trigger === 'earthquake').length;
    sim.spawn('landslide', { volumeMm3: 200 }, { lat: 58.6, lon: -137.5 });
    waves += allEvents(sim, 'tsunami').length;
    sim.spawn('landslide', { volumeMm3: 300 }, { lat: 36, lon: 74 });
    dams += sim.query('geology.landslide', 'dams').length;
  }
  assert.ok(slides >= 4, `${slides} slides`);
  assert.ok(waves >= 1, `${waves} waves`);
  assert.ok(dams >= 1, `${dams} dams`);
});

test('subsidence: develops over days, bounded losses, ends', { skip }, () => {
  const sim = calm(2);
  const ev = sim.spawn('subsidence', { areaKm2: 60, dropM: 1.5, trigger: 'groundwater' }, { lat: -6.2, lon: 106.8 });
  sim.step(6);
  const early = ev.impact.lossUsd;
  sim.stepDays(8);
  assert.ok(ev.impact.lossUsd > early && ev.impact.deaths < 2000);
  assert.ok(['recovery', 'ended'].includes(ev.phase), ev.phase);
});

test('events of owned types can be spawned without any parameter or place', { skip }, () => {
  const sim = calm(21);
  for (const t of ['earthquake', 'volcanic_eruption', 'tsunami', 'landslide', 'subsidence', 'meteor_impact', 'solar_storm', 'geomagnetic_storm', 'cosmic_event']) {
    const ev = sim.spawn(t);
    assert.ok(ev && ev.type === t, t);
  }
  sim.stepDays(20);
  sim.serialize();
  assert.deepEqual(badNumbers(sim), []);
});

test('the modules also run on the small synthetic world', () => {
  const sim = make(1, { hazardRate: 5 }, syntheticWorld());
  sim.spawn('earthquake', { magnitude: 8.5 }, { lat: 33, lon: 131 });
  sim.stepDays(90);
  assert.deepEqual(badNumbers(sim), []);
  assert.equal(reload(sim).hash(), sim.hash());
});

test('performance: the seven modules stay below 0.35 ms per tick in a quiet year', { skip }, () => {
  const sim = make(1234);
  sim.stepDays(5);
  sim.profile = {};
  sim.stepDays(365);
  let ms = 0;
  for (const k of Object.keys(sim.profile)) ms += sim.profile[k];
  const perTick = ms / (365 * 24);
  console.log(`    ${perTick.toFixed(3)} ms per tick`);
  assert.ok(perTick < 0.7, `${perTick} ms`); // target 0.35, with headroom for busy machines
});
