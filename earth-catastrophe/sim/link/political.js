// The connection between Earth: Catastrophe and the Global Political Simulator.
//
// Earth → politics   PoliticalFeed turns each simulated day into a feed written in the political
//                    simulator's own vocabulary: economy shocks ({ country, key, v, hl }, the
//                    arguments of its addShock()), news items (the argument of its news()),
//                    deaths per country and a list of crises that call for a government decision.
//                    applyFeed() hands a feed to the political simulator's own functions.
// politics → Earth   politicalSnapshot() reads trust, stability, health, infrastructure and war
//                    from a political World; the `link:political` command stores it in the Earth
//                    state, and modules read it through sim.politics(countryIndex).
// together           EarthLink runs an Earth simulation in step with a political World: same
//                    seed, same day count, one feed per day.
//
// Nothing here imports the political simulator: its functions are passed in by the host, so the
// two code bases stay separate and the political simulator needs no change to be driven.

import { SHOCK_KEYS } from '../foundation/contract.js';
import { iso } from '../foundation/calendar.js';
import { clamp } from '../foundation/dmath.js';
import { EVENT_TYPES } from '../core/event-types.js';

export const LINK_FORMAT = 'earth-political-link';
export const LINK_VERSION = 1;

/** Shocks smaller than this are held back until they add up (the political simulator drops |v| ≤ 0.0004). */
export const MIN_SHOCK = 0.001;

/**
 * How one day of Earth state becomes economy shocks, per country.
 * hl = half-life in months (the political simulator's unit); rate = shock per day.
 * Calibrated to the political simulator's own events: its regional disaster is supply −0.004·sev
 * (hl 6), its strict epidemic measures are demand −0.022 (hl 3) and human −0.01 (hl 14), an
 * overloaded health system is health down to −0.12 (hl 2). These are model assumptions.
 *
 * Observation `c`: lossShare (new physical damage ÷ GDP), deathShare (new deaths ÷ population),
 * displacedShare, dTrust, hospRatio, and the service levels power, transport, health, airTraffic,
 * trade, labor, agri, food (1 = normal), npi (0..1), epiPrev (infectious fraction).
 */
export const SHOCK_MODEL = {
  supply:     { hl: 6,  rate: (c) => -0.5 * c.lossShare - 0.0006 * (1 - Math.min(c.power, c.transport)) },
  demand:     { hl: 3,  rate: (c) => -0.0007 * c.npi - 0.01 * c.epiPrev },
  energy:     { hl: 2,  rate: (c) => 0.004 * (1 - c.power) },
  infl:       { hl: 9,  rate: (c) => 0.0004 * (1 - c.food) + 0.0002 * (1 - c.trade) },
  confidence: { hl: 2,  rate: (c) => -clamp(60 * c.deathShare, 0, 0.03) },
  unemp:      { hl: 6,  rate: (c) => 0.0003 * (1 - c.labor) },
  health:     { hl: 2,  rate: (c) => -0.004 * Math.max(0, c.hospRatio - 1) - 0.002 * (1 - c.health) },
  human:      { hl: 14, rate: (c) => -0.0003 * c.npi },
  housing:    { hl: 24, rate: (c) => -0.002 * c.displacedShare },
  trust:      { hl: 6,  rate: (c) => 0.5 * c.dTrust },
  deficit:    { hl: 12, rate: (c) => 0.15 * c.lossShare },
  trade:      { hl: 3,  rate: (c) => -0.001 * (1 - c.trade) - 0.0002 * (1 - c.airTraffic) },
  premium:    { hl: 12, rate: (c) => 0.05 * c.lossShare },
  infra:      { hl: 36, rate: (c) => -0.6 * c.lossShare },
  env:        { hl: 12, rate: (c) => -0.0005 * (1 - Math.min(1, c.agri)) },
  safety:     { hl: 4,  rate: (c) => -clamp(30 * c.deathShare, 0, 0.02) },
  migr:       { hl: 12, rate: (c) => -0.001 * c.displacedShare },
};
for (const k of Object.keys(SHOCK_MODEL)) if (!SHOCK_KEYS.includes(k)) throw new Error(`"${k}" is not a shock key of the political simulator`);
const KEYS = Object.keys(SHOCK_MODEL);

