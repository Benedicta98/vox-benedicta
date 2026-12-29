#!/usr/bin/env node
// Bridge server: hosts a simulation and serves render-ready data to external renderers
// (the Unreal ECBridge plugin, recorders, spectators) over HTTP + server-sent events.
// Protocol: docs/BRIDGE_PROTOCOL.md. Node built-ins only.
//
//   node tools/bridge-server.js --seed 42 --speed 2
//   node tools/bridge-server.js --scenario crisis-manila --paused
//   node tools/bridge-server.js --save out/save.json --paused
//
// It follows the conventions of the political simulator's Unreal bridge (port 8791): versioned
// JSON under /v1, this machine only, no requests from web pages, a `source` block in every
// answer. The server is authoritative: clients never write state, they issue commands.

import { createServer } from 'node:http';
import { createWriteStream, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  snapshot, fieldsView, worldInfo, eventView, timeView, normalizeRequest, localScene, terrainMessage, head, toPlain, sourceOf, PROTOCOL, PROTOCOL_VERSION,
} from '../sim/bridge/protocol.js';
import { sunAngles } from '../sim/bridge/solar.js';
import { BridgeHost, BridgeError } from './lib/host.js';
import { parseArgs, flag, numFlag, createSimFromArgs, restoreSimFromArgs, createGameFactory } from './lib/common.js';

export const DEFAULT_PORT = 8792;
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const MAX_BODY = 256 * 1024 * 1024;
const BACKLOG_HIGH = 8 * 1024 * 1024;
const HEARTBEAT_MS = 15000;

const ENDPOINTS = {
  'GET /v1': 'hello: session, clock, world, event catalogue, this list',
  'GET /v1/status': 'session and clock',
  'GET /v1/scenarios': 'scenarios a new session can start from',
  'GET /v1/snapshot?fields=&bits=&allCities=&archive=&hash=&tick=': 'complete render state',
  'GET /v1/delta?since=CURSOR': 'changes since a cursor',
  'GET /v1/stream?since=&fields=&every=&bits=': 'server-sent events: hello, snapshot, delta, fields',
  'GET /v1/time?lat=&lon=&tick=': 'clock and sun direction',
  'GET /v1/events?type=&category=&archive=&tick=': 'events with parameters',
  'GET /v1/scene?event=|city=|lat=&lon=&radius=&samples=&terrain=&tick=': 'local scene of one place',
  'GET /v1/terrain?lat=&lon=&radius=&samples=': 'terrain patch',
  'GET /v1/cinematic?event=|lat=&lon=&radius=&from=&to=&sample=&samples=': 'keyframed scene script of a past window',
  'GET /v1/fields?names=&bits=&tick=': 'grid fields',
  'GET /v1/world?layers=&cities=&countries=': 'static world tables',
  'GET /v1/hash?tick=': 'state hash',
  'GET /v1/save?timeline=': 'save file',
  'POST /v1/session': '{ seed, scenario, variant, startDate, config } starts a new game',
  'POST /v1/session/load': '{ save } continues a save or a saved timeline',
  'POST /v1/step': '{ ticks } or ?ticks= / ?days=',
  'POST /v1/speed': '{ ticksPerSecond }',
  'POST /v1/pause': '',
  'POST /v1/resume': '',
  'POST /v1/command': '{ type, payload, atTick, by }',
};

// ---- query parameters -----------------------------------------------------------------------

function num(q, name, lo, hi) {
  const v = q.get(name);
  if (v === null || v === '') return undefined;
  const x = Number(v);
  if (!Number.isFinite(x) || x < lo || x > hi) throw new BridgeError(400, 'bad_parameter', `${name}: expected a number from ${lo} to ${hi}`);
  return x;
}
const int = (q, name, lo, hi) => { const x = num(q, name, lo, hi); return x === undefined ? undefined : Math.floor(x); };
const yes = (q, name) => ['1', 'true', 'yes'].includes(q.get(name) || '');
const list = (q, name) => (q.get(name) || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 32);
const bitsOf = (q) => (q.get('bits') === '16' ? 16 : 8);

