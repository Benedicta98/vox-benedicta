import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../../sim/core/engine.js';
import { localScene, terrainMessage, eventEffects, validateMessage, EFFECT_KINDS, CAMERA_MODES } from '../../sim/bridge/protocol.js';
import { cycloneWind, estimateMmi, auroraIntensity } from '../../sim/bridge/effects.js';
import { EVENT_TYPES } from '../../sim/core/event-types.js';
import { syntheticWorld, mkFloodSim, wire, FLOOD_AT } from './helpers.js';

const world = syntheticWorld();
/** A bare simulation without any module: events are created directly in the store. */
const bare = () => Simulation.create({ world, modules: [], seed: 4, config: { naturalHazards: false } });
const city = (name) => world.cities.findIndex((c) => c.name === name);
const between = (x, lo, hi, what) => assert.ok(x >= lo && x <= hi, `${what}: ${x}`);

test('local scene: a flooded city — place, sun, weather, city state, effects, cameras', () => {
  const sim = mkFloodSim(7, 30, { naturalHazards: false });
  sim.step(42);
  const hash = sim.hash();
  const s = localScene(sim, { cityId: city('Betaburg') });
  assert.equal(sim.hash(), hash, 'read-only');
  assert.deepEqual(validateMessage(s), []);
  assert.equal(JSON.stringify(s), JSON.stringify(localScene(sim, { cityId: city('Betaburg') })));
  assert.equal(s.kind, 'local-scene');
  assert.equal(s.disclaimer.hu, 'Fiktív szimuláció');
  assert.equal(s.source.label, 'TESZTADAT');
  assert.equal(s.origin.nearestCity.name, 'Betaburg');
  assert.ok(s.time.sunLocal.elevationDeg >= -90);
  const c = s.cities[0];
  assert.equal(c.name, 'Betaburg');
  assert.ok(c.damage > 0.1 && c.floodM > 1 && c.displaced > 0 && c.pop < c.popStatic);
  assert.ok(s.ground.floodM > 1);
  assert.equal(s.events.length, 1);
  const fx = s.events[0].effects;
  assert.equal(fx.kind, 'flood');
  assert.equal(fx.phaseWeight, 1);
  assert.equal(fx.values.depthM, 6);
  assert.ok(fx.values.waterM > 1 && fx.values.flowSpeedMs > 0);
  assert.equal(s.focusEventId, s.events[0].id);
  assert.equal(s.subjectCityId, city('Betaburg'));

  assert.deepEqual(s.cameras.map((r) => r.mode), CAMERA_MODES);
  const by = Object.fromEntries(s.cameras.map((r) => [r.mode, r]));
  assert.ok(by.satellite.pos[2] > by.aerial.pos[2] && by.aerial.pos[2] > by.street.pos[2]);
  assert.equal(by.radar.projection, 'orthographic');
  assert.equal(by.news.channel, 'Meridián');
  for (const m of ['radar', 'news']) assert.equal(by[m].disclaimer.hu, 'Fiktív szimuláció', `${m} carries the label`);
  assert.ok(s.cameras.every((r) => r.label.hu && r.label.en && r.pos.every(Number.isFinite) && r.pos[2] >= 1.7));

  // Terrain: a reference by default, inline on request, identical to the terrain message.
  assert.equal(s.terrain.elevationM, undefined);
  const full = localScene(sim, { cityId: city('Betaburg'), terrain: true });
  const patch = terrainMessage(sim, { lat: s.origin.lat, lon: s.origin.lon, radiusKm: s.terrain.radiusKm, samples: s.terrain.n });
  assert.equal(patch.ref, s.terrain.ref);
  assert.deepEqual(wire(full.terrain.elevationM), wire(patch.terrain.elevationM));

  // Elsewhere nothing of the flood is seen; bad places are refused.
  assert.equal(localScene(sim, { lat: -40, lon: -120, radiusKm: 50 }).events.length, 0);
  assert.throws(() => localScene(sim, {}), /Give an event/);
  assert.throws(() => localScene(sim, { cityId: 9999 }), /No city/);
});

test('effects: earthquake — simulated intensity where it exists, an estimate elsewhere', () => {
  const sim = bare();
  const id = city('Betaburg'), at = world.cities[id];
  const ev = sim.events.create('earthquake', { lat: at.lat, lon: at.lon + 0.3, severity: 0.7, radiusKm: 150, phase: 'peak', params: { magnitude: 7.5, depthKm: 15 } });
  const est = eventEffects(sim, ev, { lat: at.lat, lon: at.lon, cityId: id });
  assert.equal(est.values.mmiSimulated, 0);
  between(est.values.mmi, 7, 10.5, 'estimated intensity near a M7.5');
  sim.impact.city(ev, 'shaking', id, 8.4);
  const fx = eventEffects(sim, ev, { lat: at.lat, lon: at.lon, cityId: id });
  assert.equal(fx.values.mmi, 8.4);
  assert.equal(fx.values.mmiSimulated, 1);
  between(fx.values.pgaG, 0.2, 1, 'PGA at MMI 8.4');
  between(fx.values.strongMotionS, 10, 60, 'duration');
  assert.ok(fx.values.sWaveDelayS > fx.values.pWaveDelayS);
  assert.equal(fx.values.shaking, 1);
  sim.step(2);
  assert.equal(eventEffects(sim, ev, { lat: at.lat, lon: at.lon }).values.shaking, 0, 'the shaking is over an hour later');
  assert.ok(estimateMmi(6, 10, 20) > estimateMmi(6, 10, 200));
});

