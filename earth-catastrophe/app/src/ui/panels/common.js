// Helpers shared by all panels: naming of events and places, severity and phase
// presentation, parameter formatting, small composite widgets and command dispatch.
// Everything here reads the simulation; nothing writes to it except runCommand().

import { h, setText } from '../dom.js';
import { iconSvg } from '../icons.js';
import { t, L, registerStrings, placeName, getLang, fmtInt, fmtNum, fmtCompact, fmtPct, fmtUsd, fmtDate, fmtDuration } from '../../i18n.js';
import { CATEGORIES, EVENT_TYPES, PHASES, eventTypeInfo } from '../../../../sim/core/event-types.js';

registerStrings('common', {
  hu: {
    phase: { forecast: 'Előrejelzés', onset: 'Kialakulás', peak: 'Tetőzés', decay: 'Gyengülés', recovery: 'Helyreállítás', ended: 'Lezárult' },
    severity: { minor: 'Kisebb', serious: 'Súlyos', major: 'Nagyon súlyos', historic: 'Történelmi léptékű', extreme: 'Civilizációs léptékű' },
    near: '{city} térségében', inCountry: '{country} területén', offshore: '{ocean} – {country} partjainál', openSea: '{ocean}',
    global: 'Globális', unknownPlace: 'Ismeretlen hely',
    deaths: 'Halálos áldozat', injured: 'Sérült', displaced: 'Otthonát elhagyta', loss: 'Anyagi kár', affected: 'Érintett lakos',
    started: 'Kezdete', duration: 'Időtartam', cause: 'Kiváltó esemény', consequences: 'Következmények',
    allCountries: 'Minden ország', world: 'Világ', search: 'Keresés…',
    yes: 'igen', no: 'nem', none: '–',
    cmdOk: 'Az intézkedés elindult.', cmdQueued: 'Az utasítás rögzítve.', cmdFailed: 'Az intézkedés nem hajtható végre: {error}',
    sea: 'nyílt tenger',
  },
  en: {
    phase: { forecast: 'Forecast', onset: 'Onset', peak: 'Peak', decay: 'Weakening', recovery: 'Recovery', ended: 'Ended' },
    severity: { minor: 'Minor', serious: 'Serious', major: 'Major', historic: 'Historic', extreme: 'Civilisation-scale' },
    near: 'near {city}', inCountry: 'in {country}', offshore: '{ocean}, off {country}', openSea: '{ocean}',
    global: 'Global', unknownPlace: 'Unknown location',
    deaths: 'Deaths', injured: 'Injured', displaced: 'Displaced', loss: 'Damage', affected: 'People affected',
    started: 'Started', duration: 'Duration', cause: 'Caused by', consequences: 'Consequences',
    allCountries: 'All countries', world: 'World', search: 'Search…',
    yes: 'yes', no: 'no', none: '–',
    cmdOk: 'The measure is under way.', cmdQueued: 'Order recorded.', cmdFailed: 'The measure cannot be carried out: {error}',
    sea: 'open sea',
  },
});

export { CATEGORIES, EVENT_TYPES, PHASES, eventTypeInfo };

// ---- names ---------------------------------------------------------------------------------

export function countryName(world, id) {
  const c = id >= 0 ? world.countries[id] : null;
  return c ? placeName(c) : '';
}

export function cityName(world, id) {
  const c = id >= 0 ? world.cities[id] : null;
  return c ? placeName(c) : '';
}

/** Name of an ocean record as returned by world.oceanAt() ({ hu, en }). */
export function oceanName(ocean) {
  return (ocean && L(ocean)) || t('common.sea');
}

/**
 * Human description of a point: "Jakarta térségében", "Chile területén",
 * "Csendes-óceán – Japán partjainál". Proper names are never inflected.
 */
export function placeText(world, lat, lon) {
  const d = world.describePlace(lat, lon);
  const country = countryName(world, d.country);
  if (d.offshore) {
    if (country) return t('common.offshore', { ocean: oceanName(d.ocean), country });
    return t('common.openSea', { ocean: oceanName(d.ocean) });
  }
  if (d.city >= 0 && d.cityDistKm <= 150) return t('common.near', { city: cityName(world, d.city) });
  if (country) return t('common.inCountry', { country });
  return t('common.unknownPlace');
}

export function eventTypeLabel(type) {
  const info = EVENT_TYPES[type];
  return info ? L(info.label) : type;
}

export function eventPlace(sim, ev) {
  const info = EVENT_TYPES[ev.type];
  if (info && info.global) return t('common.global');
  return placeText(sim.world, ev.lat, ev.lon);
}

/** Display title of an event: its own name, or "<type> – <place>". */
export function eventTitle(sim, ev) {
  if (ev.name) return typeof ev.name === 'object' ? L(ev.name) : ev.name;
  return `${eventTypeLabel(ev.type)} – ${eventPlace(sim, ev)}`;
}

export function categoryColor(category) {
  return (CATEGORIES[category] && CATEGORIES[category].color) || '#8aa0b8';
}

