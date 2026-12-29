// Active events: sortable, filterable live list; causal chains; full detail of one event.
// eventDetail() is also the body of the inspector when an event is selected.

import { h, clear, setText } from '../dom.js';
import { iconSvg } from '../icons.js';
import { registerStrings } from '../../i18n.js';
import {
  t, L, CATEGORIES, fmtInt, fmtCompact, fmtUsd, fmtDuration, cityName, countryName, tickDate, fmtDate,
  eventTitle, severityInfo, phaseLabel, categoryColor, eventIcon,
} from './common.js';
import { add, section, statGrid, liveKv, paramRows, keyedList, liveEventRow, setChip, gate, goCity, goCountry, goEvent, tx, hazardLabel, etaText, fmtAuto } from './layers.js';

registerStrings('events', {
  hu: {
    title: 'Aktív események', tabs: { list: 'Lista', chains: 'Láncolatok', detail: 'Részletek' }, all: 'Mind',
    sort: 'Rendezés', by: { severity: 'súlyosság', time: 'legújabb elöl', deaths: 'áldozatok', loss: 'anyagi kár' },
    none: 'Jelenleg nincs aktív esemény. Indíts egyet a katasztrófaeszköztárból, vagy indítsd el az időt.', noneCat: 'Ebben a kategóriában most nincs aktív esemény.',
    more: 'További {n} esemény megjelenítése', noChain: 'Még egyetlen esemény sem váltott ki másikat.', chainOf: '{n} esemény a láncban', chainHint: 'Mi miből következett: a kiváltó esemény alatt a következményei.',
    pick: 'Válassz eseményt a listából vagy a földgömbről.', phase: 'Életciklus', params: 'Jellemzők', impact: 'Következmények',
    threats: 'Várhatóan elért helyek', worst: 'Leginkább sújtott városok', countries: 'Áldozatok országonként', log: 'Eseménynapló', chain: 'Ok-okozati lánc',
    started: 'Kezdete', duration: 'Időtartam', ended: 'Vége', area: 'Hatósugár', cities: '{n} város érintett', active: 'folyamatban',
    k: { unrest: 'nyugtalanság a vulkánnál', outage: 'áramkimaradás',
      cascade: 'Láncreakció a hálózatban', restoring: 'Megindult a helyreállítás', immunity_drift: 'Gyengült a védettség', seeded: 'Megjelent egy új országban', scope: 'Változott a kiterjedése', peak: 'Tetőzés', wave: 'Új hullám',
      contained: 'Megfékezve', endemic: 'Állandósult', vaccine_ready: 'Elkészült az oltóanyag', progress: 'Előrehaladás', climax: 'A kitörés csúcspontja', eruption_start: 'Megkezdődött a kitörés', crest: 'Tetőzött az ár',
      arrival: 'Elérte a várost', generated: 'Kialakult a hullám', rupture: 'Törés a vetőn', aftershock: 'Utórengés', landfall: 'Partot ért', category: 'Változott a kategóriája', impact: 'Becsapódás', airburst: 'Légköri robbanás',
      forecast: 'Előrejelzés', formed: 'Kialakult', dissipated: 'Feloszlott', extinguished: 'Eloltva', spread: 'Továbbterjedt', detected: 'Észlelve', arrived: 'Megérkezett', cme_arrival: 'Elérte a Földet', release: 'Szennyező anyag jutott ki', shutdown: 'Leállás', reopened: 'Újranyitás', closed: 'Lezárás',
    },
    x: { runupM: '{v} m hullám', depthM: '{v} m vízmélység', areaKm2: '{v} km²', vei: 'VEI {v}', plumeKm: '{v} km magas felhő', magnitude: 'M{v}', lengthKm: '{v} km hosszan', cases: '{v} eset', people: '{v} ember', wave: '{v}. hullám', dailyCases: 'napi {v} eset', countries: '{v} ország', amplitudeM: '{v} m', windMs: '{v} m/s', category: '{v}. kategória', tempAnomC: '{v} °C', deaths: '{v} halott', energyMt: '{v} Mt' },
  },
  en: {
    title: 'Active events', tabs: { list: 'List', chains: 'Chains', detail: 'Details' }, all: 'All',
    sort: 'Sort by', by: { severity: 'severity', time: 'newest first', deaths: 'deaths', loss: 'damage' },
    none: 'There is no active event. Start one from the disaster toolbox, or let time run.', noneCat: 'No active event in this category at the moment.',
    more: 'Show {n} more events', noChain: 'No event has triggered another one yet.', chainOf: '{n} events in the chain', chainHint: 'What followed from what: consequences are listed under the event that caused them.',
    pick: 'Pick an event from the list or on the globe.', phase: 'Life cycle', params: 'Properties', impact: 'Consequences',
    threats: 'Places expected to be reached', worst: 'Worst-hit cities', countries: 'Deaths by country', log: 'Event log', chain: 'Causal chain',
    started: 'Started', duration: 'Duration', ended: 'Ended', area: 'Radius', cities: '{n} cities affected', active: 'ongoing',
    k: { unrest: 'volcanic unrest', outage: 'power failure',
      cascade: 'Cascading failure in the network', restoring: 'Restoration has begun', immunity_drift: 'Immunity weakened', seeded: 'Reached another country', scope: 'Changed in extent', peak: 'Peak', wave: 'New wave',
      contained: 'Contained', endemic: 'Became endemic', vaccine_ready: 'Vaccine ready', progress: 'Progress', climax: 'Climax of the eruption', eruption_start: 'Eruption began', crest: 'Flood crest',
      arrival: 'Reached the city', generated: 'Wave generated', rupture: 'Fault rupture', aftershock: 'Aftershock', landfall: 'Landfall', category: 'Category changed', impact: 'Impact', airburst: 'Airburst',
      forecast: 'Forecast', formed: 'Formed', dissipated: 'Dissipated', extinguished: 'Extinguished', spread: 'Spread further', detected: 'Detected', arrived: 'Arrived', cme_arrival: 'Reached the Earth', release: 'Release of contaminants', shutdown: 'Shutdown', reopened: 'Reopened', closed: 'Closed',
    },
    x: { runupM: '{v} m wave', depthM: '{v} m deep', areaKm2: '{v} km²', vei: 'VEI {v}', plumeKm: '{v} km plume', magnitude: 'M{v}', lengthKm: '{v} km long', cases: '{v} cases', people: '{v} people', wave: 'wave {v}', dailyCases: '{v} cases a day', countries: '{v} countries', amplitudeM: '{v} m', windMs: '{v} m/s', category: 'category {v}', tempAnomC: '{v} °C', deaths: '{v} deaths', energyMt: '{v} Mt' },
  },
});

