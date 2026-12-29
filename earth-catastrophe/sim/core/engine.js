// The simulation engine: owns the state, advances time, runs modules in a fixed order,
// applies commands, routes signals, saves and restores.
//
// One tick = one simulated hour. The engine is pure: no DOM, no file or network access,
// no wall clock, no Math.random. The same seed, world, modules and commands always produce
// the same state (see docs/ARCHITECTURE.md → Determinism).

import { RngStream, seedStreamState, normalizeSeed, streamKey } from './rng.js';
import { CITY_COLUMNS, COUNTRY_COLUMNS, GRID_FIELDS, GLOBALS } from './schema.js';
import { EVENT_TYPES, normalizeParams } from './event-types.js';
import { EventStore, createEventsState } from './events.js';
import { ImpactService } from './impact.js';
import { Metrics, createMetricsState } from './metrics.js';
import { newTyped, toJSONValue, fromJSONValue, hashValue } from './codec.js';

export const SAVE_FORMAT = 'earth-catastrophe-save';
export const SAVE_VERSION = 1;
export const TICKS_PER_DAY = 24;
export const MS_PER_TICK = 3600000;

export const DEFAULT_CONFIG = {
  /** 'sandbox' | 'crisis' | 'observer' | 'historical' | 'alternative' */
  mode: 'sandbox',
  /** Hazards arise on their own (earthquakes on faults, cyclone seasons, outbreaks …). */
  naturalHazards: true,
  /** Multiplier on the frequency of naturally arising hazards. */
  hazardRate: 1,
  /** Countries issue warnings, respond and set health policy on their own. */
  aiGovernments: true,
  /** Whom the player is responsible for in crisis mode: { kind: 'country'|'city'|'org', id } or null. */
  player: null,
  /** Long-term warming trend in °C per decade applied by the climate module. */
  warmingPerDecade: 0,
};

function initColumns(spec, world, n) {
  const out = {};
  for (const name of Object.keys(spec)) {
    const col = spec[name];
    const arr = newTyped(col.dtype || 'float32', n);
    if (typeof col.init === 'function') {
      for (let i = 0; i < n; i++) arr[i] = col.init(world, i);
    } else if (col.init) {
      arr.fill(col.init);
    }
    out[name] = arr;
  }
  return out;
}

function validateModules(modules) {
  const seen = new Set();
  for (const m of modules) {
    if (!m || typeof m.id !== 'string') throw new Error('Every module needs a string id');
    if (seen.has(m.id)) throw new Error(`Duplicate module id "${m.id}"`);
    seen.add(m.id);
    if (m.cadence !== undefined && !(Number.isInteger(m.cadence) && m.cadence >= 1)) {
      throw new Error(`Module "${m.id}": cadence must be a positive integer number of ticks`);
    }
  }
}

export class Simulation {
  /**
   * Use Simulation.create() or Simulation.restore().
   * @private
   */
  constructor(world, modules, state) {
    validateModules(modules);
    this.world = world;
    this.modules = modules;
    this.moduleById = new Map(modules.map((m) => [m.id, m]));
    this.state = state;

    // Shortcuts into the shared state.
    this.cities = state.cities;
    this.countries = state.countries;
    this.fields = state.fields;
    this.globals = state.globals;
    this.config = state.config;

    this.events = new EventStore(this);
    this.impact = new ImpactService(this);
    this.metrics = new Metrics(this);

    this._rng = new Map();
    this._signals = [];
    this._outbox = [];
    this._listeners = new Map();
    this._handlers = new Map();   // command type → { module, fn }
    this._signalSubs = new Map(); // signal name → [{ module, fn }]
    this._owners = new Map();     // event type → module
    this.profile = null;          // set to {} to collect per-module step time (ms)

    for (const m of modules) {
      if (m.buildStatic && world.derived[m.id] === undefined) world.derived[m.id] = m.buildStatic(world);
      for (const type of Object.keys(m.commands || {})) {
        if (this._handlers.has(type)) throw new Error(`Command "${type}" is defined by two modules`);
        this._handlers.set(type, { module: m, fn: m.commands[type] });
      }
      for (const name of Object.keys(m.signals || {})) {
        if (!this._signalSubs.has(name)) this._signalSubs.set(name, []);
        this._signalSubs.get(name).push({ module: m, fn: m.signals[name] });
      }
      for (const type of m.eventTypes || []) {
        if (!EVENT_TYPES[type]) throw new Error(`Module "${m.id}" claims unknown event type "${type}"`);
        if (EVENT_TYPES[type].module !== m.id) throw new Error(`Event type "${type}" belongs to "${EVENT_TYPES[type].module}", not "${m.id}"`);
        this._owners.set(type, m);
      }
    }
    this._refreshClock();
  }

