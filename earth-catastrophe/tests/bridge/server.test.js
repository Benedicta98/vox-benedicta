import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startBridgeServer } from '../../tools/bridge-server.js';
import { createGameFactory } from '../../tools/lib/common.js';
import { snapshot, localScene, validateMessage, decodeField, PROTOCOL, PROTOCOL_VERSION } from '../../sim/bridge/protocol.js';
import { createClientState, applyMessage, activeEvents } from '../../sim/bridge/client-state.js';
import { BridgeClient } from './client.js';
import { mkSim, mkFloodSim, syntheticWorld, modules, wire, FLOOD_AT } from './helpers.js';

const FLOOD = { type: 'spawn', payload: { eventType: 'flood', ...FLOOD_AT, params: { depthM: 6, radiusKm: 300 } } };

let started = 0; // ports 8793-8796 in turn (8797 belongs to cli.test.js)

/** Starts a paused server on a local port. */
async function start(o = {}) {
  const sim = o.sim || mkSim(o.seed ?? 31, o.config ?? { naturalHazards: false });
  const factory = createGameFactory(syntheticWorld(), modules);
  const server = await startBridgeServer({ game: { sim, initialConfig: wire(sim.config) }, createGame: factory.create, port: 8793 + (started++ % 4), ...o.server });
  return { sim, server, client: new BridgeClient(server.url) };
}

/** Every answer carries the provenance label. */
function checkEnvelope(m) {
  assert.deepEqual(validateMessage(m), []);
  assert.equal(m.version >= 1 && typeof m.kind === 'string', true);
  assert.equal(m.source.label, 'TESZTADAT');
  assert.equal(m.source.status, 'test');
  assert.ok(m.source.note.length > 10);
}

test('server: full client round trip — stream, step, command, late joiner, polling client', async () => {
  const { sim, server, client: a } = await start();
  const b = new BridgeClient(server.url), poll = createClientState();
  try {
    assert.match(server.url, /^http:\/\/127\.0\.0\.1:\d+$/);
    const index = await a.get('/v1');
    checkEnvelope(index);
    assert.equal(index.format, PROTOCOL);
    assert.equal(index.version, PROTOCOL_VERSION);
    assert.equal(index.kind, 'hello');
    assert.equal(index.seed, '31');
    assert.equal(index.paused, true);
    assert.equal(index.disclaimer.hu, 'Fiktív szimuláció');
    assert.ok(index.endpoints['GET /v1/stream?since=&fields=&every=&bits=']);

    await a.connect();
    const hello = await a.next('hello');
    const snap = await a.next('snapshot');
    assert.deepEqual([hello, snap].map((m) => a.messages.indexOf(m)), [0, 1], 'hello, then the snapshot');
    const first = await a.get('/v1/delta'); // no cursor: a snapshot to start from
    assert.equal(first.reset, true);
    applyMessage(poll, first);

    const ack = await a.post('/v1/step', { ticks: 5 });
    assert.equal(ack.tick, 5);
    const d1 = await a.next('delta');
    assert.equal(d1.fromTick, 0);
    assert.equal(d1.tick, 5);

    // A command: acknowledged with its tick, applied by the simulation, result in the delta.
    const cmd = await a.post('/v1/command', { ...FLOOD, atTick: 8, by: 'unreal' });
    assert.equal(cmd.atTick, 8);
    assert.equal(sim.events.active.length, 0, 'not applied before its tick');
    await a.post('/v1/step', { ticks: 3 });
    assert.equal(sim.events.active.length, 1);
    assert.equal(sim.state.commands.log[0].by, 'unreal');
    const born = await a.next((m) => m.kind === 'delta' && m.events.created.length > 0);
    assert.equal(born.events.created[0].type, 'flood');
    const applied = born.signals.find((s) => s.name === 'command:applied');
    assert.equal(applied.seq, cmd.seq);
    assert.equal(applied.result.ok, true);

    // A second client connects late and stays in step; a third one polls with its cursor.
    await a.post('/v1/step?ticks=10');
    await b.connect();
    const snapB = await b.next('snapshot');
    assert.equal(snapB.tick, 18);
    assert.equal(snapB.events.length, 1);
    assert.equal(server.clientCount, 2);
    let cursor = first.cursor;
    for (let i = 0; i < 6; i++) {
      await a.post('/v1/step', { ticks: 12 });
      if (i % 2) { const r = await a.get(`/v1/delta?since=${cursor}`); assert.equal(r.reset, false); applyMessage(poll, r); cursor = r.cursor; }
    }
    for (const c of [a, b]) await c.next((m) => m.kind === 'delta' && m.tick === 90);
    const truth = wire(snapshot(sim));
    for (const state of [a.state, b.state, poll]) {
      assert.equal(state.tick, 90);
      assert.deepEqual(activeEvents(state), truth.events);
      for (const row of truth.cities.rows) assert.deepEqual(state.cities.get(row.id), row);
    }
    assert.ok(truth.cities.rows.length >= 1, 'the flood left its mark');
    assert.ok(a.notes.some((n) => n.kind === 'eventEnded') && b.notes.some((n) => n.kind === 'eventEnded'));
    for (const m of [...a.messages, ...b.messages]) checkEnvelope(m);

    // Nothing new: an empty list. Foreign or outdated cursors: a snapshot.
    const idle = await a.get(`/v1/delta?since=${cursor}`);
    assert.deepEqual([idle.reset, idle.deltas.length], [false, 0]);
    for (const bad of ['s9:1', 's1:9999', 'x']) assert.equal((await a.get(`/v1/delta?since=${bad}`)).reset, true);

    // A dropped stream resumes where it left off.
    await b.close();
    const lastId = b.lastEventId;
    await a.post('/v1/step', { ticks: 4 });
    await b.connect('', { 'last-event-id': lastId });
    assert.equal((await b.next((m) => m.kind === 'delta' && m.tick === 94)).fromTick, 90);
    assert.equal(b.state.tick, 94);
    assert.equal(b.messages.filter((m) => m.kind === 'hello').length, 1, 'no second greeting');
  } finally {
    await a.close(); await b.close(); await server.close();
  }
});

