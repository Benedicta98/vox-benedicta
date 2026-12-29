// The hosted game behind the bridge server: one live simulation on a timeline, the deltas
// it produced, and deterministic access to its past. No HTTP in here — tools/bridge-server.js
// is the transport. (Lives in tools/, not sim/: it uses the wall clock to pace the run.)

import { Simulation } from '../../sim/core/engine.js';
import { Timeline } from '../../sim/core/timeline.js';
import { createCursor, delta, hello, snapshot, signalView, head, DISCLAIMER } from '../../sim/bridge/protocol.js';
import { sceneDescriptor } from '../../sim/bridge/scene.js';
import { sceneWindow, simAtTick, scenarioOf } from '../../sim/bridge/replay.js';

/** Error with an HTTP status and a machine-readable code. */
export class BridgeError extends Error {
  constructor(status, code, message) {
    super(message || code);
    this.status = status;
    this.code = code;
  }
}

// Already expressed by the delta itself (created / updated / ended, event:phase, event:log).
const ENGINE_SIGNALS = new Set(['event:created', 'event:phase', 'event:log', 'event:ended', 'command:applied']);
const MAX_HISTORY = 2000;
const MAX_HISTORY_CHARS = 48 * 1024 * 1024;
/** A client further behind than this gets a snapshot instead of the missed deltas. */
const MAX_CATCH_UP = 500;

export class BridgeHost {
  /**
   * @param {object} o
   * @param {{ sim, initialConfig?, save? }} o.game     the first game
   * @param {(options) => { sim, initialConfig }} [o.createGame]   for new games over the bridge
   * @param {number} [o.ticksPerSecond=0]
   * @param {number} [o.keyframeDays=30]
   * @param {number} [o.maxTicksPerFrame=48]  longest uninterrupted stretch of simulation
   */
  constructor({ game, createGame, ticksPerSecond = 0, keyframeDays = 30, maxTicksPerFrame = 48 }) {
    this.createGame = createGame || null;
    this.keyframeDays = keyframeDays;
    this.maxTicksPerFrame = Math.max(1, maxTicksPerFrame);
    this.speed = Math.max(0, ticksPerSecond);
    this._resumeSpeed = this.speed || 1;
    this._listeners = new Set();
    this._queue = Promise.resolve();
    this._sessionNo = 0;
    this._acc = 0;
    this._last = performance.now();
    this._busy = false;
    this.closed = false;
    this._adopt(game);
  }

  // ---- sessions ---------------------------------------------------------------------------

  _adopt({ sim, timeline, initialConfig, save }) {
    if (this._off) this._off();
    this.sessionId = `s${++this._sessionNo}`;
    this.timeline = timeline || new Timeline({ sim, keyframeDays: this.keyframeDays });
    this.initialConfig = initialConfig || (save && save.meta && save.meta.initialConfig) || null;
    /** Tick from which keyframes exist; older ticks are re-simulated from the start of the run. */
    this.loadTick = this.sim.tick;
    this._prehistory = null;
    this._replay = null;
    this._seq = 0;
    this._history = [];
    this._historyChars = 0;
    this._cursor = createCursor(this.sim);
    this._signals = [];
    this._results = new Map();
    const live = this.sim;
    this._off = live.on('*', (payload, name) => {
      if (name === 'command:applied') { this._results.set(payload.command.seq, payload.result ?? null); return; }
      if (!ENGINE_SIGNALS.has(name) && this._signals.length < 500) this._signals.push(signalView(name, payload, live.tick));
    });
  }

  get sim() {
    return this.timeline.sim;
  }

  get cursor() {
    return `${this.sessionId}:${this._seq}`;
  }

  status() {
    return { session: this.sessionId, cursor: this.cursor, ticksPerSecond: this.speed, paused: this.speed === 0, loadTick: this.loadTick, branch: this.timeline.current.name };
  }

  /** Runs a state-changing job after all earlier ones. */
  _enqueue(job) {
    const run = this._queue.then(() => {
      if (this.closed) throw new BridgeError(503, 'server_closing');
      return job();
    });
    this._queue = run.catch(() => {});
    return run;
  }

