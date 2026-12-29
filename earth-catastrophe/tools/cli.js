#!/usr/bin/env node
// Headless command line of the simulator — runs without a browser and without Unreal.
//
//   npm run sim -- run --seed 42 --days 365 --out out/run42
//   npm run sim -- run --seed 7 --days 30 --spawn 'earthquake@35.6,139.7:{"magnitude":8.2}@3' --out out/tokyo
//   npm run sim -- hash --seed 42 --days 365
//   npm run sim -- replay --save out/run42/save.json --verify --days 30
//   npm run sim -- export-scene --save out/tokyo/save.json --event 1 --out unreal/EarthCatastrophe/Scenes/tokyo.json
//   npm run sim -- run --scenario crisis-manila --days 20 --out out/manila
//   npm run sim -- compare --save out/run42/save.json --with out/run43/save.json
//   npm run sim -- bench --days 60
//   npm run sim -- serve --seed 42 --speed 2          (bridge server)
//
// Node built-ins only.

import { closeSync, mkdirSync, openSync, writeFileSync, writeSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TICKS_PER_DAY } from '../sim/core/engine.js';
import { EVENT_TYPES } from '../sim/core/event-types.js';
import { hello, snapshot, delta, createCursor, assertPlainJson } from '../sim/bridge/protocol.js';
import { metricsCsv, countriesCsv, eventsGeoJson, attachEventLog, compareRuns, comparisonCsv } from '../sim/bridge/exports.js';
import { sceneFromSave, verifySave } from '../sim/bridge/replay.js';
import { benchMain } from './bench.js';
import {
  PROJECT_ROOT, parseArgs, flag, numFlag, createSimFromArgs, restoreSimFromArgs, scenarioList,
  fmtInt, fmtUsd, sumArray, isoOf,
} from './lib/common.js';

const HELP = `Earth: Catastrophe — headless simulator

Usage: npm run sim -- <command> [flags]        (= node tools/cli.js <command> [flags])

Commands
  run           run a simulation and print a summary; --out DIR exports open formats
  hash          print the state hash after a run (reproducibility check)
  scenarios     list the scenarios and their variants
  replay        load a save, optionally verify it re-simulates identically, continue it
  export        write the open formats (save.json, CSV, GeoJSON) of a save: --save FILE --out DIR
  compare       compare two saved runs: --save A --with B [--out FILE.csv] [--json]
  export-scene  write a cinematic scene descriptor for one event of a saved run (Unreal Sequencer input)
  bench         performance: ms per tick and per module, memory, save size (see bench --help)
  serve         start the bridge server for Unreal (see serve --help)

Simulation flags (run, hash, bench, serve)
  --scenario ID[/VAR]   start from a scenario (see the scenarios command); --variant VAR works too
  --seed N              random seed (number or text; default 1, or the scenario's)
  --days D              simulated days (default 30)
  --start ISO           start date (default 2030-01-01T00:00:00Z)
  --config JSON|FILE    overrides of the simulation config, e.g. '{"naturalHazards":false}'
  --spawn SPEC …        scheduled events:  type@lat,lon[:params][@day]
                        params as JSON or key=value pairs; a place name may replace lat,lon
                        e.g.  earthquake@35.6,139.7:magnitude=8.2@3    flood@Budapest:{"depthM":4}@1.5
  --world PATH|synthetic   world data pack (default data/world/world.json)
  --modules FILES|none     ES module file(s) exporting simulation modules (default: the built-in set)

run
  --out DIR             save.json, metrics.csv, countries.csv, events.geojson, events.ndjson
  --stream [N]          with --out: also bridge.ndjson (hello + snapshot + a delta every N ticks, default 24)
  --log [SEV]           print every event of at least this severity as it happens (default 0.3, 0 = all)
  --quiet               no progress lines

replay
  --save FILE           save to load (required)
  --verify              re-simulate from tick 0 and compare the state hash with the save
  --days D              continue the run for D days (default 0)
  --out DIR             export as for run

export-scene
  --save FILE           save to read (required)
  --list                list the events in the save and exit
  --event ID            event to film; or --lat/--lon for a place
  --radius KM  --from TICK  --to TICK  --hours H  --lead H  --sample N  --terrain N  --centre auto|event|city
  --out FILE            default unreal/EarthCatastrophe/Scenes/scene_<id>.json
  --pretty              indent the JSON
`;

