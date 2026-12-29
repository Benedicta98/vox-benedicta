import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Simulation } from '../../sim/core/engine.js';
import { validateMessage } from '../../sim/bridge/protocol.js';
import { eventsGeoJson, metricsCsv, countriesCsv } from '../../sim/bridge/exports.js';
import { createClientState, applyMessage } from '../../sim/bridge/client-state.js';
import { parseArgs, parseSpawnSpec } from '../../tools/lib/common.js';
import { BridgeClient } from './client.js';
import { mkSim, syntheticWorld, modules } from './helpers.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const CLI = join(ROOT, 'tools', 'cli.js');
const TOY = ['--world', 'synthetic', '--modules', 'tests/bridge/fixtures/toy-modules.js'];
const SPAWN = ['--spawn', 'flood@30.4,25:{"depthM":6,"radiusKm":300}@3', 'flood@Zetapolis:depthM=5@10.5'];

function cli(...args) {
  return execFileSync(process.execPath, [CLI, ...args], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function parseCsv(text) {
  const lines = text.trim().split('\n');
  return { header: lines[0].split(','), rows: lines.slice(1).map((l) => l.split(',')) };
}

test('cli: run exports open formats; the same seed gives the same hash', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ec-cli-'));
  try {
    const outDir = join(dir, 'run');
    const text = cli('run', '--seed', '5', '--days', '40', ...TOY, ...SPAWN, '--out', outDir, '--stream', '6');
    assert.match(text, /headless run/);
    assert.match(text, /synthetic test world \(7 countries, 16 cities, grid 360×180\)/);
    assert.match(text, /scheduled: flood at Zetapolis/);
    assert.match(text, /earthquake\s+\d+/);
    assert.match(text, /flood\s+2 /);
    assert.match(text, /ticks\/s/);
    const hash = /hash ([0-9a-f]{16})/.exec(text)[1];
    const days = text.split('\n').filter((l) => /^\s+day\s+\d+ \|/.test(l));
    assert.equal(days.length, 10, 'ten progress lines');

    // Reproducibility: `hash` twice, and equal to the run above (exporting changes nothing).
    const h1 = cli('hash', '--seed', '5', '--days', '40', ...TOY, ...SPAWN).trim();
    const h2 = cli('hash', '--seed', '5', '--days', '40', ...TOY, ...SPAWN).trim();
    assert.match(h1, /^[0-9a-f]{16}$/);
    assert.equal(h1, h2);
    assert.equal(h1, hash);
    assert.notEqual(cli('hash', '--seed', '6', '--days', '40', ...TOY, ...SPAWN).trim(), h1);

    for (const f of ['save.json', 'metrics.csv', 'countries.csv', 'events.geojson', 'events.ndjson', 'bridge.ndjson']) {
      assert.ok(existsSync(join(outDir, f)), `${f} exists`);
    }

    // Save: restores to the reported hash.
    const save = JSON.parse(readFileSync(join(outDir, 'save.json'), 'utf8'));
    assert.equal(save.format, 'earth-catastrophe-save');
    assert.equal(save.meta.tick, 960);
    assert.equal(save.meta.initialConfig.naturalHazards, true);
    const sim = Simulation.restore(save, { world: syntheticWorld(), modules });
    assert.equal(sim.hash(), hash);

    // Global metrics CSV: header + one row per day (day 0 included).
    const metrics = parseCsv(readFileSync(join(outDir, 'metrics.csv'), 'utf8'));
    assert.deepEqual(metrics.header.slice(0, 5), ['tick', 'day', 'date', 'population', 'deaths']);
    assert.ok(metrics.header.includes('toy.quakes'), 'module-defined series are exported');
    assert.equal(metrics.rows.length, 41);
    assert.ok(metrics.rows.every((r) => r.length === metrics.header.length));
    assert.deepEqual(metrics.rows[40].slice(0, 3), ['960', '40', '2030-02-10T00:00:00.000Z']);
    const deathsCol = metrics.header.indexOf('deaths');
    assert.equal(Number(metrics.rows[0][deathsCol]), 0);
    assert.ok(Number(metrics.rows[40][deathsCol]) > 1000);

    // Per-country CSV: weekly samples × countries.
    const countries = parseCsv(readFileSync(join(outDir, 'countries.csv'), 'utf8'));
    assert.deepEqual(countries.header.slice(0, 6), ['tick', 'date', 'country_id', 'iso3', 'name', 'deaths']);
    assert.equal(countries.rows.length, 6 * 7, 'samples at day 0, 7, …, 35 for 7 countries');
    assert.ok(countries.rows.every((r) => r.length === countries.header.length));
    assert.deepEqual(countries.rows[41].slice(0, 5), ['840', '2030-02-05T00:00:00.000Z', '6', 'GGG', 'Eta']);

    // GeoJSON: valid FeatureCollection, points + the flood tracks as LineStrings.
    const gj = JSON.parse(readFileSync(join(outDir, 'events.geojson'), 'utf8'));
    assert.equal(gj.type, 'FeatureCollection');
    const events = gj.features.filter((f) => f.properties.kind === 'event');
    const tracks = gj.features.filter((f) => f.properties.kind === 'track');
    assert.equal(events.length, sim.events.active.length + sim.events.archive.length);
    assert.equal(tracks.length, 2);
    for (const f of gj.features) {
      assert.equal(f.type, 'Feature');
      assert.ok(f.properties && typeof f.properties.type === 'string');
      assert.ok(['Point', 'LineString', 'MultiLineString'].includes(f.geometry.type));
      const pts = f.geometry.type === 'Point' ? [f.geometry.coordinates] : f.geometry.type === 'LineString' ? f.geometry.coordinates : f.geometry.coordinates.flat();
      for (const [lon, lat] of pts) assert.ok(lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90, 'coordinates are [lon, lat]');
    }
    const flood = events.find((f) => f.properties.type === 'flood');
    assert.equal(flood.properties.status, 'ended');
    assert.ok(flood.properties.deaths > 1000 && flood.properties.endDate > flood.properties.startDate);
    assert.equal(flood.properties.params.kind, 'river');
    assert.ok(Math.abs(flood.geometry.coordinates[1] - 30.4) < 1e-6, 'latitude is the second coordinate');
    assert.ok(tracks[0].geometry.coordinates.length >= 4);
    assert.ok(events.some((f) => f.properties.status === 'active'), 'active events are included');

    // Event log NDJSON: one JSON object per line, in tick order.
    const log = readFileSync(join(outDir, 'events.ndjson'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(log[0].kind, 'header');
    assert.equal(log[0].seed, '5');
    const kinds = new Set(log.map((r) => r.kind));
    for (const k of ['created', 'phase', 'log', 'ended', 'command']) assert.ok(kinds.has(k), `event log has "${k}" records`);
    assert.equal(log.filter((r) => r.kind === 'created').length, events.length);
    assert.equal(log.filter((r) => r.kind === 'command').length, 2);
    for (let i = 2; i < log.length; i++) assert.ok(log[i].t >= log[i - 1].t);

    // Bridge stream NDJSON: replays to the final state without a server.
    const stream = readFileSync(join(outDir, 'bridge.ndjson'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(stream.length, 2 + 960 / 6);
    const state = createClientState();
    for (const m of stream) { assert.deepEqual(validateMessage(m), []); applyMessage(state, m); }
    assert.equal(state.tick, 960);
    assert.deepEqual([...state.events.keys()].sort((a, b) => a - b), sim.events.active.map((e) => e.id));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: replay verifies and continues a save; export-scene writes a scene descriptor', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ec-cli-'));
  try {
    const outDir = join(dir, 'run');
    cli('run', '--seed', '5', '--days', '20', ...TOY, ...SPAWN, '--out', outDir, '--quiet');
    const savePath = join(outDir, 'save.json');

    // The save remembers its world and module set: no flags needed.
    const replay = cli('replay', '--save', savePath, '--verify', '--days', '20', '--quiet');
    assert.match(replay, /verify: OK — re-simulating 480 ticks/);
    assert.match(replay, /final tick 960/);
    const continued = /final tick 960 .* hash ([0-9a-f]{16})/.exec(replay)[1];
    assert.equal(continued, cli('hash', '--seed', '5', '--days', '40', ...TOY, ...SPAWN).trim(), 'save + continue equals one long run');
    assert.equal(cli('hash', '--save', savePath, '--days', '20').trim(), continued);

    const list = cli('export-scene', '--save', savePath, '--list');
    assert.match(list, /flood\s+2030-01-04T00:00\s+ended/);
    const floodId = Number(/^\s+(\d+)\s+flood/m.exec(list)[1]);

    const scenePath = join(dir, 'scene.json');
    const text = cli('export-scene', '--save', savePath, '--event', String(floodId), '--out', scenePath, '--sample', '2');
    assert.match(text, /shots: satellite \[66–\d+\], radar/);
    const scene = JSON.parse(readFileSync(scenePath, 'utf8'));
    assert.equal(scene.format, 'earth-catastrophe-scene');
    assert.equal(scene.event.id, floodId);
    assert.equal(scene.time.fromTick, 66);
    assert.equal(scene.time.toTick, 120);
    assert.equal(scene.time.sampleEvery, 2);
    assert.equal(scene.track.ticks.length, 28);
    assert.equal(scene.cities[0].name, 'Betaburg');
    assert.ok(scene.track.cities[scene.cities[0].id].damage.at(-1) > 0.5);
    assert.deepEqual(validateMessage(scene), []);

    // A place instead of an event, explicit window.
    const placePath = join(dir, 'place.json');
    cli('export-scene', '--save', savePath, '--lat', '35.5', '--lon', '110.2', '--radius', '150', '--from', '240', '--hours', '48', '--terrain', '17', '--out', placePath, '--pretty');
    const place = JSON.parse(readFileSync(placePath, 'utf8'));
    assert.equal(place.event, null);
    assert.equal(place.time.fromTick, 240);
    assert.equal(place.time.toTick, 288);
    assert.equal(place.terrain.n, 17);
    assert.equal(place.cities[0].name, 'Zetapolis');
    assert.ok(place.related.some((r) => r.type === 'flood'), 'the second flood passes through this scene');

    // Two runs side by side; a save turned into open formats; the printed event log.
    const other = join(dir, 'other');
    const text2 = cli('run', '--seed', '6', '--days', '20', ...TOY, ...SPAWN, '--out', other, '--quiet', '--log', '0');
    assert.match(text2, /2030-01-04T00:00 {2}#\d+ Flood "Toy flood 1": \d+ km from Betaburg, .* severity/);
    assert.match(text2, /Flood "Toy flood 1": ended · deaths [\d ]+/);
    const csv = join(dir, 'cmp.csv');
    const cmp = JSON.parse(cli('compare', '--save', savePath, '--with', join(other, 'save.json'), '--json', '--out', csv));
    assert.equal(cmp.identical, false);
    assert.equal(cmp.a.seed, '5');
    assert.equal(cmp.commonDay, 20);
    assert.ok(cmp.firstDifference.day > 0);
    assert.deepEqual(cmp.eventTypes.find((e) => e.type === 'flood'), { type: 'flood', a: 2, b: 2 });
    const table = parseCsv(readFileSync(csv, 'utf8'));
    assert.deepEqual(table.header.slice(0, 4), ['tick', 'day', 'population_a', 'population_b']);
    assert.equal(table.rows.length, 21);
    assert.match(cli('compare', '--save', savePath, '--with', savePath), /The two runs are identical/);
    assert.match(cli('compare', '--save', savePath, '--with', join(other, 'save.json')), /First difference in the daily series: day \d+/);
    cli('export', '--save', savePath, '--out', join(dir, 'open'));
    assert.equal(readFileSync(join(dir, 'open', 'events.geojson'), 'utf8'), readFileSync(join(outDir, 'events.geojson'), 'utf8'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: bench reports ticks/s and time per module; errors are reported cleanly', () => {
  const bench = JSON.parse(cli('bench', '--days', '20', '--json', ...TOY));
  assert.equal(bench.ticks, 480);
  assert.ok(bench.ticksPerSecond > 100 && bench.msPerTick > 0);
  assert.deepEqual(bench.modules.map((m) => m.id).sort(), ['atmosphere.flood', 'geology.earthquake']);
  assert.ok(bench.modules.every((m) => m.ms >= 0 && m.msPerTick >= 0));
  assert.ok(bench.snapshotMs >= 0 && bench.deltaMs >= 0 && bench.serializeMs > 0);
  assert.match(bench.hash, /^[0-9a-f]{16}$/);
  const text = execFileSync(process.execPath, [join(ROOT, 'tools', 'bench.js'), '--days', '5', ...TOY], { cwd: ROOT, encoding: 'utf8' });
  assert.match(text, /ticks\/s · [\d.]+ ms\/tick \(budget ≤ 1\.5 ms\/tick: OK\)/);
  assert.match(text, /memory: \d+ MB resident/);
  assert.match(text, /save: [\d.]+ MB/);
  assert.ok(bench.saveBytes > 10000 && bench.memory.rssMb > 10 && bench.overBudget === false);
  // --budget turns the measurement into a pass / fail check.
  assert.throws(() => cli('bench', '--days', '5', '--budget', '0.000001', ...TOY), (err) => err.status === 1 && /OVER/.test(err.stdout));
  assert.match(cli('bench', '--days', '5', '--budget', '1000', ...TOY), /OK/);
  assert.match(text, /geology\.earthquake\s+[\d.]+\s+[\d.]+ %/);
  assert.match(cli('help'), /export-scene/);

  const fails = (args, pattern) => {
    assert.throws(() => cli(...args), (err) => { assert.equal(err.status, 1); assert.match(err.stderr, pattern); return true; });
  };
  fails(['frobnicate'], /Unknown command "frobnicate"/);
  fails(['run', ...TOY, '--spawn', 'bogus@1,2'], /Unknown event type "bogus"/);
  fails(['run', ...TOY, '--spawn', 'flood@Atlantis'], /Unknown place "Atlantis"/);
  fails(['run', ...TOY, '--days', 'many'], /--days needs a number/);
  fails(['run', ...TOY, '--scenario', 'no-such'], /Unknown scenario "no-such"/);
  fails(['replay'], /--save FILE is required/);
  fails(['export-scene', '--save', join(ROOT, 'package.json'), ...TOY], /Not an Earth: Catastrophe save/);
});

test('cli: argument and spawn-spec parsing', () => {
  const a = parseArgs(['--seed', '7', '--spawn', 'a@1,2', 'b@3,4', '--quiet', '--days=3', '--lat', '-33.5']);
  assert.deepEqual(a.flags, { seed: ['7'], spawn: ['a@1,2', 'b@3,4'], quiet: [], days: ['3'], lat: ['-33.5'] });
  const world = syntheticWorld();
  assert.deepEqual(parseSpawnSpec('earthquake@-33.5,-70.6:{"magnitude":8.8,"faultType":"thrust"}@2', world),
    { eventType: 'earthquake', lat: -33.5, lon: -70.6, params: { magnitude: 8.8, faultType: 'thrust' }, day: 2, atTick: 48, placeName: '' });
  assert.deepEqual(parseSpawnSpec('flood@30,25:depthM=4,kind=flash,x=true@1.5', world).params, { depthM: 4, kind: 'flash', x: true });
  assert.equal(parseSpawnSpec('flood@30,25:depthM=4@1.5', world).atTick, 36);
  assert.equal(parseSpawnSpec('flood@30,25', world).atTick, 1, 'no day: the first tick');
  assert.equal(parseSpawnSpec('flood@30,25@0.25', world).atTick, 6);
  const named = parseSpawnSpec('flood@Betaburg:{"note":"a@b:c}"}@4', world);
  assert.equal(named.placeName, 'Betaburg');
  assert.equal(named.params.note, 'a@b:c}');
  assert.equal(named.atTick, 96);
  assert.throws(() => parseSpawnSpec('flood', world), /Bad spawn spec/);
  assert.throws(() => parseSpawnSpec('flood@30,25:{"a":1', world), /Unbalanced/);
  assert.throws(() => parseSpawnSpec('flood@95,25', world), /out of range/);
  assert.throws(() => parseSpawnSpec('flood@30,25@-1', world), /Bad day/);
});

test('exports: GeoJSON handles planet-wide events and tracks across the antimeridian', () => {
  const sim = mkSim(3, { naturalHazards: false });
  const ev = sim.spawn('flood', { depthM: 3 }, { lat: 20, lon: 179.2 });
  ev.data.track = [[0, 20, 178.5], [1, 20.5, 179.6], [2, 21, -179.4], [3, 21.5, -178.2]];
  // A planet-wide event has no point geometry.
  sim.state.events.active.push({ ...ev, id: 99, type: 'solar_storm', category: 'cosmic', data: {}, impact: { ...ev.impact } });
  const gj = eventsGeoJson(sim);
  assert.deepEqual(validateMessage(gj), []);
  const track = gj.features.find((f) => f.properties.kind === 'track');
  assert.equal(track.geometry.type, 'MultiLineString');
  assert.deepEqual(track.geometry.coordinates, [[[178.5, 20], [179.6, 20.5]], [[-179.4, 21], [-178.2, 21.5]]]);
  assert.equal(gj.features.find((f) => f.id === 99).geometry, null);
  assert.equal(gj.features.find((f) => f.id === ev.id).geometry.type, 'Point');
  // CSV builders work on a fresh simulation too (one sample each).
  assert.equal(metricsCsv(sim).trim().split('\n').length, 2);
  assert.equal(countriesCsv(sim).trim().split('\n').length, 1 + 7);
});

test('cli: serve starts the bridge server and stops cleanly on SIGTERM', async () => {
  const child = spawn(process.execPath, [CLI, 'serve', '--port', '8797', '--paused', '--seed', '9', ...TOY], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '';
  child.stderr.on('data', (d) => { stderr += d; });
  const exited = new Promise((res) => child.on('exit', (code, signal) => res({ code, signal })));
  try {
    const url = await new Promise((res, rej) => {
      const timer = setTimeout(() => rej(new Error(`server did not start: ${stdout} ${stderr}`)), 10000);
      child.stdout.on('data', (d) => {
        stdout += d;
        const m = /http:\/\/[\d.]+:\d+/.exec(stdout);
        if (m) { clearTimeout(timer); res(m[0]); }
      });
      child.on('exit', () => { clearTimeout(timer); rej(new Error(`server exited early: ${stderr}`)); });
    });
    const c = new BridgeClient(url);
    await c.connect();
    assert.equal((await c.next('hello')).seed, '9');
    assert.equal((await c.next('snapshot')).tick, 0);
    assert.equal((await c.post('/v1/step', { ticks: 24 })).tick, 24);
    child.kill('SIGTERM');
    assert.equal((await c.next('bye')).reason, 'server_shutdown');
    await c.close();
    const { code } = await exited;
    assert.equal(code, 0);
    assert.match(stdout, /stopped at tick 24 · hash [0-9a-f]{16}/);
  } finally {
    child.kill('SIGKILL');
  }
});