  /** Starts a new game: { seed, scenario, variant, startDate, config }. */
  newGame(options) {
    if (!this.createGame) throw new BridgeError(409, 'fixed_game', 'This server was started for one game only');
    return this._enqueue(async () => {
      let game;
      try { game = await this.createGame(options); } catch (err) { throw new BridgeError(400, 'cannot_start', err.message); }
      this._adopt(game);
      this._broadcast('session');
    });
  }

  /** Continues a save (sim.serialize()) or a saved timeline (Timeline.serialize()). */
  loadGame(save) {
    const { world, modules } = this.timeline;
    return this._enqueue(() => {
      let game;
      try {
        if (save && save.format === 'earth-catastrophe-timeline') {
          const timeline = Timeline.restore(save, { world, modules });
          const own = save.branches.find((b) => b.id === timeline.current.id) || save.branches[0];
          game = { timeline, save: { ...own.save, meta: { ...own.save.meta, ...save.meta } } };
          timeline.sim.scenario = scenarioOf(game.save);
        } else {
          const sim = Simulation.restore(save, { world, modules });
          sim.scenario = scenarioOf(save);
          game = { sim, save };
        }
      } catch (err) { throw new BridgeError(400, 'bad_save', err.message); }
      this._adopt(game);
      this._broadcast('session');
    });
  }

  saveMeta() {
    const meta = { tool: 'earth-catastrophe-bridge', seed: this.sim.state.seed, fictional: true };
    if (this.initialConfig) meta.initialConfig = this.initialConfig;
    const sc = this.sim.scenario;
    if (sc) meta.scenario = { id: sc.id, variantId: sc.variantId ?? null };
    return meta;
  }

  // ---- time ---------------------------------------------------------------------------------

  /** Steps the live simulation once and publishes one delta. Keeps cursor == simulation state. */
  _advance(n) {
    this.timeline.advance(n);
    const msg = delta(this._cursor, this.sim, { signals: this._signals, commandResults: this._results });
    this._signals = [];
    this._results.clear();
    this._seq++;
    msg.cursor = this.cursor;
    const text = JSON.stringify(msg);
    this._history.push({ seq: this._seq, text });
    this._historyChars += text.length;
    while (this._history.length > MAX_HISTORY || (this._historyChars > MAX_HISTORY_CHARS && this._history.length > 1)) {
      this._historyChars -= this._history.shift().text.length;
    }
    this._broadcast('delta', text);
  }

  /** Advances n ticks in slices, so that other requests are served in between. */
  step(n) {
    return this._enqueue(async () => {
      this._busy = true;
      try {
        for (let left = n; left > 0 && !this.closed; left -= this.maxTicksPerFrame) {
          this._advance(Math.min(left, this.maxTicksPerFrame));
          await new Promise((r) => setImmediate(r));
        }
      } finally {
        this._busy = false;
        this._last = performance.now();
        this._acc = 0;
      }
    });
  }

  setSpeed(ticksPerSecond) {
    if (ticksPerSecond > 0) this._resumeSpeed = ticksPerSecond;
    this.speed = ticksPerSecond;
    this._acc = 0;
    this._last = performance.now();
  }

  resume() {
    this.setSpeed(this._resumeSpeed);
  }

  /** Called periodically by the transport: advances the running clock. */
  pump() {
    if (this.closed || this._busy) return;
    const now = performance.now();
    const dt = Math.min(1, (now - this._last) / 1000);
    this._last = now;
    if (this.speed <= 0) return;
    this._acc = Math.min(this._acc + this.speed * dt, this.maxTicksPerFrame);
    const n = Math.floor(this._acc);
    if (n >= 1) { this._acc -= n; this._advance(n); }
  }

  command({ type, payload, atTick, by }) {
    return this.timeline.command(type, payload, { atTick, by });
  }

  // ---- what clients read -------------------------------------------------------------------