const STEPS = ['forecast', 'onset', 'peak', 'decay', 'recovery', 'ended'];
const SORTS = {
  severity: (a, b) => b.severity - a.severity || b.id - a.id,
  time: (a, b) => b.startTick - a.startTick || b.id - a.id,
  deaths: (a, b) => b.impact.deaths - a.impact.deaths || b.severity - a.severity || b.id - a.id,
  loss: (a, b) => b.impact.lossUsd - a.impact.lossUsd || b.severity - a.severity || b.id - a.id,
};

const ui = { tab: 'list', category: 'all', sort: 'severity', limit: 30 };

/** Text of one event-log entry: [title, detail]. */
function logText(world, e) {
  const phase = STEPS.includes(e.k) && tx(`events.k.${e.k}`, '') === '' ? phaseLabel(e.k) : '';
  const parts = [];
  if (e.city >= 0) parts.push(cityName(world, e.city));
  if (e.country >= 0) parts.push(countryName(world, e.country));
  if (typeof e.scope === 'string') parts.push(tx(`kit.opt.${e.scope}`, e.scope));
  for (const k of Object.keys(e)) {
    if (typeof e[k] !== 'number' || k === 't') continue;
    const s = tx(`events.x.${k}`, null);
    if (s) parts.push(s.replace('{v}', fmtAuto(e[k])));
  }
  return [phase || tx(`events.k.${e.k}`, String(e.k).replace(/_/g, ' ')), parts.join(' · ')];
}