  /**
   * Creates a fresh simulation.
   * @param {object} o
   * @param {import('../world/world.js').World} o.world
   * @param {object[]} o.modules   in execution order
   * @param {number|string} [o.seed=1]
   * @param {string|number} [o.startDate='2030-01-01T00:00:00Z']  ISO date or epoch ms (UTC)
   * @param {object} [o.config]    overrides of DEFAULT_CONFIG
   */
  static create({ world, modules = [], seed = 1, startDate = '2030-01-01T00:00:00Z', config = {} }) {
    const startEpochMs = typeof startDate === 'number' ? startDate : Date.parse(startDate);
    if (!Number.isFinite(startEpochMs)) throw new Error(`Invalid startDate "${startDate}"`);
    const fields = {};
    for (const name of Object.keys(GRID_FIELDS)) {
      const arr = new Float32Array(world.grid.size);
      if (GRID_FIELDS[name].init) arr.fill(GRID_FIELDS[name].init);
      fields[name] = arr;
    }
    const globals = {};
    for (const name of Object.keys(GLOBALS)) globals[name] = GLOBALS[name].init;
    const state = {
      tick: 0,
      startEpochMs,
      seed: normalizeSeed(seed),
      world: world.signature,
      config: { ...DEFAULT_CONFIG, ...config },
      rng: {},
      cities: initColumns(CITY_COLUMNS, world, world.cities.length),
      countries: initColumns(COUNTRY_COLUMNS, world, world.countries.length),
      fields,
      globals,
      events: createEventsState(),
      modules: {},
      moduleVersions: {},
      metrics: createMetricsState(world),
      commands: { seq: 0, pending: [], log: [] },
      politics: null,
    };
    const sim = new Simulation(world, modules, state);
    for (const m of modules) {
      state.modules[m.id] = (m.init && m.init(sim)) || {};
      state.moduleVersions[m.id] = m.version || 1;
      sim._flushSignals();
    }
    sim.metrics.sample(true);
    return sim;
  }

  /**
   * Restores a simulation from a save produced by serialize().
   * The same world data pack and a compatible module list are required.
   */
  static restore(save, { world, modules = [] }) {
    if (!save || save.format !== SAVE_FORMAT) throw new Error('Not an Earth: Catastrophe save');
    if (save.version > SAVE_VERSION) throw new Error(`Save version ${save.version} is newer than this build (${SAVE_VERSION})`);
    let state = fromJSONValue(save.state);
    state = migrateState(state, save.version);
    if (state.world !== world.signature) throw new Error('This save belongs to a different world data pack');
    const sim = new Simulation(world, modules, state);
    for (const m of modules) {
      const have = state.moduleVersions[m.id];
      if (have === undefined) {
        state.modules[m.id] = (m.init && m.init(sim)) || {};
      } else if (have !== (m.version || 1)) {
        if (!m.migrate) throw new Error(`Module "${m.id}" changed from v${have} to v${m.version || 1} and has no migration`);
        state.modules[m.id] = m.migrate(state.modules[m.id], have, sim);
      }
      state.moduleVersions[m.id] = m.version || 1;
    }
    sim._signals.length = 0;
    return sim;
  }