  subscribe(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _broadcast(what, text) {
    for (const fn of [...this._listeners]) fn(what, text);
  }

  hello(extra) {
    return { ...hello(this.sim, extra), disclaimer: DISCLAIMER, ...this.status() };
  }

  /** Snapshot of the present, carrying the cursor from which deltas continue. */
  snapshot(options) {
    return { ...snapshot(this.sim, options), cursor: this.cursor };
  }

  /** Raw JSON texts of the deltas after a cursor, or null when the client must resynchronise. */
  deltasSince(since) {
    const m = /^(s\d+):(\d+)$/.exec(String(since || ''));
    if (!m || m[1] !== this.sessionId) return null;
    const seq = Number(m[2]), missing = this._seq - seq;
    if (missing < 0 || missing > MAX_CATCH_UP || missing > this._history.length) return null;
    return missing === 0 ? [] : this._history.slice(-missing).map((h) => h.text);
  }

  /** Answer to GET /v1/delta as JSON text (the deltas are spliced in as they were sent). */
  deltaResponse(since) {
    const list = this.deltasSince(since);
    const base = { ...head(this.sim, 'deltas'), cursor: this.cursor, reset: !list };
    if (!list) base.snapshot = this.snapshot();
    return `${JSON.stringify(base).slice(0, -1)},"deltas":[${(list || []).join(',')}]}`;
  }

  // ---- the past -----------------------------------------------------------------------------

  /**
   * A private simulation standing at `tick` (≤ now). Treat it as read-only; consecutive
   * forward requests (scrubbing, playback) reuse it.
   */
  simAt(tick) {
    if (!Number.isInteger(tick) || tick < 0) throw new BridgeError(400, 'bad_tick');
    if (tick === this.sim.tick) return this.sim;
    if (tick > this.sim.tick) throw new BridgeError(409, 'future_tick', `The simulation is at tick ${this.sim.tick}`);
    const timeline = tick >= this.loadTick ? this.timeline : this._prehistoryTimeline();
    // Commands issued later could still apply before the cached copy's future: key the cache by them.
    const key = `${timeline === this.timeline ? 'live' : 'pre'}:${timeline.current.id}:${timeline.current.future.length}`;
    const c = this._replay;
    if (c && c.key === key && c.sim.tick <= tick && tick - c.sim.tick <= timeline.keyframeTicks) {
      if (tick > c.sim.tick) c.sim.step(tick - c.sim.tick);
      return c.sim;
    }
    const sim = simAtTick(timeline, tick);
    sim.scenario = this.sim.scenario;
    this._replay = { key, sim };
    return sim;
  }

  /**
   * The part of the run before a loaded save: re-simulated from tick 0 out of the save's
   * command log, and accepted only if it arrives at exactly the state of the save.
   */
  _prehistoryTimeline() {
    if (this._prehistory) return this._prehistory;
    const kf = this.timeline.current.keyframes[0].save;
    const st = kf.state, { world, modules } = this.timeline;
    const sim = Simulation.create({ world, modules, seed: st.seed, startDate: st.startEpochMs, config: this.initialConfig || st.config });
    for (const cmd of [...st.commands.log, ...st.commands.pending]) sim._requeue(cmd);
    const tl = new Timeline({ sim, keyframeDays: this.keyframeDays });
    tl.advance(this.loadTick);
    if (tl.sim.hash() !== Simulation.restore(kf, { world, modules }).hash()) {
      throw new BridgeError(409, 'history_not_reproducible', 'Re-simulating this save from the start does not reproduce it (other modules, world pack or initial config)');
    }
    return (this._prehistory = tl);
  }

  /** Cinematic scene descriptor of a past window (see sim/bridge/scene.js), strictly from what has happened. */
  cinematic(o) {
    let win = {};
    if (Number.isInteger(o.eventId)) {
      if (!this.sim.events.get(o.eventId)) throw new BridgeError(404, 'no_event');
      win = sceneWindow(this.sim, o.eventId, o);
    }
    const opts = { ...win };
    for (const k of Object.keys(o)) if (o[k] !== undefined) opts[k] = o[k];
    if (!(Number.isFinite(opts.lat) && Number.isFinite(opts.lon))) throw new BridgeError(400, 'bad_place', 'Give event, or lat and lon');
    const now = this.sim.tick;
    opts.fromTick = opts.fromTick ?? Math.max(0, now - 72);
    opts.toTick = Math.min(now, opts.toTick ?? opts.fromTick + 72);
    if (!(opts.toTick > opts.fromTick)) throw new BridgeError(409, 'window_in_future', `Nothing to film yet: the simulation is at tick ${now}`);
    return sceneDescriptor(this.simAt(opts.fromTick), opts);
  }

  close() {
    this.closed = true;
    if (this._off) this._off();
    this._listeners.clear();
  }
}
