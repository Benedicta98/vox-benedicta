// Game controller of the browser preview: owns the timeline (and through it the live
// simulation), the game clock, observers (news desk, assistant), saves and the selection.
// It is the only place where the presentation layer advances or commands the simulation.
//
// Events (game.on(name, fn)):
//   'sim'      { sim, reason }      the live Simulation object was replaced (new game, load, seek, fork, branch switch)
//   'tick'     { sim, ticks }       the simulation advanced (at most once per animation frame)
//   'day'      { sim }              a simulated day boundary was crossed
//   'speed'    { speed, paused }
//   'select'   { selection }        selection = { kind: 'city'|'country'|'event'|'point'|'volcano', id, lat, lon } | null
//   'focus'    { lat, lon, altitudeKm, eventId? }   camera should fly somewhere
//   'view'     { view }             'globe' | 'local'
//   'layer'    { layer }            active map layer id
//   'lang'     { lang }
//   'branches' { timeline }         branch list changed
//   'command'  { command }          the player queued an order (also while paused)
//   'toast'    { text, kind }       transient message for the player
//   'saves'    {}                   save list changed

import { Emitter } from './emitter.js';
import { SaveStore } from './storage.js';
import { Timeline, createSimulation, restoreSimulation, defaultModules, TICKS_PER_DAY } from '../../sim/index.js';

export const SPEEDS = [
  { id: 'h1', ticksPerSec: 1, short: { hu: '1 óra', en: '1 h' }, label: { hu: '1 óra másodpercenként', en: '1 hour per second' } },
  { id: 'h6', ticksPerSec: 6, short: { hu: '6 óra', en: '6 h' }, label: { hu: '6 óra másodpercenként', en: '6 hours per second' } },
  { id: 'd1', ticksPerSec: 24, short: { hu: '1 nap', en: '1 d' }, label: { hu: '1 nap másodpercenként', en: '1 day per second' } },
  { id: 'w1', ticksPerSec: 168, short: { hu: '1 hét', en: '1 wk' }, label: { hu: '1 hét másodpercenként', en: '1 week per second' } },
  { id: 'm1', ticksPerSec: 720, short: { hu: '1 hónap', en: '1 mo' }, label: { hu: '1 hónap másodpercenként', en: '1 month per second' } },
];

const FRAME_BUDGET_MS = 14;
export const BUNDLE_FORMAT = 'earth-catastrophe-bundle';

export class Game extends Emitter {
  /**
   * @param {object} o
   * @param {import('../../sim/world/world.js').World} o.world
   * @param {object} [o.observers] { NewsDesk, Assistant } classes (optional)
   * @param {object[]} [o.scenarios] scenario definitions (see sim/scenarios)
   * @param {Function} [o.applyScenario] (def, { world, modules }) => Simulation
   */
  constructor({ world, observers = {}, scenarios = [], applyScenario = null, lang = 'hu' }) {
    super();
    this.world = world;
    this.modules = defaultModules();
    this.scenarios = scenarios;
    this._applyScenario = applyScenario;
    this._observers = observers;
    this.lang = lang;
    this.saves = new SaveStore();

    this.timeline = null;
    this.desk = null;
    this.assistant = null;
    this.scenario = null;
    this.variantId = null;

    this.speedIndex = 2;
    this.paused = true;
    this._acc = 0;
    /** True while the simulation cannot keep up with the requested speed. */
    this.lagging = false;

    this.selection = null;
    this.view = 'globe';
    this.layer = 'natural';
    this._lastDay = 0;
  }

  /** The live simulation. */
  get sim() {
    return this.timeline ? this.timeline.sim : null;
  }

  get speed() {
    return SPEEDS[this.speedIndex];
  }

  // ---- starting, loading -----------------------------------------------------------------

  /**
   * Starts a new game.
   * @param {object} o { seed, startDate, config, scenarioId, variantId }
   *   scenarioId picks a definition from sim/scenarios; variantId one of its alternative-history variants.
   *   A scenario brings its own seed and start date; values given here override them.
   */
  newGame({ seed, startDate, config = {}, scenarioId = null, variantId = null } = {}) {
    let sim;
    this.startOptions = { config, scenarioId, variantId };
    this.scenario = scenarioId ? this.scenarios.find((s) => s.id === scenarioId) || null : null;
    this.variantId = this.scenario ? variantId : null;
    if (this.scenario && this._applyScenario) {
      sim = this._applyScenario(this.scenario, { world: this.world, modules: this.modules, seed, startDate, config, variantId: this.variantId });
    } else {
      sim = createSimulation({ world: this.world, modules: this.modules, seed: seed ?? 1, startDate, config });
    }
    this._install(new Timeline({ sim }), 'new');
    this.paused = true;
    this.emit('speed', { speed: this.speed, paused: this.paused });
    return sim;
  }