  // ---- time -----------------------------------------------------------------------------

  /** Hours since the start of the run. */
  get tick() {
    return this.state.tick;
  }

  /** Days since the start of the run (fractional). */
  get elapsedDays() {
    return this.state.tick / TICKS_PER_DAY;
  }

  /** Simulated time as epoch milliseconds (UTC). */
  get epochMs() {
    return this.state.startEpochMs + this.state.tick * MS_PER_TICK;
  }

  /** Day number as the political simulator counts it (1970-01-01 = 0); one day = 24 ticks. */
  get day() {
    return Math.floor(this.epochMs / 86400000);
  }

  /** Simulated time as a Date (use the getUTC* accessors). */
  get date() {
    return new Date(this.epochMs);
  }

  _refreshClock() {
    const ms = this.epochMs;
    const d = new Date(ms);
    const y = d.getUTCFullYear();
    const y0 = Date.UTC(y, 0, 1), y1 = Date.UTC(y + 1, 0, 1);
    /** Calendar year. */
    this.year = y;
    /** Hour of day, UTC, 0..23. */
    this.hour = d.getUTCHours();
    /** Day of year, 0-based, fractional. */
    this.dayOfYear = (ms - y0) / 86400000;
    /** Position in the year 0..1 (0 = 1 January). */
    this.yearFrac = (ms - y0) / (y1 - y0);
  }

  // ---- random numbers -------------------------------------------------------------------

  /** Named deterministic random stream (see rng.js). Use one name per module or purpose. */
  rng(name) {
    let stream = this._rng.get(name);
    if (!stream) {
      const key = streamKey(name);
      let s = this.state.rng[key];
      if (!s) s = this.state.rng[key] = seedStreamState(this.state.seed, name);
      stream = new RngStream(s);
      this._rng.set(name, stream);
    }
    return stream;
  }

  // ---- political foundation --------------------------------------------------------------

  /**
   * Political conditions of a country: the values of the linked political simulator when a
   * `link:political` snapshot is present, otherwise a stand-in derived from the data pack.
   * @param {number} country  country index
   * @returns {{ linked: boolean, governance: number, trust: number, stability: number, health: number, infra: number, war: number }}
   *   all 0..1; `governance` = capacity of the state to organise a response, `war` = intensity of an ongoing war
   */
  politics(country) {
    let cache = this._politics;
    if (!cache) cache = this._politics = new Array(this.world.countries.length).fill(null);
    let p = cache[country];
    if (p) return p;
    const snap = this.state.politics, c = this.world.countries[country];
    const row = snap && c && c.gpsId ? snap.countries[c.gpsId] : null;
    if (row) p = { linked: true, governance: row.governance, trust: row.trust, stability: row.stability, health: row.health, infra: row.infra, war: row.war || 0 };
    else {
      const r = this.world.resilience[country] || 0;
      p = { linked: false, governance: r, trust: 0.45 + 0.3 * r, stability: 0.55 + 0.4 * r, health: r, infra: r, war: 0 };
    }
    return (cache[country] = p);
  }

  // ---- modules --------------------------------------------------------------------------

  /** Private state of a module. */
  mod(id) {
    return this.state.modules[id];
  }

  has(id) {
    return this.moduleById.has(id);
  }

  /**
   * True if the simulation's built-in government AI should act for this country: AI
   * governments are enabled and the player is not in charge of the country.
   */
  aiControls(country) {
    const cfg = this.state.config;
    if (!cfg.aiGovernments) return false;
    const p = cfg.player;
    return !(p && p.kind === 'country' && p.id === country);
  }

  /** Read-only question to a module: sim.query('epidemic.core', 'pathogens'). Returns undefined if unavailable. */
  query(moduleId, name, args) {
    const m = this.moduleById.get(moduleId);
    if (!m || !m.queries || !m.queries[name]) return undefined;
    return m.queries[name](this, this.state.modules[moduleId], args || {});
  }

