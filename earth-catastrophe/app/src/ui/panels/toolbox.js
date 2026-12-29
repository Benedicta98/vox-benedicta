// Disaster toolbox (sandbox): every spawnable type of the event catalogue, a form generated
// from its parameters, and three ways to say where: tapping the globe, searching for a
// place / using the selection, or typing coordinates.

import { h, clear, setText } from '../dom.js';
import { iconSvg } from '../icons.js';
import { registerStrings, fmtNum } from '../../i18n.js';
import { t, L, CATEGORIES, EVENT_TYPES, placeText, placeName, eventTypeLabel, tryQuery, fmtPct } from './common.js';
import { sandboxParams } from '../../../../sim/core/event-types.js';
import { foldName } from '../../../../sim/world/world.js';
import { add, section, paramControl, paramText, placeSearch, keyedList, commandTracker, commandHistory, isNarrow, setChip, goEvent, optionLabel, gate } from './layers.js';

registerStrings('toolbox', {
  hu: {
    title: 'Katasztrófaeszköztár', search: 'Esemény keresése…', all: 'Mind', back: 'Vissza a listához', noHits: 'Nincs a keresésnek megfelelő esemény.',
    missing: 'Ez az eseménytípus most nem indítható: a hozzá tartozó szimulációs modul nincs betöltve.',
    where: 'Hol történjen?', onGlobe: 'Kijelölés a földgömbön', repeat: 'Több helyszín egymás után', lat: 'Szélesség', lon: 'Hosszúság',
    useSel: 'Kijelölt hely: {name}', here: 'Indítás ezen a helyen', global: 'Ez az esemény az egész Földet érinti, nincs helyszíne.', start: 'Indítás',
    needPlace: 'Adj meg egy helyet: jelöld ki a földgömbön, keresd meg név szerint, vagy írd be a koordinátákat.',
    placing: 'Koppints a földgömbre: {name}', cancel: 'Mégse', noGlobe: 'A földgömb most nem érhető el; add meg a helyet név vagy koordináta szerint.',
    params: 'Jellemzők', reset: 'Alapértékek', recent: 'Legutóbb indított események', recentEmpty: 'Még nem indítottál eseményt ebben a játékban.',
    queued: '{name}: rögzítve, az idő indításakor következik be.', done: '{name} elindult – {place}.', refused: '{name}: ezen a helyen nem jöhet létre. Próbálj más helyet vagy más értékeket.',
    waiting: 'Indulásra vár', started: 'Elindult', rejected: 'Nem jött létre', again: 'Megismétlés',
    pathogen: 'Kórokozóprofil', randomPathogen: 'Véletlenszerű profil', fictional: 'Minden kórokozó kitalált, csak játékmechanikai jellemzőkkel.',
    r0: 'Terjedés (R₀)', incubation: 'Lappangás', hosp: 'Kórházi ellátást igényel', ifr: 'Halálozási arány', days: '{n} nap', resistant: 'kezelésnek ellenálló',
    volcano: 'Vulkán', nearestVolcano: 'A kijelölt helyhez legközelebbi vulkán', seaHint: '', count: '{n} eseménytípus',
  },
  en: {
    title: 'Disaster toolbox', search: 'Find an event…', all: 'All', back: 'Back to the list', noHits: 'No event matches the search.',
    missing: 'This event type cannot be started now: its simulation module is not loaded.',
    where: 'Where should it happen?', onGlobe: 'Place on the globe', repeat: 'Several places in a row', lat: 'Latitude', lon: 'Longitude',
    useSel: 'Selected place: {name}', here: 'Start at this place', global: 'This event affects the whole Earth and has no location.', start: 'Start',
    needPlace: 'Give a place: tap the globe, search by name, or type coordinates.',
    placing: 'Tap the globe: {name}', cancel: 'Cancel', noGlobe: 'The globe is not available; give the place by name or coordinates.',
    params: 'Properties', reset: 'Defaults', recent: 'Recently started events', recentEmpty: 'You have not started any event in this game yet.',
    queued: '{name}: recorded, it happens when time starts running.', done: '{name} started – {place}.', refused: '{name} cannot occur here. Try another place or other values.',
    waiting: 'Waiting to start', started: 'Started', rejected: 'Did not occur', again: 'Repeat',
    pathogen: 'Pathogen profile', randomPathogen: 'Random profile', fictional: 'Every pathogen is invented and has gameplay traits only.',
    r0: 'Spread (R₀)', incubation: 'Incubation', hosp: 'Need hospital care', ifr: 'Fatality ratio', days: '{n} days', resistant: 'treatment-resistant',
    volcano: 'Volcano', nearestVolcano: 'The volcano nearest to the chosen place', seaHint: '', count: '{n} event types',
  },
});