/** Political news topic and voter issue of each Earth event category. */
const TOPIC = { geological: 'disaster', atmospheric: 'disaster', cosmic: 'disaster', infrastructure: 'disaster', epidemic: 'society', societal: 'economy' };
const ISSUE = { geological: 'safety', atmospheric: 'safety', cosmic: 'safety', infrastructure: 'energy', epidemic: 'health', societal: 'living' };

const round = (x, d) => { let k = 1; for (let i = 0; i < d; i++) k *= 10; return Math.round(x * k) / k; };
/** 12345678 → "12 345 678" (Hungarian thousands separator: a non-breaking space). */
const huInt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
function huCount(n) {
  if (n >= 2e6) return `${String(round(n / 1e6, 1)).replace('.', ',')} millió`;
  if (n >= 2e4) return `${huInt(n / 1000)} ezer`;
  return huInt(n >= 100 ? Math.round(n / 10) * 10 : n);
}
function huUsd(v) {
  if (v >= 1e9) return `${String(round(v / 1e9, v >= 1e10 ? 0 : 1)).replace('.', ',')} milliárd dollár`;
  return `${huInt(Math.max(1, v / 1e6))} millió dollár`;
}

/** Where an event is, as the political simulator would write it: never glues a suffix onto a proper noun. */
function placePhrase(world, ev) {
  if (ev.country < 0) return '';
  const p = world.describePlace ? world.describePlace(ev.lat, ev.lon) : null;
  const country = world.countries[ev.country];
  const cname = country.nameHu || country.name;
  if (p && p.city >= 0 && p.cityDistKm >= 0 && p.cityDistKm < 120) {
    const city = world.cities[p.city];
    return `${city.nameHu || city.name} térségében (${cname})`;
  }
  return p && p.offshore ? `${cname} partjainál` : `${cname} területén`;
}

/**
 * Collects what the political simulator needs to know about one Earth simulation.
 * Call sample() once per simulated day (EarthLink does); take() returns and clears the feed.
 */
export class PoliticalFeed {
  /**
   * @param {import('../core/engine.js').Simulation} sim
   * @param {object} [o]
   * @param {number} [o.newsSeverity=0.3]  events below this severity make no political news
   * @param {(ev: object, kind: 'start'|'end') => ({title: string, body: string}|null)} [o.headline]
   *        optional writer (for example the news desk); the built-in wording is used when it returns null
   */
  constructor(sim, o = {}) {
    this.newsSeverity = o.newsSeverity ?? 0.3;
    this.headline = o.headline || null;
    this.pendingNews = [];
    this.pendingDecisions = [];
    this.attach(sim);
    const n = sim.world.countries.length;
    this.acc = {};
    for (const k of KEYS) this.acc[k] = new Float64Array(n);
    this._baseline();
  }

  /** Points the feed at a simulation object (after a timeline seek or a restore). */
  attach(sim) {
    if (this._off) for (const f of this._off) f();
    this.sim = sim;
    this._off = [
      sim.on('event:phase', (p) => this._onPhase(p.event, p.to)),
      sim.on('event:ended', (p) => this._onEnded(p.event)),
    ];
  }

  detach() {
    if (this._off) for (const f of this._off) f();
    this._off = null;
  }

  _baseline() {
    const C = this.sim.countries;
    this.day = this.sim.day;
    this.prev = {
      deaths: Float64Array.from(C.deaths), deathsEpi: Float64Array.from(C.deathsEpi),
      lossUsd: Float64Array.from(C.lossUsd), trust: Float32Array.from(C.trust),
    };
    this.told = {};
  }

  _onPhase(ev, to) {
    if (to !== 'onset' && to !== 'peak') return;
    if (ev.severity < this.newsSeverity || this.told[ev.id]) return;
    this.told[ev.id] = 1;
    this.pendingNews.push(this._news(ev, 'start'));
    const cat = ev.category;
    if (ev.country >= 0 && ev.severity >= 0.45 && (cat === 'geological' || cat === 'atmospheric' || cat === 'epidemic')) {
      const c = this.sim.world.countries[ev.country];
      if (c.gpsId) this.pendingDecisions.push({ country: c.gpsId, kind: cat === 'epidemic' ? 'epidemic' : 'disaster', type: ev.type, sev: round(ev.severity, 3), event: ev.id, lat: round(ev.lat, 2), lon: round(ev.lon, 2) });
    }
  }