  _install(timeline, reason) {
    this.timeline = timeline;
    timeline.onChange(() => this._simReplaced('timeline'));
    if (this._observers.NewsDesk && !this.desk) this.desk = new this._observers.NewsDesk({ world: this.world, lang: this.lang });
    if (this._observers.Assistant && !this.assistant) this.assistant = new this._observers.Assistant({ game: this });
    if (this.desk && reason !== 'timeline' && this.desk.reset) this.desk.reset();
    this._simReplaced(reason);
    this.emit('branches', { timeline });
  }

  _simReplaced(reason) {
    const sim = this.sim;
    this._lastDay = Math.floor(sim.tick / TICKS_PER_DAY);
    this._acc = 0;
    if (this.desk) this.desk.attach(sim);
    this.emit('sim', { sim, reason });
    this.emit('tick', { sim, ticks: 0 });
  }

  // ---- clock ------------------------------------------------------------------------------

  setSpeed(index) {
    this.speedIndex = Math.max(0, Math.min(SPEEDS.length - 1, index));
    this.emit('speed', { speed: this.speed, paused: this.paused });
  }

  setPaused(paused) {
    this.paused = !!paused;
    this._acc = 0;
    this.emit('speed', { speed: this.speed, paused: this.paused });
  }

  togglePause() {
    this.setPaused(!this.paused);
  }

  /** Advances the simulation according to the game clock. Call once per animation frame. */
  frame(dtMs) {
    if (!this.timeline || this.paused) return 0;
    this._acc += (this.speed.ticksPerSec * Math.min(dtMs, 250)) / 1000;
    let n = Math.floor(this._acc);
    if (n <= 0) return 0;
    this._acc -= n;
    const t0 = performance.now();
    let done = 0;
    const chunk = Math.max(1, Math.min(24, n));
    while (n > 0) {
      const run = Math.min(chunk, n);
      this.timeline.advance(run);
      n -= run;
      done += run;
      if (performance.now() - t0 > FRAME_BUDGET_MS) break;
    }
    this.lagging = n > 0;
    this._acc = this.lagging ? 0 : this._acc; // drop what could not be simulated in time
    this._afterAdvance(done);
    return done;
  }

  /** Advances by an exact number of ticks regardless of the clock (step button, tests, assistant). */
  advance(ticks) {
    this.timeline.advance(ticks);
    this._afterAdvance(ticks);
  }

  _afterAdvance(ticks) {
    const sim = this.sim;
    if (this.desk && this.desk.update) this.desk.update(sim);
    this.emit('tick', { sim, ticks });
    const day = Math.floor(sim.tick / TICKS_PER_DAY);
    if (day !== this._lastDay) {
      this._lastDay = day;
      this.emit('day', { sim });
    }
  }

  // ---- acting on the simulation -----------------------------------------------------------

  /**
   * Issues a player command. If the timeline has been rewound, this forks an alternative
   * history automatically (the original run stays available for comparison).
   */
  command(type, payload = {}, opts = {}) {
    const before = this.timeline.current.id;
    const cmd = this.timeline.command(type, payload, opts);
    if (this.timeline.current.id !== before) this.emit('branches', { timeline: this.timeline });
    this.emit('command', { command: cmd });
    return cmd;
  }

  /** Starts an event at a place (sandbox). */
  spawn(eventType, lat, lon, params = {}, name) {
    return this.command('spawn', { eventType, lat, lon, params, name });
  }

  /**
   * What is needed to bring this run back after a page reload: the run is reproducible, so the
   * seed and the logged orders are enough. Plain JSON, small.
   */
  resumeData() {
    const sim = this.sim, st = sim.state, so = this.startOptions || {};
    const own = (c) => c.by !== 'scenario';
    const order = (c) => ({ tick: c.tick, type: c.type, payload: c.payload, by: c.by });
    return {
      v: 1, seed: String(st.seed), start: st.startEpochMs, scenario: so.scenarioId || null, variant: so.variantId || null,
      config: so.config || {}, tick: sim.tick,
      orders: [...st.commands.log.filter(own).map(order), ...st.commands.pending.filter(own).map(order)],
    };
  }

