// Bridge protocol: a language-neutral, versioned JSON message protocol that lets any
// renderer (the Unreal Engine plugin, a spectator client, a recording) follow a running
// simulation. See docs/BRIDGE_PROTOCOL.md for the schema.
//
// Everything here is a pure function over the simulation API: no I/O, no timers, no wall
// clock. The functions only READ the simulation (sceneDescriptor works on a private copy),
// so calling them never changes sim.hash(). Transport lives in tools/bridge-server.js.
//
// A client that connects at any time gets `hello` + `snapshot`, then `delta`s:
//
//   const cursor = createCursor(sim);        // what a client knows right after a snapshot
//   send(hello(sim)); send(snapshot(sim));
//   loop: sim.step(n); send(delta(cursor, sim));   // delta() advances the cursor
//
// All messages are plain JSON: finite numbers, strings, booleans, null, arrays and plain
// objects only (validateMessage checks it). Grid fields travel quantised + base64.

import { CITY_COLUMNS, COUNTRY_COLUMNS } from '../core/schema.js';
import { EVENT_TYPES, CATEGORIES, PHASES } from '../core/event-types.js';
import { TICKS_PER_DAY, MS_PER_TICK } from '../core/engine.js';
import { bytesToBase64, isTypedArray } from '../core/codec.js';
import { dhypot } from '../core/dmath.js';
import { solarCoordinates } from './solar.js';
import { PROTOCOL, PROTOCOL_VERSION, head } from './source.js';
import { roundTo, q, toPlain, validateMessage } from './util.js';

export { roundTo, q, toPlain, validateMessage, assertPlainJson } from './util.js';

export { PROTOCOL, PROTOCOL_VERSION, DISCLAIMER, sourceOf, head } from './source.js';

/** `kind` of every message the server sends (docs/BRIDGE_PROTOCOL.md). */
export const MESSAGE_KINDS = ['hello', 'snapshot', 'delta', 'deltas', 'fields', 'world', 'time', 'events', 'terrain', 'local-scene',
  'scene', 'scenarios', 'status', 'command', 'save', 'hash', 'error', 'bye'];

const MAX_THREATS = 40;
const MAX_TRACK_POINTS = 256;
const MAX_LOG_TAIL = 8;

// ---- time ------------------------------------------------------------------------------

function isoDate(epochMs) {
  return new Date(epochMs).toISOString();
}

/** Clock block shared by snapshot, delta and scene frames. */
export function timeView(sim) {
  const ms = sim.epochMs;
  const s = solarCoordinates(ms);
  return {
    tick: sim.tick,
    /** Day number as the political simulator counts it (1970-01-01 = 0). */
    day: sim.day,
    /** Days since the start of the run (fractional). */
    elapsedDays: roundTo(sim.elapsedDays, 4),
    date: isoDate(ms),
    year: sim.year,
    dayOfYear: roundTo(sim.dayOfYear, 4),
    hour: sim.hour,
    /** Sub-solar point: where the Sun is in the zenith right now. */
    sun: { lat: roundTo(s.subSolarLat, 3), lon: roundTo(s.subSolarLon, 3) },
  };
}

// ---- events ----------------------------------------------------------------------------

/**
 * Track of a moving event as [[lat, lon], …], taken from `ev.data.track` (or `.path`) —
 * working data while the event is active, the archive summary afterwards. Accepts points
 * as { lat, lon }, [lat, lon], [tick, lat, lon] or a flat [lat, lon, lat, lon, …] list.
 * Returns null when the event carries no track.
 */
