// Private helpers of the media and history panels (timeline, news, archive, compare,
// assistant): metric catalogue, branch history beyond the rewound present, responsive seeking,
// names of branches and commands, and a few small widgets.

import { h } from '../dom.js';
import { iconSvg } from '../icons.js';
import { t, L, registerStrings, getLang, fmtInt, fmtNum, fmtCompact, fmtPct, fmtUsd, fmtDate } from '../../i18n.js';
import { eventTypeLabel, commandCatalogue } from './common.js';

registerStrings('media', {
  hu: {
    mainBranch: 'Fő idővonal', altBranch: 'elágazás', newBranch: '{n}. elágazás',
    replaying: 'Visszajátszás… {pct}', spawnCmd: 'Esemény indítása: {type}', configCmd: 'Beállítás módosítása',
    fictionNote: 'Minden itt látható esemény, adat és híradás kitalált szimuláció eredménye.',
    metric: {
      deathsTotal: 'Halálos áldozatok összesen', deaths: 'Katasztrófák halálos áldozatai', deathsEpi: 'Járványok halálos áldozatai',
      infectious: 'Fertőzőképes betegek', injured: 'Ellátásra szoruló sérültek', displaced: 'Otthonukat elhagyni kényszerülők',
      lossUsd: 'Közvetlen anyagi kár', gdp: 'Világgazdasági kibocsátás (GDP)', population: 'Népesség',
      hospitalLoad: 'Kórházi terhelés', power: 'Áramellátás', water: 'Vízellátás', comms: 'Távközlés',
      food: 'Élelmiszer-biztonság', stability: 'Társadalmi stabilitás', activeEvents: 'Aktív események',
      globalTempAnom: 'Globális hőmérsékleti eltérés', tradeIndex: 'Világkereskedelmi index',
      foodPriceIndex: 'Élelmiszerár-index', airTrafficIndex: 'Légiforgalmi index',
    },
    metricShort: {
      deathsTotal: 'Áldozatok', infectious: 'Fertőzöttek', displaced: 'Menekülők', gdp: 'GDP', lossUsd: 'Anyagi kár',
      activeEvents: 'Események', population: 'Népesség',
    },
  },
  en: {
    mainBranch: 'Main timeline', altBranch: 'branch', newBranch: 'Branch {n}',
    replaying: 'Replaying… {pct}', spawnCmd: 'Event started: {type}', configCmd: 'Settings changed',
    fictionNote: 'Every event, figure and broadcast shown here is the product of a fictional simulation.',
    metric: {
      deathsTotal: 'Deaths, total', deaths: 'Deaths from hazards', deathsEpi: 'Deaths from epidemics',
      infectious: 'Currently infectious', injured: 'Injured needing care', displaced: 'Displaced people',
      lossUsd: 'Direct damage', gdp: 'World output (GDP)', population: 'Population',
      hospitalLoad: 'Hospital load', power: 'Electricity service', water: 'Water service', comms: 'Communications',
      food: 'Food security', stability: 'Social stability', activeEvents: 'Active events',
      globalTempAnom: 'Global temperature anomaly', tradeIndex: 'World trade index',
      foodPriceIndex: 'Food price index', airTrafficIndex: 'Air traffic index',
    },
    metricShort: {
      deathsTotal: 'Deaths', infectious: 'Infectious', displaced: 'Displaced', gdp: 'GDP', lossUsd: 'Damage',
      activeEvents: 'Events', population: 'Population',
    },
  },
});

// ---- metrics --------------------------------------------------------------------------------

const pct = (v) => fmtPct(v, 0);
const idx = (v) => fmtNum(v, 2);
const degC = (v) => `${fmtNum(Math.abs(v) < 0.005 ? 0 : v, 2)} °C`;

/**
 * Presentation of the global metric series (sim/core/metrics.js). `better` tells which
 * direction is the favourable one ('low' | 'high' | null); `sources` lists the raw series a
 * derived metric is the sum of.
 */
