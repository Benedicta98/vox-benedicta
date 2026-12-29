// Map layers panel, plus the building blocks ("kit") shared by the strategic panels
// (toolbox, crisis, events, thematic dashboards, inspector, scenarios, settings).
//
// Rules the kit enforces:
//  * DOM is built once and then updated in place (text nodes, widths, classes), so nothing
//    flickers or loses focus while the simulation runs at high speed;
//  * lists do not reorder while a pointer is held down, so a tap always hits what it aimed at;
//  * everything tolerates a missing globe, module, query or column.

import { h, clear, setText } from '../dom.js';
import { iconSvg } from '../icons.js';
import { drawSeriesChart, SERIES_COLORS } from '../charts.js';
import {
  t, L, placeName, fmtInt, fmtNum, fmtCompact, fmtPct, fmtDuration, stat, countryName, cityName, countrySelect,
  eventIcon, eventTitle, categoryColor, severityInfo, phaseLabel, EVENT_TYPES,
} from './common.js';
import { registerStrings } from '../../i18n.js';
import { foldName } from '../../../../sim/world/world.js';

registerStrings('kit', {
  hu: {
    mapLayer: 'Megjelenítés a térképen', noGlobe: 'A 3D földgömb ezen az eszközön nem érhető el, ezért térképréteg nem választható. A számszerű adatok a tematikus paneleken így is láthatók.',
    findPlace: 'Hely keresése…', findCity: 'Város keresése…', findVolcano: 'Vulkán keresése…', noMatch: 'Nincs találat',
    city: 'Város', country: 'Ország', volcano: 'Vulkán', scope: 'Terület',
    noModule: 'Ehhez a témához most nem fut szimulációs modul, ezért az értékek alapállapotban vannak.',
    now: 'most', inTime: '{d} múlva', ago: '{d} óta', on: 'bekapcsolva', off: 'kikapcsolva',
    nobody: 'Jelenleg egyetlen terület sem érintett.', noEvents: 'Jelenleg nincs ilyen esemény.',
    showMore: 'További {n} megjelenítése', latest: 'jelenleg {v}', auto: 'automatikus',
    unit: { d: 'nap', h: 'óra', years: 'év', 'million m³': 'millió m³', 'X-class': 'X-osztály' },
    hazard: {
      shaking: 'Rengés', wind: 'Szél', tornado: 'Tornádó', hail: 'Jégeső', flood: 'Árvíz', surge: 'Vihardagály', tsunami: 'Szökőár', ash: 'Vulkáni hamu',
      pyroclastic: 'Piroklaszt-ár', landslide: 'Földcsuszamlás', subsidence: 'Talajsüllyedés', fire: 'Tűz', heat: 'Hőség', cold: 'Hideg', snow: 'Hó',
      blast: 'Lökéshullám', thermal: 'Hősugárzás', geomagnetic: 'Geomágneses zavar', radiation: 'Sugárzás', chemical: 'Vegyi szennyezés', lightning: 'Villám', lahar: 'Iszapár', impact: 'Becsapódás', contamination: 'Szennyezés', explosion: 'Robbanás', epidemic: 'Járvány', ashfall: 'Hamuhullás',
    },
    opt: {
      thrust: 'feltolódás', normal: 'normál vető', 'strike-slip': 'oldaleltolódás', earthquake: 'földrengés', landslide: 'földcsuszamlás', volcano: 'vulkán', impact: 'becsapódás',
      rain: 'esőzés', thaw: 'olvadás', groundwater: 'talajvíz', mining: 'bányászat', karst: 'karszt', ignition: 'tűzgyújtás', outage: 'üzemzavar', casualty: 'személyi sérülés',
      lightning: 'villám', human: 'emberi eredet', volcanic: 'vulkáni', infrastructure: 'infrastruktúra', river: 'folyami', flash: 'villámárvíz', coastal: 'tengerparti', dam: 'gátszakadás',
      ice: 'jég', stone: 'kő', iron: 'vas', gamma_ray_burst: 'gammakitörés', nearby_supernova: 'közeli szupernóva', comet_shower: 'üstököszápor',
      technical: 'műszaki hiba', storm: 'vihar', geomagnetic: 'geomágneses vihar', cascade: 'láncreakció', heat: 'hőség', cold: 'hideg', flood: 'árvíz', power: 'áramhiány', cable: 'kábelszakadás',
      air: 'légi', sea: 'tengeri', rail: 'vasúti', road: 'közúti', ash: 'vulkáni hamu', snow: 'hó', epidemic: 'járvány', strike: 'sztrájk', drought: 'aszály', contamination: 'szennyezés',
      chemical: 'vegyi', nuclear: 'nukleáris', dam_failure: 'gátszakadás', oil_spill: 'olajszennyezés', explosion: 'robbanás',
      food: 'élelmiszer', energy: 'energia', manufacturing: 'feldolgozóipar', medical: 'gyógyászati eszközök', shipping: 'szállítás',
      local: 'helyi', regional: 'regionális', pandemic: 'világjárvány', virus: 'vírus', bacterium: 'baktérium', trauma: 'sérültek', mixed: 'vegyes', capacity_loss: 'kapacitásvesztés',
      harvest: 'terméskiesés', trade: 'kereskedelmi zavar', price: 'áremelkedés', disaster: 'katasztrófa', war: 'háború', displacement: 'elvándorlás', transport: 'közlekedés', comms: 'távközlés', water: 'vízellátás', health: 'kórházak', risk: 'veszélyeztetettek előbb', even: 'mindenki egyszerre', rescue: 'mentés', repair: 'javítás', relief: 'segélyezés', reconstruction: 'újjáépítés',
    },
  },
  en: {
    mapLayer: 'Show on the map', noGlobe: 'The 3D globe is not available on this device, so no map layer can be chosen. The figures are still available in the thematic panels.',
    findPlace: 'Find a place…', findCity: 'Find a city…', findVolcano: 'Find a volcano…', noMatch: 'No match',
    city: 'City', country: 'Country', volcano: 'Volcano', scope: 'Area',
    noModule: 'No simulation module is running for this topic, so the values are at their baseline.',
    now: 'now', inTime: 'in {d}', ago: 'for {d}', on: 'on', off: 'off',
    nobody: 'No area is affected at the moment.', noEvents: 'No such event at the moment.',
    showMore: 'Show {n} more', latest: 'now {v}', auto: 'automatic',
    unit: { d: 'days', h: 'hours', years: 'years', 'million m³': 'million m³', 'X-class': 'X class', '× kapacitás': '× capacity' },
    hazard: {
      shaking: 'Shaking', wind: 'Wind', tornado: 'Tornado', hail: 'Hail', flood: 'Flood', surge: 'Storm surge', tsunami: 'Tsunami', ash: 'Volcanic ash',
      pyroclastic: 'Pyroclastic flow', landslide: 'Landslide', subsidence: 'Subsidence', fire: 'Fire', heat: 'Heat', cold: 'Cold', snow: 'Snow',
      blast: 'Blast wave', thermal: 'Thermal radiation', geomagnetic: 'Geomagnetic disturbance', radiation: 'Radiation', chemical: 'Chemical release', lightning: 'Lightning', lahar: 'Lahar', impact: 'Impact', contamination: 'Contamination', explosion: 'Explosion', epidemic: 'Epidemic', ashfall: 'Ashfall',
    },
    opt: {
      thrust: 'thrust', normal: 'normal', 'strike-slip': 'strike-slip', gamma_ray_burst: 'gamma-ray burst', nearby_supernova: 'nearby supernova', comet_shower: 'comet shower',
      dam_failure: 'dam failure', oil_spill: 'oil spill', capacity_loss: 'capacity loss', technical: 'technical fault', power: 'loss of power', cable: 'cable break', comms: 'communications', risk: 'most at risk first', even: 'everyone at once', heat: 'heat', human: 'human origin',
    },
  },
});