const out = (s = '') => process.stdout.write(s + '\n');
const warn = (s) => process.stderr.write(s + '\n');

/** Path for display: relative to the working directory when it is inside it. */
function shown(path) {
  const rel = relative(process.cwd(), path);
  return rel && !rel.startsWith('..') ? rel : path;
}

function describeRun(built, extra = '') {
  const { sim, world } = built;
  const g = world.grid, sc = sim.scenario;
  out(`world: ${built.worldLabel} (${world.countries.length} countries, ${world.cities.length} cities, grid ${g.w}×${g.h})`);
  out(`modules: ${sim.modules.length} · seed ${sim.state.seed} · start ${isoOf(sim, 0).slice(0, 10)}${sc ? ` · scenario ${sc.id}${sc.variantId ? '/' + sc.variantId : ''}` : ''}${extra}`);
}

function eventCounts(sim) {
  const rows = new Map();
  const stats = sim.state.events.stats;
  for (const type of Object.keys(stats)) rows.set(type, { type, count: stats[type].count, active: 0, deaths: 0, lossUsd: 0 });
  const add = (ev, active) => {
    let r = rows.get(ev.type);
    if (!r) rows.set(ev.type, (r = { type: ev.type, count: 0, active: 0, deaths: 0, lossUsd: 0 }));
    if (active) r.active++;
    r.deaths += ev.impact.deaths;
    r.lossUsd += ev.impact.lossUsd;
  };
  for (const ev of sim.events.archive) add(ev, false);
  for (const ev of sim.events.active) add(ev, true);
  return [...rows.values()].sort((a, b) => b.count - a.count || (a.type < b.type ? -1 : 1));
}

function progressLine(sim) {
  const K = sim.countries;
  const total = Object.values(sim.state.events.stats).reduce((t, s) => t + s.count, 0);
  return `  day ${String(Math.round(sim.elapsedDays)).padStart(5)} | ${isoOf(sim).slice(0, 10)} | active ${String(sim.events.active.length).padStart(4)} | events ${String(total).padStart(6)} | deaths ${fmtInt(sumArray(K.deaths) + sumArray(K.deathsEpi)).padStart(13)} | loss ${fmtUsd(sumArray(K.lossUsd)).padStart(9)}`;
}

function printSummary(sim, perf) {
  const K = sim.countries;
  out('Summary');
  const rows = eventCounts(sim);
  if (!rows.length) out('  events: none');
  else {
    out('  events by type:');
    for (const r of rows) {
      out(`    ${r.type.padEnd(26)} ${String(r.count).padStart(6)}  (active ${r.active}, deaths ${fmtInt(r.deaths)}, loss ${fmtUsd(r.lossUsd)})`);
    }
  }
  out(`  deaths: hazards ${fmtInt(sumArray(K.deaths))} · epidemic ${fmtInt(sumArray(K.deathsEpi))}`);
  out(`  direct losses: ${fmtUsd(sumArray(K.lossUsd))} · displaced now: ${fmtInt(sumArray(K.displaced))} · population: ${fmtInt(sumArray(K.pop))}`);
  out(`  final tick ${sim.tick} (${isoOf(sim)}) · hash ${sim.hash()}`);
  if (perf && perf.ticks > 0) {
    const s = perf.ms / 1000;
    out(`  performance: ${fmtInt(perf.ticks)} ticks in ${s.toFixed(2)} s → ${fmtInt(perf.ticks / Math.max(s, 1e-9))} ticks/s (${(perf.ms / perf.ticks).toFixed(3)} ms/tick)`);
  }
}

function saveMeta(args, built) {
  const meta = { tool: 'earth-catastrophe-cli', seed: built.sim.state.seed, fictional: true };
  const initial = built.initialConfig || (built.save && built.save.meta && built.save.meta.initialConfig);
  if (initial) meta.initialConfig = initial;
  const sc = built.sim.scenario;
  if (sc) meta.scenario = { id: sc.id, variantId: sc.variantId ?? null };
  const worldArg = flag(args, 'world') ?? (built.save && built.save.meta && built.save.meta.worldArg);
  const modulesArg = flag(args, 'modules') ?? (built.save && built.save.meta && built.save.meta.modulesArg);
  if (typeof worldArg === 'string') meta.worldArg = worldArg;
  if (typeof modulesArg === 'string') meta.modulesArg = modulesArg;
  return meta;
}