test('server: read endpoints — events, time, world, fields, terrain, hash', async () => {
  const { sim, server, client: c } = await start({ sim: mkFloodSim(7, 30, { naturalHazards: false }) });
  try {
    await c.post('/v1/step', { ticks: 42 });
    const events = await c.get('/v1/events?type=flood');
    checkEnvelope(events);
    assert.equal(events.events.length, 1);
    assert.equal(events.events[0].params.depthM, 6);
    assert.equal((await c.get('/v1/events?category=cosmic')).events.length, 0);

    const time = await c.get('/v1/time?lat=47.5&lon=19.05');
    assert.equal(time.time.day, sim.day);
    assert.equal(time.time.elapsedDays, 1.75);
    assert.ok(time.time.sunLocal.elevationDeg > -90 && time.time.sunLocal.azimuthDeg >= 0);

    const world = await c.get('/v1/world?layers=landFrac');
    checkEnvelope(world);
    assert.equal(world.cities.length, 16);
    assert.ok(world.layers.landFrac.data.length > 1000);

    const f = (await c.get('/v1/fields?names=flood&bits=16')).fields.flood;
    assert.equal(f.enc, 'u16le');
    assert.ok(decodeField(f)[sim.world.grid.index(FLOOD_AT.lat, FLOOD_AT.lon)] > 2);

    const snap = await c.get('/v1/snapshot?allCities=1&hash=1&fields=flood');
    assert.equal(snap.cities.rows.length, 16);
    assert.equal(snap.hash, sim.hash());
    assert.equal(snap.fields.flood.enc, 'u8');
    assert.equal((await c.get('/v1/hash')).hash, sim.hash());

    const scene = await c.get('/v1/scene?event=1');
    checkEnvelope(scene);
    assert.deepEqual(scene, wire(localScene(sim, { eventId: 1 })), 'the endpoint serves exactly localScene()');
    const patch = await c.get(scene.terrain.path);
    assert.equal(patch.ref, scene.terrain.ref, 'the terrain reference resolves');
    assert.equal(patch.terrain.elevationM.length, scene.terrain.n * scene.terrain.n);
  } finally {
    await c.close(); await server.close();
  }
});