// =================================================================== kit: small utilities

export const isNarrow = () => window.matchMedia('(max-width: 760px)').matches;

/** Returns a function that is true at most once per `ms` (always true when forced). */
export function gate(ms) {
  let last = -Infinity;
  return (force) => {
    const now = performance.now();
    if (!force && now - last < ms) return false;
    last = now;
    return true;
  };
}

/** Appends children, skipping null / false (element.append would print them). */
export function add(el, ...children) {
  for (const c of children.flat()) if (c != null && c !== false && c !== '') el.append(c);
  return el;
}

let heldSince = 0;
document.addEventListener('pointerdown', () => { heldSince = performance.now(); }, true);
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => { heldSince = 0; }, true);
/** True while a finger / button is down (for at most 1.2 s): lists must not reorder under it. */
const pointerHeld = () => heldSince > 0 && performance.now() - heldSince < 1200;

/** Dictionary lookup that returns `fallback` instead of the key when the string is unknown. */
export function tx(key, fallback) {
  const s = t(key);
  return s === key ? fallback : s;
}

const humanize = (s) => String(s).replace(/[_-]+/g, ' ');
export const hazardLabel = (hz) => tx(`kit.hazard.${hz}`, humanize(hz));
export const optionLabel = (spec, v) => (spec && spec.optionLabels && spec.optionLabels[v] ? L(spec.optionLabels[v]) : tx(`kit.opt.${v}`, humanize(v)));
export const unitLabel = (unit) => (unit ? tx(`kit.unit.${unit}`, unit) : '');

/** Adaptive number: enough digits to be meaningful, never more. */
export function fmtAuto(v) {
  const a = Math.abs(v || 0);
  if (a >= 1e5) return fmtCompact(v);
  if (a >= 100 || a % 1 === 0) return fmtInt(v);
  if (a >= 1) return fmtNum(v, 1);
  return fmtNum(v, 2);
}

/** Is this parameter a 0..1 share (shown and edited as a percentage)? */
const isShare = (spec) => spec.unit === '0–1' || (spec.min >= 0 && spec.max === 1 && !spec.unit);

/** One catalogue parameter value in words, with localised units and options. */
export function paramText(spec, value, world) {
  if (value == null || value === '') return '–';
  if (!spec) return typeof value === 'number' ? fmtAuto(value) : humanize(value);
  if (spec.kind === 'bool') return value ? t('common.yes') : t('common.no');
  if (spec.kind === 'number') {
    if (isShare(spec)) return fmtPct(value);
    if (spec.unit === 'h' && value >= 48) return fmtDuration(value);
    return `${fmtAuto(value)}${spec.unit ? ` ${unitLabel(spec.unit)}` : ''}`;
  }
  if (spec.kind === 'enum') return optionLabel(spec, value);
  if (spec.kind === 'countryId') return countryName(world, value);
  if (spec.kind === 'volcanoId') return placeName(world.volcanoes[value]);
  if (typeof value === 'object') return L(value);
  return tx(`kit.opt.${value}`, String(value));
}

/** [label, text] rows of the event parameters that carry a value. */
export function paramRows(sim, ev) {
  const info = EVENT_TYPES[ev.type];
  const rows = [];
  for (const key of Object.keys((info && info.params) || {})) {
    const spec = info.params[key], v = ev.params ? ev.params[key] : null;
    if (v == null || v === '' || spec.kind === 'eventId' || spec.kind === 'pathogenId') continue;
    if (spec.kind === 'volcanoId' && ev.params.volcanoName) continue;
    if (typeof v === 'number' && !Number.isFinite(v)) continue;
    rows.push([L(spec.label), paramText(spec, v, sim.world)]);
  }
  return rows;
}

/** "3 óra múlva" / "in 3 hours" for a future tick. */
export function etaText(sim, tick) {
  const d = tick - sim.tick;
  return d <= 0 ? t('kit.now') : t('kit.inTime', { d: fmtDuration(d) });
}

