import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../../sim/core/engine.js';
import { Timeline } from '../../sim/core/timeline.js';
import { sceneDescriptor, SCENE_FORMAT, SCENE_VERSION, validateMessage } from '../../sim/bridge/protocol.js';
import { toLocalKm, fromLocalKm, sampleLayer } from '../../sim/bridge/scene.js';
import { replaySave, verifySave, sceneFromSave, sceneFromTimeline, sceneWindow, simAtTick } from '../../sim/bridge/replay.js';
import { mkSim, mkFloodSim, syntheticWorld, modules, wire, FLOOD_AT } from './helpers.js';

const world = syntheticWorld();

/** A finished run with one flood (event id 1 when natural hazards are off). */
function finishedRun(config = { naturalHazards: false }) {
  const sim = mkFloodSim(7, 30, config);
  sim.step(200);
  const save = wire(sim.serialize());
  const flood = [...sim.events.archive, ...sim.events.active].find((e) => e.type === 'flood');
  return { sim, save, floodId: flood.id };
}

function assertTracks(scene) {
  const T = scene.track, n = scene.time.frames;
  assert.equal(T.ticks.length, n);
  const check = (arr, name) => {
    assert.equal(arr.length, n, `${name} has one value per frame`);
  };
  for (const k of Object.keys(T.sun)) check(T.sun[k], `sun.${k}`);
  for (const k of ['active', 'phase', 'lat', 'lon', 'eastKm', 'northKm', 'radiusKm', 'severity']) check(T.event[k], `event.${k}`);
  for (const k of Object.keys(T.event.params)) check(T.event.params[k], `event.params.${k}`);
  for (const k of Object.keys(T.event.impact)) check(T.event.impact[k], `event.impact.${k}`);
  for (const f of Object.keys(T.fields)) for (const k of ['centre', 'mean', 'max']) check(T.fields[f][k], `fields.${f}.${k}`);
  for (const id of Object.keys(T.cities)) for (const k of Object.keys(T.cities[id])) check(T.cities[id][k], `cities.${id}.${k}`);
  check(T.effects.intensity, 'effects.intensity');
  for (const k of Object.keys(T.effects.values)) check(T.effects.values[k], `effects.values.${k}`);
  for (const k of Object.keys(T.globals)) check(T.globals[k], `globals.${k}`);
}

test('scene: descriptor of a flood — place, terrain, cities, monotonic time keys, bounded size', () => {
  const { save, floodId } = finishedRun();
  const scene = sceneFromSave(save, { world, modules, eventId: floodId });
  assert.deepEqual(validateMessage(scene), []);
  assert.equal(scene.kind, 'scene');
  assert.equal(scene.format, SCENE_FORMAT);
  assert.equal(scene.version, SCENE_VERSION);
  assert.equal(scene.disclaimer.en, 'Fictional simulation');
  assert.equal(scene.generator.seed, '7');

  // Place.
  assert.ok(Math.abs(scene.origin.lat - FLOOD_AT.lat) < 0.01 && Math.abs(scene.origin.lon - FLOOD_AT.lon) < 1.1);
  assert.equal(scene.origin.radiusKm, 375);
  assert.equal(scene.origin.country.iso3, 'BBB');
  assert.equal(scene.origin.nearestCity.name, 'Betaburg');
  assert.equal(scene.origin.offshore, false);

  // Time keys: strictly increasing, from the start of the window to its end.
  const { fromTick, toTick, frames, sampleEvery } = scene.time;
  assert.equal(fromTick, 24, 'six hours of lead before the flood starts at tick 30');
  assert.equal(toTick, 78, 'until the flood ends');
  assert.equal(sampleEvery, 1);
  assert.equal(frames, toTick - fromTick + 1);
  const ticks = scene.track.ticks;
  assert.equal(ticks[0], fromTick);
  assert.equal(ticks[ticks.length - 1], toTick);
  for (let i = 1; i < ticks.length; i++) assert.ok(ticks[i] > ticks[i - 1], 'ticks strictly increase');
  assert.equal(scene.time.startDate, '2030-01-02T00:00:00.000Z');
  assertTracks(scene);

  // Terrain patch: n × n samples, land everywhere here, elevation from the world grid.
  const tp = scene.terrain;
  assert.equal(tp.n, 33);
  assert.equal(tp.elevationM.length, 33 * 33);
  assert.equal(tp.land.length, 33 * 33);
  assert.equal(tp.sizeKm, 750);
  assert.ok(tp.elevationM.every((e) => Number.isInteger(e) && e >= tp.minM && e <= tp.maxM));
  assert.ok(tp.minM >= 100 && tp.maxM <= 2700, `ridge country: ${tp.minM}..${tp.maxM}`);
  assert.ok(tp.land.every((v) => v === 1));
  assert.ok(tp.detail.sourceCellKm > 100);

  // Cities with populations and local coordinates.
  assert.equal(scene.cities.length, 1);
  const city = scene.cities[0];
  assert.equal(city.name, 'Betaburg');
  assert.equal(city.pop, 7e6);
  assert.ok(Math.hypot(city.eastKm, city.northKm) <= 375 && Math.abs(Math.hypot(city.eastKm, city.northKm) - city.distKm) < 2);

  // Sun: sane angles, and it does rise and set over 54 hours.
  const sun = scene.track.sun;
  assert.ok(sun.elevationDeg.every((e) => e >= -90 && e <= 90));
  assert.ok(sun.azimuthDeg.every((a) => a >= 0 && a < 360));
  assert.ok(Math.max(...sun.elevationDeg) > 20 && Math.min(...sun.elevationDeg) < -20);

  // Bounded size.
  assert.ok(JSON.stringify(scene).length < 80000, `scene is ${JSON.stringify(scene).length} bytes`);
});