/** Causal tree of an event as nested rows. onclick(ev). */
function chainTree(ctx, onclick) {
  const host = h('div.ps-tree');
  let key = '';
  return {
    el: host,
    update(ev) {
      const sim = ctx.game.sim;
      const chain = sim.events.chain(ev);
      const k = `${ev.id}|${chain.map((e) => `${e.id}${e.phase === 'ended' ? 'x' : ''}`).join()}`;
      if (k === key) return chain.length;
      key = k;
      clear(host);
      const byCause = new Map();
      const ids = new Set(chain.map((e) => e.id));
      const roots = [];
      for (const e of chain) {
        if (ids.has(e.causeId)) { if (!byCause.has(e.causeId)) byCause.set(e.causeId, []); byCause.get(e.causeId).push(e); } else roots.push(e);
      }
      let shown = 0;
      const walk = (e, depth) => {
        if (shown++ >= 60) return;
        const row = h(`button.ps-tree-row${e.id === ev.id ? '.is-current' : ''}${e.phase === 'ended' ? '.is-ended' : ''}`, { type: 'button', style: { paddingLeft: `${8 + Math.min(depth, 5) * 14}px` }, onclick: () => onclick(e) },
          depth ? h('span.ps-tree-arm', { html: iconSvg('corner-down-left', { size: 12 }) }) : null,
          h('span', { html: eventIcon(e, 15), style: { color: categoryColor(e.category), display: 'inline-flex' } }), h('span.ps-tree-title', eventTitle(sim, e)));
        host.append(row);
        for (const c of byCause.get(e.id) || []) walk(c, depth + 1);
      };
      for (const r of roots) walk(r, 0);
      if (chain.length > 60) host.append(h('div.ps-more', `+${fmtInt(chain.length - 60)}`));
      return chain.length;
    },
  };
}

/**
 * Live detail of one event. `full` adds the complete log and country table.
 * Returns { el, update() }.
 */