test('server: the past replays bit-identically, and film scenes come only from what has happened', async () => {
  const { sim, server, client: c } = await start({ sim: mkFloodSim(7, 30, {}), server: { keyframeDays: 1 } });
  try {
    const live = new Map();
    for (let i = 0; i < 10; i++) {
      await c.post('/v1/step', { ticks: 10 });
      live.set(sim.tick, { hash: sim.hash(), snap: await c.get('/v1/snapshot'), scene: await c.get(`/v1/scene?lat=${FLOOD_AT.lat}&lon=${FLOOD_AT.lon}&radius=200`) });
    }
    const before = sim.hash();
    for (const tick of [40, 50, 20, 90]) { // forwards, backwards
      assert.equal((await c.get(`/v1/hash?tick=${tick}`)).hash, live.get(tick).hash);
      const { cursor, ...want } = live.get(tick).snap;
      const { replay, ...got } = await c.get(`/v1/snapshot?tick=${tick}`);
      assert.equal(replay, true);
      assert.equal(got.cursor, undefined, 'the past has no cursor');
      assert.deepEqual(got, want);
      const past = await c.get(`/v1/scene?lat=${FLOOD_AT.lat}&lon=${FLOOD_AT.lon}&radius=200&tick=${tick}`);
      assert.deepEqual(past, { ...live.get(tick).scene, replay: true });
    }
    const id = (await c.get('/v1/events?type=flood&archive=5&tick=45')).events[0].id;
    const film = await c.get(`/v1/cinematic?event=${id}&sample=2`);
    checkEnvelope(film);
    assert.equal(film.format, 'earth-catastrophe-scene');
    assert.equal(JSON.stringify(film), JSON.stringify(await c.get(`/v1/cinematic?event=${id}&sample=2`)));
    assert.ok(film.time.toTick <= sim.tick);
    assert.equal(sim.hash(), before, 'reading the past leaves the present alone');
    assert.equal((await c.http('GET', '/v1/snapshot?tick=5000')).body.error, 'future_tick');
    assert.equal((await c.http('GET', '/v1/cinematic?lat=1&lon=1&from=100')).body.error, 'window_in_future');
  } finally {
    await c.close(); await server.close();
  }
});

test('server: new sessions, saves, and replay of the time before a loaded save', async () => {
  const { server, client: c } = await start();
  try {
    await c.connect();
    await c.next('snapshot');
    const fresh = await c.post('/v1/session', { seed: 'abc', startDate: '2031-06-01T00:00:00Z', config: { naturalHazards: true } });
    assert.equal(fresh.session, 's2');
    const hello = await c.next((m) => m.kind === 'hello' && m.session === 's2');
    assert.equal(hello.seed, 'abc');
    assert.equal(hello.startDate, '2031-06-01T00:00:00.000Z');
    assert.equal((await c.next((m) => m.kind === 'snapshot' && m.cursor.startsWith('s2'))).tick, 0);

    await c.post('/v1/command', { ...FLOOD, atTick: 20 });
    await c.post('/v1/command', { type: 'config', payload: { naturalHazards: false }, atTick: 60 });
    await c.post('/v1/advance?days=2');
    const at48 = (await c.get('/v1/hash')).hash;
    await c.post('/v1/advance?days=2');
    const file = await c.get('/v1/save');
    checkEnvelope(file);
    assert.equal(file.save.format, 'earth-catastrophe-save');
    const end = (await c.get('/v1/hash')).hash;

    const loaded = await c.post('/v1/session/load', file); // the downloaded envelope as it is
    assert.equal(loaded.tick, 96);
    assert.equal((await c.get('/v1/hash')).hash, end);
    assert.equal((await c.get('/v1/hash?tick=48')).hash, at48, 'the time before the save is re-simulated from its command log');

    const tl = await c.get('/v1/save?timeline=1');
    assert.equal(tl.save.format, 'earth-catastrophe-timeline');
    assert.equal((await c.post('/v1/session/load', { save: tl.save })).tick, 96);
    assert.equal((await c.get('/v1/hash?tick=48')).hash, at48);

    // A save that cannot be reproduced from the start says so instead of showing a wrong past.
    const forged = wire(file.save);
    delete forged.meta.initialConfig;
    await c.post('/v1/session/load', { save: forged });
    assert.equal((await c.http('GET', '/v1/hash?tick=48')).body.error, 'history_not_reproducible');

    assert.equal((await c.http('POST', '/v1/session/load', { save: { format: 'nope' } })).body.error, 'bad_save');
    assert.equal((await c.get('/v1/hash')).hash, end, 'a bad save leaves the session alone');
  } finally {
    await c.close(); await server.close();
  }
});