  _onEnded(ev) {
    if (!this.told[ev.id]) return;
    delete this.told[ev.id];
    if (ev.severity >= Math.max(0.5, this.newsSeverity) || ev.impact.deaths >= 1000) this.pendingNews.push(this._news(ev, 'end'));
  }

  _news(ev, kind) {
    const world = this.sim.world, info = EVENT_TYPES[ev.type], label = info.label.hu;
    const where = placePhrase(world, ev);
    const d = ev.impact.deaths, loss = ev.impact.lossUsd;
    let title, body;
    const own = this.headline ? this.headline(ev, kind) : null;
    if (own) ({ title, body } = own);
    else if (kind === 'start') {
      title = where ? `${label} ${where}` : `${label}: világszerte érezhető hatások`;
      body = d >= 10 ? `Az első jelentések szerint legalább ${huCount(d)} ember vesztette életét.` : 'Áldozatokról egyelőre nem érkezett megerősített jelentés.';
      if (ev.impact.displaced >= 1000) body += ` Mintegy ${huCount(ev.impact.displaced)} ember hagyta el az otthonát.`;
    } else {
      title = where ? `Mérleg: ${label.toLowerCase()} ${where}` : `Mérleg: ${label.toLowerCase()}`;
      body = `A halálos áldozatok száma ${d >= 1 ? huCount(d) : 'nulla'}${loss >= 1e6 ? `, a becsült közvetlen kár ${huUsd(loss)}` : ''}.`;
    }
    const country = ev.country >= 0 ? world.countries[ev.country].gpsId : null;
    const item = {
      topic: TOPIC[ev.category] || 'world',
      title, body,
      w: round(clamp(0.25 + 0.65 * ev.severity, 0.2, 0.95), 3),
      tone: round(kind === 'start' ? -clamp(0.3 + 0.6 * ev.severity, 0, 0.95) : -0.2, 3),
      data: { issue: ISSUE[ev.category] || 'safety', earth: ev.id, type: ev.type, stage: kind, deaths: Math.round(d), lossUsd: Math.round(loss) },
    };
    if (country) item.country = country;
    return item;
  }

  /** Adds one finished day to the accumulators. Call when the simulation stands at the end of a day. */
  sample() {
    const sim = this.sim, C = sim.countries, W = sim.world.countries, P = this.prev;
    const deaths = [];
    for (let i = 0; i < W.length; i++) {
      const id = W[i].gpsId;
      const dD = Math.max(0, C.deaths[i] - P.deaths[i]) + Math.max(0, C.deathsEpi[i] - P.deathsEpi[i]);
      const dLoss = Math.max(0, C.lossUsd[i] - P.lossUsd[i]);
      const dTrust = C.trust[i] - P.trust[i];
      P.deaths[i] = C.deaths[i]; P.deathsEpi[i] = C.deathsEpi[i]; P.lossUsd[i] = C.lossUsd[i]; P.trust[i] = C.trust[i];
      if (!id) continue;
      const pop = Math.max(1, C.pop[i]);
      const obs = {
        lossShare: dLoss / Math.max(1, C.gdpPot[i]),
        deathShare: dD / pop,
        displacedShare: clamp(C.displaced[i] / pop, 0, 1),
        dTrust,
        hospRatio: C.hospLoad[i] / Math.max(1, C.hospCap[i]),
        power: C.power[i], transport: C.transport[i], health: C.health[i], airTraffic: C.airTraffic[i],
        trade: C.trade[i], labor: C.labor[i], agri: C.agri[i], food: C.food[i], npi: C.npi[i], epiPrev: C.epiPrev[i],
      };
      for (const k of KEYS) {
        const r = SHOCK_MODEL[k].rate(obs);
        if (r) this.acc[k][i] += r;
      }
      if (dD >= 0.5) deaths.push({ country: id, deaths: Math.round(dD) });
    }
    this.day = sim.day;
    this._deaths = deaths;
  }