test('scene: the hazard and its consequences are keyframed', () => {
  const { save, floodId } = finishedRun();
  const scene = sceneFromSave(save, { world, modules, eventId: floodId });
  const E = scene.track.event, ticks = scene.track.ticks;
  const at = (tick) => ticks.indexOf(tick);
  assert.equal(scene.event.id, floodId);
  assert.equal(scene.event.type, 'flood');
  assert.equal(scene.event.label.hu, 'Árvíz');
  assert.equal(scene.event.endTick, 78);
  // Before the event exists, during, after.
  assert.equal(E.phase[at(29)], 'none');
  assert.equal(E.active[at(29)], 0);
  assert.equal(E.phase[at(30)], 'forecast');
  assert.equal(E.active[at(30)], 1);
  assert.equal(E.phase[at(42)], 'peak');
  assert.equal(E.phase[at(60)], 'decay');
  assert.equal(E.phase[at(78)], 'ended');
  assert.equal(E.active[at(78)], 0);
  // Parameters: depth rises to the crest and falls again; radius constant; the centre drifts east.
  const depth = E.params.depthM;
  assert.equal(depth[at(29)], 0);
  assert.equal(depth[at(42)], 6);
  assert.ok(depth[at(36)] > 2 && depth[at(36)] < 4 && depth[at(70)] < 2);
  assert.equal(E.radiusKm[at(50)], 300);
  assert.ok(E.eastKm[at(77)] > E.eastKm[at(31)] + 50);
  assert.ok(Math.max(...E.severity) > 0.5 && E.severity[at(29)] === 0);
  // Impact accumulates and never decreases.
  for (let i = 1; i < ticks.length; i++) assert.ok(E.impact.deaths[i] >= E.impact.deaths[i - 1]);
  assert.ok(E.impact.deaths[ticks.length - 1] > 1000);
  // Local field values.
  const flood = scene.track.fields.flood;
  assert.equal(flood.max[at(29)], 0);
  assert.ok(flood.max[at(42)] > 5 && flood.centre[at(42)] > 3 && flood.mean[at(42)] > 0.5);
  assert.ok(flood.max[at(42)] >= flood.mean[at(42)]);
  assert.equal(flood.max[at(78)], 0);
  // City consequences.
  const c = scene.track.cities[scene.cities[0].id];
  assert.equal(c.damage[at(30)], 0);
  assert.ok(c.damage[at(78)] > 0.5);
  for (let i = 1; i < ticks.length; i++) assert.ok(c.damage[i] >= c.damage[i - 1] && c.pop[i] <= c.pop[i - 1]);
  assert.ok(c.deaths[at(78)] > 1000 && c.displaced[at(78)] > 1e5);
  assert.deepEqual(Object.keys(c), ['pop', 'deaths', 'injured', 'displaced', 'evacuated', 'alert', 'damage', 'power', 'comms', 'water', 'transport', 'health', 'floodM', 'fire', 'smoke', 'ashMm']);
  assert.ok(c.floodM[at(42)] > 1 && c.floodM[at(29)] === 0);
  // Effect parameters of the flood controller.
  const fx = scene.track.effects;
  assert.equal(fx.kind, 'flood');
  assert.equal(fx.values.depthM[at(42)], 6);
  assert.ok(fx.intensity[at(42)] > fx.intensity[at(60)] && fx.intensity[at(29)] === 0 && fx.intensity[at(78)] === 0);
  // Key moments.
  assert.ok(scene.moments.some((m) => m.k === 'crest' && m.t === 42 && m.data.depthM === 6));
  assert.deepEqual(scene.moments.filter((m) => m.k === 'phase').map((m) => m.data.to), ['forecast', 'onset', 'peak', 'decay', 'ended']);
  for (let i = 1; i < scene.moments.length; i++) assert.ok(scene.moments[i].t >= scene.moments[i - 1].t);
});