export function eventTrack(ev, maxPoints = MAX_TRACK_POINTS) {
  const d = ev && ev.data;
  if (!d || typeof d !== 'object') return null;
  const raw = d.track || d.path;
  if (!raw || (!Array.isArray(raw) && !isTypedArray(raw)) || raw.length === 0) return null;
  let pts = [];
  const okLat = (x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 90;
  const okLon = (x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 360;
  if (typeof raw[0] === 'number') {
    for (let i = 0; i + 1 < raw.length; i += 2) pts.push([raw[i], raw[i + 1]]);
  } else if (Array.isArray(raw[0]) || isTypedArray(raw[0])) {
    const fits = (a, b) => raw.every((p) => p && okLat(p[a]) && okLon(p[b]));
    // [tick, lat, lon] points start with a non-decreasing whole number; [lat, lon, …] points do not.
    let ticksFirst = raw[0].length >= 3 && fits(1, 2);
    for (let i = 0; ticksFirst && i < raw.length; i++) {
      if (!Number.isInteger(raw[i][0]) || (i > 0 && raw[i][0] < raw[i - 1][0])) ticksFirst = false;
    }
    const pair = ticksFirst ? [1, 2] : fits(0, 1) ? [0, 1] : fits(1, 2) ? [1, 2] : null;
    if (!pair) return null;
    for (const p of raw) pts.push([p[pair[0]], p[pair[1]]]);
  } else if (typeof raw[0] === 'object' && raw[0] !== null) {
    for (const p of raw) {
      const lat = p.lat, lon = p.lon ?? p.lng;
      if (okLat(lat) && okLon(lon)) pts.push([lat, lon]);
    }
  }
  pts = pts.filter((p) => okLat(p[0]) && okLon(p[1]));
  if (pts.length < 2) return null;
  if (pts.length > maxPoints) {
    const out = [];
    const step = (pts.length - 1) / (maxPoints - 1);
    for (let i = 0; i < maxPoints; i++) out.push(pts[Math.round(i * step)]);
    pts = out;
  }
  return pts.map((p) => [roundTo(p[0], 4), roundTo(p[1], 4)]);
}

function impactView(im) {
  const o = im || {};
  return {
    deaths: q(o.deaths || 0), injured: q(o.injured || 0), displaced: q(o.displaced || 0),
    lossUsd: q(o.lossUsd || 0), affected: q(o.affected || 0), cities: o.cities || 0,
  };
}

/**
 * Renderer view of one event (active or archived). This is the unit `snapshot.events`,
 * `delta.events.created` and the Unreal FECEvent struct are made of.
 */
export function eventView(sim, ev) {
  const threats = [];
  const src = ev.threats || [];
  for (let i = 0; i < src.length && i < MAX_THREATS; i++) {
    const t = src[i];
    threats.push({ city: t.city, eta: t.eta, level: roundTo(t.level || 0, 3), hazard: t.hazard || '' });
  }
  const log = (ev.log || []).slice(-MAX_LOG_TAIL).map((e) => toPlain(e));
  const view = {
    id: ev.id,
    type: ev.type,
    category: ev.category,
    name: ev.name || '',
    lat: roundTo(ev.lat, 4),
    lon: roundTo(ev.lon, 4),
    country: ev.country,
    startTick: ev.startTick,
    endTick: ev.endTick,
    phase: ev.phase,
    phaseTick: ev.phaseTick,
    severity: roundTo(ev.severity || 0, 4),
    radiusKm: roundTo(ev.radiusKm || 0, 2),
    params: toPlain(ev.params || {}),
    causeId: ev.causeId,
    rootId: ev.rootId,
    impact: impactView(ev.impact),
    threats,
    log,
  };
  const track = eventTrack(ev);
  if (track) view.track = track;
  return view;
}

function sameValue(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Fields of `next` that differ from `prev`, as { id, …changed }, or null if nothing changed. */
function diffEvent(prev, next) {
  let out = null;
  for (const k of Object.keys(next)) {
    if (k === 'log') continue; // new log entries travel as signals
    if (!sameValue(prev[k], next[k])) (out || (out = { id: next.id }))[k] = next[k];
  }
  return out;
}

// ---- city / country tables -------------------------------------------------------------

function pristineValue(spec, world, i) {
  if (!spec) return 0;
  let v = typeof spec.init === 'function' ? spec.init(world, i) : spec.init || 0;
  if ((spec.dtype || 'float32') === 'float32') v = Math.fround(v);
  return q(v);
}

function columnNames(table, wanted) {
  const have = Object.keys(table);
  return wanted ? wanted.filter((n) => have.includes(n)) : have;
}

function rowOf(table, cols, i) {
  const row = { id: i };
  for (let c = 0; c < cols.length; c++) row[cols[c]] = q(table[cols[c]][i]);
  return row;
}

/** The row a city has in an untouched world (what a client assumes for cities it was never sent). */
export function pristineCityRow(sim, id, columns) {
  const cols = columnNames(sim.cities, columns);
  const row = { id };
  for (const name of cols) row[name] = pristineValue(CITY_COLUMNS[name], sim.world, id);
  return row;
}

function cityDeviates(sim, cols, i) {
  const C = sim.cities, world = sim.world;
  for (let c = 0; c < cols.length; c++) {
    const name = cols[c];
    if (q(C[name][i]) !== pristineValue(CITY_COLUMNS[name], world, i)) return true;
  }
  return false;
}

function globalsView(sim) {
  const out = {};
  for (const k of Object.keys(sim.globals)) {
    const v = sim.globals[k];
    out[k] = typeof v === 'number' ? q(v) : toPlain(v);
  }
  return out;
}

// ---- grid fields -----------------------------------------------------------------------

/**
 * Quantises a grid array for the wire.
 * value ≈ offset + scale · sample, samples row-major (row 0 = north, column 0 = west).
 * @param {ArrayLike<number>} arr
 * @param {{ w: number, h: number, bits?: 8|16, range?: [number, number] }} o
 * @returns {{ w, h, enc: 'const', value } | { w, h, enc: 'u8'|'u16le', offset, scale, min, max, data }}
 */
export function encodeField(arr, { w, h, bits = 8, range } = {}) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) { lo = 0; hi = 0; }
  if (range) { lo = range[0]; hi = range[1]; }
  if (!(hi > lo)) return { w, h, enc: 'const', value: lo + 0 };
  const wide = bits === 16;
  const levels = wide ? 65535 : 255;
  const scale = (hi - lo) / levels;
  const n = arr.length;
  const bytes = new Uint8Array(wide ? n * 2 : n);
  for (let i = 0; i < n; i++) {
    let s = Math.round((arr[i] - lo) / scale);
    if (!(s > 0)) s = 0; else if (s > levels) s = levels;
    if (wide) { bytes[2 * i] = s & 0xff; bytes[2 * i + 1] = s >>> 8; } else bytes[i] = s;
  }
  return { w, h, enc: wide ? 'u16le' : 'u8', offset: lo, scale, min: lo, max: hi, data: bytesToBase64(bytes) };
}

/** Inverse of encodeField (reference decoder, used by tests and JS clients). Returns a Float32Array. */
export function decodeField(f) {
  const n = f.w * f.h;
  const out = new Float32Array(n);
  if (f.enc === 'const') { out.fill(f.value); return out; }
  let bytes;
  if (typeof Buffer !== 'undefined') bytes = Buffer.from(f.data, 'base64');
  else { const bin = atob(f.data); bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); }
  if (f.enc === 'u16le') for (let i = 0; i < n; i++) out[i] = f.offset + f.scale * (bytes[2 * i] | (bytes[2 * i + 1] << 8));
  else for (let i = 0; i < n; i++) out[i] = f.offset + f.scale * bytes[i];
  return out;
}