test('server: local requests only; bad input is answered, not fatal', async () => {
  const { server, client: c } = await start();
  try {
    for (const headers of [{ origin: 'https://example.com' }, { origin: 'null' }, { host: 'evil.example' }, { 'sec-fetch-site': 'cross-site' }]) {
      const r = await c.http('GET', '/v1', undefined, headers);
      assert.equal(r.status, 403, JSON.stringify(headers));
      assert.equal(r.body.error, 'forbidden');
      assert.equal(r.body.source.label, 'TESZTADAT');
      assert.equal(r.headers['access-control-allow-origin'], undefined);
    }
    await assert.rejects(startBridgeServer({ game: { sim: mkSim(1) }, port: 8793, host: '0.0.0.0' }), /only listens on this machine/);
    const bad = async (method, path, body, status, error) => {
      const r = await c.http(method, path, body);
      assert.deepEqual([r.status, r.body.error], [status, error], `${method} ${path}`);
      assert.equal(r.body.kind, 'error');
    };
    await bad('GET', '/v1/teapot', undefined, 404, 'not_found');
    await bad('POST', '/v1/teapot', {}, 404, 'not_found');
    await bad('DELETE', '/v1', undefined, 405, 'method_not_allowed');
    await bad('POST', '/v1/step', '{not json', 400, 'invalid_json');
    await bad('POST', '/v1/step', { ticks: -3 }, 400, 'bad_step_count');
    await bad('POST', '/v1/speed', { ticksPerSecond: 'fast' }, 400, 'bad_speed');
    await bad('POST', '/v1/command', { payload: {} }, 400, 'bad_command');
    await bad('POST', '/v1/session', { scenario: 'no-such-scenario' }, 400, 'cannot_start');
    await bad('GET', '/v1/scene?lat=95&lon=0', undefined, 400, 'bad_parameter');
    await bad('GET', '/v1/scene', undefined, 404, 'no_place');
    await bad('GET', '/v1/scene?event=77', undefined, 404, 'no_place');
    await bad('GET', '/v1/terrain', undefined, 400, 'bad_place');
    // An unknown simulation command is queued like any other and refused by the simulation.
    const cmd = await c.post('/v1/command', { type: 'no:such' });
    const { cursor } = await c.get('/v1/status');
    await c.post('/v1/step');
    const s = (await c.get(`/v1/delta?since=${cursor}`)).deltas[0].signals.find((x) => x.seq === cmd.seq);
    assert.deepEqual(s.result, { ok: false, error: 'unknown_command' });
  } finally {
    await c.close(); await server.close();
  }
});

test('server: runs on its own clock, read-only viewers, field stream, recording, clean shutdown', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ec-bridge-'));
  const record = join(dir, 'stream.ndjson');
  const { sim, server, client: c } = await start({ config: {}, server: { ticksPerSecond: 400, frameMs: 10, allowControl: false, record } });
  try {
    await c.connect('?fields=flood&every=12');
    assert.equal((await c.next('hello')).paused, false);
    await c.next((m) => m.kind === 'delta' && m.tick >= 40); // deltas arrive without anyone asking
    // A busy machine may take 40 ticks in one frame: wait for two field messages, however long the frames are.
    await c.next((m) => m.kind === 'fields' && c.messages.filter((x) => x.kind === 'fields').length >= 2);
    const ticks = c.messages.filter((m) => m.kind === 'fields').map((m) => m.tick);
    assert.ok(ticks.length >= 2 && ticks.every((t, i) => i === 0 || t - ticks[i - 1] >= 12));
    for (const path of ['/v1/step', '/v1/pause', '/v1/speed', '/v1/command', '/v1/session']) {
      const r = await c.http('POST', path, {});
      assert.deepEqual([r.status, r.body.error], [403, 'read_only']);
    }
    assert.equal((await c.get('/v1/hash')).hash.length, 16);

    await server.close();
    assert.equal((await c.next('bye')).reason, 'server_shutdown');
    const tickAtClose = sim.tick;
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(sim.tick, tickAtClose, 'the simulation stops with the server');
    await server.close(); // idempotent

    // The recording replays to the same state without a server.
    const lines = readFileSync(record, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.deepEqual(lines.slice(0, 2).map((m) => m.kind), ['hello', 'snapshot']);
    assert.ok(lines.length > 5 && lines.slice(2).every((m) => m.kind === 'delta'));
    const state = createClientState();
    for (const m of lines) applyMessage(state, m);
    assert.equal(state.tick, sim.tick);
    assert.deepEqual(activeEvents(state), wire(snapshot(sim)).events);
  } finally {
    await c.close(); await server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
