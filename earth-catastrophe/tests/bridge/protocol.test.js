import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROTOCOL, PROTOCOL_VERSION, hello, snapshot, delta, createCursor, snapshotInfo, worldInfo, eventView, eventTrack,
  encodeField, decodeField, fieldsView, validateMessage, assertPlainJson, normalizeRequest, pristineCityRow, signalView, timeView,
} from '../../sim/bridge/protocol.js';
import { createClientState, applyMessage, activeEvents } from '../../sim/bridge/client-state.js';
import { EVENT_TYPES } from '../../sim/core/event-types.js';
import { mkSim, mkFloodSim, wire } from './helpers.js';

/** Runs a simulation and returns every message a client connected from tick 0 would get. */
function record(seed, ticks, every) {
  const sim = mkFloodSim(seed);
  const msgs = [hello(sim), snapshot(sim)];
  const cursor = createCursor(sim);
  for (let t = 0; t < ticks; t += every) { sim.step(every); msgs.push(delta(cursor, sim)); }
  return { sim, msgs };
}

test('protocol: hello describes protocol, world, catalogue, seed and start date', () => {
  const sim = mkSim(42);
  const h = hello(sim);
  assert.deepEqual(validateMessage(h), []);
  assert.equal(h.kind, 'hello');
  assert.equal(h.format, PROTOCOL);
  assert.equal(h.version, PROTOCOL_VERSION);
  assert.equal(h.seed, '42', 'seeds are strings');
  assert.equal(h.source.label, 'TESZTADAT', 'the invented test world says so');
  assert.equal(h.source.status, 'test');
  assert.equal(h.startDate, '2030-01-01T00:00:00.000Z');
  assert.equal(h.ticksPerDay, 24);
  assert.deepEqual(h.world.grid, { w: 360, h: 180, cellDeg: 1 });
  assert.equal(h.world.counts.countries, 7);
  assert.equal(h.world.counts.cities, 16);
  assert.equal(h.world.signature, sim.world.signature);
  assert.deepEqual(Object.keys(h.eventTypes), Object.keys(EVENT_TYPES));
  assert.equal(h.eventTypes.earthquake.category, 'geological');
  assert.equal(h.eventTypes.earthquake.available, true);
  assert.equal(h.eventTypes.flood.available, true);
  assert.equal(h.eventTypes.tsunami.available, false, 'no tsunami module in this module set');
  assert.equal(h.eventTypes.solar_storm.global, true);
  assert.deepEqual(h.modules.map((m) => m.id), ['geology.earthquake', 'atmosphere.flood']);
  assert.ok(h.schema.fields.includes('flood') && h.schema.cityColumns.includes('damage'));
  assert.equal(JSON.stringify(h), JSON.stringify(wire(h)));
});

test('protocol: messages are plain JSON and identical for the same seed', () => {
  const a = record(11, 240, 3), b = record(11, 240, 3), c = record(12, 240, 3);
  for (const m of a.msgs) assert.deepEqual(validateMessage(m), [], `${m.kind} at tick ${m.tick}`);
  assert.equal(JSON.stringify(a.msgs), JSON.stringify(b.msgs));
  assert.notEqual(JSON.stringify(a.msgs), JSON.stringify(c.msgs));
  // Every message is tick-stamped and deltas chain without gaps.
  let tick = 0;
  for (const m of a.msgs.slice(2)) {
    assert.equal(m.fromTick, tick);
    assert.equal(m.tick, tick + 3);
    assert.equal(m.time.tick, m.tick);
    tick = m.tick;
  }
});

test('protocol: reading the simulation through the bridge does not change it', () => {
  const plain = mkFloodSim(5), watched = mkFloodSim(5);
  const cursor = createCursor(watched);
  for (let i = 0; i < 120; i++) {
    plain.step(1); watched.step(1);
    hello(watched); snapshot(watched, { fields: ['flood'], allCities: true, hash: true }); delta(cursor, watched); worldInfo(watched);
  }
  assert.equal(watched.hash(), plain.hash());
});