  /**
   * Starts an event of the given type through its owning module.
   * @param {string} type   key of EVENT_TYPES
   * @param {object} params catalogue parameters (missing ones are chosen by the module)
   * @param {object} [opts] { lat, lon, cause: parentEvent, name }
   * @returns {object|null} the new event, or null if the owner module is not loaded or declined
   */
  spawn(type, params, opts) {
    const owner = this._owners.get(type);
    if (!owner || !owner.spawn) return null;
    // The type is passed as a fifth argument so that modules owning several types know which one is meant.
    const ev = owner.spawn(this, this.state.modules[owner.id], normalizeParams(type, params || {}), opts || {}, type);
    return ev || null;
  }

  // ---- commands -------------------------------------------------------------------------

  /**
   * Queues an external input (player, scenario script, assistant). It is applied at the
   * start of the given tick (default: the next tick) and recorded in the command log, so a
   * replay reproduces it.
   * @returns {object} the queued command
   */
  command(type, payload = {}, { atTick, by = 'player' } = {}) {
    const c = this.state.commands;
    const tick = Math.max(this.tick + 1, atTick === undefined ? this.tick + 1 : Math.floor(atTick));
    const cmd = { seq: ++c.seq, tick, type, by, payload: JSON.parse(JSON.stringify(payload)) };
    // keep pending sorted by (tick, seq)
    let i = c.pending.length;
    while (i > 0 && c.pending[i - 1].tick > tick) i--;
    c.pending.splice(i, 0, cmd);
    return cmd;
  }

  /**
   * Re-queues a command with its original sequence number (used by the timeline when it
   * replays history from an older keyframe).
   * @private
   */
  _requeue(cmd) {
    const c = this.state.commands;
    const copy = { seq: cmd.seq, tick: cmd.tick, type: cmd.type, by: cmd.by, payload: JSON.parse(JSON.stringify(cmd.payload)) };
    let i = c.pending.length;
    while (i > 0 && (c.pending[i - 1].tick > copy.tick || (c.pending[i - 1].tick === copy.tick && c.pending[i - 1].seq > copy.seq))) i--;
    c.pending.splice(i, 0, copy);
    if (copy.seq > c.seq) c.seq = copy.seq;
  }

  /**
   * Executes a command immediately, without logging. For in-simulation callers (AI
   * governments, cascades) whose behaviour is already deterministic.
   */
  exec(type, payload = {}) {
    if (type === 'spawn') {
      const ev = this.spawn(payload.eventType, payload.params, { lat: payload.lat, lon: payload.lon, name: payload.name });
      return ev ? { ok: true, eventId: ev.id } : { ok: false, error: 'not_spawned' };
    }
    if (type === 'link:political') {
      // State of the political world (sim/link/political.js → politicalSnapshot); read through sim.politics().
      this.state.politics = payload && payload.countries ? JSON.parse(JSON.stringify(payload)) : null;
      this._politics = null;
      this.emit('politics:changed', { linked: !!this.state.politics });
      return { ok: true };
    }
    if (type === 'config') {
      for (const k of Object.keys(payload)) this.state.config[k] = payload[k];
      this.emit('config:changed', { keys: Object.keys(payload) });
      return { ok: true };
    }
    const h = this._handlers.get(type);
    if (!h) return { ok: false, error: 'unknown_command' };
    const res = h.fn(this, this.state.modules[h.module.id], payload);
    return res === undefined ? { ok: true } : res;
  }

  _applyDueCommands() {
    const c = this.state.commands;
    while (c.pending.length && c.pending[0].tick <= this.state.tick) {
      const cmd = c.pending.shift();
      const result = this.exec(cmd.type, cmd.payload);
      c.log.push(cmd);
      this.emit('command:applied', { command: cmd, result });
      this._flushSignals();
    }
  }