/** Config as it will be once the queued commands are applied (they wait while paused). */
export function effectiveConfig(sim) {
  const cfg = { ...sim.config };
  for (const c of sim.state.commands.pending) if (c.type === 'config' && c.tick <= sim.tick + 1) Object.assign(cfg, c.payload);
  return cfg;
}

export function sumOf(arr) {
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i];
  return s;
}

/** Population-weighted mean of a country column. */
export function popMean(sim, col) {
  const K = sim.countries, a = K[col];
  if (!a) return 0;
  let s = 0, w = 0;
  for (let i = 0; i < a.length; i++) { s += a[i] * K.pop[i]; w += K.pop[i]; }
  return w > 0 ? s / w : 0;
}

/** Ids of the k largest values above `min`, largest first. */
export function topK(n, valueFn, k, min = 0) {
  const best = [];
  for (let i = 0; i < n; i++) {
    const v = valueFn(i);
    if (!(v > min)) continue;
    if (best.length === k && v <= best[k - 1].v) continue;
    let j = best.length;
    while (j > 0 && best[j - 1].v < v) j--;
    best.splice(j, 0, { id: i, v });
    if (best.length > k) best.pop();
  }
  return best;
}

export const hospRatio = (sim, c) => (sim.countries.hospCap[c] > 0 ? sim.countries.hospLoad[c] / sim.countries.hospCap[c] : 0);

/** Tone of a 0..1 service level. */
export const levelTone = (v) => (v < 0.5 ? 'bad' : v < 0.8 ? 'warn' : '');

// =================================================================== kit: navigation

/** Selects something, flies there, and on a phone uncovers the globe. */
export function go(ctx, sel, altitudeKm = 2500) {
  ctx.game.select(sel);
  ctx.game.focus(sel.lat, sel.lon, altitudeKm);
  if (isNarrow()) ctx.shell.close();
}

export function goCountry(ctx, id) {
  const c = ctx.game.world.countries[id];
  if (c) go(ctx, { kind: 'country', id, lat: c.lat, lon: c.lon }, Math.max(1200, Math.min(9000, Math.sqrt(c.areaKm2 || 1e5) * 3)));
}

export function goCity(ctx, id) {
  const c = ctx.game.world.cities[id];
  if (c) go(ctx, { kind: 'city', id, lat: c.lat, lon: c.lon }, 900);
}

export function goEvent(ctx, ev) {
  if (!ev) return;
  const info = EVENT_TYPES[ev.type] || {};
  if (info.global) ctx.game.select({ kind: 'event', id: ev.id, lat: ev.lat, lon: ev.lon });
  else ctx.game.focusEvent(ev);
  if (isNarrow()) ctx.shell.close();
}

// =================================================================== kit: lists

/**
 * Keyed list with in-place updates.
 * create(item) → { el, update(item) }; update(items) reconciles.
 */
export function keyedList(host, { key, create, empty }) {
  const nodes = new Map();
  const emptyEl = empty ? h('div.empty', empty) : null;
  return {
    el: host,
    update(items, force = false) {
      if (!force && pointerHeld()) return;
      const seen = new Set();
      const order = [];
      for (const it of items) {
        const k = key(it);
        if (seen.has(k)) continue;
        seen.add(k);
        let n = nodes.get(k);
        if (!n) nodes.set(k, (n = create(it)));
        n.update(it);
        order.push(n.el);
      }
      const active = document.activeElement;
      const hadFocus = active && host.contains(active);
      for (const [k, n] of nodes) if (!seen.has(k)) { n.el.remove(); nodes.delete(k); }
      let ref = host.firstElementChild;
      for (const el of order) {
        if (el === ref) ref = ref.nextElementSibling;
        else host.insertBefore(el, ref);
      }
      if (hadFocus && active.isConnected && document.activeElement !== active) active.focus({ preventScroll: true });
      if (emptyEl) {
        if (!items.length) { if (!emptyEl.isConnected) host.appendChild(emptyEl); } else emptyEl.remove();
      }
    },
  };
}

/** Sets a chip's text and tone in place. */
export function setChip(el, text, tone = '') {
  setText(el, text);
  const cls = `chip${tone ? ` ${tone}` : ''}`;
  if (el.className !== cls) el.className = cls;
}

/** Live event row (in-place counterpart of common.eventRow). */
export function liveEventRow(ctx, { onclick } = {}) {
  return (ev0) => {
    let ev = ev0;
    const title = h('span.row-title'), sub = h('span.row-sub'), chip = h('span.chip');
    const el = h('button.row.has-sev.ps-event', { type: 'button', onclick: () => (onclick ? onclick(ev) : goEvent(ctx, ev)) },
      h('span.ps-row-icon', { html: eventIcon(ev), style: { color: categoryColor(ev.category) } }),
      h('span.row-main', title, sub), chip);
    el.style.setProperty('--sev-color', categoryColor(ev.category));
    let titleKey = '';
    return {
      el,
      update(next) {
        ev = next;
        const sim = ctx.game.sim, im = ev.impact || {};
        // describing the place is comparatively costly: only when the event moved by about a degree
        const k = `${ev.name && typeof ev.name === 'object' ? L(ev.name) : ev.name}|${Math.round(ev.lat)}|${Math.round(ev.lon)}`;
        if (k !== titleKey) { titleKey = k; setText(title, eventTitle(sim, ev)); }
        const parts = [phaseLabel(ev.phase)];
        if (im.deaths >= 1) parts.push(`${fmtCompact(Math.floor(im.deaths))} ${t('common.deaths').toLowerCase()}`);
        else if (im.displaced >= 1) parts.push(`${fmtCompact(im.displaced)} ${t('common.displaced').toLowerCase()}`);
        const end = ev.endTick >= 0 ? ev.endTick : sim.tick;
        parts.push(fmtDuration(Math.max(0, end - ev.startTick)));
        setText(sub, parts.join(' · '));
        const s = severityInfo(ev.severity);
        setChip(chip, t(`common.severity.${s.key}`), s.chip);
        const sel = ctx.game.selection;
        el.classList.toggle('is-selected', !!(sel && sel.kind === 'event' && sel.id === ev.id));
      },
    };
  };
}