test('protocol: time block carries the date and the sub-solar point', () => {
  const sim = mkSim(1);
  sim.step(12); // 2030-01-01T12:00Z
  const t = timeView(sim);
  assert.equal(t.tick, 12);
  assert.equal(t.date, '2030-01-01T12:00:00.000Z');
  assert.equal(t.hour, 12);
  assert.equal(t.elapsedDays, 0.5);
  assert.equal(t.day, sim.day, 'the political simulator\'s day number');
  assert.equal(t.day, Date.UTC(2030, 0, 1) / 86400000);
  assert.ok(Math.abs(t.sun.lat + 23.0) < 0.2, `declination on 1 January: ${t.sun.lat}`);
  assert.ok(Math.abs(t.sun.lon) < 1.5, `sub-solar longitude at noon UTC: ${t.sun.lon}`);
});

test('protocol: snapshot lists active events and only the cities that deviate from pristine', () => {
  const sim = mkFloodSim(7, 30, { naturalHazards: false });
  const before = snapshot(sim);
  assert.equal(before.events.length, 0);
  assert.equal(before.cities.rows.length, 0);
  assert.equal(before.cities.total, 16);
  assert.equal(before.countries.rows.length, 7);
  assert.equal(snapshot(sim, { allCities: true }).cities.rows.length, 16);
  assert.deepEqual(snapshot(sim, { allCities: true }).cities.rows[3], pristineCityRow(sim, 3));

  sim.step(45); // the flood is at its crest
  const s = snapshot(sim, { hash: true });
  assert.deepEqual(validateMessage(s), []);
  assert.equal(s.hash, sim.hash());
  assert.equal(s.events.length, 1);
  const ev = s.events[0];
  assert.equal(ev.type, 'flood');
  assert.equal(ev.category, 'atmospheric');
  assert.equal(ev.phase, 'peak');
  assert.equal(ev.causeId, -1);
  assert.equal(ev.rootId, ev.id);
  assert.equal(ev.radiusKm, 300);
  assert.ok(ev.params.depthM > 4 && ev.severity > 0.4);
  assert.ok(ev.impact.deaths > 0 && Number.isInteger(ev.impact.cities));
  assert.ok(ev.threats.length >= 1 && ev.threats[0].hazard === 'flood');
  assert.ok(ev.log.some((e) => e.k === 'crest'));
  assert.ok(Array.isArray(ev.track) && ev.track.length >= 2, 'the moving flood exposes its track');
  // Betaburg is flooded: it is the one city row sent.
  assert.equal(s.cities.rows.length, 1);
  const row = s.cities.rows[0];
  assert.equal(sim.world.cities[row.id].name, 'Betaburg');
  assert.ok(row.damage > 0.1 && row.deaths > 0 && row.waterInt < 1 && row.lastEvent === ev.id);
  assert.ok(row.pop < pristineCityRow(sim, row.id).pop);
  assert.deepEqual(Object.keys(row), ['id', ...s.cities.columns]);
  // Column selection and the archive option.
  const slim = snapshot(sim, { cityColumns: ['damage', 'power'], countries: false });
  assert.deepEqual(Object.keys(slim.cities.rows[0]), ['id', 'damage', 'power']);
  assert.equal(slim.countries, undefined);
  sim.step(60);
  const later = snapshot(sim, { archive: 5 });
  assert.equal(later.events.length, 0);
  assert.equal(later.archive.length, 1);
  assert.equal(later.archive[0].phase, 'ended');
  assert.equal(later.counts.archived, 1);
});