function placeOf(q) {
  return {
    eventId: int(q, 'event', 0, 1e9), cityId: int(q, 'city', 0, 1e9), lat: num(q, 'lat', -90, 90), lon: num(q, 'lon', -360, 360),
    radiusKm: num(q, 'radius', 1, 3000), terrainSamples: int(q, 'samples', 5, 257),
  };
}

function readBody(req) {
  return new Promise((res, rej) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { rej(new BridgeError(413, 'body_too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('error', rej);
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) { res({}); return; }
      try { res(JSON.parse(text)); } catch { rej(new BridgeError(400, 'invalid_json')); }
    });
  });
}

/**
 * Starts the bridge server around an existing game.
 * @param {object} o
 * @param {{ sim, initialConfig?, save? }} o.game
 * @param {Function} [o.createGame]        new games over the bridge (see createGameFactory)
 * @param {() => Promise<object[]>|object[]} [o.scenarios]
 * @param {number}  [o.port=8792]          0 = any free port
 * @param {string}  [o.host='127.0.0.1']   loopback addresses only
 * @param {number}  [o.ticksPerSecond=0]   0 = paused, clients step on demand
 * @param {boolean} [o.allowControl=true]  false = clients may only read
 * @param {number}  [o.frameMs=50]
 * @param {number}  [o.keyframeDays], [o.maxTicksPerFrame]
 * @param {string}  [o.record]             NDJSON file for every broadcast message
 */