const METRIC_DEFS = {
  deathsTotal: { fmt: fmtCompact, better: 'low', sources: ['deaths', 'deathsEpi'], color: '#ff7a5c' },
  deaths: { fmt: fmtCompact, better: 'low', color: '#ff7a5c' },
  deathsEpi: { fmt: fmtCompact, better: 'low', color: '#5fd0a0' },
  infectious: { fmt: fmtCompact, better: 'low', color: '#5fd0a0' },
  injured: { fmt: fmtCompact, better: 'low', color: '#f2c14e' },
  displaced: { fmt: fmtCompact, better: 'low', color: '#e06a8a' },
  lossUsd: { fmt: fmtUsd, better: 'low', color: '#e8c84a' },
  gdp: { fmt: fmtUsd, better: 'high', color: '#6cc4ff', zeroBased: false },
  population: { fmt: fmtCompact, better: 'high', color: '#6cc4ff', zeroBased: false },
  hospitalLoad: { fmt: pct, better: 'low', color: '#5fd0a0' },
  power: { fmt: pct, better: 'high', color: '#e8c84a', zeroBased: false },
  water: { fmt: pct, better: 'high', color: '#4aa8e0', zeroBased: false },
  comms: { fmt: pct, better: 'high', color: '#b58cf0', zeroBased: false },
  food: { fmt: pct, better: 'high', color: '#56d39c', zeroBased: false },
  stability: { fmt: pct, better: 'high', color: '#e06a8a', zeroBased: false },
  activeEvents: { fmt: fmtInt, better: 'low', color: '#ffb454' },
  globalTempAnom: { fmt: degC, better: null, color: '#ff7a5c', zeroBased: false },
  tradeIndex: { fmt: idx, better: 'high', color: '#6cc4ff', zeroBased: false },
  foodPriceIndex: { fmt: idx, better: 'low', color: '#e8c84a', zeroBased: false },
  airTrafficIndex: { fmt: idx, better: 'high', color: '#4aa8e0', zeroBased: false },
};

/** Ids of all metrics a simulation offers: the derived total first, then every recorded series. */
export function metricIds(sim) {
  const names = sim && sim.metrics ? sim.metrics.names() : [];
  const out = [];
  if (names.includes('deaths') && names.includes('deathsEpi')) out.push('deathsTotal');
  for (const n of names) if (!out.includes(n)) out.push(n);
  return out;
}

/** { id, label, short, fmt, better, color, zeroBased, sources } for a metric id (unknown ids get neutral defaults). */
export function metricInfo(id) {
  const d = METRIC_DEFS[id];
  const key = `media.metric.${id}`;
  const label = d ? t(key) : id;
  const shortKey = `media.metricShort.${id}`;
  const short = t(shortKey);
  return {
    id,
    label,
    short: short === shortKey ? label : short,
    fmt: d ? d.fmt : fmtCompact,
    better: d ? d.better : null,
    color: d ? d.color : '#6cc4ff',
    zeroBased: d ? d.zeroBased !== false : true,
    sources: d && d.sources ? d.sources : [id],
  };
}

/** Series of a (possibly derived) metric from one simulation: { ticks, values } or null. */
export function metricSeries(sim, id) {
  const info = metricInfo(id);
  let out = null;
  for (const src of info.sources) {
    const s = sim.metrics.series(src);
    if (!s) return null;
    if (!out) out = { ticks: s.ticks, values: s.values.slice() };
    else for (let i = 0; i < out.values.length; i++) out.values[i] += s.values[i] || 0;
  }
  return out;
}

/**
 * Compares one (possibly derived) metric across branches using Timeline.compare().
 * @returns {{ id:number, name:string, ticks:number[], values:number[] }[]}
 */