test('scene: suggested shots cover the window with data-derived cameras', () => {
  const { save, floodId } = finishedRun();
  const scene = sceneFromSave(save, { world, modules, eventId: floodId });
  const shots = scene.shots;
  assert.deepEqual(shots.map((s) => s.kind), ['satellite', 'radar', 'street', 'aerial', 'news']);
  assert.equal(shots[0].fromTick, scene.time.fromTick);
  assert.equal(shots[shots.length - 1].toTick, scene.time.toTick);
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    assert.ok(s.toTick > s.fromTick, `${s.kind} has a duration`);
    if (i > 0) assert.equal(s.fromTick, shots[i - 1].toTick, 'camera cuts are contiguous');
    assert.ok(s.heroTick >= s.fromTick && s.heroTick <= s.toTick);
    assert.ok(s.lens.focalLengthMm > 0);
    assert.ok(s.keys.length >= 2);
    assert.equal(s.keys[0].tick, s.fromTick);
    assert.equal(s.keys[s.keys.length - 1].tick, s.toTick);
    for (let k = 0; k < s.keys.length; k++) {
      const key = s.keys[k];
      if (k > 0) assert.ok(key.tick >= s.keys[k - 1].tick);
      assert.equal(key.pos.length, 3); assert.equal(key.lookAt.length, 3);
      assert.ok(key.pos[2] > key.lookAt[2] - 20, 'the camera is not underground relative to its target');
    }
  }
  const by = Object.fromEntries(shots.map((s) => [s.kind, s]));
  const city = scene.cities[0];
  // Satellite: far above, over the hazard.
  assert.ok(by.satellite.keys[0].pos[2] > 500e3);
  assert.ok(by.satellite.keys[1].pos[2] < by.satellite.keys[0].pos[2], 'pushes in');
  // Street: at eye level in the worst-hit city, while its damage rises fastest.
  assert.equal(by.street.cityId, city.id);
  assert.equal(by.street.reason, 'steepest_damage_rise');
  assert.ok(Math.hypot(by.street.keys[0].pos[0] - city.eastKm, by.street.keys[0].pos[1] - city.northKm) < 0.05);
  assert.equal(by.street.heightAboveGroundM, 1.7);
  const dmg = scene.track.cities[city.id].damage, ticks = scene.track.ticks;
  const fHero = ticks.indexOf(by.street.heroTick);
  assert.ok(dmg[fHero] - dmg[fHero - 1] > 0.05, 'the street shot contains the moment the city is hit');
  // Aerial orbit: contains the peak of the event, sweeps around its target.
  const fPeak = scene.track.event.severity.indexOf(Math.max(...scene.track.event.severity));
  assert.ok(ticks[fPeak] >= by.aerial.fromTick - 1 && ticks[fPeak] <= by.aerial.toTick);
  assert.equal(by.aerial.keys.length, 5);
  for (const k of by.aerial.keys) {
    const d = Math.hypot(k.pos[0] - by.aerial.target.eastKm, k.pos[1] - by.aerial.target.northKm);
    assert.ok(Math.abs(d - by.aerial.orbit.radiusKm) < 0.01);
  }
  // Radar only for atmospheric events; news carries language-free caption facts.
  assert.deepEqual(by.radar.overlay, ['precip', 'windSpeed']);
  assert.equal(by.radar.projection, 'orthographic');
  assert.equal(by.news.lowerThird.place.name, 'Betaburg');
  assert.equal(by.news.lowerThird.eventType, 'flood');
  assert.ok(by.news.lowerThird.facts.eventDeaths > 1000 && by.news.lowerThird.facts.cityDamage > 0.5);
  assert.equal(by.news.lowerThird.disclaimer.hu, 'Fiktív szimuláció');
});

