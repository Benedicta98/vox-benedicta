// Event entities: creation, life cycle, causal chains, archive.
//
// An event is a plain JSON object stored in `state.events.active` (or `.archive` once ended):
//
//   id, type, category, moduleId, name
//   lat, lon            reference point (epicentre, storm centre, origin city …) — may move
//   country             country id at / nearest to the reference point, or -1
//   startTick, endTick  endTick = -1 while active
//   phase, phaseTick    see PHASES in event-types.js
//   severity            0..1, comparable across types (drives news priority and UI emphasis)
//   radiusKm            current footprint radius for display (0 if not meaningful)
//   params              catalogue parameters (see event-types.js), kept current by the owner
//   causeId, rootId     causal parent / first ancestor (-1 / own id for a root event)
//   children            ids of events this one triggered
//   impact              { deaths, injured, displaced, lossUsd, affected, cities } — accumulated by sim.impact
//   hits                { [hazard]: { [cityId]: maxIntensity } }  — bookkeeping for sim.impact
//   cellHits            { [hazard]: { [cellIndex]: maxIntensity } }
//   countries           { [countryId]: deaths } — where the deaths happened
//   cityDeaths          { [cityId]: deaths }
//   topCities           filled at archive time: worst-hit cities [{ id, deaths, intensity, hazard }]
//   threats             places the hazard is expected to reach, kept current by the owner for hazards
//                       with lead time: [{ city, eta (tick), level (0..1 expected severity there), hazard }],
//                       sorted by eta, at most ~40 entries. Read by crisis.response (warnings,
//                       evacuation), the news desk and the UI.
//   log                 key moments [{ t, k, ... }] for the timeline and the news desk
//   data                module-private working data (dropped at archive unless the module keeps a summary)

import { EVENT_TYPES, PHASES } from './event-types.js';
import { haversineKm } from './geo.js';

const MAX_ARCHIVE = 4000;
const RECOVERY_MIN_TICKS = 48;

export function createEventsState() {
  return { nextId: 1, active: [], archive: [], stats: {} };
}

export class EventStore {
  constructor(sim) {
    this.sim = sim;
    this._index = null;
  }

  get s() {
    return this.sim.state.events;
  }

  /** Active events (do not mutate the array). */
  get active() {
    return this.s.active;
  }

  get archive() {
    return this.s.archive;
  }

  _buildIndex() {
    const idx = new Map();
    for (const e of this.s.archive) idx.set(e.id, e);
    for (const e of this.s.active) idx.set(e.id, e);
    this._index = idx;
  }

  /** Event by id (active or archived), or null. */
  get(id) {
    if (!this._index) this._buildIndex();
    return this._index.get(id) || null;
  }

  /** Active events of one type, in creation order. */
  ofType(type) {
    const out = [];
    for (const e of this.s.active) if (e.type === type) out.push(e);
    return out;
  }

  /**
   * Nearest active event of the given types within maxKm of a point — used by modules that
   * react to a shared field (ash in the air, flood water, strong shaking) and want to name
   * the event that caused it. Ties go to the older event. Global events (no location) match
   * at any distance when `types` lists them.
   * @param {string[]} types
   * @returns {object|null}
   */
  nearestActive(lat, lon, types, maxKm = 1500) {
    let best = null, bestD = Infinity;
    for (const e of this.s.active) {
      if (!types.includes(e.type)) continue;
      const d = EVENT_TYPES[e.type].global ? maxKm * 0.999 : haversineKm(lat, lon, e.lat, e.lon) - (e.radiusKm || 0);
      if (d <= maxKm && d < bestD) { best = e; bestD = d; }
    }
    return best;
  }

  /**
   * Creates an event. Called by the owning module (usually from its `spawn`).
   * @param {string} type
   * @param {object} o  { lat, lon, params, cause, name, severity, radiusKm, phase, data, country }
   */
  create(type, o = {}) {
    const info = EVENT_TYPES[type];
    if (!info) throw new Error(`Unknown event type "${type}"`);
    const sim = this.sim;
    const s = this.s;
    const cause = o.cause || null;
    const lat = o.lat ?? 0, lon = o.lon ?? 0;
    const ev = {
      id: s.nextId++,
      type,
      category: info.category,
      moduleId: info.module,
      name: o.name || '',
      lat, lon,
      country: o.country ?? (info.global ? -1 : sim.world.nearestCountry(lat, lon, 600)),
      startTick: sim.tick,
      endTick: -1,
      phase: o.phase || 'onset',
      phaseTick: sim.tick,
      severity: o.severity ?? 0,
      radiusKm: o.radiusKm ?? 0,
      params: o.params ? { ...o.params } : {},
      causeId: cause ? cause.id : -1,
      rootId: -1,
      children: [],
      impact: { deaths: 0, injured: 0, displaced: 0, lossUsd: 0, affected: 0, cities: 0 },
      hits: {},
      cellHits: {},
      countries: {},
      cityDeaths: {},
      threats: [],
      log: [],
      data: o.data || {},
    };
    ev.rootId = cause ? cause.rootId : ev.id;
    if (cause) cause.children.push(ev.id);
    s.active.push(ev);
    if (this._index) this._index.set(ev.id, ev);
    const st = s.stats[type] || (s.stats[type] = { count: 0, deaths: 0, lossUsd: 0 });
    st.count++;
    sim.emit('event:created', { event: ev });
    return ev;
  }