test('protocol: snapshot + deltas reconstruct the simulation state on the client', () => {
  const sim = mkFloodSim(21, 30);
  sim.command('spawn', { eventType: 'flood', lat: 35.5, lon: 110.0, params: { depthM: 4 } }, { atTick: 200 });
  const cursor = createCursor(sim);
  const early = createClientState();
  applyMessage(early, wire(hello(sim)));
  applyMessage(early, wire(snapshot(sim)));
  let late = null;
  const seen = { eventStarted: 0, eventUpdated: 0, eventEnded: 0, cityChanged: 0, timeChanged: 0, signal: 0 };
  const steps = [1, 1, 3, 7, 24, 1, 5, 2, 48, 1, 1, 12, 6];
  let total = 0;
  for (let i = 0; total < 700; i++) {
    const n = steps[i % steps.length];
    sim.step(n);
    total += n;
    const d = wire(delta(cursor, sim));
    for (const note of applyMessage(early, d)) seen[note.kind]++;
    if (late) applyMessage(late, d);
    if (!late && total >= 150) {
      // A client that connects late: hello + snapshot now, then the same deltas.
      late = createClientState();
      applyMessage(late, wire(hello(sim)));
      applyMessage(late, wire(snapshot(sim)));
    }
    if (i % 5 === 0 || total >= 700) {
      const truth = wire(snapshot(sim));
      for (const client of late ? [early, late] : [early]) {
        assert.equal(client.tick, sim.tick);
        assert.deepEqual(activeEvents(client), truth.events, `events at tick ${sim.tick}`);
        assert.deepEqual(activeEvents(client).map((e) => e.id), sim.events.active.map((e) => e.id));
        assert.deepEqual(client.globals, truth.globals);
        assert.deepEqual(client.time, truth.time);
        for (const row of truth.cities.rows) assert.deepEqual(client.cities.get(row.id), row, `city ${row.id} at tick ${sim.tick}`);
        const deviating = new Set(truth.cities.rows.map((r) => r.id));
        for (const [id, row] of client.cities) if (!deviating.has(id)) assert.deepEqual(row, pristineCityRow(sim, id));
      }
    }
  }
  // The country table travels at most once per simulated day; force it and compare.
  const d = wire(delta(cursor, sim, { countries: true }));
  applyMessage(early, d); applyMessage(late, d);
  const truth = wire(snapshot(sim));
  for (const row of truth.countries.rows) {
    assert.deepEqual(early.countries.get(row.id), row);
    assert.deepEqual(late.countries.get(row.id), row);
  }
  assert.ok(seen.eventStarted >= 5 && seen.eventEnded >= 2 && seen.eventUpdated >= 10, JSON.stringify(seen));
  assert.ok(seen.cityChanged >= 2 && seen.signal >= 4);
  assert.equal(sim.events.archive.filter((e) => e.type === 'flood').length, 2);
});

test('protocol: delta reports created, updated and ended events, signals and changed city rows', () => {
  const sim = mkFloodSim(7, 30, { naturalHazards: false });
  const cursor = snapshotInfo(sim);
  sim.step(29);
  const quiet = delta(cursor, sim);
  assert.deepEqual(quiet.events, { created: [], updated: [], ended: [] });
  assert.deepEqual(quiet.cities, []);
  assert.deepEqual(quiet.signals, []);
  assert.equal(quiet.globals, undefined);
  assert.ok(JSON.stringify(quiet).length < 1000, 'a quiet delta is small');

  sim.step(1);
  const born = delta(cursor, sim);
  assert.equal(born.events.created.length, 1);
  assert.deepEqual(born.events.created[0], eventView(sim, sim.events.active[0]));
  assert.deepEqual(born.signals.map((s) => s.name), ['command:applied']);
  assert.equal(born.signals[0].command, 'spawn');
  assert.equal(born.signals[0].by, 'scenario');

  sim.step(12);
  const grown = delta(cursor, sim);
  assert.equal(grown.events.updated.length, 1);
  const u = grown.events.updated[0];
  assert.equal(u.id, born.events.created[0].id);
  assert.equal(u.phase, 'peak');
  assert.ok(u.params.depthM > 5 && u.severity > 0.5 && u.impact.deaths > 0);
  assert.equal(u.type, undefined, 'unchanged fields are not repeated');
  assert.equal(u.radiusKm, undefined);
  const phases = grown.signals.filter((s) => s.name === 'event:phase');
  assert.deepEqual(phases.map((s) => s.to), ['peak']);
  assert.equal(phases[0].from, 'forecast');
  const logs = grown.signals.filter((s) => s.name === 'event:log');
  assert.equal(logs.length, 1);
  assert.equal(logs[0].entry.k, 'crest');
  assert.equal(logs[0].eventId, u.id);
  assert.equal(grown.cities.length, 1);
  assert.ok(grown.cities[0].damage > 0);

  sim.step(40);
  const over = delta(cursor, sim);
  assert.equal(over.events.ended.length, 1);
  assert.equal(over.events.ended[0].id, u.id);
  assert.equal(over.events.ended[0].phase, 'ended');
  assert.equal(over.events.ended[0].endTick, 78);
  assert.ok(over.events.ended[0].impact.deaths > 0);
  assert.ok(over.events.ended[0].track.length >= 2, 'the archived track is delivered with the end of the event');
  assert.ok(over.signals.some((s) => s.name === 'event:phase' && s.to === 'ended'));

  // Extra (module) signals passed by the server are merged in tick order.
  sim.step(5);
  const extra = delta(cursor, sim, { signals: [signalView('grid:cascade', { event: { id: 9 }, loss: 0.123456789, cities: new Float32Array([1, 2]) }, sim.tick - 2)] });
  assert.deepEqual(extra.signals, [{ t: sim.tick - 2, name: 'grid:cascade', eventId: 9, loss: 0.123457, cities: [1, 2] }]);
});