  /** Returns the feed of the day last sampled and clears what it handed over. */
  take() {
    const W = this.sim.world.countries, G = this.sim.globals;
    const shocks = [];
    for (const k of KEYS) {
      const a = this.acc[k], hl = SHOCK_MODEL[k].hl;
      for (let i = 0; i < a.length; i++) {
        if (Math.abs(a[i]) < MIN_SHOCK) continue;
        shocks.push({ country: W[i].gpsId, key: k, v: round(a[i], 5), hl, src: 'earth' });
        a[i] = 0;
      }
    }
    const feed = {
      format: LINK_FORMAT, version: LINK_VERSION,
      day: this.day, date: iso(this.day),
      shocks,
      news: this.pendingNews,
      deaths: this._deaths || [],
      decisions: this.pendingDecisions,
      global: {
        tempAnomC: round(G.globalTempAnom, 3), sunlight: round(G.sunlight, 4), kp: round(G.kp, 2),
        tradeIndex: round(G.tradeIndex, 4), foodPriceIndex: round(G.foodPriceIndex, 4), airTrafficIndex: round(G.airTrafficIndex, 4),
      },
    };
    this.pendingNews = [];
    this.pendingDecisions = [];
    this._deaths = [];
    return feed;
  }

  /** Accumulators as plain JSON, so a joint save loses nothing. */
  serialize() {
    const acc = {};
    for (const k of KEYS) { const o = {}; this.acc[k].forEach((v, i) => { if (v) o[i] = v; }); acc[k] = o; }
    return { day: this.day, acc, told: { ...this.told }, news: this.pendingNews, decisions: this.pendingDecisions };
  }

  restore(s) {
    this._baseline();
    if (!s) return;
    for (const k of KEYS) { this.acc[k].fill(0); for (const i of Object.keys(s.acc?.[k] || {})) this.acc[k][+i] = s.acc[k][i]; }
    this.told = { ...(s.told || {}) };
    this.pendingNews = s.news || [];
    this.pendingDecisions = s.decisions || [];
  }
}

/**
 * Gives a feed to the political simulator through its own functions.
 * @param {object} w     the political World
 * @param {object} feed  from PoliticalFeed.take()
 * @param {object} host  { addShock(w, key, v, hl, country, src), news(w, item) } — the political
 *                       simulator's functions from src/game/context.ts
 * @param {object} [o]   { deaths: true } subtract deaths from Country.demo.pop (millions)
 * @returns {{ shocks: number, news: number, skipped: number }}
 */
export function applyFeed(w, feed, host, o = {}) {
  if (!feed || feed.format !== LINK_FORMAT) throw new Error('Not an Earth → politics feed');
  let shocks = 0, news = 0, skipped = 0;
  for (const s of feed.shocks) {
    if (!w.countries[s.country]) { skipped++; continue; }
    host.addShock(w, s.key, s.v, s.hl, s.country, s.src);
    shocks++;
  }
  for (const n of feed.news) {
    const home = n.country === w.focus;
    host.news(w, { ...n, w: home ? Math.min(0.97, n.w + 0.1) : n.w * (n.w >= 0.6 ? 0.9 : 0.6) });
    news++;
  }
  if (o.deaths !== false) {
    for (const d of feed.deaths) {
      const c = w.countries[d.country];
      if (c && c.demo) c.demo.pop = Math.max(0, c.demo.pop - d.deaths / 1e6);
    }
  }
  return { shocks, news, skipped };
}

const num = (x, def) => (typeof x === 'number' && x === x ? x : def);

/**
 * What the Earth simulation needs from a political World, as plain JSON.
 * Works on any object shaped like the political simulator's World (src/world/types.ts).
 */