export function eventIcon(ev, size = 18) {
  const info = EVENT_TYPES[ev.type] || {};
  return iconSvg(info.icon || 'alert-triangle', { size });
}

// ---- severity & phase ----------------------------------------------------------------------

/** Maps severity 0..1 to a level key and chip class. */
export function severityInfo(sev) {
  const s = sev || 0;
  if (s >= 0.85) return { key: 'extreme', chip: 'chip--critical', rank: 4 };
  if (s >= 0.6) return { key: 'historic', chip: 'chip--critical', rank: 3 };
  if (s >= 0.4) return { key: 'major', chip: 'chip--bad', rank: 2 };
  if (s >= 0.2) return { key: 'serious', chip: 'chip--warn', rank: 1 };
  return { key: 'minor', chip: '', rank: 0 };
}

export function severityLabel(sev) {
  return t(`common.severity.${severityInfo(sev).key}`);
}

export function severityChip(sev) {
  const info = severityInfo(sev);
  return h(`span.chip${info.chip ? `.${info.chip}` : ''}`, t(`common.severity.${info.key}`));
}

export function phaseLabel(phase) {
  return t(`common.phase.${phase}`);
}

export function phaseChip(phase) {
  const cls = phase === 'peak' ? '.chip--bad' : phase === 'onset' ? '.chip--warn' : phase === 'forecast' ? '.chip--accent' : phase === 'recovery' ? '.chip--good' : '';
  return h(`span.chip${cls}`, phaseLabel(phase));
}

// ---- parameters ----------------------------------------------------------------------------

/** Formats one catalogue parameter value with its unit ("7,8 Mw", "igen", "thrust"). */
export function paramValueText(spec, value, world) {
  if (value == null || value === '') return t('common.none');
  if (!spec) return typeof value === 'number' ? fmtNum(value, Math.abs(value) < 10 && value % 1 ? 1 : 0) : String(value);
  if (spec.kind === 'bool') return value ? t('common.yes') : t('common.no');
  if (spec.kind === 'number') {
    const a = Math.abs(value);
    const txt = a >= 1e5 ? fmtCompact(value) : fmtNum(value, a < 10 && value % 1 ? 1 : a < 100 && value % 1 ? 1 : 0);
    return spec.unit ? `${txt} ${spec.unit}` : txt;
  }
  if (spec.kind === 'enum' && spec.optionLabels && spec.optionLabels[value]) return L(spec.optionLabels[value]);
  if (spec.kind === 'volcanoId' && world && world.volcanoes[value]) return placeName(world.volcanoes[value]);
  if (typeof value === 'object') return L(value);
  return String(value);
}

/** [label, text] rows of an event's catalogue parameters that carry a value. */
export function eventParamRows(sim, ev, { derivedOnly = false } = {}) {
  const info = EVENT_TYPES[ev.type];
  if (!info) return [];
  const rows = [];
  for (const key of Object.keys(info.params || {})) {
    const spec = info.params[key];
    const v = ev.params[key];
    if (v == null || v === '') continue;
    if (spec.kind === 'eventId' || spec.kind === 'pathogenId') continue;
    if (derivedOnly && !spec.derived) continue;
    rows.push([L(spec.label), paramValueText(spec, v, sim.world)]);
  }
  return rows;
}

// ---- widgets -------------------------------------------------------------------------------

/** Key–value list (.kv): rows = [[label, value], …]; value may be a node. */
export function kv(rows) {
  const el = h('dl.kv');
  for (const [k, v] of rows) {
    if (v == null || v === '') continue;
    el.append(h('dt', k), h('dd.num', v));
  }
  return el;
}

/** Stat tile (.stat): label above a large number, optional note below. */
export function stat(label, value, { note, tone } = {}) {
  const valueEl = h('div.stat-value.num', value);
  const subEl = h('div.stat-sub', note || '');
  const el = h(`div.stat${tone ? `.is-${tone}` : ''}`, h('div.stat-label', label), valueEl, subEl);
  subEl.hidden = !note;
  /** Updates the tile: set(value, { note, tone }). */
  el.set = (v, o = {}) => {
    setText(valueEl, v);
    if (o.note !== undefined) { setText(subEl, o.note || ''); subEl.hidden = !o.note; }
    if (o.tone !== undefined) el.className = `stat${o.tone ? ` is-${o.tone}` : ''}`;
  };
  return el;
}

/** Horizontal meter 0..1 (.meter) with a tone that follows the value. */
export function meter(fraction, { invert = false } = {}) {
  const f = Math.max(0, Math.min(1, fraction || 0));
  const bad = invert ? f > 0.85 : f < 0.5;
  const warn = invert ? f > 0.6 : f < 0.8;
  const el = h(`div.meter${bad ? '.is-bad' : warn ? '.is-warn' : ''}`, h('i', { style: { width: `${Math.round(f * 100)}%` } }));
  el.set = (x) => {
    const g = Math.max(0, Math.min(1, x || 0));
    const b = invert ? g > 0.85 : g < 0.5, w = invert ? g > 0.6 : g < 0.8;
    el.className = `meter${b ? ' is-bad' : w ? ' is-warn' : ''}`;
    el.firstChild.style.width = `${Math.round(g * 100)}%`;
  };
  return el;
}

