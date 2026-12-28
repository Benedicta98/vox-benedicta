// The news desk of Meridián, the fictional channel shared with the political simulator.
//
// A pure observer: it reads the simulation (signals + state) and keeps its own
// serialisable archive of language-free story records. It never changes the simulation,
// uses no wall clock, no I/O and no random numbers.
//
// Pipeline:
//   facts.js    fact extraction  — snapshots of events, countries, epidemics, metrics
//   planner.js  content selection — newsworthiness, thresholds, cool-downs, formats
//   desk.js     story threads, idempotent archive, replay / branch handling, rundown
//   realize.js  realisation at display time (realize-hu.js, realize-en.js)
//   broadcast.js the live rundown; studio.js releases in the gps-studio format
//
// Replays and branches. The timeline replaces the Simulation object on every seek / fork /
// branch switch and the app calls attach() again. Every story remembers the "lineage" it
// was written in: a hash of the commands applied up to its tick. A story is on air only
// if its tick is not in the future of the attached simulation AND the attached simulation
// has the same command history up to that tick — so scrubbing back keeps the archive,
// replaying the same history re-creates nothing (stories are idempotent by key), and an
// alternative history gets its own stories without losing those of the original branch.

import { dlog10 } from '../core/dmath.js';
import { hashStr } from './format.js';
import * as F from './facts.js';
import * as P from './planner.js';
import { renderStory, channelInfo, indicatorLines } from './realize.js';
import { LABEL, CHANNEL } from './channel.js';
import { buildRundown } from './broadcast.js';
import { buildStudioShow } from './studio.js';

export const NEWS_FORMAT = 'earth-catastrophe-news';
export const NEWS_VERSION = 1;

const INTRO_WINDOW = 72;       // ticks after its start in which an event is still "breaking"
const LOG_LOOKBACK = 48;
const END_LOOKBACK = 48;
const MAX_TOMBS = 20000;

function mix(h, k) {
  h ^= k;
  h = Math.imul(h, 0x01000193);
  h ^= h >>> 15;
  return h >>> 0;
}

function newMarks(now) {
  return {
    intro: false, retryAt: 0, lastTick: -1e9, pr: 0,
    deaths: 0, displaced: 0, lossUsd: 0, sevBand: 0,
    nextDeaths: 10, nextDisp: 1000, nextLoss: 1e8,
    snapTick: -1e9, phase: '', cat: -1,
    scope: 0, wave: 0, spread: 0, cases: 0, nextSpread: 5, nextCases: 1000,
    logT: now - LOG_LOOKBACK, progAt: 0, threatAt: 0,
    fieldN: 0, fieldAt: -1e9, fieldCity: -1, pressN: 0, pressAt: -1e9, pressDeaths: 0, mapAt: -1e9,
  };
}

export class NewsDesk {
  /**
   * @param {object} o
   * @param {import('../world/world.js').World} o.world
   * @param {'hu'|'en'} [o.lang]        default language of render() / ticker()
   * @param {number} [o.maxStories]     archive cap (the important and the recent are kept)
   * @param {boolean} [o.pollOnUpdate]  also look for threshold facts in update(); switch off to
   *                                    rely on signal ticks only (fully cadence-independent output)
   */
  constructor({ world, lang = 'hu', maxStories = 4000, pollOnUpdate = true } = {}) {
    if (!world) throw new Error('NewsDesk: a World is required');
    this.world = world;
    this._lang = lang === 'en' ? 'en' : 'hu';
    this.seed = '';
    this.maxStories = Math.max(50, maxStories);
    this.pollOnUpdate = pollOnUpdate;
    this.sim = null;
    this.startEpochMs = 0;
    this._off = null;
    this._onSignal = (payload, name, sim) => {
      if (sim !== this.sim) return;
      this._poll(sim);
    };
    this._clear();
  }

  /** Default language of render(), rundown() and ticker(): 'hu' | 'en'. */
  get lang() {
    return this._lang;
  }

  set lang(l) {
    this._lang = l === 'en' ? 'en' : 'hu';
  }

  _base() {
    return { world: this.world, startEpochMs: this.startEpochMs, seed: this.seed };
  }

  _clear() {
    this._stories = [];
    this._index = new Map();    // key → [{ key, lin, tick, story | null }]
    this._byEvent = new Map();  // event id → stories (all lineages)
    this._tombs = [];
    this._seq = 0;
    this._version = 0;
    this._marks = new Map();
    this._vis = null;
    this._lin = null;
    this._polledTick = -1;
    this._polledIds = -1;
    this._buckets = {};
    this._endScan = -1;
    this._pollCount = 0;
    this._renderCache = new Map();
  }

  // ---- lifecycle ---------------------------------------------------------------------------

  /** Forgets everything (new game). Keeps the attached simulation, if any. */
  reset() {
    const sim = this.sim;
    this._clear();
    if (sim) this._resetTransient(sim);
  }

  /**
   * Starts observing a simulation. Call again whenever the live Simulation object is
   * replaced (seek, fork, branch switch, load).
   */
  attach(sim) {
    if (this._off) { this._off(); this._off = null; }
    this.sim = sim;
    if (!sim) return;
    this.startEpochMs = sim.state.startEpochMs;
    if (this.seed !== String(sim.state.seed)) { this.seed = String(sim.state.seed); this._renderCache.clear(); }
    this._off = sim.on('*', this._onSignal);
    this._resetTransient(sim);
    this._poll(sim);
  }

  /** Stops observing (the archive stays). */
  detach() {
    if (this._off) { this._off(); this._off = null; }
    this.sim = null;
  }

  _resetTransient(sim) {
    this._marks.clear();
    this._vis = null;
    this._lin = null;
    this._polledTick = -1;
    this._polledIds = -1;
    this._buckets = {};
    this._endScan = sim.tick - END_LOOKBACK;
    this._syncLineage();
  }

  /** Called by the app after the simulation advanced. */
  update(sim) {
    if (sim && sim !== this.sim) { this.attach(sim); return; }
    if (!this.sim) return;
    if (this.pollOnUpdate) this._poll(this.sim);
  }

  // ---- lineage -----------------------------------------------------------------------------

  _syncLineage() {
    const sim = this.sim;
    if (!sim) return;
    const log = sim.state.commands.log;
    let L = this._lin;
    if (!L || L.sim !== sim || L.n > log.length) {
      const base = mix(mix(hashStr(String(sim.state.seed)), hashStr(String(sim.state.startEpochMs))), hashStr(String(sim.state.world)));
      L = this._lin = { sim, n: 0, ticks: [], hashes: [base] };
    }
    while (L.n < log.length) {
      const c = log[L.n];
      L.ticks.push(c.tick);
      L.hashes.push(mix(L.hashes[L.n], hashStr(`${c.tick}|${c.type}|${JSON.stringify(c.payload)}`)));
      L.n++;
    }
  }