test('protocol: an event that starts and ends between two deltas is still reported', () => {
  const sim = mkFloodSim(7, 30, { naturalHazards: false });
  const cursor = createCursor(sim);
  const client = createClientState();
  applyMessage(client, snapshot(sim));
  sim.step(100); // the whole flood (48 h) happens inside one interval
  const d = wire(delta(cursor, sim));
  assert.equal(d.events.created.length, 1);
  assert.equal(d.events.ended.length, 1);
  assert.equal(d.events.created[0].id, d.events.ended[0].id);
  assert.equal(d.events.created[0].phase, 'ended');
  const notes = applyMessage(client, d).map((n) => n.kind);
  assert.ok(notes.indexOf('eventStarted') >= 0 && notes.indexOf('eventStarted') < notes.indexOf('eventEnded'));
  assert.equal(client.events.size, 0);
  assert.ok(d.cities.length >= 1, 'its consequences are in the city rows');
  assert.equal(delta(cursor, sim).events.created.length, 0, 'and it is reported only once');
});

test('protocol: the client rejects a delta that does not continue from its tick', () => {
  const sim = mkSim(3);
  const cursor = createCursor(sim);
  const client = createClientState();
  applyMessage(client, snapshot(sim));
  sim.step(2);
  delta(cursor, sim); // lost on the way
  sim.step(2);
  assert.throws(() => applyMessage(client, delta(cursor, sim)), /Delta gap/);
  applyMessage(client, snapshot(sim)); // a new snapshot resynchronises
  sim.step(1);
  applyMessage(client, delta(cursor, sim));
  assert.equal(client.tick, sim.tick);
  assert.throws(() => applyMessage(createClientState(), { kind: 'hello', format: 'something-else', version: 1 }));
  assert.throws(() => applyMessage(createClientState(), { kind: 'hello', format: PROTOCOL, version: PROTOCOL_VERSION + 1 }));
});

test('protocol: grid fields are quantised with scale and offset', () => {
  const sim = mkFloodSim(7, 30, { naturalHazards: false });
  sim.step(45);
  const src = sim.fields.flood;
  const f8 = fieldsView(sim, ['flood', 'nope']).flood;
  assert.equal(fieldsView(sim, ['nope']).nope, undefined);
  assert.equal(f8.enc, 'u8');
  assert.equal(f8.w, 360); assert.equal(f8.h, 180);
  assert.equal(Buffer.from(f8.data, 'base64').length, 360 * 180);
  const d8 = decodeField(wire(f8));
  let max = 0, err8 = 0;
  for (let i = 0; i < src.length; i++) { max = Math.max(max, src[i]); err8 = Math.max(err8, Math.abs(src[i] - d8[i])); }
  assert.ok(max > 3, 'there is flood water to encode');
  assert.ok(Math.abs(f8.max - max) < 1e-6 && f8.min === 0);
  assert.ok(err8 <= f8.scale / 2 + 1e-6, `8-bit error ${err8} vs step ${f8.scale}`);
  const f16 = fieldsView(sim, ['flood'], { bits: 16 }).flood;
  assert.equal(f16.enc, 'u16le');
  assert.equal(Buffer.from(f16.data, 'base64').length, 360 * 180 * 2);
  const d16 = decodeField(wire(f16));
  let err16 = 0;
  for (let i = 0; i < src.length; i++) err16 = Math.max(err16, Math.abs(src[i] - d16[i]));
  assert.ok(err16 <= f16.scale / 2 + 1e-6 && err16 < err8 / 50);
  // Fixed range (stable colour scales), clamping, constant fields.
  const fixed = encodeField(src, { w: 360, h: 180, range: [0, 2] });
  assert.equal(fixed.max, 2);
  assert.ok(Math.max(...decodeField(fixed)) <= 2 + 1e-6);
  const flat = fieldsView(sim, ['ash']).ash;
  assert.deepEqual(flat, { w: 360, h: 180, enc: 'const', value: 0 });
  assert.equal(decodeField(flat).length, 360 * 180);
  // In a snapshot, and static world layers at 16 bit.
  const s = snapshot(sim, { fields: ['flood', 'windSpeed'] });
  assert.deepEqual(validateMessage(s), []);
  assert.equal(s.fields.flood.enc, 'u8');
  assert.equal(s.fields.windSpeed.enc, 'const');
  const w = worldInfo(sim, { layers: ['elevation'] });
  assert.deepEqual(validateMessage(w), []);
  assert.equal(w.cities.length, 16);
  assert.equal(w.countries.length, 7);
  const elev = decodeField(w.layers.elevation);
  assert.ok(Math.abs(elev[0] - sim.world.layers.elevation[0]) < 0.1);
});