/**
 * List row for an event: category stripe, icon, title, phase and key figures. Clicking it
 * selects the event and flies to it.
 */
export function eventRow(ctx, ev, { compact = false, onclick } = {}) {
  const sim = ctx.game.sim;
  const sevInfo = severityInfo(ev.severity);
  const im = ev.impact || {};
  const meta = [];
  if (ev.phase && ev.phase !== 'ended') meta.push(phaseLabel(ev.phase));
  if (im.deaths >= 1) meta.push(`${fmtCompact(im.deaths)} ${t('common.deaths').toLowerCase()}`);
  else if (im.displaced >= 1) meta.push(`${fmtCompact(im.displaced)} ${t('common.displaced').toLowerCase()}`);
  if (!compact && im.lossUsd >= 1e6) meta.push(fmtUsd(im.lossUsd));
  const row = h('button.row.has-sev', {
    type: 'button', dataset: { event: String(ev.id), sev: String(sevInfo.rank) },
    onclick: () => (onclick ? onclick(ev) : ctx.game.focusEvent(ev)),
  },
  h('span.row-icon', { html: eventIcon(ev), style: { color: categoryColor(ev.category), display: 'inline-flex', flex: 'none' } }),
  h('span.row-main',
    h('span.row-title', { style: { display: 'block' } }, eventTitle(sim, ev)),
    h('span.row-sub', { style: { display: 'block' } }, meta.join(' · ') || fmtDate(tickDate(sim, ev.startTick), { short: true })),
  ),
  sevInfo.rank >= 1 ? severityChip(ev.severity) : null);
  row.style.setProperty('--sev-color', categoryColor(ev.category));
  return row;
}

/** Country <select>. onchange(countryId | -1). */
export function countrySelect(world, { value = -1, includeAll = true, allLabel, onchange, filter } = {}) {
  const sel = h('select.select');
  if (includeAll) sel.append(h('option', { value: '-1' }, allLabel || t('common.allCountries')));
  const list = world.countries.map((c, id) => ({ id, name: placeName(c), pop: c.pop })).filter((c) => (filter ? filter(c.id) : c.pop > 0));
  list.sort((a, b) => a.name.localeCompare(b.name, getLang()));
  for (const c of list) sel.append(h('option', { value: String(c.id) }, c.name));
  sel.value = String(value);
  sel.addEventListener('change', () => onchange && onchange(+sel.value));
  return sel;
}

// ---- time ----------------------------------------------------------------------------------

/** Date object of a simulation tick. */
export function tickDate(sim, tick) {
  return new Date(sim.epochMs - (sim.tick - tick) * 3600000);
}

export function tickDateText(sim, tick, opts = { short: true }) {
  return fmtDate(tickDate(sim, tick), opts);
}

// ---- commands ------------------------------------------------------------------------------

/**
 * Issues a player command and reports the outcome as a toast. Commands are applied at the
 * start of the next tick; when the game is paused the result is known only after stepping,
 * so the toast then says the order was recorded.
 */
export function runCommand(ctx, type, payload, { silent = false } = {}) {
  const game = ctx.game;
  const sim = game.sim;
  let result = null;
  const off = sim.on ? sim.on('command:applied', (p) => {
    const c = p && (p.command || p.cmd || p);
    if (c && c.type === type) result = p.result || (c.result ?? null);
  }) : null;
  const cmd = game.command(type, payload);
  if (typeof off === 'function') setTimeout(off, 4000);
  if (!silent) {
    setTimeout(() => {
      if (result && result.ok === false) game.toast(t('common.cmdFailed', { error: typeof result.error === 'object' ? L(result.error) : String(result.error || '') }), 'bad');
      else game.toast(result ? t('common.cmdOk') : t('common.cmdQueued'), result ? 'good' : 'info');
    }, game.paused ? 0 : 600);
  }
  return cmd;
}

/**
 * Collects the command catalogues of all modules (`queries.commands`, ARCHITECTURE §9):
 * [{ type, label, describe, target, params, costUsd, moduleId }].
 */
export function commandCatalogue(sim) {
  const out = [];
  for (const m of sim.modules || []) {
    if (!m.queries || !m.queries.commands) continue;
    let list = null;
    try { list = sim.query(m.id, 'commands'); } catch { list = null; }
    if (Array.isArray(list)) for (const c of list) out.push({ ...c, moduleId: m.id });
  }
  return out;
}

/** Safe module query: returns `fallback` when the module or the query is absent or throws. */
export function tryQuery(sim, moduleId, name, args, fallback = null) {
  try {
    if (!sim.has(moduleId)) return fallback;
    const v = sim.query(moduleId, name, args);
    return v === undefined ? fallback : v;
  } catch {
    return fallback;
  }
}

export { fmtInt, fmtNum, fmtCompact, fmtPct, fmtUsd, fmtDate, fmtDuration, t, L, placeName };