// What the player was doing survives closing the sheet (on a phone it closes for every placement).
const ui = { category: 'all', query: '', type: null, values: {}, lat: null, lon: null, repeat: false };

const spawnable = () => Object.keys(EVENT_TYPES).filter((k) => EVENT_TYPES[k].sandbox);
const available = (sim, type) => (sim.modules || []).some((m) => m.eventTypes && m.eventTypes.includes(type) && m.spawn);
const validLat = (v) => Number.isFinite(v) && v >= -90 && v <= 90;
const validLon = (v) => Number.isFinite(v) && v >= -180 && v <= 180;

let placement = null; // { cancel }

/** Opens the toolbox on a given type and / or place (used by the inspector). */
export function openToolbox(ctx, { type = null, lat = null, lon = null, params } = {}) {
  ui.type = type;
  if (type && params) ui.values[type] = { ...(ui.values[type] || {}), ...params };
  if (lat != null) { ui.lat = +lat.toFixed(3); ui.lon = +lon.toFixed(3); }
  ctx.shell.close();
  ctx.shell.open('toolbox');
}

function collectParams(type) {
  const out = {};
  const spec = sandboxParams(type), vals = ui.values[type] || {};
  for (const k of Object.keys(spec)) {
    const v = vals[k] !== undefined ? vals[k] : spec[k].default;
    if (v === undefined || v === null || v === '') continue;
    out[k] = v;
  }
  return out;
}

function spawn(ctx, type, lat, lon, params) {
  const { game } = ctx;
  game.spawn(type, lat, lon, params);
  if (game.paused) game.toast(t('toolbox.queued', { name: eventTypeLabel(type) }), 'info');
}

/** Puts the globe into placement mode with a banner; resolves by tapping or cancelling. */
function startPlacement(ctx, type) {
  if (placement) placement.cancel();
  const { game, globe, shell } = ctx;
  if (!globe) return;
  const reopen = shell.isOpen('toolbox') && isNarrow();
  if (reopen) shell.close();
  if (game.view === 'local') game.setView('globe');
  const params = collectParams(type);
  const banner = h('div.ps-placing', { role: 'status' },
    h('span', { html: iconSvg('crosshair', { size: 18 }) }), h('span', t('toolbox.placing', { name: eventTypeLabel(type) })),
    h('button.btn.btn--sm', { type: 'button', onclick: () => finish() }, t('toolbox.cancel')));
  shell.root.appendChild(banner);
  const prevPick = globe.onPick;
  const mode = (on) => { try { if (globe.setPlacementMode) globe.setPlacementMode(on ? { type, radiusKm: params.radiusKm || 0 } : null); } catch (err) { console.warn('[toolbox] placement mode', err); } };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); finish(); } };
  const hook = (pick) => {
    if (!pick || !validLat(pick.lat) || !Number.isFinite(pick.lon)) return;
    ui.lat = +pick.lat.toFixed(3); ui.lon = +pick.lon.toFixed(3);
    spawn(ctx, type, pick.lat, pick.lon, params);
    if (!ui.repeat) finish();
  };
  function finish() {
    if (!placement) return;
    placement = null;
    mode(false);
    if (globe.onPick === hook) globe.onPick = prevPick;
    document.removeEventListener('keydown', onKey, true);
    offLang();
    banner.remove();
  }
  const offLang = game.on('lang', finish);
  document.addEventListener('keydown', onKey, true);
  globe.onPick = hook;
  mode(true);
  placement = { cancel: finish };
}