export async function startBridgeServer(o) {
  const address = o.host || '127.0.0.1';
  if (!LOOPBACK.has(address)) throw new Error('The bridge only listens on this machine (127.0.0.1)');
  const allowControl = o.allowControl !== false;
  const host = new BridgeHost({ game: o.game, createGame: o.createGame, ticksPerSecond: o.ticksPerSecond, keyframeDays: o.keyframeDays, maxTicksPerFrame: o.maxTicksPerFrame });
  const streams = new Set();
  const status = () => ({ ...host.status(), control: allowControl, clients: streams.size });

  // ---- recording: the same messages a stream client gets, one per line
  const recorder = o.record ? createWriteStream(resolve(o.record), { encoding: 'utf8' }) : null;
  const recordStart = () => { recorder.write(JSON.stringify(host.hello()) + '\n'); recorder.write(JSON.stringify(host.snapshot()) + '\n'); };
  if (recorder) {
    recordStart();
    host.subscribe((what, text) => { if (what === 'delta') recorder.write(text + '\n'); else recordStart(); });
  }

  // ---- server-sent events
  const openStream = (req, res, q) => {
    const names = list(q, 'fields'), every = int(q, 'every', 1, 8760) ?? 24, bits = bitsOf(q);
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', connection: 'keep-alive' });
    res.flushHeaders();
    let fieldsTick = -Infinity, stale = false;
    const write = (kind, text, id) => res.write(`event: ${kind}\n${id ? `id: ${id}\n` : ''}data: ${text}\n\n`);
    const send = (msg) => write(msg.kind, JSON.stringify(msg), msg.cursor);
    const pushFields = (force) => {
      if (!names.length || (!force && host.sim.tick - fieldsTick < every)) return;
      fieldsTick = host.sim.tick;
      send({ ...head(host.sim, 'fields'), fields: fieldsView(host.sim, names, { bits }) });
    };
    const greet = () => { send(host.hello({ clients: streams.size })); send(host.snapshot()); pushFields(true); };
    const stop = host.subscribe((what, text) => {
      if (what === 'session') { greet(); return; }
      if (stale || res.writableLength > BACKLOG_HIGH) { stale = true; return; } // too slow: a snapshot follows once it caught up
      write('delta', text, host.cursor);
      pushFields(false);
    });
    res.on('drain', () => { if (stale) { stale = false; send(host.snapshot()); } });
    const stream = { res, end: () => { send({ ...head(host.sim, 'bye'), reason: 'server_shutdown' }); res.end(); } };
    streams.add(stream);
    const beat = setInterval(() => res.write(': alive\n\n'), HEARTBEAT_MS);
    res.on('close', () => { clearInterval(beat); stop(); streams.delete(stream); });
    const missed = host.deltasSince(req.headers['last-event-id'] || q.get('since'));
    if (missed) for (const text of missed) write('delta', text, JSON.parse(text).cursor);
    else greet();
  };

  // ---- requests
  const simOf = (q) => { const t = int(q, 'tick', 0, 1e9); return t === undefined ? host.sim : host.simAt(t); };

  const get = async (path, q) => {
    switch (path) {
      case '/v1': return { ...host.hello(), ...status(), endpoints: ENDPOINTS };
      case '/v1/status': return { ...head(host.sim, 'status'), ...status(), time: timeView(host.sim) };
      case '/v1/scenarios': return { ...head(host.sim, 'scenarios'), scenarios: o.scenarios ? await o.scenarios() : [] };
      case '/v1/snapshot': {
        const opts = { fields: list(q, 'fields'), fieldBits: bitsOf(q), allCities: yes(q, 'allCities'), archive: int(q, 'archive', 0, 4000) || 0, hash: yes(q, 'hash') };
        const sim = simOf(q);
        return sim === host.sim ? host.snapshot(opts) : { ...snapshot(sim, opts), replay: true };
      }
      case '/v1/delta': return host.deltaResponse(q.get('since')); // JSON text
      case '/v1/time': {
        const sim = simOf(q), lat = num(q, 'lat', -90, 90), lon = num(q, 'lon', -360, 360);
        const msg = { ...head(sim, 'time'), time: timeView(sim) };
        if (lat !== undefined && lon !== undefined) msg.time.sunLocal = toPlain(sunAngles(sim.epochMs, lat, lon));
        return msg;
      }
      case '/v1/events': {
        const sim = simOf(q), type = q.get('type'), category = q.get('category'), n = int(q, 'archive', 0, 4000) || 0;
        const wanted = (ev) => (!type || ev.type === type) && (!category || ev.category === category);
        const ended = n ? sim.events.archive.filter(wanted).slice(-n) : [];
        return { ...head(sim, 'events'), time: timeView(sim), events: sim.events.active.filter(wanted).map((ev) => eventView(sim, ev)), archive: ended.map((ev) => eventView(sim, ev)) };
      }
      case '/v1/scene': {
        const place = placeOf(q), sim = simOf(q);
        let scene;
        try { scene = localScene(sim, { ...place, terrain: yes(q, 'terrain'), maxCities: int(q, 'cities', 0, 24) }); } catch (err) { throw new BridgeError(404, 'no_place', err.message); }
        if (sim !== host.sim) scene.replay = true;
        return scene;
      }
      case '/v1/terrain': {
        const p = placeOf(q);
        if (p.lat === undefined || p.lon === undefined) throw new BridgeError(400, 'bad_place', 'lat and lon are required');
        return terrainMessage(host.sim, { lat: p.lat, lon: p.lon, radiusKm: p.radiusKm ?? 60, samples: p.terrainSamples });
      }
      case '/v1/cinematic': {
        const p = placeOf(q);
        return host.cinematic({
          ...p, cityId: undefined, fromTick: int(q, 'from', 0, 1e9), toTick: int(q, 'to', 0, 1e9), sampleEvery: int(q, 'sample', 1, 10000),
          leadTicks: int(q, 'lead', 0, 10000), maxTicks: int(q, 'hours', 2, 20000), centre: q.get('centre') || undefined,
        });
      }
      case '/v1/fields': { const sim = simOf(q); return { ...head(sim, 'fields'), fields: fieldsView(sim, list(q, 'names'), { bits: bitsOf(q) }) }; }
      case '/v1/world': return worldInfo(host.sim, { cities: q.get('cities') !== '0', countries: q.get('countries') !== '0', layers: list(q, 'layers') });
      case '/v1/hash': { const sim = simOf(q); return { ...head(sim, 'hash'), hash: sim.hash() }; }
      case '/v1/save': {
        const meta = host.saveMeta();
        return { ...head(host.sim, 'save'), save: yes(q, 'timeline') ? { ...host.timeline.serialize(), meta } : host.sim.serialize(meta) };
      }
      default: throw new BridgeError(404, 'not_found', 'No such endpoint; GET /v1 lists them');
    }
  };

  const checked = (action, body) => {
    const r = normalizeRequest(action, body);
    if (!r.ok) throw new BridgeError(400, r.error);
    return r.req;
  };
  const post = async (path, q, body) => {
    const known = ['/v1/session', '/v1/session/load', '/v1/step', '/v1/advance', '/v1/speed', '/v1/pause', '/v1/resume', '/v1/command'];
    if (!known.includes(path)) throw new BridgeError(404, 'not_found', 'No such endpoint; GET /v1 lists them');
    if (!allowControl) throw new BridgeError(403, 'read_only', 'This server only lets clients watch');
    const done = (extra) => ({ ...head(host.sim, 'status'), ok: true, ...status(), ...extra });
    switch (path) {
      case '/v1/session': await host.newGame(body); return done();
      case '/v1/session/load': await host.loadGame(body && body.save ? body.save : body); return done();
      case '/v1/step':
      case '/v1/advance': { // `advance?days=` is the political bridge's spelling
        const days = num(q, 'days', 0, 1000), ticks = int(q, 'ticks', 1, 24000);
        const req = checked('step', { ticks: ticks ?? (days !== undefined ? Math.round(days * 24) : body.ticks ?? (path === '/v1/advance' ? 24 : 1)) });
        await host.step(req.ticks);
        return done({ stepped: req.ticks });
      }
      case '/v1/speed': host.setSpeed(checked('speed', { ticksPerSecond: num(q, 'ticksPerSecond', 0, 1e5) ?? body.ticksPerSecond }).ticksPerSecond); return done();
      case '/v1/pause': host.setSpeed(0); return done();
      case '/v1/resume': host.resume(); return done();
      default: {
        const cmd = host.command(checked('command', body));
        return { ...head(host.sim, 'command'), ok: true, seq: cmd.seq, atTick: cmd.tick, type: cmd.type };
      }
    }
  };

  const reply = (res, code, msg) => {
    const body = Buffer.from(typeof msg === 'string' ? msg : JSON.stringify(msg));
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'content-length': body.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    res.end(body);
  };
  const fail = (res, status, error, message) => reply(res, status, { format: PROTOCOL, version: PROTOCOL_VERSION, kind: 'error', source: sourceOf(host.sim), tick: host.sim.tick, error, message });

  const server = createServer(async (req, res) => {
    try {
      // No web page may read or steer the game through the visitor's browser.
      const name = String(req.headers.host || '').replace(/:\d+$/, '');
      const site = req.headers['sec-fetch-site'];
      if (!LOOPBACK.has(name) || req.headers.origin || (site && site !== 'none')) {
        fail(res, 403, 'forbidden', 'Csak helyi, nem weboldalról érkező kérés engedélyezett. / Local, non-web requests only.');
        return;
      }
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const path = url.pathname.replace(/\/+$/, '') || '/';
      if (req.method === 'GET') {
        if (path === '/v1/stream') openStream(req, res, url.searchParams);
        else reply(res, 200, await get(path, url.searchParams));
      } else if (req.method === 'POST') {
        reply(res, 200, await post(path, url.searchParams, (await readBody(req)) || {}));
      } else throw new BridgeError(405, 'method_not_allowed');
    } catch (err) {
      if (res.headersSent) { res.destroy(); return; }
      if (err instanceof BridgeError) fail(res, err.status, err.code, err.message);
      else { process.stderr.write(`bridge: ${err.stack}\n`); fail(res, 500, 'server_error', 'Internal error in the bridge'); }
    }
  });
  await new Promise((res, rej) => { server.once('error', rej); server.listen(o.port ?? DEFAULT_PORT, address === '[::1]' ? '::1' : address, res); });
  const port = server.address().port;
  const timer = setInterval(() => host.pump(), Math.max(5, o.frameMs ?? 50));

  let closing = null;
  const close = () => closing || (closing = (async () => {
    clearInterval(timer);
    const stopped = new Promise((res) => server.close(res));
    for (const s of [...streams]) s.end();
    host.close();
    server.closeIdleConnections();
    const cut = setTimeout(() => server.closeAllConnections(), 500);
    await stopped;
    clearTimeout(cut);
    if (recorder) await new Promise((res) => recorder.end(res));
  })());

  return {
    port, host, close,
    url: `http://${address.includes(':') ? '[::1]' : '127.0.0.1'}:${port}`,
    get sim() { return host.sim; },
    get clientCount() { return streams.size; },
  };
}