  /** Starts the run described by resumeData() and queues its orders; the caller then advances to data.tick. */
  resume(data) {
    this.newGame({ seed: data.seed, startDate: new Date(data.start).toISOString(), config: data.config || {}, scenarioId: data.scenario || null, variantId: data.variant || null });
    for (const o of data.orders || []) this.timeline.command(o.type, o.payload, { atTick: o.tick, by: o.by, fork: false });
  }

  seek(tick) {
    this.setPaused(true);
    // Orders replayed on the way must not announce themselves again.
    this._replaying = true;
    try { this.timeline.seek(tick); } finally { this._replaying = false; }
    if (this.timeline.sim.tick !== this._lastSeekTick) this._afterAdvance(0);
    this._lastSeekTick = this.timeline.sim.tick;
  }

  fork(name) {
    const b = this.timeline.fork(name);
    this.emit('branches', { timeline: this.timeline });
    return b;
  }

  switchBranch(id) {
    this.timeline.switchTo(id);
    this.emit('branches', { timeline: this.timeline });
  }

  // ---- selection, navigation, presentation state -------------------------------------------

  select(selection) {
    this.selection = selection || null;
    this.emit('select', { selection: this.selection });
  }

  /** Asks the camera to fly to a place. */
  focus(lat, lon, altitudeKm, extra = {}) {
    this.emit('focus', { lat, lon, altitudeKm, ...extra });
  }

  /** Selects an event and flies to it. */
  focusEvent(ev) {
    if (!ev) return;
    this.select({ kind: 'event', id: ev.id, lat: ev.lat, lon: ev.lon });
    this.focus(ev.lat, ev.lon, Math.max(600, Math.min(9000, (ev.radiusKm || 300) * 4)), { eventId: ev.id });
  }

  setView(view) {
    if (view === this.view) return;
    this.view = view;
    this.emit('view', { view });
  }

  setLayer(layer) {
    this.layer = layer;
    this.emit('layer', { layer });
  }

  setLang(lang) {
    this.lang = lang;
    if (this.desk) this.desk.lang = lang;
    this.emit('lang', { lang });
  }

  toast(text, kind = 'info') {
    if (this._replaying) return;
    this.emit('toast', { text, kind });
  }

  // ---- saves ------------------------------------------------------------------------------

  /** Everything needed to restore the session: all branches plus the news archive. */
  bundle(name = '') {
    const sim = this.sim;
    return {
      format: BUNDLE_FORMAT,
      version: 1,
      name,
      scenarioId: this.scenario ? this.scenario.id : null,
      variantId: this.variantId || null,
      tick: sim.tick,
      date: sim.date.toISOString(),
      mode: sim.config.mode,
      timeline: this.timeline.serialize(),
      desk: this.desk && this.desk.serialize ? this.desk.serialize() : null,
    };
  }

  /** Restores a bundle produced by bundle(). Throws on foreign or incompatible data. */
  loadBundle(bundle) {
    if (!bundle || bundle.format !== BUNDLE_FORMAT) throw new Error('not_a_save');
    const timeline = Timeline.restore(bundle.timeline, { world: this.world, modules: this.modules });
    this.scenario = bundle.scenarioId ? this.scenarios.find((s) => s.id === bundle.scenarioId) || null : null;
    this.variantId = this.scenario ? bundle.variantId || null : null;
    this.setPaused(true);
    this._install(timeline, 'load');
    if (this.desk && bundle.desk && this.desk.restore) {
      this.desk.restore(bundle.desk);
      this.desk.attach(this.sim);
    }
  }

  async saveToSlot(name) {
    const bundle = this.bundle(name);
    const id = `save-${Date.now().toString(36)}`;
    await this.saves.put({
      id, name: name || bundle.date.slice(0, 10), savedAt: Date.now(), tick: bundle.tick, date: bundle.date,
      mode: bundle.mode, branches: this.timeline.branches.length, bundle,
    });
    this.emit('saves', {});
    return id;
  }

  async loadFromSlot(id) {
    const rec = await this.saves.get(id);
    if (!rec) throw new Error('save_not_found');
    this.loadBundle(rec.bundle);
  }

  async deleteSlot(id) {
    await this.saves.remove(id);
    this.emit('saves', {});
  }
}

export { restoreSimulation };