test('protocol: event tracks are read from the common shapes', () => {
  const tr = (track) => eventTrack({ data: { track } });
  assert.deepEqual(tr([[10, 20], [11, 21.5]]), [[10, 20], [11, 21.5]]);
  assert.deepEqual(tr([{ lat: 10, lon: 20 }, { lat: 11, lon: 21 }]), [[10, 20], [11, 21]]);
  assert.deepEqual(tr([[5, 10, 20], [6, 11, 21], [7, 12, 22]]), [[10, 20], [11, 21], [12, 22]], '[tick, lat, lon]');
  assert.deepEqual(tr([[10.5, 20, 950], [11.5, 21, 940]]), [[10.5, 20], [11.5, 21]], '[lat, lon, extra]');
  assert.deepEqual(tr([10, 20, 11, 21]), [[10, 20], [11, 21]], 'flat list');
  assert.equal(tr([[10, 20]]), null, 'one point is not a track');
  assert.equal(eventTrack({ data: {} }), null);
  assert.equal(eventTrack({}), null);
  const long = Array.from({ length: 1000 }, (_, i) => [i * 0.01, i * 0.1]);
  const cut = eventTrack({ data: { track: long } }, 50);
  assert.equal(cut.length, 50);
  assert.deepEqual(cut[0], [0, 0]);
  assert.deepEqual(cut[49], [9.99, 99.9]);
});

test('protocol: validateMessage rejects anything that is not plain JSON', () => {
  assert.deepEqual(validateMessage({ a: [1, 'x', true, null, { b: 2 }] }), []);
  assert.equal(validateMessage({ a: new Float32Array(2) }).length, 1);
  assert.equal(validateMessage({ a: NaN }).length, 1);
  assert.equal(validateMessage({ a: [1, Infinity] }).length, 1);
  assert.equal(validateMessage({ a: undefined }).length, 1);
  assert.equal(validateMessage({ a: new Map() }).length, 1);
  assert.equal(validateMessage({ a: () => 1 }).length, 1);
  assert.equal(validateMessage({ a: new Date(0) }).length, 1);
  assert.throws(() => assertPlainJson({ deep: { x: [new Uint8Array(1)] } }), /\$\.deep\.x\[0\]/);
});

test('protocol: control requests are validated and normalised', () => {
  const ok = (a, m) => { const r = normalizeRequest(a, m); assert.equal(r.ok, true, JSON.stringify(r)); return r.req; };
  const bad = (a, m, error) => assert.deepEqual(normalizeRequest(a, m), { ok: false, error });
  assert.deepEqual(ok('step', { ticks: 5 }), { ticks: 5 });
  assert.deepEqual(ok('step', undefined), { ticks: 1 });
  assert.deepEqual(ok('speed', { ticksPerSecond: 12 }), { ticksPerSecond: 12 });
  assert.deepEqual(ok('command', { type: 'spawn', payload: { eventType: 'flood', lat: 1, lon: 2 }, atTick: 40.7, by: 'ue' }),
    { type: 'spawn', payload: { eventType: 'flood', lat: 1, lon: 2 }, atTick: 40, by: 'ue' });
  bad('step', [1], 'invalid_body');
  bad('step', { ticks: 0 }, 'bad_step_count');
  bad('step', { ticks: 1e9 }, 'bad_step_count');
  bad('speed', { ticksPerSecond: -1 }, 'bad_speed');
  bad('speed', {}, 'bad_speed');
  bad('command', {}, 'bad_command');
  bad('command', { type: 'spawn', atTick: -5 }, 'bad_tick');
  bad('launch', {}, 'unknown_action');
});