const HELP = `Earth: Catastrophe bridge server — serves a running simulation to Unreal Engine and other renderers

  --port N          TCP port (default ${DEFAULT_PORT}; 0 = any free port). This machine only.
  --speed N         simulated hours per real second (default 1)
  --paused          start paused; clients advance time with POST /v1/step
  --read-only       clients may only watch
  --save FILE       continue a save
  --scenario ID[/VARIANT]  --seed N  --start ISO  --config JSON  --spawn SPEC…  --world PATH|synthetic  --modules FILES
                    as for \`tools/cli.js run\` (new game)
  --keyframes D     simulated days between keyframes for replays (default 30)
  --record FILE     write every broadcast message to an NDJSON file
  --save-on-exit FILE
`;

/** Command-line entry: `node tools/bridge-server.js [flags]` or `node tools/cli.js serve [flags]`. */
export async function serveMain(argv) {
  const args = parseArgs(argv);
  const out = (s) => process.stdout.write(s + '\n');
  if (flag(args, 'help')) { out(HELP); return; }
  const text = (name) => { const v = flag(args, name); return v && v !== true ? String(v) : undefined; };
  const savePath = text('save'), record = text('record');
  const game = savePath ? await restoreSimFromArgs(args, savePath) : await createSimFromArgs(args);
  if (record) mkdirSync(dirname(resolve(record)), { recursive: true });
  const factory = createGameFactory(game.world, game.modules);
  const server = await startBridgeServer({
    game, createGame: factory.create, scenarios: factory.scenarios,
    host: text('host'), port: numFlag(args, 'port', DEFAULT_PORT),
    ticksPerSecond: flag(args, 'paused') ? 0 : numFlag(args, 'speed', 1),
    keyframeDays: numFlag(args, 'keyframes', 30),
    allowControl: !flag(args, 'read-only'), record,
  });
  out(`Earth: Catastrophe bridge server: ${server.url}/v1`);
  out(`world: ${game.worldLabel} · modules: ${server.sim.modules.length} · seed ${server.sim.state.seed} · tick ${server.sim.tick} · speed ${server.host.speed} ticks/s${flag(args, 'read-only') ? ' · read-only' : ''}`);
  out('Fictional simulation. Ctrl+C to stop.');
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    await server.close();
    const path = text('save-on-exit');
    if (path) {
      mkdirSync(dirname(resolve(path)), { recursive: true });
      writeFileSync(resolve(path), JSON.stringify(server.sim.serialize(server.host.saveMeta())));
      out(`saved → ${resolve(path)}`);
    }
    out(`stopped at tick ${server.sim.tick} · hash ${server.sim.hash()}`);
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  serveMain(process.argv.slice(2)).catch((err) => { process.stderr.write(`error: ${err.message}\n`); process.exit(1); });
}
