// Time series recorded while the simulation runs — the data behind charts, reports,
// the replayable timeline and the comparison of scenario branches.
//
// Global series are sampled once per simulated day, per-country series once per week.
// Modules can add their own global series by declaring
//   metrics: { 'epidemic.activeCases': (sim, st) => number }

const GLOBAL_EVERY = 24;
const COUNTRY_EVERY = 168;

/** Built-in global series: name → (sim) => number */
const GLOBAL_SERIES = {
  population: (sim) => sum(sim.countries.pop),
  deaths: (sim) => sum(sim.countries.deaths),
  deathsEpi: (sim) => sum(sim.countries.deathsEpi),
  injured: (sim) => sum(sim.countries.injured),
  displaced: (sim) => sum(sim.countries.displaced),
  lossUsd: (sim) => sum(sim.countries.lossUsd),
  gdp: (sim) => sum(sim.countries.gdp),
  infectious: (sim) => {
    const K = sim.countries;
    let t = 0;
    for (let i = 0; i < K.pop.length; i++) t += K.pop[i] * K.epiPrev[i];
    return t;
  },
  hospitalLoad: (sim) => {
    const cap = sum(sim.countries.hospCap);
    return cap > 0 ? sum(sim.countries.hospLoad) / cap : 0;
  },
  power: (sim) => weighted(sim.countries.power, sim.countries.pop),
  water: (sim) => weighted(sim.countries.water, sim.countries.pop),
  comms: (sim) => weighted(sim.countries.comms, sim.countries.pop),
  food: (sim) => weighted(sim.countries.food, sim.countries.pop),
  stability: (sim) => weighted(sim.countries.stability, sim.countries.pop),
  activeEvents: (sim) => sim.events.active.length,
  globalTempAnom: (sim) => sim.globals.globalTempAnom,
  tradeIndex: (sim) => sim.globals.tradeIndex,
  foodPriceIndex: (sim) => sim.globals.foodPriceIndex,
  airTrafficIndex: (sim) => sim.globals.airTrafficIndex,
};

/** Built-in per-country series: name → (sim, countryId) => number */
const COUNTRY_SERIES = {
  deaths: (sim, i) => sim.countries.deaths[i],
  deathsEpi: (sim, i) => sim.countries.deathsEpi[i],
  epiPrev: (sim, i) => sim.countries.epiPrev[i],
  hospitalLoad: (sim, i) => (sim.countries.hospCap[i] > 0 ? sim.countries.hospLoad[i] / sim.countries.hospCap[i] : 0),
  gdpRatio: (sim, i) => (sim.countries.gdpPot[i] > 0 ? sim.countries.gdp[i] / sim.countries.gdpPot[i] : 1),
  power: (sim, i) => sim.countries.power[i],
  displaced: (sim, i) => sim.countries.displaced[i],
  npi: (sim, i) => sim.countries.npi[i],
};

function sum(arr) {
  let t = 0;
  for (let i = 0; i < arr.length; i++) t += arr[i];
  return t;
}

function weighted(values, weights) {
  let t = 0, w = 0;
  for (let i = 0; i < values.length; i++) { t += values[i] * weights[i]; w += weights[i]; }
  return w > 0 ? t / w : 0;
}

export function createMetricsState(world) {
  return {
    n: 0,            // global samples taken
    cap: 512,
    g: {},           // name → Float64Array(cap)
    cn: 0,           // country samples taken
    ccap: 64,
    nCountries: world.countries.length,
    c: {},           // name → Float32Array(ccap * nCountries)
  };
}

export class Metrics {
  constructor(sim) {
    this.sim = sim;
    this._extra = [];
    for (const m of sim.modules) {
      for (const name of Object.keys(m.metrics || {})) this._extra.push({ name, module: m, fn: m.metrics[name] });
    }
  }

  get s() {
    return this.sim.state.metrics;
  }

  /** Names of all global series. */
  names() {
    return [...Object.keys(GLOBAL_SERIES), ...this._extra.map((e) => e.name)];
  }

  countryNames() {
    return Object.keys(COUNTRY_SERIES);
  }

  /** Called by the engine once per simulated day (and once at creation). */
  sample(initial) {
    const sim = this.sim, s = this.s;
    if (!initial && sim.tick % GLOBAL_EVERY !== 0) return;
    if (s.n >= s.cap) {
      s.cap *= 2;
      for (const k of Object.keys(s.g)) { const a = new Float64Array(s.cap); a.set(s.g[k]); s.g[k] = a; }
    }
    const put = (name, v) => {
      let a = s.g[name];
      if (!a) a = s.g[name] = new Float64Array(s.cap);
      a[s.n] = Number.isFinite(v) ? v : 0;
    };
    for (const name of Object.keys(GLOBAL_SERIES)) put(name, GLOBAL_SERIES[name](sim));
    for (const e of this._extra) put(e.name, e.fn(sim, sim.state.modules[e.module.id]));
    s.n++;

    if (initial || sim.tick % COUNTRY_EVERY === 0) {
      const nC = s.nCountries;
      if (s.cn >= s.ccap) {
        s.ccap *= 2;
        for (const k of Object.keys(s.c)) { const a = new Float32Array(s.ccap * nC); a.set(s.c[k]); s.c[k] = a; }
      }
      for (const name of Object.keys(COUNTRY_SERIES)) {
        let a = s.c[name];
        if (!a) a = s.c[name] = new Float32Array(s.ccap * nC);
        const fn = COUNTRY_SERIES[name], off = s.cn * nC;
        for (let i = 0; i < nC; i++) a[off + i] = fn(sim, i);
      }
      s.cn++;
    }
  }

  /**
   * Global series as { ticks: number[], values: number[] } (one point per simulated day).
   * Returns null for an unknown name.
   */
  series(name) {
    const s = this.s, a = s.g[name];
    if (!a) return null;
    const ticks = new Array(s.n), values = new Array(s.n);
    for (let i = 0; i < s.n; i++) { ticks[i] = i * GLOBAL_EVERY; values[i] = a[i]; }
    return { ticks, values };
  }

  /** Latest value of a global series (or undefined). */
  latest(name) {
    const s = this.s, a = s.g[name];
    return a && s.n > 0 ? a[s.n - 1] : undefined;
  }

  /** Per-country series (one point per simulated week). */
  countrySeries(name, country) {
    const s = this.s, a = s.c[name];
    if (!a) return null;
    const nC = s.nCountries;
    const ticks = new Array(s.cn), values = new Array(s.cn);
    for (let i = 0; i < s.cn; i++) { ticks[i] = i * COUNTRY_EVERY; values[i] = a[i * nC + country]; }
    return { ticks, values };
  }

  /**
   * Values of a per-country series for all countries at the weekly sample nearest to a
   * tick — used to replay map layers along the timeline. Returns a Float32Array view or null.
   */
  countrySnapshot(name, tick) {
    const s = this.s, a = s.c[name];
    if (!a || s.cn === 0) return null;
    const idx = Math.max(0, Math.min(s.cn - 1, Math.round(tick / COUNTRY_EVERY)));
    return a.subarray(idx * s.nCountries, (idx + 1) * s.nCountries);
  }
}