export function compareMetric(timeline, id, branchIds) {
  if (typeof timeline.compare !== 'function') return [];
  const info = metricInfo(id);
  const res = timeline.compare(info.sources, branchIds);
  if (!res.length) return [];
  return res[0].branches.map((b, k) => {
    const values = b.values.slice();
    for (let s = 1; s < res.length; s++) {
      const other = res[s].branches[k].values;
      for (let i = 0; i < values.length; i++) values[i] += other[i] || 0;
    }
    return { id: b.id, name: b.name, ticks: b.ticks, values };
  });
}

// ---- small text helpers ---------------------------------------------------------------------

/** Signed compact number ("+1,2 E", "−340"). */
export function signed(v, fmt = fmtCompact) {
  if (!v) return fmt(0);
  return `${v > 0 ? '+' : '−'}${fmt(Math.abs(v))}`;
}

/** Signed percentage of a ratio ("+12%", "−3,4%"). */
export function signedPct(x) {
  if (!Number.isFinite(x)) return '–';
  const a = Math.abs(x);
  if (a < 0.00005) return fmtPct(0, 0);
  return `${x > 0 ? '+' : '−'}${fmtPct(a, a < 0.1 ? 1 : 0)}`;
}

// ---- widgets --------------------------------------------------------------------------------

/** Button with an optional leading icon. kind: 'primary' | 'danger' | 'ghost' | ''. */
export function button(label, { icon, kind = '', sm = false, block = false, onclick, title, disabled } = {}) {
  const cls = `button.btn${kind ? `.btn--${kind}` : ''}${sm ? '.btn--sm' : ''}${block ? '.btn--block' : ''}`;
  const el = h(cls, { type: 'button', onclick, title: title || null, disabled: !!disabled });
  if (icon) el.innerHTML = iconSvg(icon, { size: sm ? 14 : 16 });
  if (label) el.append(h('span', label));
  return el;
}

export function iconButton(icon, label, onclick, { size = 18, cls = '' } = {}) {
  return h(`button.icon-btn${cls}`, { type: 'button', title: label, 'aria-label': label, html: iconSvg(icon, { size }), onclick });
}

/** Section with an uppercase heading. */
export function section(title, ...children) {
  return h('div.section', title ? h('div.section-title', h('h4', title)) : null, ...children);
}

/** Labelled form field. */
export function field(label, control) {
  return h('label.field', h('span.field-label', h('span', label)), control);
}

/** Tab strip: tabs = [{ id, label }]; onchange(id). Returns { el, set(id) }. */
export function tabStrip(tabs, active, onchange) {
  const el = h('div.tabs', { role: 'tablist' });
  const set = (id) => {
    for (const b of el.children) {
      b.classList.toggle('is-active', b.dataset.tab === id);
      b.setAttribute('aria-selected', String(b.dataset.tab === id));
    }
  };
  for (const tab of tabs) {
    el.append(h('button', { type: 'button', role: 'tab', dataset: { tab: tab.id }, onclick: () => { set(tab.id); onchange(tab.id); } }, tab.label));
  }
  set(active);
  return { el, set };
}

// ---- history of a branch ------------------------------------------------------------------------
//
// When a branch is rewound, the timeline replaces its simulation with an earlier state. The
// furthest state seen so far is remembered here, so the timeline can still draw what comes
// "later" and branches can be compared over their full length.

const heads = new WeakMap(); // branch → the Simulation that reached furthest
const watched = new WeakSet();

/** Starts remembering the furthest state of every branch (idempotent; called by each panel's register). */
export function trackHeads(game) {
  if (!game || !game.on || watched.has(game)) return;
  watched.add(game);
  const note = () => {
    const tl = game.timeline;
    if (!tl) return;
    for (const b of tl.branches) {
      const seen = heads.get(b);
      if (!seen || b.sim.tick >= seen.tick) heads.set(b, b.sim);
    }
  };
  for (const name of ['tick', 'sim', 'branches']) game.on(name, note);
  note();
}