/** List of live events with an empty state: .update(events). */
export function eventList(ctx, { empty, limit = 6 } = {}) {
  const host = h('div.list');
  const more = h('div.ps-more', { hidden: true });
  const list = keyedList(host, { key: (e) => e.id, create: liveEventRow(ctx), empty: empty || t('kit.noEvents') });
  return {
    el: h('div.stack', host, more),
    update(events) {
      list.update(events.slice(0, limit));
      const n = events.length - limit;
      more.hidden = n <= 0;
      if (n > 0) setText(more, `+${fmtInt(n)}`);
    },
  };
}

/** Active events of the given types (or a category), most severe first. */
export function activeOf(sim, pred) {
  return sim.events.active.filter(pred).sort((a, b) => b.severity - a.severity || a.id - b.id);
}

/**
 * Ranked bar list. update(rows): [{ label, sub, value, text, tone, onclick }] — row slots are
 * reused by rank, so ticking values only change text and bar width.
 */
export function rankList({ empty } = {}) {
  const host = h('ol.ps-rank');
  let max = 1;
  const list = keyedList(host, {
    key: (r) => r.slot,
    empty: empty || t('kit.nobody'),
    create() {
      let row = null;
      const label = h('span.ps-rank-label'), sub = h('span.ps-rank-sub'), value = h('span.ps-rank-value.num'), bar = h('i');
      const btn = h('button', { type: 'button', onclick: () => row && row.onclick && row.onclick() }, h('span.ps-rank-text', label, sub), value, h('span.ps-rank-bar', bar));
      return {
        el: h('li', btn),
        update(r) {
          row = r;
          setText(label, r.label); setText(sub, r.sub || ''); setText(value, r.text);
          bar.style.width = `${Math.max(1.5, Math.min(100, (r.value / max) * 100))}%`;
          bar.className = r.tone ? `is-${r.tone}` : '';
          btn.disabled = !r.onclick;
        },
      };
    },
  });
  return {
    el: host,
    update(rows, { max: m } = {}) {
      max = m || rows.reduce((a, r) => Math.max(a, r.value), 1e-9);
      list.update(rows.map((r, i) => ({ ...r, slot: i })));
    },
  };
}

/** Ranking of countries by a value function. */
export function countryRows(ctx, valueFn, text, { k = 8, min = 0, sub, tone } = {}) {
  const w = ctx.game.world;
  return topK(w.countries.length, valueFn, k, min).map(({ id, v }) => ({
    label: countryName(w, id), sub: sub ? sub(id) : '', value: v, text: text(v, id), tone: tone ? tone(v) : '', onclick: () => goCountry(ctx, id),
  }));
}

export function cityRows(ctx, valueFn, text, { k = 8, min = 0, sub, tone } = {}) {
  const w = ctx.game.world;
  return topK(w.cities.length, valueFn, k, min).map(({ id, v }) => ({
    label: cityName(w, id), sub: sub ? sub(id) : countryName(w, w.cities[id].country), value: v, text: text(v, id), tone: tone ? tone(v) : '', onclick: () => goCity(ctx, id),
  }));
}

/** Key–value list updated in place: .set([[label, text], …]). */
export function liveKv() {
  const el = h('dl.kv');
  const pairs = [];
  return {
    el,
    set(rows) {
      rows = rows.filter((r) => r && r[1] != null && r[1] !== '');
      while (pairs.length < rows.length) { const p = [h('dt'), h('dd.num')]; el.append(...p); pairs.push(p); }
      while (pairs.length > rows.length) for (const n of pairs.pop()) n.remove();
      rows.forEach(([k, v], i) => { setText(pairs[i][0], k); setText(pairs[i][1], v); });
      el.hidden = !rows.length;
    },
  };
}

/** Grid of stat tiles: defs [{ label, get(sim, scope) → { v, note, tone } }]. */
export function statGrid(defs) {
  const tiles = defs.map((d) => stat(d.label, '–', { note: '\u00a0' }));
  return {
    el: h('div.stats', tiles),
    update(sim, scope) {
      defs.forEach((d, i) => {
        let r;
        try { r = d.get(sim, scope); } catch { r = null; }
        r = r || { v: '–' };
        tiles[i].set(r.v, { note: r.note || '\u00a0', tone: r.tone || '' });
      });
    },
  };
}

/** Labelled 0..1 meters updated in place. */
export function meterList(defs) {
  const rows = defs.map((d) => {
    const value = h('span.field-value'), bar = h('i'), m = h('div.meter', bar);
    return { d, value, bar, m, el: h('div.ps-meter', h('span.ps-meter-label', { html: d.icon ? iconSvg(d.icon, { size: 15 }) : '' }, d.label), value, m) };
  });
  return {
    el: h('div.ps-meters', rows.map((r) => r.el)),
    update(sim, scope) {
      for (const r of rows) {
        const v = r.d.get(sim, scope);
        const ok = Number.isFinite(v);
        setText(r.value, ok ? fmtPct(v) : '–');
        r.bar.style.width = `${ok ? Math.max(0, Math.min(1, v)) * 100 : 0}%`;
        const tone = r.d.invert ? (v > 1 ? 'bad' : v > 0.8 ? 'warn' : '') : levelTone(v);
        r.m.className = `meter${tone ? ` is-${tone}` : ''}`;
      }
    },
  };
}

// =================================================================== kit: charts

const simIds = new WeakMap();
let nextSimId = 1;
function simId(sim) {
  if (!simIds.has(sim)) simIds.set(sim, nextSimId++);
  return simIds.get(sim);
}