  // ---- signals --------------------------------------------------------------------------

  /** Queues a signal for modules that subscribed to it and for outside listeners. */
  emit(name, payload) {
    this._signals.push(name, payload);
  }

  /** Outside listener (UI, news desk, tests). Listeners must not change the simulation state. Use '*' for all signals. */
  on(name, fn) {
    if (!this._listeners.has(name)) this._listeners.set(name, []);
    this._listeners.get(name).push(fn);
    return () => this.off(name, fn);
  }

  off(name, fn) {
    const list = this._listeners.get(name);
    if (!list) return;
    const i = list.indexOf(fn);
    if (i >= 0) list.splice(i, 1);
  }

  _flushSignals() {
    const q = this._signals;
    let guard = 0;
    for (let i = 0; i < q.length; i += 2) {
      const name = q[i], payload = q[i + 1];
      const subs = this._signalSubs.get(name);
      if (subs) for (const s of subs) s.fn(this, this.state.modules[s.module.id], payload);
      if (this._listeners.size) this._outbox.push(name, payload);
      if (++guard > 200000) throw new Error('Signal storm: more than 200 000 signals in one flush');
    }
    q.length = 0;
  }

  _deliverOutbox() {
    const out = this._outbox;
    if (!out.length) return;
    const any = this._listeners.get('*');
    for (let i = 0; i < out.length; i += 2) {
      const list = this._listeners.get(out[i]);
      if (list) for (const fn of list.slice()) fn(out[i + 1], out[i], this);
      if (any) for (const fn of any.slice()) fn(out[i + 1], out[i], this);
    }
    out.length = 0;
  }

  // ---- stepping -------------------------------------------------------------------------

  /** Advances the simulation by n ticks (hours). */
  step(n = 1) {
    const state = this.state, modules = this.modules, profile = this.profile;
    for (let k = 0; k < n; k++) {
      state.tick++;
      this._refreshClock();
      this._applyDueCommands();
      const tick = state.tick;
      for (let m = 0; m < modules.length; m++) {
        const mod = modules[m];
        if (!mod.step) continue;
        const cadence = mod.cadence || 1;
        if (cadence > 1 && tick % cadence !== (mod.offset || 0)) continue;
        if (profile) {
          const t0 = performance.now();
          mod.step(this, state.modules[mod.id]);
          profile[mod.id] = (profile[mod.id] || 0) + performance.now() - t0;
        } else {
          mod.step(this, state.modules[mod.id]);
        }
        if (this._signals.length) this._flushSignals();
      }
      if (tick % TICKS_PER_DAY === 0) {
        this.events.housekeeping();
        this.metrics.sample(false);
        this.emit('day', { tick }); // lets observers work day by day however many ticks one call advances
        this._flushSignals();
      }
      if (this._outbox.length) this._deliverOutbox();
    }
  }

  /** Advances by whole days. */
  stepDays(days) {
    this.step(Math.round(days * TICKS_PER_DAY));
  }

  // ---- saving ---------------------------------------------------------------------------

  /** Complete, versioned, JSON-serialisable save. */
  serialize(meta = {}) {
    return {
      format: SAVE_FORMAT,
      version: SAVE_VERSION,
      meta: { tick: this.tick, date: new Date(this.epochMs).toISOString(), ...meta },
      state: toJSONValue(this.state),
    };
  }

  /** Hash of the complete state — equal hashes mean identical simulations. */
  hash() {
    return hashValue(this.state);
  }
}

/** Upgrades the state of an older save, version by version. */
function migrateState(state, fromVersion) {
  let v = fromVersion;
  while (v < SAVE_VERSION) {
    const fn = MIGRATIONS[v];
    if (!fn) throw new Error(`No migration from save version ${v}`);
    state = fn(state);
    v++;
  }
  return state;
}

/** MIGRATIONS[n] upgrades a version-n state to version n+1. */
const MIGRATIONS = {};