export function eventDetail(ctx, id, { full = false, header = true } = {}) {
  const { game } = ctx;
  const world = game.world;
  const get = () => game.sim.events.get(id);
  const first = get();
  if (!first) return { el: h('div.empty', t('events.pick')), update() {} };
  const title = h('h3'), chip = h('span.chip'), phaseChip = h('span.chip');
  const steps = STEPS.map((p) => h('li', { title: phaseLabel(p) }, h('i'), h('span', phaseLabel(p))));
  const facts = liveKv(), params = liveKv();
  const paramSection = section(t('events.params'), params.el);
  const stats = statGrid([
    { label: t('common.deaths'), get: () => { const v = get().impact.deaths; return { v: v < 1 ? '0' : fmtCompact(Math.floor(v)), tone: v >= 1 ? 'bad' : '' }; } },
    { label: t('common.injured'), get: () => ({ v: fmtCompact(Math.floor(get().impact.injured)) }) },
    { label: t('common.displaced'), get: () => ({ v: fmtCompact(Math.floor(get().impact.displaced)) }) },
    { label: t('common.loss'), get: () => { const v = get().impact.lossUsd; return { v: v < 1 ? '0' : fmtUsd(v) }; } },
  ]);
  const threatHost = h('div.ps-plain'), worstHost = h('div.ps-plain'), countryHost = h('div.ps-plain'), logHost = h('ol.ps-log');
  const plain = (host, onclick) => keyedList(host, {
    key: (r) => r.id,
    create(r0) {
      let r = r0;
      const a = h('span'), b = h('span.num.dim');
      return { el: h('button.ps-plain-row', { type: 'button', onclick: () => onclick(r) }, a, b), update(n) { r = n; setText(a, r.label); setText(b, r.text); } };
    },
  });
  const threats = plain(threatHost, (r) => goCity(ctx, r.city)), worst = plain(worstHost, (r) => goCity(ctx, r.city)), countries = plain(countryHost, (r) => goCountry(ctx, r.country));
  const log = keyedList(logHost, { key: (e) => e.key, create(e) { const [a, b] = logText(world, e); return { el: h('li', h('time.num', fmtDate(tickDate(game.sim, e.t), { short: true, time: true })), h('span', h('b', a), b ? ` ${b}` : '')), update() {} }; } });
  const tree = chainTree(ctx, (e) => goEvent(ctx, e));
  const sThreat = section(t('events.threats'), threatHost), sWorst = section(t('events.worst'), worstHost), sCountry = section(t('events.countries'), countryHost), sLog = section(t('events.log'), logHost), sTree = section(t('events.chain'), tree.el);
  const el = h('div.ps-detail',
    header ? h('div.ps-detail-head', h('span', { html: eventIcon(first, 24), style: { color: categoryColor(first.category), display: 'inline-flex' } }), title) : null,
    h('div.cluster', chip, phaseChip),
    h('ol.ps-phase', { 'aria-label': t('events.phase') }, steps),
    stats.el, sThreat, h('section.section', facts.el), paramSection, sWorst, full ? sCountry : null, sTree, sLog);

  function update(force) {
    const ev = get();
    if (!ev) return;
    const sim = game.sim;
    if (header) setText(title, eventTitle(sim, ev));
    const s = severityInfo(ev.severity);
    setChip(chip, t(`common.severity.${s.key}`), s.chip);
    setChip(phaseChip, `${phaseLabel(ev.phase)} · ${fmtDuration(Math.max(0, sim.tick - ev.phaseTick))}`, '');
    const at = STEPS.indexOf(ev.phase);
    steps.forEach((li, i) => { li.className = i < at ? 'is-done' : i === at ? 'is-now' : ''; });
    stats.update(sim);
    facts.set([
      [t('events.started'), fmtDate(tickDate(sim, ev.startTick), { short: true, time: true })],
      ev.endTick >= 0 ? [t('events.ended'), fmtDate(tickDate(sim, ev.endTick), { short: true, time: true })] : null,
      [t('events.duration'), fmtDuration(Math.max(0, (ev.endTick >= 0 ? ev.endTick : sim.tick) - ev.startTick))],
      ev.radiusKm > 0 ? [t('events.area'), `${fmtAuto(ev.radiusKm)} km`] : null,
      ev.impact.affected >= 1 ? [t('common.affected'), fmtCompact(ev.impact.affected)] : null,
    ]);
    params.set(paramRows(sim, ev));
    paramSection.hidden = params.el.hidden;
    const th = (ev.threats || []).slice(0, full ? 12 : 6);
    sThreat.hidden = !th.length;
    threats.update(th.map((x) => ({ id: `${x.city}${x.hazard}`, city: x.city, label: cityName(world, x.city), text: `${hazardLabel(x.hazard || '')} · ${etaText(sim, x.eta)}` })), force);
    const w = worstCities(ev).slice(0, full ? 10 : 5);
    sWorst.hidden = !w.length;
    worst.update(w.map((x) => ({ id: x.id, city: x.id, label: cityName(world, x.id), text: x.deaths >= 1 ? `${fmtCompact(Math.floor(x.deaths))} ${t('common.deaths').toLowerCase()}` : hazardLabel(x.hazard) })), force);
    if (full) {
      const c = Object.keys(ev.countries || {}).map((k) => ({ id: k, country: +k, d: ev.countries[k] })).filter((x) => x.d >= 1).sort((a, b) => b.d - a.d).slice(0, 12);
      sCountry.hidden = !c.length;
      countries.update(c.map((x) => ({ ...x, label: countryName(world, x.country), text: fmtCompact(Math.floor(x.d)) })), force);
    }
    sTree.hidden = tree.update(ev) < 2;
    const entries = ev.log.slice(full ? -40 : -6).map((e, i) => ({ ...e, key: `${e.t}:${e.k}:${e.city ?? ''}:${e.country ?? ''}:${e.id ?? ''}${ev.log.length < 40 ? i : ''}` })).reverse();
    sLog.hidden = !entries.length;
    log.update(entries, force);
  }
  update(true);
  return { el, update };
}

function worstCities(ev) {
  if (ev.topCities) return ev.topCities;
  const best = new Map();
  for (const hz of Object.keys(ev.hits || {})) for (const c of Object.keys(ev.hits[hz])) {
    const v = ev.hits[hz][c], cur = best.get(c);
    if (!cur || v > cur.intensity) best.set(c, { id: +c, intensity: v, hazard: hz, deaths: (ev.cityDeaths && ev.cityDeaths[c]) || 0 });
  }
  return [...best.values()].sort((a, b) => b.deaths - a.deaths || b.intensity - a.intensity || a.id - b.id);
}