function thin(s, n = 420) {
  if (!s || s.values.length <= n) return s;
  const step = Math.ceil(s.values.length / n), ticks = [], values = [];
  for (let i = (s.values.length - 1) % step; i < s.values.length; i += step) { ticks.push(s.ticks[i]); values.push(s.values[i]); }
  return { ticks, values };
}

/** Sum of several global series, sampled at the same ticks. */
export function sumSeries(sim, names) {
  const list = names.map((n) => sim.metrics.series(n)).filter(Boolean);
  if (!list.length) return null;
  return { ticks: list[0].ticks, values: list[0].values.map((_, i) => list.reduce((a, s) => a + (s.values[i] || 0), 0)) };
}

/**
 * Titled time-series chart. series: [{ label, color, dashed, get(sim, scope) → { ticks, values } | null }].
 * Redraws only when there is a new sample, another simulation, another scope or a new width.
 */
/** Axis formats that add decimals when the drawn range (`span`) is narrow. */
export const pctAxis = (v, span) => fmtPct(v, span > 0 && span < 0.008 ? 2 : span < 0.08 ? 1 : 0);
export const numAxis = (v, span) => fmtNum(v, span > 0 && span < 0.04 ? 3 : 2);

export function chartCard({ title, series, format = fmtCompact, zeroBased, yMax, small = false }) {
  const canvas = h(`canvas.chart${small ? '.ps-chart-sm' : ''}`, { role: 'img' });
  const value = h('span.field-value');
  const titleEl = h('span', title);
  const legend = series.length > 1 ? h('div.legend', series.map((s, i) => h('span', h('i', { style: { background: s.color || SERIES_COLORS[i] } }), s.label))) : null;
  const el = h('div.ps-chart', h('div.field-label', titleEl, value), canvas, legend);
  let key = '', last = null;
  const pass = gate(400);
  const draw = (force) => {
    if (!last || !canvas.clientWidth || !canvas.isConnected) return;
    const [sim, scope] = last;
    const k = `${simId(sim)}|${sim.state.metrics.n}|${sim.state.metrics.cn}|${canvas.clientWidth}|${JSON.stringify(scope ?? null)}`;
    if (!force && k === key) return;
    key = k;
    const data = [];
    series.forEach((s, i) => {
      let d = null;
      try { d = thin(s.get(sim, scope)); } catch { d = null; }
      if (d && d.values.length) data.push({ label: s.label, color: s.color || SERIES_COLORS[i], dashed: s.dashed, area: s.area, ...d });
    });
    const now = data.length ? format(data[0].values[data[0].values.length - 1]) : '–';
    setText(value, now);
    canvas.setAttribute('aria-label', `${titleEl.textContent}: ${now}`);
    // an all-zero series still needs a readable axis; a narrow range needs more decimals
    let top = 0, lo = Infinity, hi = -Infinity;
    for (const s of data) for (const v of s.values) { if (Math.abs(v) > top) top = Math.abs(v); if (v < lo) lo = v; if (v > hi) hi = v; }
    const span = zeroBased === false ? hi - lo : top;
    drawSeriesChart(canvas, { series: data, startEpochMs: sim.state.startEpochMs, format: (v) => format(v, span), zeroBased, yMax: yMax !== undefined ? yMax : top === 0 ? 1 : undefined });
  };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => draw(false)) : null;
  if (ro) ro.observe(canvas);
  return {
    el,
    setTitle(s) { setText(titleEl, s); },
    update(sim, scope, force) { last = [sim, scope]; if (pass(force)) draw(force); },
    dispose() { if (ro) ro.disconnect(); },
  };
}

// =================================================================== kit: scope & sections

export function section(title, ...children) {
  return h('section.section', title ? h('div.section-title', h('h4', title)) : null, ...children);
}

/** "World / country" selector used by the dashboards. The choice is shared between them. */
let sharedScope = -1;
export function scopeBar(ctx, onchange) {
  const w = ctx.game.world;
  if (sharedScope >= w.countries.length) sharedScope = -1;
  const sel = countrySelect(w, { value: sharedScope, allLabel: t('common.world'), onchange: (id) => { sharedScope = id; open.hidden = id < 0; onchange(id); } });
  sel.setAttribute('aria-label', t('kit.scope'));
  const open = h('button.icon-btn', { type: 'button', hidden: sharedScope < 0, title: t('kit.country'), 'aria-label': t('kit.country'), html: iconSvg('locate'), onclick: () => goCountry(ctx, sharedScope) });
  return { el: h('div.ps-scope', sel, open), get value() { return sharedScope; } };
}

// =================================================================== kit: parameter controls

function numberScale(spec) {
  const min = spec.min ?? 0, max = spec.max ?? 100, span = max - min;
  const log = spec.log || (min > 0 && max / min >= 1000);
  if (log) {
    const a = Math.log(min), b = Math.log(max);
    const sig = (v) => { const m = Math.pow(10, Math.floor(Math.log10(Math.abs(v))) - 1); return spec.step ? Math.round(v / spec.step) * spec.step : +(Math.round(v / m) * m).toPrecision(3); };
    return { min: 0, max: 1000, step: 1, toPos: (v) => Math.round(((Math.log(Math.max(min, v)) - a) / (b - a)) * 1000), toVal: (p) => (p <= 0 ? min : p >= 1000 ? max : sig(Math.exp(a + (p / 1000) * (b - a)))) };
  }
  const step = spec.step || (span <= 2 ? 0.01 : span <= 30 ? 0.1 : span <= 1000 ? 1 : span <= 10000 ? 10 : 100);
  return { min, max, step, toPos: (v) => v, toVal: (p) => +Number(p).toFixed(3) };
}

/**
 * Control for one catalogue / command parameter: slider + number box, select, switch or text.
 * Returns { el, get(), set(v) }.
 */