test('scene: deterministic, and identical from a save, a timeline or a simulation at the start tick', () => {
  const { save, floodId } = finishedRun({});
  const a = sceneFromSave(save, { world, modules, eventId: floodId, sampleEvery: 2 });
  const b = sceneFromSave(save, { world, modules, eventId: floodId, sampleEvery: 2 });
  assert.equal(JSON.stringify(a), JSON.stringify(b));

  // Directly: a simulation standing at fromTick. It is not modified.
  const sim = mkFloodSim(7, 30, {});
  sim.step(a.time.fromTick);
  const before = sim.hash();
  const direct = sceneDescriptor(sim, { eventId: floodId, lat: a.origin.lat, lon: a.origin.lon, radiusKm: a.origin.radiusKm, toTick: a.time.toTick, sampleEvery: 2 });
  assert.equal(sim.hash(), before, 'sceneDescriptor works on a private copy');
  assert.equal(sim.tick, a.time.fromTick);
  assert.equal(JSON.stringify(direct), JSON.stringify(a));
  // mutate: true steps the given simulation instead.
  sceneDescriptor(sim, { lat: 0, lon: 0, toTick: sim.tick + 5, mutate: true });
  assert.equal(sim.tick, a.time.fromTick + 5);

  // Timeline: seek-free, the timeline's own simulation stays where it is.
  const tl = new Timeline({ sim: mkFloodSim(7, 30, {}), keyframeDays: 2 });
  tl.advance(200);
  const tlHash = tl.sim.hash();
  const viaTimeline = sceneFromTimeline(tl, { eventId: floodId, sampleEvery: 2 });
  assert.equal(JSON.stringify(viaTimeline), JSON.stringify(a));
  assert.equal(tl.sim.tick, 200);
  assert.equal(tl.sim.hash(), tlHash);
  assert.equal(simAtTick(tl, 120).tick, 120);

  // A simulation that is already past the window cannot produce it.
  const late = mkFloodSim(7, 30, {});
  late.step(100);
  assert.throws(() => sceneDescriptor(late, { lat: 30, lon: 25, fromTick: 24, toTick: 78 }), /seek or replay/);
  assert.throws(() => sceneDescriptor(late, { eventId: 9999 }), /lat\/lon/);
  assert.throws(() => sceneDescriptor(late, { lat: 0, lon: 0, toTick: late.tick }), /toTick/);
});

test('scene: long windows are resampled to stay within the frame budget', () => {
  const sim = mkSim(3);
  const scene = sceneDescriptor(sim, { lat: 30.2, lon: -5.3, radiusKm: 1500, fromTick: 0, toTick: 2000, maxFrames: 50, terrainSamples: 9, maxCities: 3 });
  assert.deepEqual(validateMessage(scene), []);
  assert.ok(scene.time.frames <= 50 && scene.time.frames >= 40);
  assert.ok(scene.time.sampleEvery >= 41);
  const ticks = scene.track.ticks;
  assert.equal(ticks[0], 0);
  assert.equal(ticks[ticks.length - 1], 2000);
  for (let i = 1; i < ticks.length; i++) assert.ok(ticks[i] > ticks[i - 1]);
  assertTracks(scene);
  assert.equal(scene.terrain.elevationM.length, 81);
  assert.ok(scene.cities.length <= 3 && scene.cities[0].name === 'Alphaville');
  assert.equal(scene.event, null, 'a place-only scene has no focus event');
  assert.ok(scene.track.event.active.every((a) => a === 0));
  // Toy earthquakes that reach the scene are tracked as related events.
  assert.ok(scene.related.length >= 1 && scene.related.length <= 12);
  for (const r of scene.related) {
    assert.equal(r.type, 'earthquake');
    assert.equal(r.frames.length, r.severity.length);
    for (let i = 1; i < r.frames.length; i++) assert.ok(r.frames[i] > r.frames[i - 1]);
  }
  // No radar shot without weather; shots still cover the window.
  assert.deepEqual(scene.shots.map((s) => s.kind).sort(), ['aerial', 'news', 'satellite', 'street']);
  assert.equal(scene.shots[0].fromTick, 0);
  assert.equal(scene.shots[scene.shots.length - 1].toTick, 2000);
  // Hard caps.
  const tiny = sceneDescriptor(sim, { lat: 30.2, lon: -5.3, fromTick: 0, toTick: 3, maxFrames: 1e9, terrainSamples: 1e6, maxCities: 1e6 });
  assert.equal(tiny.terrain.n, 129);
  assert.equal(tiny.time.frames, 4);
  assert.ok(tiny.shots.length >= 1 && tiny.shots.length <= 3);
  for (const s of tiny.shots) assert.ok(s.toTick > s.fromTick);
  assert.equal(tiny.shots[tiny.shots.length - 1].toTick, 3);
});