  /** Lineage hash of the attached simulation at a tick (commands applied up to and including it). */
  _linAt(tick) {
    const L = this._lin;
    const t = L.ticks;
    let lo = 0, hi = t.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (t[mid] <= tick) lo = mid + 1; else hi = mid;
    }
    return L.hashes[lo];
  }

  // ---- archive -----------------------------------------------------------------------------

  /** True if a story with this key is already on record for the attached history. */
  _has(key) {
    const list = this._index.get(key);
    if (!list) return false;
    const now = this.sim.tick;
    for (const e of list) if (e.tick <= now && e.lin === this._linAt(e.tick)) return true;
    return false;
  }

  _visible() {
    const sim = this.sim;
    if (!sim) return this._stories.slice().sort((a, b) => a.tick - b.tick || a.seq - b.seq);
    const c = this._vis;
    const logN = sim.state.commands.log.length;
    if (c && c.sim === sim && c.version === this._version && c.logN === logN && sim.tick >= c.tick && sim.tick < c.next) return c.list;
    this._syncLineage();
    const now = sim.tick;
    const list = [];
    let next = Infinity;
    for (const s of this._stories) {
      if (s.tick > now) { if (s.tick < next) next = s.tick; continue; }
      if (s.lin === this._linAt(s.tick)) list.push(s);
    }
    list.sort((a, b) => a.tick - b.tick || a.seq - b.seq);
    const subj = new Map();
    for (const s of list) if (s.subj) subj.set(s.subj, s);
    this._vis = { sim, version: this._version, logN, tick: now, next, list, subj };
    return list;
  }

  /** Latest on-air story about a subject (country aspect, indicator, briefing series …), or null. */
  _lastOf(subj) {
    this._visible();
    return this._vis.subj.get(subj) || null;
  }

  _unindex(story) {
    const list = this._index.get(story.key);
    if (list) {
      const i = list.findIndex((e) => e.story === story);
      if (i >= 0) list.splice(i, 1);
      if (!list.length) this._index.delete(story.key);
    }
    if (story.eventId >= 0) {
      const el = this._byEvent.get(story.eventId);
      if (el) {
        const i = el.indexOf(story);
        if (i >= 0) el.splice(i, 1);
        if (!el.length) this._byEvent.delete(story.eventId);
      }
    }
  }

  _removeStory(story) {
    const i = this._stories.indexOf(story);
    if (i >= 0) this._stories.splice(i, 1);
    this._unindex(story);
    this._version++;
    this._vis = null;
  }

  _addStory(story) {
    story.seq = this._seq++;
    this._stories.push(story);
    let list = this._index.get(story.key);
    if (!list) this._index.set(story.key, (list = []));
    list.push({ key: story.key, lin: story.lin, tick: story.tick, story });
    if (story.eventId >= 0) {
      let el = this._byEvent.get(story.eventId);
      if (!el) this._byEvent.set(story.eventId, (el = []));
      el.push(story);
    }
  }

  /**
   * Puts a story on record at the current tick. Returns the story, or null when the same
   * key is already on record for this history (idempotent re-simulation).
   */
  _emit(kind, key, o) {
    const sim = this.sim, now = sim.tick;
    const lin = this._linAt(now);
    const list = this._index.get(key);
    if (list) {
      for (let i = list.length - 1; i >= 0; i--) {
        const e = list[i];
        if (e.lin !== this._linAt(e.tick)) continue;      // belongs to another history
        if (e.tick <= now) return null;                    // already reported
        // a leftover from a later point of this same history: this pass supersedes it
        if (e.story) this._removeStory(e.story); else list.splice(i, 1);
      }
    }
    const story = {
      id: `${key}~${lin.toString(36)}`,
      key, tick: now, kind,
      priority: Math.max(0, Math.min(100, Math.round(o.priority || 0))),
      eventId: o.eventId ?? -1, rootId: o.rootId ?? -1,
      lat: o.lat ?? 0, lon: o.lon ?? 0, country: o.country ?? -1, city: o.city ?? -1,
      facts: o.facts || {},
      map: o.map || { lat: o.lat ?? 0, lon: o.lon ?? 0, altitudeKm: 9000, layer: 'natural' },
      local: o.local || null,
      lin,
    };
    if (o.subj) story.subj = o.subj;
    if (sim.config.mode === 'historical') story.mode = 'historical';
    // drop near-duplicate follow-ups left over from an earlier pass over the next day
    if (story.eventId >= 0 && kind === 'update') {
      const el = this._byEvent.get(story.eventId);
      if (el) {
        for (const s of el.slice()) {
          if (s.kind === 'update' && s.tick > now && s.tick <= now + 24 && s.lin === this._linAt(s.tick)) this._removeStory(s);
        }
      }
    }
    this._addStory(story);
    this._version++;
    const c = this._vis;
    if (c && c.sim === sim && c.version === this._version - 1 && c.tick <= now && now < c.next) {
      c.list.push(story);
      if (story.subj) c.subj.set(story.subj, story);
      c.version = this._version;
      c.tick = now;
    } else {
      this._vis = null;
    }
    if (story.eventId >= 0) {
      const m = this._marks.get(story.eventId);
      if (m) this._absorb(m, story);
    }
    if (this._stories.length > this.maxStories) this._enforceCap();
    return story;
  }

  _enforceCap() {
    const all = this._stories;
    let newest = 0;
    for (const s of all) if (s.tick > newest) newest = s.tick;
    const keepRecent = newest - 14 * 24;
    const protectedSet = new Set();
    for (const el of this._byEvent.values()) {
      const sorted = el.slice().sort((a, b) => b.tick - a.tick || b.seq - a.seq);
      for (let i = 0; i < Math.min(3, sorted.length); i++) protectedSet.add(sorted[i]);
    }
    const bonus = { weekly_summary: 30, daily_summary: 12, breaking: 10, studio: 6 };
    const cand = all.filter((s) => s.tick <= keepRecent && !protectedSet.has(s));
    cand.sort((a, b) => {
      const ra = a.priority + (bonus[a.kind] || 0) - (newest - a.tick) / 480;
      const rb = b.priority + (bonus[b.kind] || 0) - (newest - b.tick) / 480;
      return ra - rb || a.seq - b.seq;
    });
    let drop = all.length - Math.floor(this.maxStories * 0.85);
    const gone = new Set();
    for (const s of cand) {
      if (drop <= 0) break;
      gone.add(s);
      drop--;
    }
    if (drop > 0) {
      // everything left is recent or protected: let the oldest go anyway
      const rest = all.filter((s) => !gone.has(s)).sort((a, b) => a.tick - b.tick || a.seq - b.seq);
      for (const s of rest) {
        if (drop <= 0) break;
        gone.add(s);
        drop--;
      }
    }
    if (!gone.size) return;
    for (const s of gone) {
      this._unindex(s);
      // keep a tombstone so the key is not reported again in this history
      let list = this._index.get(s.key);
      if (!list) this._index.set(s.key, (list = []));
      const tomb = { key: s.key, lin: s.lin, tick: s.tick, story: null };
      list.push(tomb);
      this._tombs.push(tomb);
    }
    this._stories = all.filter((s) => !gone.has(s));
    if (this._tombs.length > MAX_TOMBS) {
      const cut = this._tombs.splice(0, this._tombs.length - MAX_TOMBS);
      for (const t of cut) {
        const list = this._index.get(t.key);
        if (!list) continue;
        const i = list.indexOf(t);
        if (i >= 0) list.splice(i, 1);
        if (!list.length) this._index.delete(t.key);
      }
    }
    this._version++;
    this._vis = null;
    this._renderCache.clear();
  }

  // ---- marks: what has been reported about an event -----------------------------------------

  _marksOf(evId) {
    let m = this._marks.get(evId);
    if (m) return m;
    const now = this.sim.tick;
    m = newMarks(now);
    const list = this._byEvent.get(evId);
    if (list) {
      for (const s of list) {
        if (s.tick > now || s.lin !== this._linAt(s.tick)) continue;
        this._absorb(m, s);
      }
    }
    this._marks.set(evId, m);
    return m;
  }

  _absorb(m, s) {
    const f = s.facts || {};
    m.intro = true;
    if (s.priority > m.pr) m.pr = s.priority;
    if ((s.kind === 'breaking' || s.kind === 'update') && s.tick > m.lastTick) m.lastTick = s.tick;
    if (f.deaths > m.deaths) m.deaths = f.deaths;
    if (f.displaced > m.displaced) m.displaced = f.displaced;
    if (f.lossUsd > m.lossUsd) m.lossUsd = f.lossUsd;
    m.nextDeaths = P.ladderNext(m.deaths, 10);
    m.nextDisp = P.ladderNext(m.displaced, 1000);
    m.nextLoss = P.decadeNext(m.lossUsd, 1e8);
    const band = P.sevBand(f.sev || 0);
    if (band > m.sevBand) m.sevBand = band;
    if (s.tick >= m.snapTick && f.phase) {
      m.snapTick = s.tick;
      m.phase = f.phase;
      if (f.p && typeof f.p.category === 'number') m.cat = f.p.category;
    }
    if (f.p) {
      const sr = P.SCOPE_RANK[f.p.scope] || 0;
      if (sr > m.scope) m.scope = sr;
      if (f.p.wave > m.wave) m.wave = f.p.wave;
      if (f.p.countriesAffected > m.spread) m.spread = f.p.countriesAffected;
      if (f.p.totalCases > m.cases) m.cases = f.p.totalCases;
      m.nextSpread = P.spreadNext(m.spread);
      m.nextCases = P.decadeNext(m.cases, 1000);
    }
    if (s.kind === 'field_report') {
      m.fieldN++;
      if (s.tick > m.fieldAt) { m.fieldAt = s.tick; m.fieldCity = s.city; }
    } else if (s.kind === 'press_conference') {
      m.pressN++;
      if (s.tick > m.pressAt) m.pressAt = s.tick;
      if (f.deaths > m.pressDeaths) m.pressDeaths = f.deaths;
    } else if (s.kind === 'live_map') {
      if (s.tick > m.mapAt) m.mapAt = s.tick;
    }
  }

  // ---- polling -----------------------------------------------------------------------------

  _poll(sim) {
    const now = sim.tick;
    // once per tick — but again if events came or went since (commands of a paused game, tests)
    const ids = sim.state.events.nextId * 2 + sim.events.active.length;
    if (this._polledTick === now && this._polledIds === ids) return;
    this._polledTick = now;
    this._polledIds = ids;
    this._syncLineage();
    const active = sim.events.active;
    for (let i = 0; i < active.length; i++) this._pollEvent(sim, active[i], now);
    this._pollEnded(sim, now);
    this._pollSchedule(sim, now);
    if (++this._pollCount % 512 === 0 && this._marks.size > active.length + 64) {
      const live = new Set();
      for (const e of active) live.add(e.id);
      for (const id of [...this._marks.keys()]) if (!live.has(id)) this._marks.delete(id);
    }
  }

  _pollEvent(sim, ev, now) {
    const m = this._marksOf(ev.id);
    const toll = F.tollOf(ev);
    if (!m.intro) {
      if (now < m.retryAt) return;
      this._introduce(sim, ev, m, toll, now);
      return;
    }
    const imp = ev.impact;
    const type = ev.type;
    let changed = toll >= m.nextDeaths || imp.displaced >= m.nextDisp || imp.lossUsd >= m.nextLoss ||
      ev.phase !== m.phase || P.sevBand(ev.severity) > m.sevBand;
    if (!changed && type === 'tropical_cyclone') changed = typeof ev.params.category === 'number' && Math.round(ev.params.category) !== Math.round(m.cat);
    if (!changed && type === 'epidemic') {
      const p = ev.params;
      changed = (P.SCOPE_RANK[p.scope] || 0) > m.scope || (p.wave || 0) > Math.max(1, m.wave) ||
        (p.countriesAffected || 0) >= m.nextSpread || (p.totalCases || 0) >= m.nextCases;
    }
    if (changed) this._followUp(sim, ev, m, toll, now);
    const log = ev.log;
    if (log.length && log[log.length - 1].t > m.logT) this._logEntries(sim, ev, m, now);
    if (ev.threats && ev.threats.length && now >= m.threatAt) this._threats(sim, ev, m, toll, now);
    if (now >= m.progAt) this._programmes(sim, ev, m, toll, now);
  }

  _eventStory(kind, key, sim, ev, f, priority, extra = {}) {
    return this._emit(kind, key, {
      priority, eventId: ev.id, rootId: ev.rootId,
      lat: f.global ? 0 : f.lat, lon: f.global ? 0 : f.lon, country: f.country, city: f.city,
      facts: f, map: extra.map || P.mapFocus(f), local: extra.local || null, subj: extra.subj,
    });
  }

  /** 1 when this type of event has not been on air for a month, lower when it is routine. */
  _novelty(type, now) {
    const vis = this._visible();
    let n = 0;
    for (let i = vis.length - 1; i >= 0; i--) {
      const s = vis[i];
      if (s.tick < now - 720) break;
      if (s.kind === 'breaking' && s.facts.type === type) n++;
    }
    return n === 0 ? 1 : n < 3 ? 0.5 : 0.15;
  }

  _minorBlocked(f, now) {
    const vis = this._visible();
    let minor = 0;
    for (let i = vis.length - 1; i >= 0; i--) {
      const s = vis[i];
      if (s.tick < now - 48) break;
      if (s.kind !== 'breaking' || s.priority >= P.PRIORITY.MINOR) continue;
      if (s.facts.type === f.type && s.country === f.country) return true;
      if (s.tick >= now - 24) minor++;
    }
    return minor >= 4;
  }

  _introduce(sim, ev, m, toll, now) {
    const age = now - ev.startTick;
    const quick = P.quickPriority(ev, toll);
    if (age > INTRO_WINDOW && quick < P.PRIORITY.MINOR) { m.retryAt = Infinity; return; }
    const f = F.eventFacts(sim, ev);
    const pr = P.eventPriority(f, { novelty: this._novelty(ev.type, now) });
    const aftershock = ev.type === 'earthquake' && ev.params.aftershockOf !== undefined && ev.params.aftershockOf !== null && ev.causeId >= 0;
    if (aftershock) {
      const mag = f.p.magnitude || 0;
      const root = this._marksOf(ev.rootId);
      const notable = mag >= 5.5 || toll >= 10 || pr >= P.PRIORITY.MINOR;
      if (!notable) { m.retryAt = age > INTRO_WINDOW ? Infinity : now + 6; return; }
      if (pr < P.PRIORITY.MAJOR && now - root.lastTick < 6 && toll < 100) { m.retryAt = now + 3; return; }
      f.sub = 'aftershock';
      const s = this._eventStory('update', `e${ev.id}:new`, sim, ev, f, Math.max(pr, 20));
      if (s) { const rm = this._marks.get(ev.rootId); if (rm && now > rm.lastTick) rm.lastTick = now; }
      m.intro = true;
      this._absorbLive(m, ev, f, now);
      return;
    }
    if (pr < P.PRIORITY.MINOR) {
      const child = ev.causeId >= 0;
      if ((child && pr < 15) || this._minorBlocked(f, now)) {
        m.retryAt = age > INTRO_WINDOW ? Infinity : now + 6;
        return;
      }
    }
    const late = age > INTRO_WINDOW;
    if (late) f.sub = 'ongoing';
    this._eventStory(late ? 'update' : 'breaking', `e${ev.id}:new`, sim, ev, f, pr);
    m.intro = true;
    this._absorbLive(m, ev, f, now);
    m.progAt = now + 1;
    if (pr >= 40 || f.threats.length >= 2) {
      const mf = { ...f, sub: 'intro' };
      this._eventStory('live_map', `e${ev.id}:map:0`, sim, ev, mf, Math.max(10, pr - 5));
    }
  }

  /** Brings the marks in line with a snapshot that has just gone on air. */
  _absorbLive(m, ev, f, now) {
    m.intro = true;
    if (f.deaths > m.deaths) m.deaths = f.deaths;
    if (f.displaced > m.displaced) m.displaced = f.displaced;
    if (f.lossUsd > m.lossUsd) m.lossUsd = f.lossUsd;
    m.nextDeaths = P.ladderNext(m.deaths, 10);
    m.nextDisp = P.ladderNext(m.displaced, 1000);
    m.nextLoss = P.decadeNext(m.lossUsd, 1e8);
    m.sevBand = Math.max(m.sevBand, P.sevBand(f.sev));
    m.snapTick = now;
    m.phase = f.phase;
    if (typeof f.p.category === 'number') m.cat = f.p.category;
    m.scope = Math.max(m.scope, P.SCOPE_RANK[f.p.scope] || 0);
    m.wave = Math.max(m.wave, f.p.wave || 0);
    m.spread = Math.max(m.spread, f.p.countriesAffected || 0);
    m.cases = Math.max(m.cases, f.p.totalCases || 0);
    m.nextSpread = P.spreadNext(m.spread);
    m.nextCases = P.decadeNext(m.cases, 1000);
  }

  _followUp(sim, ev, m, toll, now) {
    const imp = ev.impact;
    const cands = [];
    if (toll >= m.nextDeaths) cands.push({ sub: 'toll', w: P.isDecadeCrossing(m.deaths, toll) ? 3 : 2, level: P.ladderFloor(toll, 10) });
    if (imp.displaced >= m.nextDisp) cands.push({ sub: 'displaced', w: 1.5, level: P.ladderFloor(imp.displaced, 1000) });
    if (imp.lossUsd >= m.nextLoss) cands.push({ sub: 'loss', w: 1, level: P.ladderFloor(imp.lossUsd, 1e8) });
    const band = P.sevBand(ev.severity);
    if (band > m.sevBand) cands.push({ sub: 'severity', w: 2, level: band });
    if (ev.phase !== m.phase) {
      const w = ev.phase !== 'recovery' && m.phase !== 'forecast' && P.MOMENTARY.has(ev.type) ? 0 : ev.phase === 'onset' && m.phase === 'forecast' ? 4 : ev.phase === 'peak' ? 2.2 : ev.phase === 'decay' || ev.phase === 'recovery' ? 1.2 : 0;
      if (w > 0) cands.push({ sub: 'phase', w, level: ev.phase });
      else m.phase = ev.phase; // not newsworthy on its own
    }
    if (ev.type === 'tropical_cyclone' && typeof ev.params.category === 'number' && m.cat >= 0) {
      const cat = Math.round(ev.params.category), was = Math.round(m.cat);
      if (cat > was) cands.push({ sub: 'category', w: 3, level: `u${cat}` });
      else if (cat < was && was >= 3) cands.push({ sub: 'weakened', w: 1.1, level: `d${cat}` });
      else if (cat !== was) m.cat = cat;
    }
    if (ev.type === 'epidemic') {
      const p = ev.params;
      if ((P.SCOPE_RANK[p.scope] || 0) > m.scope) cands.push({ sub: 'scope', w: 4, level: p.scope });
      if ((p.wave || 0) > Math.max(1, m.wave)) cands.push({ sub: 'wave', w: 3, level: p.wave });
      if ((p.countriesAffected || 0) >= m.nextSpread) cands.push({ sub: 'spread', w: 2, level: m.nextSpread });
      if ((p.totalCases || 0) >= m.nextCases) cands.push({ sub: 'cases', w: 2, level: m.nextCases });
    }
    if (!cands.length) return;
    cands.sort((a, b) => b.w - a.w || (a.sub < b.sub ? -1 : 1));
    const main = cands[0];
    const quick = Math.max(m.pr * 0.8, P.quickPriority(ev, toll));
    if (main.w < 4 && now - m.lastTick < P.followUpGap(quick)) return;   // cool-down; picked up by a later poll
    const f = F.eventFacts(sim, ev);
    f.sub = main.sub;
    f.also = cands.slice(1).map((c) => c.sub);
    f.prev = { tick: m.lastTick > -1e8 ? m.lastTick : ev.startTick, deaths: m.deaths, displaced: m.displaced, lossUsd: m.lossUsd, phase: m.phase, cat: m.cat, sevBand: m.sevBand };
    let pr = P.eventPriority(f, { novelty: 0.3 });
    if (main.w >= 3) pr += 5;
    this._eventStory('update', `e${ev.id}:${main.sub}:${main.level}`, sim, ev, f, pr);
    this._absorbLive(m, ev, f, now);
    m.lastTick = now;
    if (pr > m.pr) m.pr = pr;
  }

  _logEntries(sim, ev, m, now) {
    const log = ev.log;
    let best = null, bestW = 0, n = 0;
    for (let i = log.length - 1; i >= 0; i--) {
      const e = log[i];
      if (e.t <= m.logT) break;
      n++;
      const w = P.LOG_KINDS[e.k];
      if (w && (w > bestW || (w === bestW && best && e.t < best.t))) { best = e; bestW = w; }
    }
    m.logT = now;
    if (!best) return;
    const quick = Math.max(m.pr * 0.8, P.quickPriority(ev, F.tollOf(ev)));
    if (quick < 15) return;
    const key = `e${ev.id}:log:${best.t}:${best.k}:${Number.isInteger(best.city) ? best.city : 'x'}`;
    if (this._has(key)) return;
    const f = F.eventFacts(sim, ev);
    f.sub = 'log';
    f.log = { k: best.k, t: best.t };
    for (const k of Object.keys(best)) {
      if (k === 't' || k === 'k') continue;
      const v = best[k];
      if (typeof v === 'number' && Number.isFinite(v)) f.log[k] = Math.round(v * 100) / 100;
      else if (typeof v === 'string' || typeof v === 'boolean') f.log[k] = v;
    }
    if (Number.isInteger(best.city) && sim.world.cities[best.city]) f.log.city = best.city; else delete f.log.city;
    f.log.more = n - 1;
    f.prev = { tick: m.lastTick > -1e8 ? m.lastTick : ev.startTick, deaths: m.deaths, displaced: m.displaced, lossUsd: m.lossUsd, phase: m.phase, cat: m.cat, sevBand: m.sevBand };
    const pr = P.eventPriority(f, { novelty: 0.3 }) + Math.round(bestW);
    const local = f.log.city !== undefined ? { lat: sim.world.cities[f.log.city].lat, lon: sim.world.cities[f.log.city].lon, cityId: f.log.city, eventId: ev.id } : null;
    this._eventStory('update', key, sim, ev, f, pr, { local });
    this._absorbLive(m, ev, f, now);
    m.lastTick = now;
  }

  _threats(sim, ev, m, toll, now) {
    m.threatAt = now + 6;
    const world = sim.world;
    let top = null, topW = 0;
    for (const t of ev.threats) {
      if (!t || !world.cities[t.city] || t.eta < now || !(t.level >= 0.3)) continue;
      const w = t.level * dlog10(10 + world.cities[t.city].pop);
      if (w > topW || (w === topW && top && t.city < top.city)) { top = t; topW = w; }
    }
    if (!top) return;
    const key = `e${ev.id}:threat:${top.city}`;
    if (this._has(key)) return;
    const f = F.eventFacts(sim, ev);
    f.sub = 'threat';
    f.threatCity = top.city;
    f.prev = { tick: m.lastTick > -1e8 ? m.lastTick : ev.startTick, deaths: m.deaths, displaced: m.displaced, lossUsd: m.lossUsd, phase: m.phase, cat: m.cat, sevBand: m.sevBand };
    const pr = Math.max(P.eventPriority(f, { novelty: 0.3 }), Math.round(30 + 40 * top.level));
    const c = world.cities[top.city];
    this._eventStory('update', key, sim, ev, f, pr, { local: { lat: c.lat, lon: c.lon, cityId: top.city, eventId: ev.id } });
    this._absorbLive(m, ev, f, now);
    m.lastTick = now;
    if (now - m.mapAt >= 12 && f.threats.length >= 1) {
      const mf = { ...f, sub: 'threat' };
      this._eventStory('live_map', `e${ev.id}:map:c${top.city}`, sim, ev, mf, Math.max(10, pr - 5));
    }
  }

  _programmes(sim, ev, m, toll, now) {
    const age = now - ev.startTick;
    m.progAt = now + (age < 12 ? 2 : age < 72 ? 6 : 24);
    const pr = Math.max(m.pr, P.quickPriority(ev, toll));
    const world = sim.world;

    // field report from the worst-hit city
    if (age >= 2 && pr >= 35 && ev.impact.cities > 0 && m.fieldN < 2 && now - m.fieldAt >= 48) {
      const f = F.eventFacts(sim, ev);
      const top = f.top.find((t) => t.city !== m.fieldCity);
      if (top) {
        const cf = F.cityFacts(sim, top.city, ev);
        if (cf.cityDeaths >= 10 || cf.damage >= 0.08 || cf.displaced >= 5000) {
          const key = `e${ev.id}:field:${top.city}`;
          if (!this._has(key)) {
            f.cityState = cf;
            const c = world.cities[top.city];
            this._emit('field_report', key, {
              priority: Math.max(20, pr - 8), eventId: ev.id, rootId: ev.rootId,
              lat: c.lat, lon: c.lon, country: cf.country, city: top.city, facts: f,
              map: { lat: c.lat, lon: c.lon, altitudeKm: 250, layer: P.LAYER_BY_TYPE[ev.type] || 'damage' },
              local: { lat: c.lat, lon: c.lon, cityId: top.city, eventId: ev.id },
            });
          } else { m.fieldN++; m.fieldAt = now; m.fieldCity = top.city; }
        }
      }
    }

    // press conference of the worst-affected country
    if (age >= 6 && (pr >= 45 || toll >= 100) && m.pressN < 3) {
      const due = m.pressN === 0 || (now - m.pressAt >= 72 && (toll >= 2 * Math.max(10, m.pressDeaths) || now - m.pressAt >= 240));
      if (due) {
        let country = -1, best = 0;
        const rec = ev.countries || {};
        for (const k of Object.keys(rec)) if (rec[k] > best || (rec[k] === best && +k < country)) { best = rec[k]; country = +k; }
        if (country < 0) country = F.eventCountry(sim, ev);
        // one conference per country and day, however many events it has
        const before = country >= 0 ? this._lastOf(`press:${country}`) : null;
        if (country >= 0 && world.countries[country] && !(before && now - before.tick < 24)) {
          const key = `e${ev.id}:press:${country}:${m.pressN}`;
          if (!this._has(key)) {
            const f = F.eventFacts(sim, ev);
            f.state = F.countryFacts(sim, country);
            f.state.eventDeaths = Math.round(ev.type === 'epidemic' ? f.state.deathsEpi : rec[country] || 0);
            f.cmd = F.recentCommands(sim, country, Math.max(72, age));
            f.nth = m.pressN;
            const k = world.countries[country];
            const capital = k.capitalCity >= 0 && world.cities[k.capitalCity] ? k.capitalCity : -1;
            this._emit('press_conference', key, {
              priority: Math.max(25, pr - 5), eventId: ev.id, rootId: ev.rootId,
              lat: capital >= 0 ? world.cities[capital].lat : k.lat, lon: capital >= 0 ? world.cities[capital].lon : k.lon,
              country, city: capital, facts: f, subj: `press:${country}`,
              map: { lat: k.lat, lon: k.lon, altitudeKm: 3500, layer: 'alert' },
            });
          } else { m.pressN++; m.pressAt = now; }
        }
      }
    }

    // studio discussion about the whole causal chain
    if (age >= 12 && (pr >= P.PRIORITY.MAJOR || ev.children.length >= 2)) {
      const root = ev.rootId === ev.id ? ev : sim.events.get(ev.rootId);
      if (root && now - root.startTick >= 12) {
        const key0 = `r${root.id}:studio:0`;
        let key = null;
        if (!this._has(key0)) key = key0;
        else if (now - root.startTick >= 96 && !this._has(`r${root.id}:studio:1`)) {
          const first = this._index.get(key0).find((e) => e.story && e.lin === this._linAt(e.tick));
          const before = first && first.story.facts.chain ? first.story.facts.chain.n : 1;
          if (sim.events.chain(root).length >= before + 2) key = `r${root.id}:studio:1`;
        }
        if (key) {
          const f = F.eventFacts(sim, root);
          f.chain = F.chainFacts(sim, root);
          f.rank = F.rankFacts(sim, root);
          f.g = F.globalFacts(sim);
          const rp = Math.max(pr, P.eventPriority(f, { novelty: 0.3 }));
          this._emit('studio', key, {
            priority: Math.max(25, rp - 10), eventId: root.id, rootId: root.id,
            lat: f.global ? 0 : f.lat, lon: f.global ? 0 : f.lon, country: f.country, city: f.city,
            facts: f, map: P.mapFocus(f),
          });
        }
      }
    }

    // epidemic briefing series
    if (ev.type === 'epidemic') {
      const p = ev.params;
      const scope = P.SCOPE_RANK[p.scope] || 0;
      if (scope >= 2 || (p.totalCases || 0) >= 5000 || toll >= 50) {
        const every = scope >= 3 ? 1 : scope === 2 ? 2 : 4;
        const bucket = Math.floor(now / (24 * every));
        const key = `e${ev.id}:brief:${every}:${bucket}`;
        if (bucket >= 1 && !this._has(key)) {
          const f = F.eventFacts(sim, ev);
          f.epi = F.epidemicFacts(sim, ev);
          const last = this._lastOf(`e${ev.id}:brief`);
          if (last && last.facts.epi) {
            f.prevEpi = { tick: last.tick, totalCases: last.facts.epi.totalCases, totalDeaths: last.facts.epi.totalDeaths, activeCases: last.facts.epi.activeCases };
          }
          this._eventStory('epi_briefing', key, sim, ev, f, Math.max(30, pr - 5), { subj: `e${ev.id}:brief` });
        }
      }
    }
  }

  _pollEnded(sim, now) {
    const arch = sim.events.archive;
    for (let i = arch.length - 1; i >= 0; i--) {
      const ev = arch[i];
      if (ev.endTick < this._endScan) break;   // keys make a second look at the same tick harmless
      const m = this._marksOf(ev.id);
      if (!m.intro) { this._marks.delete(ev.id); continue; }
      const toll = F.tollOf(ev);
      const pr = Math.max(m.pr, P.quickPriority(ev, toll));
      const key = `e${ev.id}:end`;
      if ((pr >= 30 || toll >= 10) && !this._has(key)) {
        const f = F.eventFacts(sim, ev);
        f.sub = 'ended';
        f.prev = { tick: m.lastTick > -1e8 ? m.lastTick : ev.startTick, deaths: m.deaths, displaced: m.displaced, lossUsd: m.lossUsd, phase: m.phase, cat: m.cat, sevBand: m.sevBand };
        this._eventStory('update', key, sim, ev, f, Math.max(15, Math.round(pr * 0.7)));
      }
      this._marks.delete(ev.id);
    }
    this._endScan = now;
  }

  // ---- scheduled programme: weather, summaries, country and global watch --------------------

  _pollSchedule(sim, now) {
    const B = this._buckets;
    const epochH = Math.floor(this.startEpochMs / 3600000) + now;
    const wx = Math.floor((epochH - 6) / 12);
    if (wx !== B.wx) { B.wx = wx; this._weather(sim, wx, now); }
    const day = Math.floor(now / 24);
    if (day !== B.day) {
      B.day = day;
      if (day >= 1 && sim.state.metrics.n > day) {
        this._daily(sim, day - 1, now);
        if (day % 7 === 0) this._weekly(sim, day / 7 - 1, now);
        this._countryWatch(sim, day, now);
        this._indicatorWatch(sim, day, now);
      }
    }
  }

  _weather(sim, bucket, now) {
    const key = `wx:${bucket}`;
    if (this._has(key)) return;
    const list = [];
    for (const ev of sim.events.active) {
      if (!P.isWeatherType(ev.type)) continue;
      if (ev.severity < 0.08 && !(ev.threats && ev.threats.length)) continue;
      list.push(ev);
    }
    list.sort((a, b) => b.severity - a.severity || a.id - b.id);
    const briefs = list.slice(0, 4).map((ev) => {
      const b = F.eventBrief(sim, ev);
      const f = F.eventFacts(sim, ev, { chain: false });
      b.radiusKm = f.radiusKm; b.threats = f.threats.slice(0, 3); b.displaced = f.displaced;
      return b;
    });
    const wf = F.weatherFacts(sim, briefs);
    if (!briefs.length && !wf.hot.length && !wf.cold.length) return;
    wf.more = Math.max(0, list.length - briefs.length);
    const lead = briefs[0];
    const maxSev = lead ? lead.sev : 0.1;
    const focusCity = !lead && (wf.hot[0] || wf.cold[0]) ? sim.world.cities[(wf.hot[0] || wf.cold[0]).city] : null;
    const lat = lead ? lead.lat : focusCity ? focusCity.lat : 0;
    const lon = lead ? lead.lon : focusCity ? focusCity.lon : 0;
    this._emit('weather', key, {
      priority: Math.min(60, Math.round(15 + 50 * maxSev)),
      eventId: lead ? lead.id : -1, rootId: -1, lat, lon, country: lead ? lead.country : -1, city: lead ? lead.city : -1,
      facts: wf, subj: 'wx',
      map: { lat, lon, altitudeKm: lead ? Math.max(1500, Math.min(12000, (lead.radiusKm || 500) * 5)) : 9000, layer: lead ? P.LAYER_BY_TYPE[lead.type] || 'temperature' : 'temperature' },
    });
  }

  _summaryFacts(sim, period, index, fromTick, toTick) {
    const per = F.eventsInPeriod(sim, fromTick, toTick);
    const m = F.metricDeltas(sim, fromTick / 24, toTick / 24);
    const pool = new Map();
    for (const e of per.started) pool.set(e.id, e);
    for (const e of sim.events.active) pool.set(e.id, e);
    const top = [...pool.values()].sort((a, b) => b.severity - a.severity || F.tollOf(b) - F.tollOf(a) || a.id - b.id).slice(0, 3);
    return {
      period, index, from: fromTick, to: toTick, m,
      byType: per.byType.slice(0, 6), startedN: per.started.length, endedN: per.ended,
      top: top.filter((e) => e.severity >= 0.05 || F.tollOf(e) >= 1).map((e) => F.eventBrief(sim, e)),
      activeN: sim.events.active.length,
    };
  }

  _daily(sim, d, now) {
    const key = `day:${d}`;
    if (this._has(key)) return;
    const f = this._summaryFacts(sim, 'day', d, d * 24, d * 24 + 24);
    const quiet = f.m.deaths + f.m.deathsEpi < 1 && f.startedN === 0 && f.top.length === 0 && f.m.infectious < 1;
    if (quiet) return;
    const lead = f.top[0];
    this._emit('daily_summary', key, {
      priority: Math.min(65, Math.round(28 + 6 * dlog10(1 + f.m.deaths + f.m.deathsEpi) + 2 * Math.min(5, f.startedN))),
      eventId: -1, rootId: -1, lat: lead ? lead.lat : 0, lon: lead ? lead.lon : 0, country: lead ? lead.country : -1, city: -1,
      facts: f, subj: 'day',
      map: { lat: lead ? lead.lat : 20, lon: lead ? lead.lon : 0, altitudeKm: 18000, layer: 'events' },
    });
  }

  _weekly(sim, w, now) {
    const key = `week:${w}`;
    if (this._has(key)) return;
    const f = this._summaryFacts(sim, 'week', w, w * 168, w * 168 + 168);
    f.countries = F.countryDeathRises(sim, w * 168, w * 168 + 168);
    f.g = F.globalFacts(sim);
    const quiet = f.m.deaths + f.m.deathsEpi < 1 && f.startedN === 0 && f.top.length === 0 && f.m.infectious < 1;
    if (quiet) return;
    const lead = f.top[0];
    this._emit('weekly_summary', key, {
      priority: Math.min(75, Math.round(40 + 6 * dlog10(1 + f.m.deaths + f.m.deathsEpi))),
      eventId: -1, rootId: -1, lat: lead ? lead.lat : 0, lon: lead ? lead.lon : 0, country: lead ? lead.country : -1, city: -1,
      facts: f, subj: 'week',
      map: { lat: lead ? lead.lat : 20, lon: lead ? lead.lon : 0, altitudeKm: 20000, layer: 'events' },
    });
  }

  _countryWatch(sim, day, now) {
    const world = sim.world, K = sim.countries;
    // aspects already told through an event that is on air
    const covered = new Set();
    for (const ev of sim.events.active) {
      for (const a of Object.keys(P.COUNTRY_ASPECTS)) {
        if (P.COUNTRY_ASPECTS[a].eventType === ev.type) {
          const m = this._marks.get(ev.id);
          if (m && m.intro) covered.add(`${F.eventCountry(sim, ev)}:${a}`);
        }
      }
    }
    const cands = [];
    const nC = world.countries.length;
    for (let c = 0; c < nC; c++) {
      if (world.countries[c].pop < 3e5) continue;
      // cheap pre-check before building the full record
      const cap = K.hospCap[c];
      const troubled = (cap > 0 && K.hospLoad[c] / cap >= 1.05) || K.power[c] < 0.5 || K.water[c] < 0.5 || K.comms[c] < 0.5 ||
        K.food[c] < 0.6 || (K.gdpPot[c] > 0 && K.gdp[c] / K.gdpPot[c] < 0.9) || K.stability[c] < 0.3;
      let f = null;
      for (const a of Object.keys(P.COUNTRY_ASPECTS)) {
        const A = P.COUNTRY_ASPECTS[a];
        const last = this._lastOf(`c${c}:${a}`);
        if (!troubled && !last) continue;
        if (!f) f = F.countryFacts(sim, c);
        const band = A.band(f);
        if (band > 0) {
          if (covered.has(`${c}:${a}`)) continue;
          const lastBand = last && last.facts.sub === 'country' ? last.facts.band : 0;
          if (last && lastBand >= band && now - last.tick < 30 * 24) continue;   // nothing new to say
          const popScore = Math.min(1, dlog10(Math.max(f.pop, 1) / 1e6) / 3);
          cands.push({ c, a, band, f, sub: 'country', pr: Math.round(22 + 9 * band + 14 * Math.max(0, popScore)), prevBand: lastBand });
        } else if (last && last.facts.sub === 'country' && A.ok(f) && now - last.tick < 240 * 24) {
          cands.push({ c, a, band: 0, f, sub: 'restored', pr: 20, prevBand: last.facts.band, since: last.tick });
        }
      }
    }
    cands.sort((x, y) => y.pr - x.pr || x.c - y.c || (x.a < y.a ? -1 : 1));
    let budget = 4;
    for (const k of cands) {
      if (budget <= 0) break;
      const key = `c${k.c}:${k.a}:${k.sub === 'restored' ? 'ok' : k.band}:${day}`;
      const country = world.countries[k.c];
      const f = { ...k.f, sub: k.sub, aspect: k.a, band: k.band, prevBand: k.prevBand };
      if (k.since !== undefined) f.since = k.since;
      const s = this._emit('update', key, {
        priority: k.pr, eventId: -1, rootId: -1, lat: country.lat, lon: country.lon, country: k.c,
        city: country.capitalCity >= 0 ? country.capitalCity : -1, facts: f, subj: `c${k.c}:${k.a}`,
        map: { lat: country.lat, lon: country.lon, altitudeKm: 3500, layer: P.COUNTRY_ASPECTS[k.a].layer },
      });
      if (s) budget--;
    }
  }

  _indicatorWatch(sim, day, now) {
    const g = F.globalFacts(sim);
    for (const name of Object.keys(P.INDICATORS)) {
      const I = P.INDICATORS[name];
      const v = I.get(g);
      const band = I.band(v);
      const last = this._lastOf(`g:${name}`);
      const lastBand = last ? last.facts.band : 0;
      if (band === lastBand) continue;
      if (!last && band === 0) continue;
      const f = { sub: 'indicator', ind: name, value: v, band, prevBand: lastBand, prevValue: last ? last.facts.value : (name === 'temp' || name === 'ozone' ? 0 : 1), g };
      this._emit('update', `g:${name}:${band}:${day}`, {
        priority: band > lastBand ? Math.round(28 + 9 * band) : 22,
        eventId: -1, rootId: -1, lat: 20, lon: 0, country: -1, city: -1, facts: f, subj: `g:${name}`,
        map: { lat: 20, lon: 0, altitudeKm: 20000, layer: I.layer },
      });
    }
  }

  // ---- reading the archive -----------------------------------------------------------------

  /** All stories on air for the attached simulation, oldest first. Do not mutate. */
  get stories() {
    return this._visible();
  }

  /** Number of stories kept (all histories). */
  get size() {
    return this._stories.length;
  }

  /** Stories on air up to a tick (never beyond the attached simulation's present). */
  storiesUpTo(tick) {
    const vis = this._visible();
    if (tick === undefined || (this.sim && tick >= this.sim.tick)) return vis.slice();
    return vis.filter((s) => s.tick <= tick);
  }

  /** Story by id, or null. */
  get(id) {
    for (const s of this._stories) if (s.id === id) return s;
    return null;
  }

  /**
   * The n most recent stories, newest first.
   * filter: a function (story) => bool, or { kind, kinds, eventId, rootId, country, type, minPriority, sinceTick }.
   */
  latest(n = 10, filter) {
    const vis = this._visible();
    const test = typeof filter === 'function' ? filter : filter ? (s) => (
      (filter.kind === undefined || s.kind === filter.kind) &&
      (filter.kinds === undefined || filter.kinds.includes(s.kind)) &&
      (filter.eventId === undefined || s.eventId === filter.eventId) &&
      (filter.rootId === undefined || s.rootId === filter.rootId) &&
      (filter.country === undefined || s.country === filter.country) &&
      (filter.type === undefined || s.facts.type === filter.type) &&
      (filter.minPriority === undefined || s.priority >= filter.minPriority) &&
      (filter.sinceTick === undefined || s.tick >= filter.sinceTick)
    ) : null;
    const out = [];
    for (let i = vis.length - 1; i >= 0 && out.length < n; i--) {
      if (!test || test(vis[i])) out.push(vis[i]);
    }
    return out;
  }

  /**
   * Stories of one causal chain, oldest first. Given a story: the related earlier ones
   * (the story itself excluded); given a root event id: the whole thread.
   */
  thread(story) {
    if (typeof story === 'number') return this._visible().filter((s) => s.rootId === story);
    if (!story || story.rootId < 0) {
      return story && story.subj ? this._visible().filter((s) => s.subj === story.subj && s.tick < story.tick) : [];
    }
    return this._visible().filter((s) => s.rootId === story.rootId && (s.tick < story.tick || (s.tick === story.tick && s.seq < story.seq)));
  }

  // ---- broadcast ---------------------------------------------------------------------------

  /** Realises a story record as text in the given language (default: desk.lang). */
  render(story, lang) {
    const l = lang === 'en' || lang === 'hu' ? lang : this.lang;
    const ck = `${story.id}|${story.tick}|${l}`;
    let out = this._renderCache.get(ck);
    if (!out) {
      out = renderStory(story, l, this._base());
      if (this._renderCache.size > 600) this._renderCache.clear();
      this._renderCache.set(ck, out);
    }
    return out;
  }

  /** Channel ident: { name, tagline, disclaimer }. */
  channel(lang) {
    return channelInfo(lang === 'en' || lang === 'hu' ? lang : this.lang);
  }

  /**
   * The current broadcast: ordered segments for the live player (see broadcast.js).
   */
  rundown(sim, { lang } = {}) {
    if (sim && sim !== this.sim) this.attach(sim);
    if (!this.sim) return [];
    return buildRundown(this, lang === 'en' || lang === 'hu' ? lang : this.lang);
  }

  /**
   * A programme as a release for the external studio (gps-studio v1), or null when there is
   * nothing to make it from. kind: a story kind (see KINDS) or 'news' for the whole bulletin.
   */
  studioShow(sim, kind = 'news', { lang, story } = {}) {
    if (sim && sim !== this.sim) this.attach(sim);
    if (!this.sim) return null;
    return buildStudioShow(this, kind, lang === 'en' || lang === 'hu' ? lang : this.lang, story);
  }

  /**
   * Which stories are on air now: an ordered playlist of { story, kind, durationSec, live }.
   * Breaking news pre-empts; then the day's headlines, then the latest of each programme format.
   */
  playlist(sim) {
    if (sim && sim !== this.sim) this.attach(sim);
    if (!this.sim) return [];
    const now = this.sim.tick;
    const vis = this._visible();
    const recent = [];
    for (let i = vis.length - 1; i >= 0; i--) {
      if (vis[i].tick < now - 7 * 24) break;
      recent.push(vis[i]);
    }
    const out = [];
    const used = new Set();
    const perThread = new Map();
    const push = (s, live) => {
      if (used.has(s)) return false;
      const t = s.rootId >= 0 ? s.rootId : -1;
      if (t >= 0) {
        const n = perThread.get(t) || 0;
        if (n >= 4) return false;
        perThread.set(t, n + 1);
      }
      used.add(s);
      out.push({ story: s, kind: s.kind, durationSec: P.DURATION_SEC[s.kind] || 30, live: !!live });
      return true;
    };
    const isNews = (s) => s.kind === 'breaking' || s.kind === 'update';
    // 1. breaking news of the last six hours pre-empts everything
    const hot = recent.filter((s) => isNews(s) && s.priority >= P.PRIORITY.MAJOR && now - s.tick <= 6)
      .sort((a, b) => b.priority - a.priority || b.tick - a.tick || a.seq - b.seq);
    for (const s of hot.slice(0, 2)) {
      push(s, true);
      // its live companions: map, field report, press conference of the same thread
      for (const kind of ['live_map', 'field_report', 'press_conference']) {
        const c = recent.find((x) => x.kind === kind && x.rootId === s.rootId && s.rootId >= 0 && now - x.tick <= 24);
        if (c) push(c, now - c.tick <= 6);
      }
    }
    // 2. headlines of the last 24 hours
    const heads = recent.filter((s) => isNews(s) && now - s.tick <= 24)
      .sort((a, b) => b.priority - a.priority || b.tick - a.tick || a.seq - b.seq);
    let nHeads = 0;
    for (const s of heads) {
      if (nHeads >= 6) break;
      if (push(s, false)) nHeads++;
    }
    // 3. the latest of each programme format
    const windows = { live_map: 24, field_report: 36, press_conference: 48, studio: 72, epi_briefing: 48, weather: 14, daily_summary: 30, weekly_summary: 168 };
    for (const kind of Object.keys(windows)) {
      const s = recent.find((x) => x.kind === kind && now - x.tick <= windows[kind]);
      if (s) push(s, (kind === 'live_map' || kind === 'field_report') && now - s.tick <= 3);
    }
    return out;
  }

  /** Short crawl lines: recent stories by importance, then live indicators. */
  ticker(lang) {
    const l = lang === 'en' || lang === 'hu' ? lang : this.lang;
    if (!this.sim) return [];
    const now = this.sim.tick;
    const vis = this._visible();
    const recent = [];
    for (let i = vis.length - 1; i >= 0; i--) {
      const s = vis[i];
      if (s.tick < now - 48) break;
      if (s.kind === 'studio' || s.kind === 'live_map') continue;
      recent.push(s);
    }
    recent.sort((a, b) => b.priority - a.priority || b.tick - a.tick || a.seq - b.seq);
    const lines = [`${CHANNEL} – ${LABEL[l]}`];
    const seen = new Set(lines);
    for (const s of recent) {
      if (lines.length >= 11) break;
      const t = this.render(s, l).ticker;
      if (!t || seen.has(t)) continue;
      seen.add(t);
      lines.push(t);
    }
    const g = F.globalFacts(this.sim);
    const day = Math.floor(now / 24);
    const d0 = F.metricAt(this.sim, 'deaths', day - 1), d1 = F.metricAt(this.sim, 'deaths', day);
    const e0 = F.metricAt(this.sim, 'deathsEpi', day - 1), e1 = F.metricAt(this.sim, 'deathsEpi', day);
    g.deathsDay = d0 !== undefined && d1 !== undefined ? Math.max(0, Math.round((d1 - d0) + ((e1 || 0) - (e0 || 0)))) : 0;
    for (const line of indicatorLines(g, l)) lines.push(line);
    return lines;
  }

  // ---- saving ------------------------------------------------------------------------------

  /** JSON-serialisable archive. */
  serialize() {
    return {
      format: NEWS_FORMAT,
      version: NEWS_VERSION,
      startEpochMs: this.startEpochMs,
      seed: this.seed,
      stories: this._stories.map((s) => {
        const { seq, ...rest } = s;
        return JSON.parse(JSON.stringify(rest));
      }),
      tombs: this._tombs.map((t) => [t.key, t.lin, t.tick]),
    };
  }

  /** Restores an archive produced by serialize(). Call attach(sim) afterwards. */
  restore(data) {
    if (!data || data.format !== NEWS_FORMAT) throw new Error('Not a news desk archive');
    if (data.version > NEWS_VERSION) throw new Error(`News archive version ${data.version} is newer than this build`);
    const sim = this.sim;
    this._clear();
    this.startEpochMs = data.startEpochMs || 0;
    if (data.seed !== undefined) this.seed = String(data.seed);
    for (const s of data.stories || []) this._addStory(JSON.parse(JSON.stringify(s)));
    for (const t of data.tombs || []) {
      const tomb = { key: t[0], lin: t[1], tick: t[2], story: null };
      let list = this._index.get(tomb.key);
      if (!list) this._index.set(tomb.key, (list = []));
      list.push(tomb);
      this._tombs.push(tomb);
    }
    this._version++;
    if (sim) this._resetTransient(sim);
  }
}