export function paramControl(spec, { value, onchange = () => {} } = {}) {
  const label = L(spec.label) || '';
  let v = value !== undefined ? value : spec.default;
  if (spec.kind === 'number') {
    const sc = numberScale(spec);
    if (typeof v !== 'number') v = spec.min ?? 0;
    const share = isShare(spec), unit = share ? '%' : unitLabel(spec.unit);
    const shown = (x) => String(share ? +(x * 100).toFixed(1) : x);
    const range = h('input', { type: 'range', min: sc.min, max: sc.max, step: sc.step, 'aria-label': label });
    const box = h('input.input.ps-num', { type: 'number', min: share ? spec.min * 100 : spec.min, max: share ? 100 : spec.max, step: 'any', inputMode: 'decimal', 'aria-label': `${label}${unit ? ` (${unit})` : ''}` });
    const put = (x, from) => {
      v = Math.max(spec.min ?? -Infinity, Math.min(spec.max ?? Infinity, x));
      if (from !== range) range.value = String(sc.toPos(v));
      if (from !== box) box.value = shown(v);
      onchange(v);
    };
    range.addEventListener('input', () => put(sc.toVal(+range.value), range));
    box.addEventListener('input', () => { const x = parseFloat(box.value); if (Number.isFinite(x)) put(share ? x / 100 : x, box); });
    box.addEventListener('change', () => { box.value = shown(v); });
    range.value = String(sc.toPos(v)); box.value = shown(v);
    return { el: h('div.field.ps-field', h('div.field-label', h('span', label), h('span.ps-numwrap', box, unit ? h('span.ps-unit', unit) : null)), range), get: () => v, set: (x) => put(x) };
  }
  if (spec.kind === 'enum') {
    const sel = h('select.select', { 'aria-label': label, onchange: () => { v = sel.value; onchange(v); } }, (spec.options || []).map((o) => h('option', { value: String(o) }, optionLabel(spec, o))));
    if (v === undefined && spec.options) v = spec.options[0];
    sel.value = String(v);
    const read = () => (spec.options || []).find((o) => String(o) === String(v)) ?? v;
    return { el: h('label.field.ps-field', h('span.field-label', label), sel), get: read, set: (x) => { v = x; sel.value = String(x); } };
  }
  if (spec.kind === 'bool') {
    v = !!v;
    const box = h('input', { type: 'checkbox', checked: v, onchange: () => { v = box.checked; onchange(v); } });
    return { el: h('label.check.ps-field', box, label), get: () => v, set: (x) => { v = !!x; box.checked = v; } };
  }
  v = v == null ? '' : String(v);
  const inp = h('input.input', { type: 'text', value: v, placeholder: t('kit.auto'), 'aria-label': label, oninput: () => { v = inp.value; onchange(v); } });
  return { el: h('label.field.ps-field', h('span.field-label', label), inp), get: () => v, set: (x) => { v = x; inp.value = x; } };
}

/**
 * Search box over the world's gazetteer. kinds: ['city','country','volcano'].
 * onpick({ kind, id, name, lat, lon }).
 */
export function placeSearch(ctx, { kinds = ['city', 'country'], placeholder, onpick, filter }) {
  const w = ctx.game.world;
  const pool = [];
  const add = (kind, list) => list.forEach((r, id) => { if (!filter || filter(kind, id)) pool.push({ kind, id, rec: r, keys: [foldName(r.name || ''), foldName(r.nameHu || '')], w: r.pop || r.elev || 0 }); });
  if (kinds.includes('city')) add('city', w.cities);
  if (kinds.includes('country')) add('country', w.countries);
  if (kinds.includes('volcano')) add('volcano', w.volcanoes);
  const results = h('div.ps-results', { hidden: true });
  const input = h('input.input', { type: 'search', placeholder: placeholder || t('kit.findPlace'), 'aria-label': placeholder || t('kit.findPlace'), autocomplete: 'off', oninput: () => find(), onkeydown: (e) => {
    if (e.key === 'Enter') { const b = results.querySelector('button'); if (b) { e.preventDefault(); b.click(); } }
    if (e.key === 'Escape') { e.stopPropagation(); input.value = ''; find(); }
  } });
  function find() {
    const q = foldName(input.value);
    clear(results);
    results.hidden = q.length < 2;
    if (results.hidden) return;
    const hits = [];
    for (const p of pool) {
      let s = 0;
      for (const k of p.keys) { if (k === q) s = 3; else if (k.startsWith(q)) s = Math.max(s, 2); else if (k.includes(q)) s = Math.max(s, 1); }
      if (s) hits.push({ p, s });
    }
    hits.sort((a, b) => b.s - a.s || b.p.w - a.p.w);
    for (const { p } of hits.slice(0, 6)) {
      const where = p.kind === 'country' ? '' : countryName(w, p.rec.country);
      results.append(h('button', { type: 'button', onclick: () => {
        input.value = placeName(p.rec);
        results.hidden = true;
        onpick({ kind: p.kind, id: p.id, name: placeName(p.rec), lat: p.rec.lat, lon: p.rec.lon });
      } }, h('span', placeName(p.rec)), h('span.faint', `${t(`kit.${p.kind}`)}${where ? ` · ${where}` : ''}`)));
    }
    if (!hits.length) results.append(h('div.empty', t('kit.noMatch')));
  }
  return { el: h('div.ps-search', input, results), input };
}

// =================================================================== kit: command results

const trackers = new WeakMap();
/**
 * Remembers the outcome of applied commands (the simulation's log stores only the inputs).
 * result(cmd) → result object | undefined; on(fn) → unsubscribe.
 */