function writeExports(dir, args, built) {
  const { sim } = built;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'save.json'), JSON.stringify(sim.serialize(saveMeta(args, built))));
  writeFileSync(join(dir, 'metrics.csv'), metricsCsv(sim));
  writeFileSync(join(dir, 'countries.csv'), countriesCsv(sim));
  writeFileSync(join(dir, 'events.geojson'), JSON.stringify(eventsGeoJson(sim)));
}

const pct = (x) => `${Math.round(x * 100)} %`;

/** Prints notable events as they happen; returns the function that stops it. */
function printLog(sim, minSeverity) {
  const where = (ev) => {
    if (EVENT_TYPES[ev.type].global) return 'worldwide';
    const p = sim.world.describePlace(ev.lat, ev.lon);
    const near = p.city >= 0 ? `${Math.round(p.cityDistKm)} km from ${sim.world.cities[p.city].name}` : `${ev.lat.toFixed(1)}, ${ev.lon.toFixed(1)}`;
    return p.country >= 0 ? `${near}, ${sim.world.countries[p.country].name}` : p.ocean ? `${near}, ${p.ocean.en}` : near;
  };
  const line = (ev, what) => out(`  ${isoOf(sim).slice(0, 16)}  #${ev.id} ${EVENT_TYPES[ev.type].label.en}${ev.name ? ` "${ev.name}"` : ''}: ${what}`);
  const shown = new Set();
  // Severity grows after the start: an event is announced once it first reaches the threshold.
  const announce = (ev) => {
    if (shown.has(ev.id) || ev.severity < minSeverity) return;
    shown.add(ev.id);
    line(ev, `${where(ev)} · severity ${pct(ev.severity)}${ev.causeId >= 0 ? ` · caused by #${ev.causeId}` : ''}`);
  };
  const offs = [
    sim.on('event:created', ({ event }) => announce(event)),
    sim.on('event:phase', ({ event, to }) => { announce(event); if (shown.has(event.id) && to !== 'ended') line(event, to); }),
    sim.on('event:log', ({ event, entry }) => { announce(event); if (shown.has(event.id)) line(event, entry.k); }),
    sim.on('event:ended', ({ event }) => { if (shown.has(event.id)) line(event, `ended · deaths ${fmtInt(event.impact.deaths)} · loss ${fmtUsd(event.impact.lossUsd)}`); }),
  ];
  return () => { for (const off of offs) off(); };
}

/** Runs `ticks` ticks with progress output, the event log and the optional bridge stream. */
function runTicks(args, built, ticks, outDir) {
  const { sim } = built;
  const quiet = !!flag(args, 'quiet');
  let logFd = null, stopLog = null, streamFd = null, cursor = null;
  const files = [];
  const stopPrint = flag(args, 'log') ? printLog(sim, numFlag(args, 'log', 0.3)) : () => {};
  if (outDir) {
    mkdirSync(outDir, { recursive: true });
    logFd = openSync(join(outDir, 'events.ndjson'), 'w');
    stopLog = attachEventLog(sim, (rec) => writeSync(logFd, JSON.stringify(rec) + '\n'));
    files.push('events.ndjson');
  }
  let chunk = TICKS_PER_DAY;
  const stream = flag(args, 'stream');
  if (outDir && stream) {
    chunk = Math.max(1, Math.floor(stream === true ? TICKS_PER_DAY : Number(stream) || TICKS_PER_DAY));
    streamFd = openSync(join(outDir, 'bridge.ndjson'), 'w');
    writeSync(streamFd, JSON.stringify(hello(sim, { server: { name: 'earth-catastrophe-cli', recording: true } })) + '\n');
    writeSync(streamFd, JSON.stringify(snapshot(sim)) + '\n');
    cursor = createCursor(sim);
    files.push('bridge.ndjson');
  }
  const progressEvery = Math.max(TICKS_PER_DAY, Math.ceil(ticks / 10 / TICKS_PER_DAY) * TICKS_PER_DAY);
  let done = 0, ms = 0, nextProgress = progressEvery;
  while (done < ticks) {
    const n = Math.min(chunk, ticks - done);
    const t0 = performance.now();
    sim.step(n);
    ms += performance.now() - t0;
    done += n;
    if (cursor) writeSync(streamFd, JSON.stringify(delta(cursor, sim)) + '\n');
    if (!quiet && (done >= nextProgress || done === ticks)) {
      out(progressLine(sim));
      while (nextProgress <= done) nextProgress += progressEvery;
    }
  }
  stopPrint();
  if (stopLog) stopLog();
  if (logFd !== null) closeSync(logFd);
  if (streamFd !== null) closeSync(streamFd);
  return { ticks, ms, files };
}

async function cmdRun(args) {
  const days = numFlag(args, 'days', 30);
  if (!(days >= 0)) throw new Error('--days must be ≥ 0');
  const built = await createSimFromArgs(args, { warn });
  const outFlag = flag(args, 'out');
  const outDir = outFlag && outFlag !== true ? resolve(String(outFlag)) : null;
  out('Earth: Catastrophe — headless run (fictional simulation)');
  describeRun(built, ` · ${days} days`);
  for (const s of built.spawns) out(`scheduled: ${s.eventType} at ${s.placeName ? s.placeName + ' ' : ''}(${s.lat}, ${s.lon}) on day ${s.atTick / TICKS_PER_DAY}`);
  const perf = runTicks(args, built, Math.round(days * TICKS_PER_DAY), outDir);
  printSummary(built.sim, perf);
  if (outDir) {
    writeExports(outDir, args, built);
    out(`exports → ${shown(outDir)}/: save.json, metrics.csv, countries.csv, events.geojson, ${perf.files.join(', ')}`);
  }
}

async function cmdHash(args) {
  const days = numFlag(args, 'days', 30);
  const savePath = flag(args, 'save');
  const built = savePath && savePath !== true ? await restoreSimFromArgs(args, String(savePath), { warn }) : await createSimFromArgs(args, { warn });
  built.sim.step(Math.round(days * TICKS_PER_DAY));
  out(built.sim.hash());
}

async function cmdReplay(args) {
  const savePath = flag(args, 'save');
  if (!savePath || savePath === true) throw new Error('replay: --save FILE is required');
  const built = await restoreSimFromArgs(args, String(savePath), { warn });
  const { sim, save } = built;
  out('Earth: Catastrophe — replay (fictional simulation)');
  describeRun(built, ` · loaded tick ${sim.tick} (${isoOf(sim)}) · hash ${sim.hash()}`);
  if (flag(args, 'verify')) {
    const t0 = performance.now();
    const res = verifySave(save, { world: built.world, modules: built.modules });
    const s = ((performance.now() - t0) / 1000).toFixed(2);
    if (res.ok) out(`verify: OK — re-simulating ${res.tick} ticks from the start reproduces the save (hash ${res.actual}, ${s} s)`);
    else {
      out(`verify: MISMATCH — save ${res.expected}, re-simulation ${res.actual} (different module set / world pack, or an initial config that is not recorded in the save)`);
      process.exitCode = 2;
    }
  }
  const days = numFlag(args, 'days', 0);
  const outFlag = flag(args, 'out');
  const outDir = outFlag && outFlag !== true ? resolve(String(outFlag)) : null;
  const perf = days > 0 ? runTicks(args, built, Math.round(days * TICKS_PER_DAY), outDir) : { ticks: 0, ms: 0, files: [] };
  printSummary(sim, perf);
  if (outDir) {
    writeExports(outDir, args, built);
    out(`exports → ${shown(outDir)}/: save.json, metrics.csv, countries.csv, events.geojson${perf.files.length ? ', ' + perf.files.join(', ') : ''}`);
  }
}

function listEvents(sim, top) {
  const all = [...sim.events.archive, ...sim.events.active].sort((a, b) => b.severity - a.severity || a.id - b.id).slice(0, top);
  out(`  ${'id'.padStart(5)}  ${'type'.padEnd(24)} ${'start'.padEnd(16)} ${'status'.padEnd(8)} ${'sev'.padStart(5)} ${'deaths'.padStart(11)}  name / place`);
  for (const ev of all) {
    const place = EVENT_TYPES[ev.type] && EVENT_TYPES[ev.type].global ? 'global' : `${ev.lat.toFixed(2)}, ${ev.lon.toFixed(2)}`;
    out(`  ${String(ev.id).padStart(5)}  ${ev.type.padEnd(24)} ${isoOf(sim, ev.startTick).slice(0, 16)} ${(ev.endTick >= 0 ? 'ended' : ev.phase).padEnd(8)} ${ev.severity.toFixed(2).padStart(5)} ${fmtInt(ev.impact.deaths).padStart(11)}  ${ev.name ? ev.name + ' · ' : ''}${place}`);
  }
}

async function cmdExportScene(args) {
  const savePath = flag(args, 'save');
  if (!savePath || savePath === true) throw new Error('export-scene: --save FILE is required');
  const built = await restoreSimFromArgs(args, String(savePath), { warn });
  const { sim, save, world, modules } = built;
  if (flag(args, 'list')) {
    out(`Events in ${savePath} (tick ${sim.tick}), most severe first:`);
    listEvents(sim, numFlag(args, 'top', 40));
    return;
  }
  const eventId = numFlag(args, 'event', undefined);
  const lat = numFlag(args, 'lat', undefined), lon = numFlag(args, 'lon', undefined);
  if (eventId === undefined && (lat === undefined || lon === undefined)) throw new Error('export-scene: give --event ID (see --list) or --lat and --lon');
  if (eventId !== undefined && !sim.events.get(eventId)) throw new Error(`export-scene: no event ${eventId} in this save (see --list)`);
  const fromTick = numFlag(args, 'from', undefined);
  const hours = numFlag(args, 'hours', undefined);
  let toTick = numFlag(args, 'to', undefined);
  const opts = {
    world, modules,
    eventId, lat, lon,
    radiusKm: numFlag(args, 'radius', undefined),
    fromTick,
    sampleEvery: numFlag(args, 'sample', undefined),
    terrainSamples: numFlag(args, 'terrain', undefined),
    leadTicks: numFlag(args, 'lead', undefined),
    maxTicks: hours,
    centre: flag(args, 'centre'),
  };
  if (toTick === undefined && hours !== undefined && fromTick !== undefined) toTick = fromTick + Math.round(hours);
  opts.toTick = toTick;
  const t0 = performance.now();
  const scene = assertPlainJson(sceneFromSave(save, opts));
  const ms = performance.now() - t0;
  const name = eventId !== undefined ? `scene_${eventId}` : `scene_${scene.origin.lat}_${scene.origin.lon}`;
  const outFlag = flag(args, 'out');
  const path = outFlag && outFlag !== true ? resolve(String(outFlag)) : join(PROJECT_ROOT, 'unreal', 'EarthCatastrophe', 'Scenes', `${name}.json`);
  mkdirSync(dirname(path), { recursive: true });
  const text = flag(args, 'pretty') ? JSON.stringify(scene, null, 1) : JSON.stringify(scene);
  writeFileSync(path, text + '\n');
  const ev = scene.event;
  out(`scene → ${shown(path)} (${fmtInt(text.length / 1024)} kB, re-simulated in ${(ms / 1000).toFixed(2)} s)`);
  out(`  event: ${ev ? `#${ev.id} ${ev.type}${ev.name ? ' "' + ev.name + '"' : ''}` : 'none (place only)'}`);
  out(`  origin: ${scene.origin.lat}, ${scene.origin.lon} · radius ${scene.origin.radiusKm} km${scene.origin.country ? ' · ' + scene.origin.country.name : ''}${scene.origin.nearestCity ? ' · near ' + scene.origin.nearestCity.name : ''}`);
  out(`  window: tick ${scene.time.fromTick} → ${scene.time.toTick} (${scene.time.startDate} → ${scene.time.endDate}), ${scene.time.frames} frames every ${scene.time.sampleEvery} h`);
  out(`  terrain ${scene.terrain.n}×${scene.terrain.n} · cities ${scene.cities.length} · related events ${scene.related.length} · moments ${scene.moments.length}`);
  out(`  shots: ${scene.shots.map((s) => `${s.kind} [${s.fromTick}–${s.toTick}]`).join(', ')}`);
}

async function cmdScenarios() {
  for (const s of await scenarioList()) {
    out(`${s.id.padEnd(30)} ${s.kind.padEnd(11)} ${s.title.en} / ${s.title.hu}`);
    for (const v of s.variants) out(`  /${v.id.padEnd(27)} ${''.padEnd(11)} ${v.title ? `${v.title.en} / ${v.title.hu}` : ''}`);
  }
}

async function cmdExport(args) {
  const savePath = flag(args, 'save'), outFlag = flag(args, 'out');
  if (!savePath || savePath === true || !outFlag || outFlag === true) throw new Error('export: --save FILE and --out DIR are required');
  const built = await restoreSimFromArgs(args, String(savePath), { warn });
  const outDir = resolve(String(outFlag));
  writeExports(outDir, args, built);
  out(`exports → ${shown(outDir)}/: save.json, metrics.csv, countries.csv, events.geojson (tick ${built.sim.tick})`);
}

async function cmdCompare(args) {
  const pathA = flag(args, 'save'), pathB = flag(args, 'with');
  if (!pathA || pathA === true || !pathB || pathB === true) throw new Error('compare: --save A and --with B are required');
  const A = await restoreSimFromArgs(args, String(pathA), { warn }), B = await restoreSimFromArgs(args, String(pathB), { warn });
  const cmp = compareRuns(A.sim, B.sim);
  const outFlag = flag(args, 'out');
  if (outFlag && outFlag !== true) {
    const path = resolve(String(outFlag));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, comparisonCsv(A.sim, B.sim));
  }
  if (flag(args, 'json')) { out(JSON.stringify(cmp, null, 1)); return; }
  out('Earth: Catastrophe — comparison of two runs (fictional simulation)');
  for (const [k, p] of [['a', pathA], ['b', pathB]]) out(`  ${k.toUpperCase()}: ${p} · seed ${cmp[k].seed} · tick ${cmp[k].tick} (${cmp[k].date.slice(0, 10)}) · events ${cmp[k].events} · hash ${cmp[k].hash}`);
  if (cmp.identical) { out('The two runs are identical.'); return; }
  out(cmp.firstDifference ? `First difference in the daily series: day ${cmp.firstDifference.day} (${cmp.firstDifference.series})` : 'No difference in the daily series they share.');
  out(`At the last common sample (day ${cmp.commonDay}):`);
  out(`  ${'series'.padEnd(26)} ${'A'.padStart(16)} ${'B'.padStart(16)} ${'B − A'.padStart(16)}`);
  const n = (x) => (Math.abs(x) >= 1000 ? fmtInt(x) : String(Number(x.toPrecision(5)))).padStart(16);
  for (const m of cmp.metrics) if (m.a !== m.b) out(`  ${m.name.padEnd(26)} ${n(m.a)} ${n(m.b)} ${n(m.b - m.a)}`);
  out('Events by type (A / B):');
  for (const e of cmp.eventTypes) if (e.a || e.b) out(`  ${e.type.padEnd(26)} ${String(e.a).padStart(6)} / ${e.b}`);
}

async function cmdServe(argv) {
  const { serveMain } = await import('./bridge-server.js');
  await serveMain(argv);
}

export async function main(argv = process.argv.slice(2)) {
  const cmd = argv[0];
  const rest = argv.slice(1);
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') { out(HELP); return; }
  if (cmd === 'serve') return cmdServe(rest);
  if (cmd === 'bench') return benchMain(rest);
  const args = parseArgs(rest);
  if (flag(args, 'help')) { out(HELP); return; }
  switch (cmd) {
    case 'run': return cmdRun(args);
    case 'hash': return cmdHash(args);
    case 'replay': return cmdReplay(args);
    case 'export-scene': return cmdExportScene(args);
    case 'scenarios': return cmdScenarios();
    case 'export': return cmdExport(args);
    case 'compare': return cmdCompare(args);
    default: throw new Error(`Unknown command "${cmd}" — try: npm run sim -- help`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => { warn(`error: ${err.message}`); process.exit(1); });
}