/**
 * Encodes the named dynamic grid fields. Besides the names in `sim.fields`, the derived
 * field `windSpeed` (m/s, from windU/windV) is available. Unknown names are skipped.
 * @param {string[]} names
 * @param {{ bits?: 8|16, ranges?: Record<string, [number, number]> }} [o]
 */
export function fieldsView(sim, names, o = {}) {
  const grid = sim.world.grid;
  const out = {};
  for (const name of names || []) {
    let arr = sim.fields[name];
    if (!arr && name === 'windSpeed' && sim.fields.windU && sim.fields.windV) {
      const u = sim.fields.windU, v = sim.fields.windV;
      arr = new Float32Array(u.length);
      for (let i = 0; i < u.length; i++) arr[i] = dhypot(u[i], v[i]);
    }
    if (!arr) continue;
    out[name] = encodeField(arr, { w: grid.w, h: grid.h, bits: o.bits, range: o.ranges && o.ranges[name] });
  }
  return out;
}

// ---- messages --------------------------------------------------------------------------

/**
 * First message to a client: protocol version, what world and module set the server
 * runs, the event-type catalogue summary, start date and seed.
 */
export function hello(sim, extra) {
  const world = sim.world;
  const owned = new Set();
  for (const m of sim.modules) for (const t of m.eventTypes || []) owned.add(t);
  const eventTypes = {};
  for (const type of Object.keys(EVENT_TYPES)) {
    const info = EVENT_TYPES[type];
    eventTypes[type] = {
      category: info.category,
      module: info.module,
      icon: info.icon || '',
      label: { hu: info.label.hu, en: info.label.en },
      global: !!info.global,
      available: owned.has(type),
    };
  }
  const categories = {};
  for (const id of Object.keys(CATEGORIES)) categories[id] = { label: { ...CATEGORIES[id].label }, color: CATEGORIES[id].color };
  const msg = {
    ...head(sim, 'hello'),
    ticksPerDay: TICKS_PER_DAY,
    msPerTick: MS_PER_TICK,
    seed: sim.state.seed,
    startDate: isoDate(sim.state.startEpochMs),
    date: isoDate(sim.epochMs),
    world: {
      signature: world.signature,
      version: world.version ?? 0,
      grid: { w: world.grid.w, h: world.grid.h, cellDeg: world.grid.cellDeg },
      counts: {
        countries: world.countries.length, cities: world.cities.length, plates: world.plates.length,
        volcanoes: world.volcanoes.length, airports: world.airports.length, ports: world.ports.length,
        powerPlants: world.powerPlants.length, rivers: world.rivers.length,
      },
    },
    modules: sim.modules.map((m) => ({ id: m.id, version: m.version || 1 })),
    eventTypes,
    categories,
    phases: PHASES.slice(),
    schema: {
      cityColumns: Object.keys(sim.cities),
      countryColumns: Object.keys(sim.countries),
      fields: Object.keys(sim.fields),
      globals: Object.keys(sim.globals),
    },
    config: toPlain(sim.config),
  };
  if (extra) Object.assign(msg, toPlain(extra));
  return msg;
}