  /** Moves the event to another life-cycle phase (no-op if unchanged). */
  setPhase(ev, phase) {
    if (ev.phase === phase) return;
    if (!PHASES.includes(phase)) throw new Error(`Unknown phase "${phase}"`);
    if (phase === 'ended') { this.end(ev); return; }
    const from = ev.phase;
    ev.phase = phase;
    ev.phaseTick = this.sim.tick;
    this.sim.emit('event:phase', { event: ev, from, to: phase });
  }

  /** Records a notable moment on the event (landfall, wave arrival, threshold crossed …). */
  log(ev, kind, extra) {
    const entry = { t: this.sim.tick, k: kind, ...(extra || {}) };
    ev.log.push(entry);
    if (ev.log.length > 200) ev.log.splice(1, 1); // keep the first entry and the latest ones
    this.sim.emit('event:log', { event: ev, entry });
    return entry;
  }

  /** Ends the event and archives it. */
  end(ev) {
    if (ev.endTick >= 0) return;
    const sim = this.sim, s = this.s;
    const from = ev.phase;
    ev.phase = 'ended';
    ev.phaseTick = sim.tick;
    ev.endTick = sim.tick;
    const i = s.active.indexOf(ev);
    if (i >= 0) s.active.splice(i, 1);

    // Compact: keep the worst-hit cities, drop per-cell bookkeeping.
    const top = [];
    for (const hazard of Object.keys(ev.hits)) {
      const rec = ev.hits[hazard];
      for (const cid of Object.keys(rec)) top.push({ id: +cid, intensity: rec[cid], hazard });
    }
    const cityDeaths = ev.cityDeaths;
    for (const t of top) t.deaths = cityDeaths[t.id] || 0;
    top.sort((a, b) => b.deaths - a.deaths || b.intensity - a.intensity || a.id - b.id);
    const seen = new Set();
    ev.topCities = top.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true))).slice(0, 12);
    delete ev.hits;
    delete ev.cellHits;
    delete ev.cityDeaths;

    const mod = sim.moduleById.get(ev.moduleId);
    const keep = mod && mod.archiveEvent ? mod.archiveEvent(sim, sim.state.modules[mod.id], ev) : null;
    ev.data = keep || {};

    const st = s.stats[ev.type];
    if (st) { st.deaths += ev.impact.deaths; st.lossUsd += ev.impact.lossUsd; }

    s.archive.push(ev);
    if (s.archive.length > MAX_ARCHIVE) this._trimArchive();
    sim.emit('event:phase', { event: ev, from, to: 'ended' });
    sim.emit('event:ended', { event: ev });
  }

  _trimArchive() {
    const arch = this.s.archive;
    // Drop the oldest minor events first; never drop ancestors of active events.
    const protect = new Set();
    for (const e of this.s.active) { protect.add(e.rootId); protect.add(e.causeId); }
    const drop = arch.length - Math.floor(MAX_ARCHIVE * 0.9);
    let dropped = 0;
    for (const limit of [0.15, 0.3, 0.6, 2]) {
      for (let i = 0; i < arch.length && dropped < drop; i++) {
        const e = arch[i];
        if (e && e.severity < limit && !protect.has(e.id)) { arch[i] = null; dropped++; }
      }
      if (dropped >= drop) break;
    }
    this.s.archive = arch.filter(Boolean);
    this._index = null;
  }

  /** All events of a causal chain (root first, then descendants in id order), active or archived. */
  chain(ev) {
    const rootId = ev.rootId;
    const out = [];
    for (const e of this.s.archive) if (e.rootId === rootId) out.push(e);
    for (const e of this.s.active) if (e.rootId === rootId) out.push(e);
    out.sort((a, b) => a.id - b.id);
    return out;
  }

  /**
   * Generic end of the recovery phase: an event in `recovery` ends once the places it hit
   * are repaired, or when the type's maximum recovery time is over. Runs once per sim day.
   */
  housekeeping() {
    const sim = this.sim;
    const cities = sim.cities;
    const tick = sim.tick;
    const ending = [];
    for (const ev of this.s.active) {
      if (ev.phase !== 'recovery') continue;
      const age = tick - ev.phaseTick;
      if (age < RECOVERY_MIN_TICKS) continue;
      const maxTicks = (EVENT_TYPES[ev.type].recoveryMaxDays || 0) * 24;
      let done = age >= maxTicks;
      if (!done) {
        done = true;
        outer: for (const hazard of Object.keys(ev.hits)) {
          const rec = ev.hits[hazard];
          for (const cid of Object.keys(rec)) {
            const c = +cid;
            if (cities.damage[c] > 0.03 || cities.powerInt[c] < 0.95 || cities.waterInt[c] < 0.95 ||
                cities.transportInt[c] < 0.95 || cities.healthInt[c] < 0.95 || cities.commsInt[c] < 0.95) {
              done = false;
              break outer;
            }
          }
        }
      }
      if (done) ending.push(ev);
    }
    for (const ev of ending) this.end(ev);
  }
}