test('effects: tropical cyclone — wind profile, rotation by hemisphere, eye', () => {
  const sim = bare();
  const params = { category: 4, maxWindMs: 62, radiusKm: 300, pressureHpa: 935, headingDeg: 290 };
  const north = sim.events.create('tropical_cyclone', { lat: 18, lon: 130, severity: 0.8, radiusKm: 300, phase: 'peak', params });
  const at = (ev, lat, lon) => eventEffects(sim, ev, { lat, lon }).values;
  const e = at(north, 18, 130.5); // 53 km east of the eye
  between(e.localWindMs, 30, 62, 'inner core wind');
  between(e.localWindFromDeg, 155, 165, 'east of the eye the wind comes from the south-south-east');
  assert.equal(e.rotation, 1);
  assert.equal(at(north, 18, 130).insideEye, 1);
  assert.equal(at(north, 18, 130).localWindMs, 0, 'calm in the eye');
  const south = sim.events.create('tropical_cyclone', { lat: -18, lon: 60, severity: 0.8, radiusKm: 300, phase: 'peak', params });
  const s = at(south, -18, 60.5);
  assert.equal(s.rotation, -1);
  between(s.localWindFromDeg, 15, 25, 'mirrored in the southern hemisphere');
  between(cycloneWind(62, 25, 300, 300), 17, 18, 'gale force at the gale radius');
  assert.ok(cycloneWind(62, 25, 300, 100) > cycloneWind(62, 25, 300, 200));
  // The local wind of the scene is the storm's, and the phase scales the intensity.
  assert.equal(localScene(sim, { lat: 18, lon: 130.5, radiusKm: 100 }).weather.windMs, Math.round(e.localWindMs * 100) / 100);
  const peak = eventEffects(sim, north, { lat: 18, lon: 131 }).intensity;
  sim.events.setPhase(north, 'decay');
  assert.ok(eventEffects(sim, north, { lat: 18, lon: 131 }).intensity < peak);
});

test('effects: volcano, wildfire, tsunami, impact and aurora read the state', () => {
  const sim = bare();
  const lat = 30.2, lon = 25.1, cell = world.grid.index(lat, lon), F = sim.fields;
  const fx = (ev) => eventEffects(sim, ev, { lat, lon });
  F.windU[cell] = 10; F.ashAir[cell] = 0.6; F.ash[cell] = 12; F.fire[cell] = 0.2; F.smoke[cell] = 0.5; F.flood[cell] = 4;
  const v = fx(sim.events.create('volcanic_eruption', { lat, lon, severity: 0.6, phase: 'peak', params: { vei: 5, plumeKm: 25 } })).values;
  assert.equal(v.driftToDeg, 90, 'a west wind carries the plume east');
  between(v.eruptionRateM3s, 2e4, 6e4, 'Mastin rate for a 25 km column');
  assert.ok(Math.abs(v.ashAir - 0.6) < 1e-3 && v.ashMm === 12 && v.erupting === 1);
  const w = fx(sim.events.create('wildfire', { lat, lon, severity: 0.4, phase: 'onset', params: { areaKm2: 100 } }));
  assert.equal(w.intensity, 0.24);
  between(w.values.perimeterKm, 35, 36, 'perimeter of 100 km²');
  assert.equal(w.values.spreadToDeg, 90);
  const ts = sim.events.create('tsunami', { lat: 0, lon: 60, severity: 0.6, phase: 'forecast', params: { sourceAmplitudeM: 6 } });
  sim.step(1);
  between(fx(ts).values.frontRadiusKm, 500, 900, 'an hour of ocean crossing');
  assert.equal(fx(ts).values.waterM, 4);
  const im = fx(sim.events.create('meteor_impact', { lat, lon, severity: 0.9, phase: 'peak', params: { energyMt: 1, diameterM: 60 } })).values;
  between(im.fireballKm, 0.2, 0.5, 'fireball of one megaton');
  assert.equal(im.flash, 1);
  assert.equal(auroraIntensity(1, 47.5), 0);
  assert.ok(auroraIntensity(9, 55) > 0.5 && auroraIntensity(9, 20) === 0);
  // Every catalogue type yields a valid record, also with empty parameters; no key is a leftover.
  for (const type of Object.keys(EVENT_TYPES)) {
    const r = fx(sim.events.create(type, { lat, lon }));
    assert.deepEqual(validateMessage(r), [], type);
    assert.ok(Object.values(r.values).every(Number.isFinite), type);
  }
  for (const type of Object.keys(EFFECT_KINDS)) assert.ok(EVENT_TYPES[type], type);
});