/**
 * Static world tables for renderers that do not load the data pack themselves.
 * @param {{ cities?: boolean, countries?: boolean, layers?: string[] }} [o]
 *   layers: names of `world.layers` to include, quantised to 16 bit (e.g. ['elevation', 'landFrac']).
 */
export function worldInfo(sim, o = {}) {
  const world = sim.world;
  const msg = {
    ...head(sim, 'world'), signature: world.signature,
    grid: { w: world.grid.w, h: world.grid.h, cellDeg: world.grid.cellDeg },
  };
  if (o.cities !== false) {
    msg.cities = world.cities.map((c, id) => ({
      id, name: c.name, nameHu: c.nameHu || c.name, country: c.country,
      lat: roundTo(c.lat, 4), lon: roundTo(c.lon, 4), pop: Math.round(c.pop),
      capital: !!c.capital, coastal: !!c.coastal, elev: Math.round(c.elev || 0),
    }));
  }
  if (o.countries !== false) {
    msg.countries = world.countries.map((c, id) => ({
      id, iso3: c.iso3, name: c.name, nameHu: c.nameHu || c.name, continent: c.continent || '',
      lat: roundTo(c.lat ?? 0, 3), lon: roundTo(c.lon ?? 0, 3), pop: Math.round(c.pop), capitalCity: c.capitalCity ?? -1,
    }));
  }
  if (o.layers && o.layers.length) {
    msg.layers = {};
    for (const name of o.layers) {
      const arr = world.layers[name];
      if (arr) msg.layers[name] = encodeField(arr, { w: world.grid.w, h: world.grid.h, bits: 16 });
    }
  }
  return msg;
}

/**
 * Everything a renderer needs to draw the planet now.
 * @param {object} [o]
 * @param {boolean}  [o.allCities=false]  send every city row, not only cities that deviate from pristine
 * @param {string[]} [o.cityColumns]      default: every column of sim.cities
 * @param {string[]} [o.countryColumns]   default: every column of sim.countries
 * @param {boolean}  [o.countries=true]   include the country table
 * @param {string[]} [o.fields]           dynamic grid fields to include (quantised + base64)
 * @param {8|16}     [o.fieldBits=8]
 * @param {number}   [o.archive=0]        also include the N most recently ended events
 * @param {boolean}  [o.hash=false]       include sim.hash() (desync check)
 */
