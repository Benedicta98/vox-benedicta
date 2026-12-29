// The historical archive: every ended event of the run, searchable and filterable, with its
// impact and causal chain; and — kept strictly apart — the documented facts and sources of
// the historical scenarios.

import { h, clear, setText, throttle } from '../dom.js';
import { t, L, getLang, registerStrings, placeName, fmtDate, fmtInt, fmtCompact, fmtUsd, fmtDuration } from '../../i18n.js';
import {
  CATEGORIES, categoryColor, eventIcon, eventPlace, eventTitle, eventTypeLabel, severityInfo, severityChip, severityLabel,
  countryName, countrySelect, eventParamRows, phaseLabel, stat, kv,
} from './common.js';
import { iconSvg } from '../icons.js';
import { trackHeads, headSim, allEvents, dateOf, seekTo, tabStrip, button, field, metricSeries } from './media-util.js';

registerStrings('arc', {
  hu: {
    title: 'Történeti archívum', tabEvents: 'Szimulált események', tabFacts: 'Dokumentált tények',
    simNote: 'A futás lezárult eseményei – a szimuláció kitalált eredményei.', search: 'Keresés név, hely vagy típus szerint…',
    country: 'Ország', period: 'Időszak', severity: 'Súlyosság', sort: 'Rendezés', all: 'Teljes futás', d30: 'Utolsó 30 nap', d365: 'Utolsó 1 év', custom: 'Naptól napig',
    fromDay: 'Kezdőnap', toDay: 'Zárónap', any: 'Bármilyen', atLeast: 'Legalább: {s}',
    newest: 'Legújabb elöl', oldest: 'Legrégebbi elöl', deaths: 'Legtöbb áldozat', loss: 'Legnagyobb kár', gravest: 'Legsúlyosabb',
    count: '{n} esemény', of: '{n} esemény a(z) {all} közül', sum: '{d} áldozat · {l}', none: 'Nincs a szűrésnek megfelelő lezárult esemény.',
    empty: 'Még nincs lezárult esemény. Az itt megjelenő lista a futás során magától gyűlik.', more: 'Továbbiak', reset: 'Szűrők törlése',
    later: 'a jelenlegi pillanat után', jump: 'Ugrás ahhoz a pillanathoz', map: 'Térképen', thread: 'Híradások', chain: 'Ok-okozati lánc', params: 'Jellemzők',
    top: 'Legsúlyosabban érintett városok', nations: 'Áldozatok országonként', active: 'még tart', gone: 'Ez az esemény a visszatekert pillanatban még nem történt meg.',
    simDeaths: 'áldozat', city: 'Város', intensity: 'Hatás',
    factNote: 'Valós, dokumentált adatok. Az itt látható számok nem a szimulációból származnak.', facts: 'Dokumentált adatok', sources: 'Források', noFacts: 'Nem érhetők el történelmi adatlapok.',
    running: 'Ez a forgatókönyv fut', simSide: 'A jelenlegi futás eredménye (szimuláció)', disclaimer: 'Megjegyzés', simDate: 'Szimulált dátum', evCount: 'Események', displaced: 'Otthonukat elhagyták',
  },
  en: {
    title: 'Historical archive', tabEvents: 'Simulated events', tabFacts: 'Documented facts',
    simNote: 'Ended events of this run – fictional results of the simulation.', search: 'Search by name, place or type…',
    country: 'Country', period: 'Period', severity: 'Severity', sort: 'Sort', all: 'Whole run', d30: 'Last 30 days', d365: 'Last year', custom: 'From day to day',
    fromDay: 'First day', toDay: 'Last day', any: 'Any', atLeast: 'At least: {s}',
    newest: 'Newest first', oldest: 'Oldest first', deaths: 'Most deaths', loss: 'Greatest damage', gravest: 'Most severe',
    count: '{n} events', of: '{n} of {all} events', sum: '{d} deaths · {l}', none: 'No ended event matches the filters.',
    empty: 'No event has ended yet. This list fills by itself as the run goes on.', more: 'Show more', reset: 'Clear filters',
    later: 'after the present moment', jump: 'Jump to that moment', map: 'On the map', thread: 'News coverage', chain: 'Causal chain', params: 'Characteristics',
    top: 'Worst-hit cities', nations: 'Deaths by country', active: 'ongoing', gone: 'This event has not happened yet at the rewound moment.',
    simDeaths: 'deaths', city: 'City', intensity: 'Effect',
    factNote: 'Real, documented data. The figures shown here do not come from the simulation.', facts: 'Documented figures', sources: 'Sources', noFacts: 'No historical fact sheets are available.',
    running: 'This scenario is running', simSide: 'Result of the current run (simulation)', disclaimer: 'Note', simDate: 'Simulated date', evCount: 'Events', displaced: 'Displaced',
  },
});