export function commandTracker(game) {
  let tr = trackers.get(game);
  if (tr) return tr;
  const results = new Map(), subs = new Set();
  const key = (c) => `${c.seq}:${c.tick}:${c.type}`;
  let off = null;
  const attach = (sim) => {
    if (off) off();
    off = sim ? sim.on('command:applied', ({ command, result }) => {
      results.set(key(command), result || { ok: true });
      if (results.size > 600) results.delete(results.keys().next().value);
      for (const fn of [...subs]) { try { fn(command, result || { ok: true }); } catch (err) { console.error('[panels] command listener failed', err); } }
    }) : null;
  };
  game.on('sim', ({ sim, reason }) => { if (reason !== 'timeline') results.clear(); attach(sim); });
  attach(game.sim);
  tr = { result: (c) => results.get(key(c)), on(fn) { subs.add(fn); return () => subs.delete(fn); } };
  trackers.set(game, tr);
  return tr;
}

/** All commands of the run, newest first: applied log + still queued ones. */
export function commandHistory(sim, pred, limit = 40) {
  const { log, pending } = sim.state.commands;
  const out = [];
  for (let i = pending.length - 1; i >= 0; i--) if (pred(pending[i])) out.push({ cmd: pending[i], pending: true });
  for (let i = log.length - 1; i >= 0 && out.length < limit; i--) if (pred(log[i])) out.push({ cmd: log[i], pending: false });
  return out;
}

// =================================================================== map layers

const LAYER_ICONS = {
  natural: 'globe', political: 'flag', 'weather:temp': 'thermometer', 'weather:anom': 'thermometer-sun', 'weather:precip': 'cloud-rain', 'weather:wind': 'wind',
  'geology:shake': 'quake', 'geology:ash': 'volcano', epidemic: 'virus', population: 'people', 'infrastructure:power': 'power', 'infrastructure:comms': 'comms', 'infrastructure:water': 'water',
  'infrastructure:transport': 'transport', health: 'hospital', economy: 'economy', 'hazard:all': 'triangle-alert', 'hazard:flood': 'flood', 'hazard:fire': 'fire', 'hazard:smoke': 'cloud-fog', 'hazard:ashAir': 'haze', 'hazard:contam': 'radiation',
};

let layerDefs = null;
let layerLoad = null;
const layerWaiters = new Set();

/**
 * Selectable views of the globe: one entry per layer, or per sub-view of a layer that has
 * variants (id 'weather:temp'): [{ id, label, group, icon }]. [] while unknown.
 */
export function globeLayers(ctx) {
  if (!ctx.globe) return [];
  if (layerDefs) return layerDefs;
  if (!layerLoad) {
    layerLoad = import('../../globe/index.js').then((m) => {
      const out = [];
      for (const d of m.GLOBE_LAYERS || []) {
        if (d.variants && d.variants.length) for (const v of d.variants) out.push({ id: `${d.id}:${v.id}`, base: d.id, label: v.label, group: d.label, icon: LAYER_ICONS[`${d.id}:${v.id}`] });
        else out.push({ id: d.id, base: d.id, label: d.label, group: null, icon: LAYER_ICONS[d.id] });
      }
      layerDefs = out;
    }).catch((err) => { console.warn('[layers] no layer list:', err && err.message); layerDefs = []; }).then(() => {
      const fns = [...layerWaiters];
      layerWaiters.clear();
      for (const fn of fns) fn();
    });
  }
  return [];
}

/** The active entry ('weather' alone means its first sub-view). */
function activeLayer(ctx) {
  const id = ctx.game.layer, defs = globeLayers(ctx);
  return defs.find((d) => d.id === id) || defs.find((d) => d.base === id) || null;
}

/** Buttons that switch the globe to the layers of a dashboard's topic. ids: ['weather:temp', …]. */
export function layerButtons(ctx, ids) {
  const host = h('div.cluster.ps-layerbar', { role: 'group', 'aria-label': t('kit.mapLayer') });
  const btns = [];
  const sync = () => { const act = activeLayer(ctx); for (const b of btns) { const on = !!act && act.id === b.id; b.el.classList.toggle('is-on', on); b.el.setAttribute('aria-pressed', String(on)); } };
  const build = () => {
    clear(host); btns.length = 0;
    const defs = globeLayers(ctx).filter((d) => ids.includes(d.id));
    if (defs.length) host.append(h('span.ps-layerbar-label', { html: iconSvg('layers', { size: 15 }), title: t('kit.mapLayer') }));
    for (const def of defs) {
      const el = h('button.btn.btn--sm', { type: 'button', title: t('kit.mapLayer'), html: iconSvg(def.icon || 'layers', { size: 14 }), onclick: () => {
        const act = activeLayer(ctx), off = act && act.id === def.id;
        ctx.game.setLayer(off ? 'natural' : def.id);
        if (ctx.game.view === 'local') ctx.game.setView('globe');
        if (isNarrow() && !off) ctx.shell.close();
      } }, L(def.label));
      btns.push({ id: def.id, el });
      host.append(el);
    }
    host.hidden = !btns.length;
    sync();
  };
  build();
  if (ctx.globe && !layerDefs) layerWaiters.add(build);
  const off = ctx.game.on('layer', sync);
  return { el: host, dispose() { layerWaiters.delete(build); off(); } };
}

// =================================================================== the panel itself