export function snapshot(sim, o = {}) {
  const cityCols = columnNames(sim.cities, o.cityColumns);
  const countryCols = columnNames(sim.countries, o.countryColumns);
  const nCity = sim.world.cities.length;
  const rows = [];
  for (let i = 0; i < nCity; i++) {
    if (o.allCities || cityDeviates(sim, cityCols, i)) rows.push(rowOf(sim.cities, cityCols, i));
  }
  const msg = {
    ...head(sim, 'snapshot'),
    time: timeView(sim),
    globals: globalsView(sim),
    events: sim.events.active.map((ev) => eventView(sim, ev)),
    cities: { columns: cityCols, all: !!o.allCities, total: nCity, rows },
    counts: { active: sim.events.active.length, archived: sim.events.archive.length, nextEventId: sim.state.events.nextId },
  };
  if (o.countries !== false) {
    const cRows = [];
    for (let i = 0; i < sim.world.countries.length; i++) cRows.push(rowOf(sim.countries, countryCols, i));
    msg.countries = { columns: countryCols, rows: cRows };
  }
  if (o.archive > 0) {
    const arch = sim.events.archive;
    msg.archive = arch.slice(Math.max(0, arch.length - o.archive)).map((ev) => eventView(sim, ev));
  }
  if (o.fields && o.fields.length) msg.fields = fieldsView(sim, o.fields, { bits: o.fieldBits, ranges: o.fieldRanges });
  if (o.hash) msg.hash = sim.hash();
  return msg;
}

/**
 * Cursor = what a client knows after receiving `snapshot(sim, o)` at this tick. `delta`
 * compares the simulation against it and advances it. One cursor serves any number of
 * clients that are in sync; a late joiner gets a fresh snapshot at the cursor's tick.
 * The cursor is server-side bookkeeping (it holds typed arrays) and is never sent.
 * @param {object} [o] { cityColumns, countryColumns, countryEvery = 24 (ticks between country-table diffs) }
 */
export function createCursor(sim, o = {}) {
  const cityCols = columnNames(sim.cities, o.cityColumns);
  const countryCols = columnNames(sim.countries, o.countryColumns);
  const nCity = sim.world.cities.length, nCountry = sim.world.countries.length;
  const cursor = {
    tick: sim.tick,
    nextEventId: sim.state.events.nextId,
    events: new Map(),
    cityCols, city: {}, cityRaw: {},
    countryCols, country: {}, countryRaw: {},
    countryEvery: Math.max(1, Math.floor(o.countryEvery ?? TICKS_PER_DAY)),
    countryTick: sim.tick,
    globals: globalsView(sim),
    commandLogLength: sim.state.commands.log.length,
  };
  for (const ev of sim.events.active) cursor.events.set(ev.id, eventView(sim, ev));
  for (const name of cityCols) {
    const a = new Float64Array(nCity), src = sim.cities[name];
    for (let i = 0; i < nCity; i++) a[i] = q(src[i]);
    cursor.city[name] = a;
    cursor.cityRaw[name] = Float64Array.from(src);
  }
  for (const name of countryCols) {
    const a = new Float64Array(nCountry), src = sim.countries[name];
    for (let i = 0; i < nCountry; i++) a[i] = q(src[i]);
    cursor.country[name] = a;
    cursor.countryRaw[name] = Float64Array.from(src);
  }
  return cursor;
}

/** Alias of createCursor: the "previous snapshot info" that delta() takes. */
export const snapshotInfo = createCursor;

function changedRows(table, cols, last, raw) {
  const rows = [];
  if (!cols.length) return rows;
  const n = last[cols[0]].length;
  let flags = null;
  // Column by column: typed-array scans, almost always without a single difference.
  for (let c = 0; c < cols.length; c++) {
    const src = table[cols[c]], seen = raw[cols[c]], sent = last[cols[c]];
    for (let i = 0; i < n; i++) {
      const x = src[i];
      if (x === seen[i]) continue;
      seen[i] = x;
      const v = q(x);
      if (v !== sent[i]) { sent[i] = v; (flags || (flags = new Uint8Array(n)))[i] = 1; }
    }
  }
  if (flags) for (let i = 0; i < n; i++) if (flags[i]) rows.push(rowOf(table, cols, i));
  return rows;
}