/** The simulation state of a branch at its furthest known point (never earlier than branch.sim). */
export function headSim(branch) {
  const seen = heads.get(branch);
  return seen && seen.tick > branch.sim.tick ? seen : branch.sim;
}

/** Ended and active events of a simulation in one array. */
export function allEvents(sim) {
  return sim.events.archive.concat(sim.events.active);
}

/** Absolute date of a tick, independent of the simulation's present. */
export function dateOf(sim, tick) {
  return new Date(sim.state.startEpochMs + tick * 3600000);
}

/** Display name of a branch (the engine's generated names are translated). */
export function branchLabel(b) {
  return String(b.name || '')
    .replace(/^main\b/, t('media.mainBranch'))
    .replace(/ · alt (\d+)/g, (m, n) => ` · ${t('media.altBranch')} ${n}`)
    .replace(/^branch (\d+)$/, (m, n) => t('media.newBranch', { n }));
}

/** Player-facing name of a logged command. */
export function commandLabel(sim, cmd) {
  if (cmd.type === 'spawn') return t('media.spawnCmd', { type: eventTypeLabel(cmd.payload && cmd.payload.eventType) });
  if (cmd.type === 'config') return t('media.configCmd');
  const entry = commandCatalogue(sim).find((c) => c.type === cmd.type);
  return entry && entry.label ? L(entry.label) : cmd.type;
}

// ---- seeking ------------------------------------------------------------------------------------
//
// Timeline.seek() replays synchronously; over a long distance that would freeze the page. This
// restores the nearest keyframe and then approaches the target in slices, one per frame.

let job = null;
const seekListeners = new Set();
const tellSeek = (info) => { for (const fn of [...seekListeners]) fn(info); };

/** fn({ active, fraction, target }) during a seek. Returns an unsubscribe function. */
export function onSeek(fn) {
  seekListeners.add(fn);
  return () => seekListeners.delete(fn);
}

/** The seek under way ({ target }) or null. */
export function currentSeek() {
  return job;
}

/** Moves the current branch to a tick (clamped to its known history). Resolves true when it got there. */
export function seekTo(game, tick) {
  const tl = game.timeline, b = tl.current;
  const target = Math.max(0, Math.min(Math.round(tick), Math.max(b.headTick, b.sim.tick)));
  if (job) job.cancelled = true;
  if (target === b.sim.tick) { job = null; game.setPaused(true); tellSeek({ active: false }); return Promise.resolve(true); }
  const me = job = { target, cancelled: false };
  if (target < b.sim.tick) {
    let kf = 0;
    for (const k of b.keyframes || []) if (k.tick <= target && k.tick > kf) kf = k.tick;
    game.seek(kf);
  } else game.setPaused(true);
  const from = b.sim.tick;
  let slice = 6;
  return new Promise((resolve) => {
    const finish = (ok) => {
      if (job === me) { job = null; tellSeek({ active: false }); }
      resolve(ok);
    };
    const run = () => {
      // stop when superseded, when the player resumed the clock or changed branch
      if (me.cancelled || game.timeline !== tl || tl.current !== b || !game.paused) { finish(false); return; }
      if (b.sim.tick >= target) { finish(true); return; }
      const t0 = performance.now();
      try {
        game.seek(Math.min(target, b.sim.tick + slice));
      } catch (err) {
        console.error('[media] seek failed', err);
        finish(false);
        return;
      }
      const ms = performance.now() - t0;
      if (ms < 14) slice = Math.min(720, slice * 2); else if (ms > 40) slice = Math.max(1, slice >> 1);
      if (b.sim.tick >= target) { finish(true); return; }
      tellSeek({ active: true, target, fraction: (b.sim.tick - from) / Math.max(1, target - from) });
      requestAnimationFrame(run);
    };
    run();
  });
}

export { t, L, getLang, fmtInt, fmtNum, fmtCompact, fmtPct, fmtUsd, fmtDate, h, iconSvg };