registerStrings('layers', {
  hu: {
    title: 'Térképrétegek', active: 'Aktív réteg', overlays: 'Rárajzolt elemek', noLegend: 'Ehhez a réteghez nem tartozik színskála.', base: 'Alaptérképek és mutatók', auto: 'A rétegek szerint', autoHint: 'A lemezhatárok, vulkánok, repülőterek és hasonlók maguktól jelennek meg a hozzájuk tartozó rétegen; itt felülbírálhatod.',
    loading: 'A rétegek listája betöltés alatt…', noneListed: 'A földgömb nem adott meg választható réteget.',
    ov: { borders: 'Országhatárok', labels: 'Feliratok', cities: 'Városok', events: 'Események jelölése', links: 'Ok-okozati kapcsolatok', rivers: 'Folyók', atmosphere: 'Légkör', clouds: 'Felhőzet', plates: 'Lemezhatárok', volcanoes: 'Vulkánok', airports: 'Repülőterek', ports: 'Kikötők', powerPlants: 'Erőművek', wind: 'Szélmozgás', grid: 'Fokhálózat' },
  },
  en: {
    title: 'Map layers', active: 'Active layer', overlays: 'Overlays', noLegend: 'This layer has no colour scale.', base: 'Base maps & indicators', auto: 'Follow the layer', autoHint: 'Plate boundaries, volcanoes, airports and the like appear on the layer they belong to; you can override that here.',
    loading: 'Loading the list of layers…', noneListed: 'The globe lists no selectable layers.',
    ov: { borders: 'Borders', labels: 'Labels', cities: 'Cities', events: 'Event markers', links: 'Causal links', rivers: 'Rivers', atmosphere: 'Atmosphere', clouds: 'Clouds', plates: 'Plate boundaries', volcanoes: 'Volcanoes', airports: 'Airports', ports: 'Ports', powerPlants: 'Power plants', wind: 'Wind flow', grid: 'Graticule' },
  },
});

/** Renders the globe's legend: { title, unit, stops: [{ value, color, label }], categories? }. */
function legendNode(lg) {
  if (!lg || !Array.isArray(lg.stops) || !lg.stops.length) return h('div.faint', t('layers.noLegend'));
  const text = (s) => (s.label != null ? L(s.label) : typeof s.value === 'number' ? fmtAuto(s.value) : String(s.value ?? ''));
  const swatches = (list) => h('div.ps-swatches', list.map((s) => h('span', h('i', { style: { background: s.color } }), text(s))));
  const out = h('div.stack', h('div.field-label', h('span', L(lg.title)), lg.unit ? h('span.field-value', L(lg.unit)) : null));
  const stops = lg.stops, n = stops.length;
  if (stops.every((s) => typeof s.value !== 'number')) out.append(swatches(stops));
  else {
    const every = Math.ceil(n / 7);
    out.append(h('div.ps-ramp', { style: { background: `linear-gradient(90deg, ${stops.map((s, i) => `${s.color} ${((i / (n - 1 || 1)) * 100).toFixed(1)}%`).join(', ')})` } }),
      h('div.ps-ramp-labels.num', stops.filter((_, i) => i % every === 0).map((s) => h('span', text(s)))));
  }
  if (Array.isArray(lg.categories) && lg.categories.length) out.append(swatches(lg.categories));
  return out;
}

function mountLayers(root, ctx) {
  const { game, globe } = ctx;
  if (!globe) { root.append(h('div.note.is-warn', t('kit.noGlobe'))); return {}; }
  const legendHost = h('div'), listHost = h('div.stack.ps-gap'), overlayHost = h('div.ps-overlays');
  const activeName = h('strong');
  root.append(h('section.section.ps-active-layer', h('h4', t('layers.active')), activeName, legendHost), listHost);
  const buttons = [], boxes = [];

  if (typeof globe.setOverlay === 'function' && typeof globe.getOverlays === 'function') {
    for (const id of Object.keys(globe.getOverlays())) {
      const box = h('input', { type: 'checkbox', onchange: () => { globe.setOverlay(id, box.checked); syncOverlays(); } });
      boxes.push({ id, box });
      overlayHost.append(h('label.check', box, tx(`layers.ov.${id}`, humanize(id))));
    }
    const auto = h('button.btn.btn--sm', { type: 'button', onclick: () => { for (const id of ['plates', 'volcanoes', 'airports', 'ports', 'powerPlants', 'wind']) globe.setOverlay(id, null); syncOverlays(); } }, t('layers.auto'));
    root.append(section(t('layers.overlays'), overlayHost, h('p.faint', t('layers.autoHint')), h('div', auto)));
  }

  function build() {
    clear(listHost);
    buttons.length = 0;
    const defs = globeLayers(ctx);
    if (!defs.length) listHost.append(h('div.empty', layerDefs ? t('layers.noneListed') : t('layers.loading')));
    const groups = new Map();
    for (const d of defs) {
      const k = d.group ? L(d.group) : t('layers.base');
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(d);
    }
    for (const [name, list] of groups) {
      listHost.append(section(name, h('div.ps-tiles', list.map((d) => {
        const el = h('button.ps-tile', { type: 'button', onclick: () => { game.setLayer(d.id); if (game.view === 'local') game.setView('globe'); } }, h('span', { html: iconSvg(d.icon || 'layers', { size: 17 }) }), h('span', L(d.label)));
        buttons.push({ id: d.id, el });
        return el;
      }))));
    }
    sync();
  }
  function sync() {
    const act = activeLayer(ctx);
    for (const b of buttons) { const on = !!act && b.id === act.id; b.el.classList.toggle('is-active', on); b.el.setAttribute('aria-pressed', String(on)); }
    setText(activeName, act ? (act.group ? `${L(act.group)} – ${L(act.label)}` : L(act.label)) : '');
    let lg = null;
    try { lg = globe.getLegend ? globe.getLegend() : null; } catch (err) { console.warn('[layers] legend', err); }
    clear(legendHost).append(legendNode(lg));
    syncOverlays();
  }
  function syncOverlays() { if (boxes.length) { const now = globe.getOverlays(); for (const o of boxes) o.box.checked = !!now[o.id]; } }
  build();
  if (!layerDefs) layerWaiters.add(build);
  // the globe handles the same event; read its legend afterwards
  const off = game.on('layer', () => setTimeout(sync, 0));
  return { dispose() { layerWaiters.delete(build); off(); } };
}

export function register(shell) {
  shell.registerPanel({ id: 'layers', icon: 'layers', title: { hu: 'Térképrétegek', en: 'Map layers' }, slot: 'left', group: 2, order: 20, mount: mountLayers });
}