/**
 * Compact update since the cursor's tick: time, changed events (created / updated /
 * ended), changed city rows, changed globals, the country table when due, and signals
 * (phase changes, event log entries, applied commands). Advances the cursor.
 *
 * Events that were created AND ended between two deltas appear in both `created` and
 * `ended`, so a renderer can still flash them.
 *
 * @param {object} cursor  from createCursor() / snapshotInfo()
 * @param {object} [o] { signals: extra signal records to append (see signalView), commandResults: Map seq → result of applied commands, countries: true to force the country table diff }
 */
export function delta(cursor, sim, o = {}) {
  const fromTick = cursor.tick;
  const created = [], updated = [], ended = [], signals = [];
  const active = sim.events.active;
  const activeIds = new Set();

  const pushLog = (ev) => {
    const log = ev.log || [];
    for (let i = 0; i < log.length; i++) {
      const e = log[i];
      if (e.t > fromTick) signals.push({ t: e.t, name: 'event:log', eventId: ev.id, entry: toPlain(e) });
    }
  };

  for (const ev of active) {
    activeIds.add(ev.id);
    const view = eventView(sim, ev);
    const prev = cursor.events.get(ev.id);
    if (!prev) {
      created.push(view);
    } else {
      const d = diffEvent(prev, view);
      if (d) {
        updated.push(d);
        if (d.phase !== undefined) signals.push({ t: view.phaseTick, name: 'event:phase', eventId: ev.id, from: prev.phase, to: view.phase });
      }
    }
    cursor.events.set(ev.id, view);
    pushLog(ev);
  }

  const endedView = (ev) => {
    const v = eventView(sim, ev);
    const out = { id: v.id, endTick: v.endTick, phase: v.phase, phaseTick: v.phaseTick, severity: v.severity, lat: v.lat, lon: v.lon, radiusKm: v.radiusKm, impact: v.impact };
    if (v.track) out.track = v.track;
    return out;
  };

  // Events that came and went between two deltas.
  const nextId = sim.state.events.nextId;
  for (let id = cursor.nextEventId; id < nextId; id++) {
    if (activeIds.has(id)) continue;
    const ev = sim.events.get(id);
    if (!ev) continue;
    created.push(eventView(sim, ev));
    ended.push(endedView(ev));
    pushLog(ev);
  }
  cursor.nextEventId = nextId;

  // Events the client knows as active that have ended.
  const gone = [];
  for (const id of cursor.events.keys()) if (!activeIds.has(id)) gone.push(id);
  gone.sort((a, b) => a - b);
  for (const id of gone) {
    const ev = sim.events.get(id);
    if (ev) {
      ended.push(endedView(ev));
      signals.push({ t: ev.endTick, name: 'event:phase', eventId: id, from: cursor.events.get(id).phase, to: 'ended' });
      pushLog(ev);
    } else {
      ended.push({ id, endTick: sim.tick, phase: 'ended', phaseTick: sim.tick });
    }
    cursor.events.delete(id);
  }
  created.sort((a, b) => a.id - b.id);
  ended.sort((a, b) => a.id - b.id);

  // Commands applied since the last delta (every client sees which inputs were applied).
  const log = sim.state.commands.log;
  for (let i = cursor.commandLogLength; i < log.length; i++) {
    const c = log[i];
    const rec = { t: c.tick, name: 'command:applied', seq: c.seq, command: c.type, by: c.by };
    const result = o.commandResults && o.commandResults.get(c.seq);
    if (result !== undefined) rec.result = toPlain(result, 2);
    signals.push(rec);
  }
  cursor.commandLogLength = log.length;

  if (o.signals) for (const s of o.signals) signals.push(s);
  signals.sort((a, b) => a.t - b.t); // stable: ties keep insertion order

  const msg = {
    ...head(sim, 'delta'),
    fromTick,
    time: timeView(sim),
    events: { created, updated, ended },
    cities: changedRows(sim.cities, cursor.cityCols, cursor.city, cursor.cityRaw),
    signals,
  };

  const g = globalsView(sim);
  let gChanged = null;
  for (const k of Object.keys(g)) {
    if (!sameValue(g[k], cursor.globals[k])) (gChanged || (gChanged = {}))[k] = g[k];
  }
  if (gChanged) { msg.globals = gChanged; cursor.globals = g; }

  if (o.countries || sim.tick - cursor.countryTick >= cursor.countryEvery) {
    const rows = changedRows(sim.countries, cursor.countryCols, cursor.country, cursor.countryRaw);
    if (rows.length) msg.countries = rows;
    cursor.countryTick = sim.tick;
  }

  cursor.tick = sim.tick;
  return msg;
}