const PAGE = 40;
const ui = { tab: 'events', q: '', cats: [], country: -1, period: 'all', from: 0, to: 0, sev: 0, sort: 'newest' };

const fold = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** 1908; before the common era: "i. e. 72 000" / "72,000 BCE". */
function yearText(y) {
  if (y > 0) return String(y);
  const n = -y >= 1e6 ? fmtCompact(-y) : fmtInt(-y);
  return getLang() === 'hu' ? `i. e. ${n}` : `${n} BCE`;
}

export function register(shell, ctx) {
  trackHeads(ctx.game);
  shell.registerPanel({ id: 'archive', icon: 'archive', title: { hu: 'Történeti archívum', en: 'Historical archive' }, slot: 'left', group: 3, order: 10, wide: true, mount });
}

function mount(root, ctx) {
  const { game } = ctx;
  const world = ctx.world || game.world;
  const offs = [];
  const openIds = new Set();
  const names = new Map(); // event id → folded search text
  let shown = PAGE, lastKey = '';

  root.classList.add('ar');
  const tabs = tabStrip([{ id: 'events', label: t('arc.tabEvents') }, { id: 'facts', label: t('arc.tabFacts') }], ui.tab, (id) => { ui.tab = id; show(); });
  const eventsEl = h('div.stack.ar-events'), factsEl = h('div.stack.ar-facts');
  root.append(tabs.el, eventsEl, factsEl);

  // ---- filters ----------------------------------------------------------------------------------
  const changed = () => { shown = PAGE; lastKey = ''; renderList(); };
  const search = h('input.input', { type: 'search', placeholder: t('arc.search'), 'aria-label': t('arc.search'), value: ui.q });
  search.addEventListener('input', throttle(() => { ui.q = search.value; changed(); }, 200));
  const cats = h('div.cluster.ar-cats', Object.keys(CATEGORIES).map((k) => {
    const b = h('button.chip.ar-cat', { type: 'button', 'aria-pressed': String(ui.cats.includes(k)), onclick: () => {
      ui.cats = ui.cats.includes(k) ? ui.cats.filter((x) => x !== k) : [...ui.cats, k];
      b.setAttribute('aria-pressed', String(ui.cats.includes(k)));
      changed();
    } }, h('span.cat-dot', { style: { background: categoryColor(k) } }), L(CATEGORIES[k].label));
    return b;
  }));
  const country = countrySelect(world, { value: ui.country, onchange: (id) => { ui.country = id; changed(); } });
  const select = (key, options) => {
    const s = h('select.select', options.map(([v, text]) => h('option', { value: String(v) }, text)));
    s.value = String(ui[key]);
    s.addEventListener('change', () => { ui[key] = typeof ui[key] === 'number' ? +s.value : s.value; if (key === 'period') range.hidden = ui.period !== 'custom'; changed(); });
    return s;
  };
  const period = select('period', [['all', t('arc.all')], ['d30', t('arc.d30')], ['d365', t('arc.d365')], ['custom', t('arc.custom')]]);
  const sev = select('sev', [[0, t('arc.any')], ...[0.2, 0.4, 0.6, 0.85].map((v) => [v, t('arc.atLeast', { s: severityLabel(v) })])]);
  const sort = select('sort', ['newest', 'oldest', 'deaths', 'loss', 'gravest'].map((k) => [k, t(`arc.${k}`)]));
  const dayInput = (key) => {
    const i = h('input.input', { type: 'number', min: 1, inputMode: 'numeric', value: ui[key] || '' });
    i.addEventListener('input', () => { ui[key] = Math.max(0, +i.value || 0); changed(); });
    return i;
  };
  const range = h('div.ar-range', field(t('arc.fromDay'), dayInput('from')), field(t('arc.toDay'), dayInput('to')));
  range.hidden = ui.period !== 'custom';
  const countEl = h('div.ar-count.num');
  const listEl = h('div.list');
  eventsEl.append(
    h('p.note', t('arc.simNote')),
    search, cats,
    h('div.ar-filters', field(t('arc.country'), country), field(t('arc.period'), period), field(t('arc.severity'), sev), field(t('arc.sort'), sort)),
    range, countEl, listEl,
  );

  // ---- list -------------------------------------------------------------------------------------

  const history = () => headSim(game.timeline.current);
  const deathsOf = (e) => Math.max(e.impact.deaths || 0, (e.params && +e.params.totalDeaths) || 0);

  function searchText(sim, e) {
    let s = names.get(e.id);
    if (s === undefined) {
      s = fold([eventTitle(sim, e), eventTypeLabel(e.type), eventPlace(sim, e), countryName(world, e.country), ...(e.topCities || []).map((c) => (world.cities[c.id] ? placeName(world.cities[c.id]) : ''))].join(' '));
      names.set(e.id, s);
    }
    return s;
  }

  function filtered(sim) {
    const now = sim.tick, q = fold(ui.q.trim());
    let a = 0, b = Infinity;
    if (ui.period === 'd30') a = now - 30 * 24;
    else if (ui.period === 'd365') a = now - 365 * 24;
    else if (ui.period === 'custom') { a = Math.max(0, (ui.from || 1) - 1) * 24; b = ui.to ? ui.to * 24 : Infinity; }
    const words = q ? q.split(/\s+/) : [];
    const out = sim.events.archive.filter((e) => (!ui.cats.length || ui.cats.includes(e.category))
      && e.severity >= ui.sev && e.endTick >= a && e.startTick < b
      && (ui.country < 0 || e.country === ui.country || (e.countries && e.countries[ui.country] > 0))
      && words.every((w) => searchText(sim, e).includes(w)));
    const by = {
      newest: (x, y) => y.endTick - x.endTick || y.id - x.id, oldest: (x, y) => x.startTick - y.startTick || x.id - y.id,
      deaths: (x, y) => deathsOf(y) - deathsOf(x) || y.id - x.id, loss: (x, y) => y.impact.lossUsd - x.impact.lossUsd || y.id - x.id,
      gravest: (x, y) => y.severity - x.severity || y.id - x.id,
    }[ui.sort];
    return out.sort(by);
  }

  function renderList() {
    if (ui.tab !== 'events' || !game.sim) return;
    const sim = history();
    const arch = sim.events.archive;
    const key = `${game.timeline.current.id}|${arch.length}|${arch.length ? arch[arch.length - 1].id : 0}|${shown}|${sim === game.sim ? '' : game.sim.tick}`;
    if (key === lastKey) return;
    lastKey = key;
    const list = filtered(sim);
    let d = 0, l = 0;
    for (const e of list) { d += deathsOf(e); l += e.impact.lossUsd || 0; }
    setText(countEl, `${list.length === arch.length ? t('arc.count', { n: fmtInt(list.length) }) : t('arc.of', { n: fmtInt(list.length), all: fmtInt(arch.length) })}${list.length ? ` · ${t('arc.sum', { d: fmtCompact(d), l: fmtUsd(l) })}` : ''}`);
    clear(listEl);
    if (!list.length) {
      listEl.append(h('div.empty', t(arch.length ? 'arc.none' : 'arc.empty')));
      return;
    }
    for (const e of list.slice(0, shown)) listEl.append(entry(sim, e));
    if (list.length > shown) listEl.append(button(`${t('arc.more')} (${fmtInt(list.length - shown)})`, { block: true, onclick: () => { shown += PAGE; renderList(); } }));
  }

  function entry(sim, e) {
    const box = h('div.ar-entry');
    const deaths = deathsOf(e);
    const meta = [fmtDate(dateOf(sim, e.startTick), { short: true }), fmtDuration((e.endTick >= 0 ? e.endTick : sim.tick) - e.startTick)];
    if (e.impact.lossUsd >= 1e6) meta.push(fmtUsd(e.impact.lossUsd));
    if (e.startTick > game.sim.tick) meta.push(t('arc.later'));
    const head = h('button.row.has-sev', { type: 'button', 'aria-expanded': String(openIds.has(e.id)), onclick: () => {
      if (openIds.has(e.id)) openIds.delete(e.id); else openIds.add(e.id);
      sync();
    } },
    h('span', { html: eventIcon(e), style: { color: categoryColor(e.category), display: 'inline-flex', flex: 'none' } }),
    h('span.row-main', h('span.row-title.ar-block', eventTitle(sim, e)), h('span.row-sub.num.ar-block', meta.join(' · '))),
    deaths >= 1 ? h('span.row-side.ar-toll', h('b', fmtCompact(deaths)), h('small', t('arc.simDeaths'))) : null,
    severityInfo(e.severity).rank >= 1 ? severityChip(e.severity) : null);
    head.style.setProperty('--sev-color', categoryColor(e.category));
    box.append(head);
    let body = null;
    const sync = () => {
      const on = openIds.has(e.id);
      head.setAttribute('aria-expanded', String(on));
      box.classList.toggle('is-open', on);
      if (on && !body) box.append((body = detail(sim, e)));
      else if (!on && body) { body.remove(); body = null; }
    };
    sync();
    return box;
  }

  function detail(sim, e) {
    const im = e.impact;
    const here = game.sim.events.get(e.id);
    const el = h('div.ar-detail');
    const tiles = [
      [t('common.deaths'), fmtCompact(Math.round(deathsOf(e))), deathsOf(e) >= 1 ? 'bad' : ''], [t('common.injured'), fmtCompact(Math.round(im.injured || 0))],
      [t('common.displaced'), fmtCompact(Math.round(im.displaced || 0))], [t('common.loss'), fmtUsd(im.lossUsd)], [t('common.affected'), fmtCompact(Math.round(im.affected || 0))],
    ];
    el.append(h('div.stats', tiles.map(([label, value, tone]) => stat(label, value, { tone }))));
    el.append(h('div.cluster',
      button(t('arc.jump'), { sm: true, icon: 'clock', kind: 'primary', onclick: () => seekTo(game, e.startTick) }),
      here ? button(t('arc.map'), { sm: true, icon: 'map-pin', onclick: () => game.focusEvent(here) }) : null,
      game.desk ? button(t('arc.thread'), { sm: true, icon: 'newspaper', onclick: () => game.emit('news:open', { rootId: e.rootId }) }) : null));
    if (!here) el.append(h('p.faint.ar-small', t('arc.gone')));

    const params = eventParamRows(sim, e);
    const cols = h('div.ar-cols');
    if (params.length) cols.append(h('div.section', h('h4', t('arc.params')), kv(params)));
    const nations = Object.keys(e.countries || {}).map((k) => [+k, e.countries[k]]).filter(([, d]) => d >= 1).sort((a, b) => b[1] - a[1]).slice(0, 6);
    if (nations.length) cols.append(h('div.section', h('h4', t('arc.nations')), kv(nations.map(([k, d]) => [countryName(world, k), fmtInt(d)]))));
    const top = (e.topCities || []).filter((c) => world.cities[c.id]).slice(0, 6);
    if (top.some((c) => c.deaths >= 1)) cols.append(h('div.section', h('h4', t('arc.top')), kv(top.map((c) => [placeName(world.cities[c.id]), fmtInt(c.deaths)]))));
    if (cols.childElementCount) el.append(cols);

    const chain = sim.events.chain(e);
    if (chain.length > 1) el.append(h('div.section', h('h4', t('arc.chain')), chainTree(sim, chain, e)));
    return el;
  }

  /** Events of a causal chain as an indented tree, each entry a jump target. */
  function chainTree(sim, chain, self) {
    const ids = new Set(chain.map((e) => e.id));
    const kids = new Map();
    const roots = [];
    for (const e of chain) {
      if (e.causeId >= 0 && ids.has(e.causeId)) { if (!kids.has(e.causeId)) kids.set(e.causeId, []); kids.get(e.causeId).push(e); } else roots.push(e);
    }
    const ul = h('ul.ar-chain');
    let left = 60;
    const add = (e, depth) => {
      if (left-- <= 0) return;
      const d = deathsOf(e);
      const li = h(`li${e === self ? '.is-self' : ''}`, { style: { paddingLeft: `${Math.min(depth, 6) * 16}px` } },
        h('button', { type: 'button', title: t('arc.jump'), onclick: () => seekTo(game, e.startTick) },
          depth ? h('span.faint', { html: iconSvg('corner-down-left', { size: 12 }) }) : null,
          h('span.cat-dot', { style: { background: categoryColor(e.category) } }),
          h('span.ar-chain-title', eventTitle(sim, e)),
          h('span.faint.num', [fmtDate(dateOf(sim, e.startTick), { short: true }), d >= 1 ? `${fmtCompact(d)} ${t('arc.simDeaths')}` : '', e.endTick < 0 ? (e.phase ? phaseLabel(e.phase) : t('arc.active')) : ''].filter(Boolean).join(' · '))));
      ul.append(li);
      for (const k of kids.get(e.id) || []) add(k, depth + 1);
    };
    for (const e of roots) add(e, 0);
    return ul;
  }

  // ---- documented facts ---------------------------------------------------------------------------

  function renderFacts() {
    clear(factsEl);
    const list = (game.scenarios || []).filter((s) => s && Array.isArray(s.facts) && s.facts.length);
    factsEl.append(h('p.note.ar-doc', t('arc.factNote')));
    if (!list.length) { factsEl.append(h('div.empty', t('arc.noFacts'))); return; }
    const cur = game.scenario;
    list.sort((a, b) => (b === cur) - (a === cur) || (a.year || 9999) - (b.year || 9999));
    for (const s of list) {
      const running = s === cur;
      const box = h('details.ar-sheet', { open: running },
        h('summary', s.year ? h('span.ar-year.num', yearText(s.year)) : null, h('span.ar-sheet-title', L(s.title)), running ? h('span.chip.chip--accent', t('arc.running')) : null),
        h('div.ar-sheet-body',
          s.summary ? h('p.dim', L(s.summary)) : null,
          h('h4', t('arc.facts')),
          h('dl.ar-factlist', s.facts.map((f) => [h('dt', L(f.label)), h('dd', L(f.value))])),
          s.sources && s.sources.length ? h('h4', t('arc.sources')) : null,
          s.sources && s.sources.length ? h('ul.ar-sources', s.sources.map((x) => h('li', x.url && /^https?:/.test(x.url) ? h('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer' }, L(x.title)) : L(x.title)))) : null,
          s.disclaimer ? h('p.faint.ar-small', L(s.disclaimer)) : null,
          running ? simulatedSide() : null));
      factsEl.append(box);
    }
  }

  /** Totals of the running scenario, visibly set apart from the documented figures. */
  function simulatedSide() {
    const sim = game.sim;
    const last = (id) => { const s = metricSeries(sim, id); return s && s.values.length ? s.values[s.values.length - 1] : 0; };
    return h('div.ar-sim', h('h4', t('arc.simSide')), kv([
      [t('arc.simDate'), fmtDate(sim.date, { short: true })], [t('common.deaths'), fmtCompact(last('deathsTotal'))],
      [t('arc.displaced'), fmtCompact(last('displaced'))], [t('common.loss'), fmtUsd(last('lossUsd'))], [t('arc.evCount'), fmtInt(allEvents(sim).length)],
    ]));
  }

  function show() {
    eventsEl.hidden = ui.tab !== 'events';
    factsEl.hidden = ui.tab !== 'facts';
    lastKey = '';
    if (ui.tab === 'events') renderList(); else renderFacts();
  }

  const refresh = throttle(renderList, 1000);
  offs.push(game.on('sim', () => { names.clear(); lastKey = ''; show(); }));
  show();
  return { update: refresh, dispose() { for (const off of offs) off(); } };
}