function mount(root, ctx) {
  const { game } = ctx;
  const world = game.world;
  const tracker = commandTracker(game);
  const body = h('div.stack.ps-tool');
  const recentHost = h('div.list');
  root.append(body, section(t('toolbox.recent'), recentHost));
  let form = null;

  // ---- catalogue ----
  function renderCatalogue() {
    form = null;
    clear(body);
    const list = h('div.stack');
    const search = h('input.input', { type: 'search', value: ui.query, placeholder: t('toolbox.search'), 'aria-label': t('toolbox.search'), oninput: () => { ui.query = search.value; fill(); } });
    const types = spawnable();
    const cats = Object.keys(CATEGORIES).filter((c) => types.some((k) => EVENT_TYPES[k].category === c));
    const chips = h('div.ps-chips', { role: 'group' }, ['all', ...cats].map((c) => h('button.ps-chip', {
      type: 'button', dataset: { c }, style: c === 'all' ? null : { '--sev-color': CATEGORIES[c].color }, onclick: () => { ui.category = c; fill(); },
    }, c === 'all' ? t('toolbox.all') : [h('i.cat-dot', { style: { background: CATEGORIES[c].color } }), L(CATEGORIES[c].label)])));
    function fill() {
      clear(list);
      for (const b of chips.children) { const on = b.dataset.c === ui.category; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', String(on)); }
      const q = foldName(ui.query);
      let n = 0;
      for (const c of cats) {
        if (ui.category !== 'all' && ui.category !== c && !q) continue;
        const hits = types.filter((k) => EVENT_TYPES[k].category === c && (!q || foldName(`${EVENT_TYPES[k].label.hu} ${EVENT_TYPES[k].label.en}`).includes(q)));
        if (!hits.length) continue;
        n += hits.length;
        list.append(section(L(CATEGORIES[c].label), h('div.ps-tiles', hits.map((k) => {
          const ok = available(game.sim, k);
          return h(`button.ps-tile${ok ? '' : '.is-off'}`, { type: 'button', title: ok ? '' : t('toolbox.missing'), onclick: () => { ui.type = k; renderForm(); } },
            h('span', { html: iconSvg(EVENT_TYPES[k].icon, { size: 19 }), style: { color: CATEGORIES[c].color } }), h('span', eventTypeLabel(k)));
        }))));
      }
      if (!n) list.append(h('div.empty', t('toolbox.noHits')));
    }
    body.append(search, chips, list);
    fill();
  }

  // ---- form ----
  function renderForm() {
    clear(body);
    root.scrollTop = 0;
    const type = ui.type, info = EVENT_TYPES[type];
    const spec = sandboxParams(type);
    const vals = ui.values[type] || (ui.values[type] = {});
    const ok = available(game.sim, type);

    const params = h('div.stack');
    function fillParams() {
      clear(params);
      for (const k of Object.keys(spec)) {
        const s = spec[k];
        if (s.kind === 'volcanoId') { params.append(volcanoField(vals, k)); continue; }
        if (s.kind === 'pathogenId') { params.append(pathogenField(vals, k)); continue; }
        if (s.kind === 'eventId') continue;
        params.append(paramControl(s, { value: vals[k], onchange: (v) => { vals[k] = v; } }).el);
      }
    }
    fillParams();

    add(body,
      h('div.ps-form-head',
        h('button.icon-btn', { type: 'button', title: t('toolbox.back'), 'aria-label': t('toolbox.back'), html: iconSvg('arrow-left'), onclick: () => { ui.type = null; renderCatalogue(); } }),
        h('span', { html: iconSvg(info.icon, { size: 22 }), style: { color: CATEGORIES[info.category].color, display: 'inline-flex' } }),
        h('h3', eventTypeLabel(type))),
      ok ? null : h('div.note.is-warn', t('toolbox.missing')),
      h('section.section', h('div.section-title', h('h4', t('toolbox.params')), h('button.btn.btn--ghost.btn--sm', { type: 'button', onclick: () => { for (const k of Object.keys(vals)) delete vals[k]; fillParams(); } }, t('toolbox.reset'))), params),
    );

    if (info.global) {
      body.append(section(null, h('p.dim', t('toolbox.global')), h('button.btn.btn--primary.btn--block', { type: 'button', disabled: !ok, html: iconSvg('zap', { size: 16 }), onclick: () => spawn(ctx, type, 0, 0, collectParams(type)) }, t('toolbox.start'))));
      form = {};
      return;
    }

    // place
    const lat = h('input.input', { type: 'number', step: 'any', min: -90, max: 90, inputMode: 'text', 'aria-label': t('toolbox.lat'), placeholder: t('toolbox.lat'), oninput: () => { ui.lat = lat.value === '' ? null : +lat.value; sync(); } });
    const lon = h('input.input', { type: 'number', step: 'any', min: -180, max: 180, inputMode: 'text', 'aria-label': t('toolbox.lon'), placeholder: t('toolbox.lon'), oninput: () => { ui.lon = lon.value === '' ? null : +lon.value; sync(); } });
    const where = h('div.ps-where');
    const startBtn = h('button.btn.btn--block', { type: 'button', html: iconSvg('zap', { size: 16 }), onclick: () => spawn(ctx, type, ui.lat, ui.lon, collectParams(type)) }, h('span', t('toolbox.here')));
    const selBtn = h('button.btn.btn--sm', { type: 'button', hidden: true, onclick: () => { const s = game.selection; if (s) setPlace(s.lat, s.lon); } });
    const setPlace = (a, b) => { ui.lat = +(+a).toFixed(3); ui.lon = +(+b).toFixed(3); lat.value = String(ui.lat); lon.value = String(ui.lon); sync(); };
    function sync() {
      const good = validLat(ui.lat) && validLon(ui.lon) && ui.lat !== null && ui.lon !== null;
      setText(where, good ? placeText(world, ui.lat, ui.lon) : t('toolbox.needPlace'));
      where.classList.toggle('is-set', good);
      startBtn.disabled = !good || !ok;
    }
    function syncSel() {
      const s = game.selection;
      const usable = !!(s && Number.isFinite(s.lat) && Number.isFinite(s.lon));
      selBtn.hidden = !usable;
      if (usable) setText(selBtn, t('toolbox.useSel', { name: s.kind === 'city' ? placeName(world.cities[s.id]) : s.kind === 'country' ? placeName(world.countries[s.id]) : s.kind === 'volcano' ? placeName(world.volcanoes[s.id]) : placeText(world, s.lat, s.lon) }));
      const key = usable ? `${s.kind}${s.id}${s.lat}` : '';
      return key;
    }
    if (ui.lat != null && ui.lon != null) { lat.value = String(ui.lat); lon.value = String(ui.lon); }
    const repeat = h('input', { type: 'checkbox', checked: ui.repeat, onchange: () => { ui.repeat = repeat.checked; } });
    body.append(section(t('toolbox.where'),
      ctx.globe
        ? h('div.stack', h('button.btn.btn--primary.btn--block', { type: 'button', disabled: !ok, html: iconSvg('crosshair', { size: 16 }), onclick: () => startPlacement(ctx, type) }, t('toolbox.onGlobe')), h('label.check', repeat, t('toolbox.repeat')))
        : h('p.dim', t('toolbox.noGlobe')),
      placeSearch(ctx, { kinds: ['city', 'country', 'volcano'], onpick: (p) => setPlace(p.lat, p.lon) }).el,
      selBtn,
      h('div.ps-two', h('label.field', h('span.field-label', t('toolbox.lat')), lat), h('label.field', h('span.field-label', t('toolbox.lon')), lon)),
      where, startBtn));
    if (!ctx.globe) startBtn.classList.add('btn--primary');
    sync(); syncSel();
    form = { syncSel };

    function volcanoField(v, key) {
      const chosen = h('div.ps-where');
      const show = () => { const rec = v[key] != null ? world.volcanoes[v[key]] : null; setText(chosen, rec ? placeName(rec) : t('toolbox.nearestVolcano')); chosen.classList.toggle('is-set', !!rec); clearBtn.hidden = !rec; };
      const clearBtn = h('button.btn.btn--ghost.btn--sm', { type: 'button', onclick: () => { delete v[key]; s.input.value = ''; show(); } }, t('toolbox.reset'));
      const s = placeSearch(ctx, { kinds: ['volcano'], placeholder: t('kit.findVolcano'), onpick: (p) => { v[key] = p.id; setPlace(p.lat, p.lon); show(); } });
      show();
      return h('div.field', h('span.field-label', t('toolbox.volcano')), s.el, h('div.spread', chosen, clearBtn));
    }
  }

  function pathogenField(v, key) {
    const list = tryQuery(game.sim, 'epidemic.core', 'pathogens', undefined, null);
    const arr = Array.isArray(list) ? list : [];
    const info = h('div.ps-pathogen');
    const sel = h('select.select', { 'aria-label': t('toolbox.pathogen'), onchange: () => { if (sel.value) v[key] = sel.value; else delete v[key]; show(); } },
      h('option', { value: '' }, t('toolbox.randomPathogen')), arr.map((p) => h('option', { value: p.id }, `${L(p.name)}${p.agent ? ` (${L(p.agentLabel) || optionLabel(null, p.agent)})` : ''}`)));
    sel.value = v[key] || '';
    function show() {
      clear(info);
      const p = arr.find((x) => x.id === v[key]);
      if (p) {
        const facts = [];
        if (p.r0) facts.push([t('toolbox.r0'), fmtNum(p.r0, 1)]);
        if (p.incubationDays) facts.push([t('toolbox.incubation'), t('toolbox.days', { n: fmtNum(p.incubationDays, p.incubationDays % 1 ? 1 : 0) })]);
        if (p.hospRate != null) facts.push([t('toolbox.hosp'), fmtPct(p.hospRate, 1)]);
        if (p.ifr != null) facts.push([t('toolbox.ifr'), fmtPct(p.ifr, 2)]);
        info.append(h('p', L(p.describe)), h('dl.kv', facts.flatMap(([k, x]) => [h('dt', k), h('dd.num', x)])),
          h('div.cluster', p.routeLabel ? h('span.chip', L(p.routeLabel)) : null, p.vaccine && p.vaccine.label ? h('span.chip', L(p.vaccine.label)) : null, p.treatmentResistant ? h('span.chip.chip--bad', t('toolbox.resistant')) : null));
      }
      info.append(h('p.faint', t('toolbox.fictional')));
    }
    show();
    return h('div.field', h('span.field-label', t('toolbox.pathogen')), sel, info);
  }

  // ---- recent spawns ----
  const recent = keyedList(recentHost, {
    key: (r) => `${r.cmd.seq}:${r.cmd.tick}`,
    empty: t('toolbox.recentEmpty'),
    create(item) {
      const p = item.cmd.payload, info = EVENT_TYPES[p.eventType] || { category: '', params: {} };
      const chip = h('span.chip');
      let ev = null;
      const first = Object.keys(p.params || {}).find((k) => info.params[k] && info.params[k].kind === 'number');
      const detail = first ? `${L(info.params[first].label)}: ${paramText(info.params[first], p.params[first], world)}` : '';
      const main = h('button.ps-recent-main', { type: 'button', onclick: () => { if (ev) goEvent(ctx, ev); else game.focus(p.lat, p.lon, 2500); } },
        h('span.row-title', `${eventTypeLabel(p.eventType)}${info.global ? '' : ` – ${placeText(world, p.lat, p.lon)}`}`), h('span.row-sub', detail));
      const el = h('div.row.has-sev', main, chip,
        h('button.icon-btn', { type: 'button', title: t('toolbox.again'), 'aria-label': t('toolbox.again'), html: iconSvg('rotate-ccw', { size: 16 }), onclick: () => spawn(ctx, p.eventType, p.lat, p.lon, p.params) }));
      el.style.setProperty('--sev-color', info.category ? CATEGORIES[info.category].color : '');
      return {
        el,
        update(r) {
          const res = tracker.result(r.cmd);
          ev = res && res.eventId ? game.sim.events.get(res.eventId) : null;
          if (r.pending) setChip(chip, t('toolbox.waiting'), 'chip--accent');
          else if (res && res.ok === false) setChip(chip, t('toolbox.rejected'), 'chip--bad');
          else setChip(chip, t('toolbox.started'), 'chip--good');
        },
      };
    },
  });
  const drawRecent = (force) => recent.update(commandHistory(game.sim, (c) => c.type === 'spawn' && c.by === 'player', 6), force);

  if (ui.type && EVENT_TYPES[ui.type]) renderForm(); else renderCatalogue();
  drawRecent(true);
  const pass = gate(500);
  let seq = -1;
  const poll = setInterval(() => { const s = game.sim.state.commands; if (s.seq !== seq) { seq = s.seq; drawRecent(true); } }, 300); // while paused no tick arrives
  return {
    update() { if (form && form.syncSel) form.syncSel(); if (pass()) drawRecent(); },
    dispose() { clearInterval(poll); },
  };
}

export function register(shell, ctx) {
  shell.registerPanel({ id: 'toolbox', icon: 'zap', title: { hu: 'Katasztrófaeszköztár', en: 'Disaster toolbox' }, slot: 'left', group: 1, order: 10, mount });
  // Tell the player what became of a spawn, also when the sheet is closed.
  commandTracker(ctx.game).on((cmd, res) => {
    if (cmd.type !== 'spawn' || cmd.by !== 'player' || ctx.game.lagging === undefined) return;
    const p = cmd.payload, name = eventTypeLabel(p.eventType), info = EVENT_TYPES[p.eventType] || {};
    if (res.ok === false) ctx.game.toast(t('toolbox.refused', { name }), 'bad');
    else ctx.game.toast(t('toolbox.done', { name, place: info.global ? t('common.global') : placeText(ctx.game.world, p.lat, p.lon) }), 'good');
  });
}