function mount(root, ctx) {
  const { game } = ctx;
  const body = h('div.stack.ps-gap');
  const tabs = h('div.tabs', { role: 'tablist' }, ['list', 'chains', 'detail'].map((k) => h('button', { type: 'button', role: 'tab', dataset: { k }, onclick: () => { ui.tab = k; render(); } }, t(`events.tabs.${k}`))));
  root.append(tabs, body);
  let view = { update() {} };
  let detailId = -1;

  function render() {
    for (const b of tabs.children) { const on = b.dataset.k === ui.tab; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', String(on)); }
    clear(body);
    view = ui.tab === 'list' ? listView() : ui.tab === 'chains' ? chainView() : detailView();
    view.update(true);
  }

  function listView() {
    const cats = Object.keys(CATEGORIES);
    const counts = {};
    const chips = h('div.ps-chips', { role: 'group' }, ['all', ...cats].map((c) => {
      const n = h('span.num.ps-chip-n');
      counts[c] = n;
      return h('button.ps-chip', { type: 'button', dataset: { c }, onclick: () => { ui.category = c; update(true); } }, c === 'all' ? null : h('i.cat-dot', { style: { background: CATEGORIES[c].color } }), c === 'all' ? t('events.all') : L(CATEGORIES[c].label), n);
    }));
    const sort = h('select.select', { onchange: () => { ui.sort = sort.value; update(true); } }, Object.keys(SORTS).map((k) => h('option', { value: k }, t(`events.by.${k}`))));
    sort.value = ui.sort;
    const empty = h('div.empty');
    const list = keyedList(h('div.list'), { key: (e) => e.id, create: liveEventRow(ctx) });
    const more = h('button.btn.btn--block', { type: 'button', hidden: true, onclick: () => { ui.limit += 40; update(true); } });
    add(body, chips, h('label.ps-inline', h('span.dim', t('events.sort')), sort), list.el, empty, more);
    function update(force) {
      const act = game.sim.events.active;
      const n = {};
      for (const e of act) n[e.category] = (n[e.category] || 0) + 1;
      for (const b of chips.children) {
        const c = b.dataset.c;
        b.classList.toggle('is-active', c === ui.category); b.setAttribute('aria-pressed', String(c === ui.category));
        setText(counts[c], fmtInt(c === 'all' ? act.length : n[c] || 0));
      }
      const all = act.filter((e) => ui.category === 'all' || e.category === ui.category).sort(SORTS[ui.sort]);
      list.update(all.slice(0, ui.limit), force);
      empty.hidden = all.length > 0;
      if (!all.length) setText(empty, act.length ? t('events.noneCat') : t('events.none'));
      more.hidden = all.length <= ui.limit;
      if (!more.hidden) setText(more, t('events.more', { n: fmtInt(all.length - ui.limit) }));
    }
    return { update };
  }

  function chainView() {
    const empty = h('div.empty', t('events.noChain'));
    const list = keyedList(h('div.stack.ps-gap'), { key: (e) => e.rootId, create() {
      const tree = chainTree(ctx, (e) => goEvent(ctx, e)), n = h('div.faint');
      return { el: h('div.ps-chain', n, tree.el), update(e) { setText(n, t('events.chainOf', { n: fmtInt(tree.update(e)) })); } };
    } });
    add(body, h('p.dim', t('events.chainHint')), list.el, empty);
    return { update(force) {
      const seen = new Map();
      for (const e of game.sim.events.active) if (e.rootId !== e.id || e.children.length) { const cur = seen.get(e.rootId); if (!cur) seen.set(e.rootId, { ev: game.sim.events.get(e.rootId) || e, sev: e.severity }); else cur.sev = Math.max(cur.sev, e.severity); }
      const all = [...seen.values()].sort((a, b) => b.sev - a.sev || a.ev.id - b.ev.id).slice(0, 12).map((x) => x.ev);
      empty.hidden = all.length > 0;
      list.update(all, force);
    } };
  }

  function detailView() {
    const s = game.selection;
    if (s && s.kind === 'event') detailId = s.id;
    const ev = detailId >= 0 ? game.sim.events.get(detailId) : null;
    if (!ev) { add(body, h('div.empty', t('events.pick'))); return { update() {} }; }
    const d = eventDetail(ctx, ev.id, { full: true });
    add(body, d.el);
    return d;
  }

  render();
  const pass = gate(300);
  const off = game.on('select', ({ selection }) => { if (ui.tab === 'detail' && selection && selection.kind === 'event' && selection.id !== detailId) render(); });
  return { update() { if (pass()) view.update(false); }, dispose() { off(); } };
}

export function register(shell) {
  shell.registerPanel({
    id: 'events', icon: 'activity', title: { hu: 'Aktív események', en: 'Active events' }, slot: 'left', group: 2, order: 10, mount,
    badge(ctx) { let n = 0; for (const e of ctx.game.sim.events.active) if (e.severity >= 0.2 && e.phase !== 'recovery') n++; return n; },
  });
}