export function politicalSnapshot(w) {
  const atWar = {};
  for (const x of w.wars || []) if (x.intensity > 0) { atWar[x.a] = Math.max(atWar[x.a] || 0, x.intensity); atWar[x.b] = Math.max(atWar[x.b] || 0, x.intensity); }
  const countries = {};
  for (const id of Object.keys(w.countries).sort()) {
    const c = w.countries[id], e = c.eco || {};
    const trust = clamp(num(e.trust, 0.5), 0, 1), infra = clamp(num(e.infra, 0.5), 0, 1), human = clamp(num(e.human, 0.5), 0, 1);
    countries[id] = {
      trust: round(trust, 4),
      stability: round(clamp(num(c.stability, 0.6), 0, 1), 4),
      health: round(clamp(num(e.health, 0.5), 0, 1), 4),
      infra: round(infra, 4),
      governance: round(clamp(0.4 * trust + 0.3 * infra + 0.3 * human, 0, 1), 4),
      war: round(atWar[id] || 0, 3),
    };
  }
  const g = w.global || {};
  return {
    format: LINK_FORMAT, version: LINK_VERSION, day: w.day, focus: w.focus,
    countries,
    global: { tension: round(num(g.tension, 0), 4), trade: round(num(g.trade, 1), 4), energy: round(num(g.energy, 0), 4) },
  };
}

/**
 * An Earth simulation running in step with a political World.
 *
 *   const link = EarthLink.create({ w, world, modules });      // same seed, same start day
 *   for (;;) { tick(w); link.day(w, { addShock, news }); }      // one political day = 24 Earth ticks
 *
 * Earth streams are seeded from `w.seed`, so a joint run is reproducible from the political
 * simulator's seed and command log plus the Earth command log.
 */
export class EarthLink {
  /**
   * @param {object} o { w, world, modules, config, createSimulation, snapshotEvery=30 }
   *        createSimulation: ({ world, modules, seed, startDate, config }) => Simulation (sim/index.js)
   */
  static create({ w, world, modules, config, createSimulation, snapshotEvery = 30, feed }) {
    const sim = createSimulation({ world, modules, seed: w.seed, startDate: iso(w.day) + 'T00:00:00Z', config });
    const link = new EarthLink(sim, { snapshotEvery, feed });
    link.sync(w);
    return link;
  }

  constructor(sim, { snapshotEvery = 30, feed } = {}) {
    this.sim = sim;
    this.feed = new PoliticalFeed(sim, feed);
    this.snapshotEvery = snapshotEvery;
    this.lastSnapshotDay = -1e9;
  }

  /** Sends the political state into the Earth simulation (a logged command, so replays match). */
  sync(w) {
    this.sim.command('link:political', politicalSnapshot(w), { by: 'politics' });
    this.lastSnapshotDay = w.day;
  }

  /**
   * Brings the Earth simulation up to the political day `w.day` and returns that day's feed
   * (several days' worth merged if the political world jumped ahead). With `host` the feed is
   * applied to `w` straight away.
   */
  day(w, host, o) {
    const sim = this.sim;
    if (w.day - this.lastSnapshotDay >= this.snapshotEvery) this.sync(w);
    let feed = null;
    while (sim.day < w.day) {
      sim.step(24 - (sim.tick % 24));
      this.feed.sample();
      const f = this.feed.take();
      if (!feed) feed = f;
      else { feed.day = f.day; feed.date = f.date; feed.shocks.push(...f.shocks); feed.news.push(...f.news); feed.deaths.push(...f.deaths); feed.decisions.push(...f.decisions); feed.global = f.global; }
    }
    if (feed && host) feed.applied = applyFeed(w, feed, host, o);
    return feed;
  }

  /** The Earth part of a joint save: goes under `World.earth` in the political simulator. */
  toIsland() {
    return { format: LINK_FORMAT, version: LINK_VERSION, save: this.sim.serialize(), feed: this.feed.serialize(), lastSnapshotDay: this.lastSnapshotDay };
  }

  /** Restores from toIsland(). `restoreSimulation` is sim/index.js's function. */
  static fromIsland(island, { world, modules, restoreSimulation, snapshotEvery = 30 }) {
    if (!island || island.format !== LINK_FORMAT) throw new Error('Not an Earth island');
    const sim = restoreSimulation(island.save, { world, modules });
    const link = new EarthLink(sim, { snapshotEvery });
    link.feed.restore(island.feed);
    link.lastSnapshotDay = island.lastSnapshotDay ?? -1e9;
    return link;
  }
}