/**
 * Converts a simulation signal (sim.on('*', (payload, name) => …)) into a compact,
 * JSON-plain record for `delta.signals`: event objects become `eventId`, everything else
 * is copied shallowly with numbers cut to 6 significant digits.
 */
export function signalView(name, payload, tick) {
  const out = { t: tick, name };
  if (payload && typeof payload === 'object') {
    for (const k of Object.keys(payload)) {
      const v = payload[k];
      if (k === 'event' && v && typeof v === 'object') out.eventId = v.id;
      else if (k === 'command' && v && typeof v === 'object') { out.seq = v.seq; out.command = v.type; out.by = v.by; }
      else if (k === 't' || k === 'name') continue;
      else if (v !== undefined && typeof v !== 'function') out[k] = toPlain(v, 3);
    }
  }
  return out;
}

// ---- client → server requests ---------------------------------------------------------

export const MAX_STEP_TICKS = 24000;
export const MAX_SPEED = 100000;

/**
 * Validates the body of a control request.
 * @param {'step'|'speed'|'command'} action
 * @returns {{ ok: true, req: object } | { ok: false, error: string }}
 *
 *   step     { ticks }                               advance now (1..24000)
 *   speed    { ticksPerSecond }                      0 pauses
 *   command  { type, payload?, atTick?, by? }        → sim.command(type, payload, { atTick, by })
 */
export function normalizeRequest(action, body) {
  const m = body === undefined || body === null ? {} : body;
  if (typeof m !== 'object' || Array.isArray(m)) return { ok: false, error: 'invalid_body' };
  if (action === 'step') {
    const ticks = Math.floor(Number(m.ticks ?? 1));
    return ticks >= 1 && ticks <= MAX_STEP_TICKS ? { ok: true, req: { ticks } } : { ok: false, error: 'bad_step_count' };
  }
  if (action === 'speed') {
    const s = Number(m.ticksPerSecond);
    return s >= 0 && s <= MAX_SPEED ? { ok: true, req: { ticksPerSecond: s } } : { ok: false, error: 'bad_speed' };
  }
  if (action === 'command') {
    if (typeof m.type !== 'string' || !m.type) return { ok: false, error: 'bad_command' };
    const req = { type: m.type, payload: m.payload && typeof m.payload === 'object' && !Array.isArray(m.payload) ? m.payload : {}, by: 'client' };
    if (validateMessage(req.payload).length) return { ok: false, error: 'bad_payload' };
    if (m.atTick !== undefined && m.atTick !== null) {
      const t = Math.floor(Number(m.atTick));
      if (!Number.isFinite(t) || t < 0) return { ok: false, error: 'bad_tick' };
      req.atTick = t;
    }
    if (typeof m.by === 'string' && m.by) req.by = m.by.slice(0, 64);
    return { ok: true, req };
  }
  return { ok: false, error: 'unknown_action' };
}

export { sceneDescriptor, SCENE_FORMAT, SCENE_VERSION } from './scene.js';
export { solarCoordinates, subSolarPoint, sunAngles } from './solar.js';
export { localScene, terrainMessage, LOCAL_SCENE_VERSION } from './local.js';
export { eventEffects, EFFECT_KINDS } from './effects.js';
export { cameraRigs, CAMERA_MODES } from './cameras.js';