test('scene: offshore origin — sea terrain and ocean name', () => {
  const sim = mkSim(3, { naturalHazards: false });
  const scene = sceneDescriptor(sim, { lat: 0, lon: 60, radiusKm: 100, toTick: 6 });
  assert.equal(scene.origin.offshore, true);
  assert.equal(scene.origin.ocean.en, 'Indian Ocean');
  assert.ok(scene.terrain.maxM < 0 && scene.terrain.land.every((v) => v === 0));
  assert.equal(scene.cities.length, 0);
  for (const s of scene.shots) for (const k of s.keys) assert.ok(k.pos[2] >= 1.7, 'cameras stay above sea level');
});

test('scene: local coordinates and layer sampling', () => {
  const p = toLocalKm(47.5, 19.05, 47.5, 20.05);
  assert.ok(Math.abs(p.eastKm - 75.1) < 0.5 && Math.abs(p.northKm) < 1e-9);
  const back = fromLocalKm(47.5, 19.05, p.eastKm, 111.195);
  assert.ok(Math.abs(back.lon - 20.05) < 1e-9 && Math.abs(back.lat - 48.5) < 1e-6);
  // Across the antimeridian the short way round is taken.
  assert.ok(Math.abs(toLocalKm(0, 179.5, 0, -179.5).eastKm - 111.195) < 0.01);
  const grid = world.grid, elev = world.layers.elevation;
  // At a cell centre the sample is the cell value; between two cells it is their mean.
  const i = grid.index(30.5, 24.5);
  assert.equal(sampleLayer(grid, elev, 30.5, 24.5), elev[i]);
  assert.ok(Math.abs(sampleLayer(grid, elev, 30.5, 25.0) - (elev[i] + elev[i + 1]) / 2) < 1e-9);
  assert.ok(Number.isFinite(sampleLayer(grid, elev, 89.99, -179.99)) && Number.isFinite(sampleLayer(grid, elev, -89.99, 179.99)));
});

test('replay: a save re-simulates from scratch to the same state, commands included', () => {
  const sim = mkSim(9);
  // Commands queued out of tick order keep their sequence numbers through the replay.
  sim.command('spawn', { eventType: 'flood', lat: 30.4, lon: 25, params: { depthM: 5 } }, { atTick: 90 });
  sim.command('toy:ping', { n: 3 }, { atTick: 20 });
  sim.command('config', { naturalHazards: false }, { atTick: 150 });
  sim.command('spawn', { eventType: 'earthquake', lat: 30, lon: -5, params: { magnitude: 8 } }, { atTick: 400 }); // still pending in the save
  const initialConfig = wire(sim.config);
  sim.step(300);
  const save = wire(sim.serialize({ initialConfig }));
  const res = verifySave(save, { world, modules });
  assert.deepEqual(res, { ok: true, tick: 300, expected: sim.hash(), actual: sim.hash() });
  // Any earlier tick is reachable, and continuing from there meets the original again.
  const mid = replaySave(save, { world, modules, toTick: 120 });
  assert.equal(mid.tick, 120);
  mid.step(180);
  assert.equal(mid.hash(), sim.hash());
  // The pending command survives too.
  const cont = Simulation.restore(save, { world, modules });
  cont.step(150); mid.step(150);
  assert.equal(mid.hash(), cont.hash());
  // Without the recorded initial config the replay diverges here (the config changed mid-run) — and says so.
  const noMeta = wire(sim.serialize());
  assert.equal(verifySave(noMeta, { world, modules }).ok, false);
  assert.equal(verifySave(noMeta, { world, modules, initialConfig }).ok, true);
});

test('replay: scene window follows the event, or its worst-hit city when that is far away', () => {
  const { sim, floodId } = finishedRun();
  const win = sceneWindow(sim, floodId);
  assert.equal(win.fromTick, 24);
  assert.equal(win.toTick, 78);
  assert.equal(win.radiusKm, 375);
  assert.ok(Math.abs(win.lat - 30.4) < 1e-6, 'Betaburg is close: the scene stays on the event');
  assert.deepEqual(sceneWindow(sim, floodId, { centre: 'city' }).lat, world.cities.find((c) => c.name === 'Betaburg').lat);
  assert.equal(sceneWindow(sim, floodId, { radiusKm: 20, leadTicks: 0, maxTicks: 10 }).toTick, 40);
  // With a small scene radius the city is "far": the scene centres on it.
  const small = sceneWindow(sim, floodId, { radiusKm: 30 });
  assert.equal(small.lat, world.cities.find((c) => c.name === 'Betaburg').lat);
  assert.throws(() => sceneWindow(sim, 424242), /No event/);
});
