// Geology & space weather dashboard: earthquakes, volcanoes, tsunamis, mass movements,
// geomagnetic state and cosmic events; most strongly shaken and most damaged cities.

import { h, clear, setText } from '../dom.js';
import { registerStrings, fmtNum } from '../../i18n.js';
import { t, fmtInt, fmtPct, placeText, placeName, tryQuery, tickDateText } from './common.js';
import { add, section, statGrid, chartCard, layerButtons, eventList, rankList, cityRows, activeOf, gate, go, scopeBar, keyedList, goEvent } from './layers.js';

registerStrings('geology', {
  hu: {
    state: 'Áttekintés', largest: 'Legerősebb rengés', eruptions: 'Működő vulkán', tsunamis: 'Szökőár úton', ash: 'Hamu a levegőben', ashNote: 'legnagyobb sűrűség', kp: 'Geomágneses index', kpNote: { calm: 'nyugodt', active: 'élénk', storm: 'vihar', severe: 'súlyos vihar' }, ozone: 'Ózonveszteség',
    recent: 'Legutóbbi rengések', noQuakes: 'Még nem volt M5-nél erősebb rengés.', events: 'Aktív földtani események', none: 'Jelenleg nincs földtani esemény.', cosmic: 'Űridőjárás és kozmikus események', noCosmic: 'Jelenleg nincs kozmikus esemény.',
    volcanoes: 'Nyugtalan és kitörő vulkánok', noVolcano: 'Jelenleg minden vulkán nyugodt.', plume: '{v} km magas felhő',
    shaken: 'Legerősebben megrázott városok', noShake: 'Az elmúlt napokban egyetlen várost sem rázott meg számottevő rengés.', damaged: 'Legnagyobb épületkár', noDamage: 'Jelenleg egyetlen városban sincs számottevő épületkár.',
    chart: 'M5-nél erősebb rengések összesen',
  },
  en: {
    state: 'Overview', largest: 'Strongest earthquake', eruptions: 'Active volcanoes', tsunamis: 'Tsunamis under way', ash: 'Airborne ash', ashNote: 'highest density', kp: 'Geomagnetic index', kpNote: { calm: 'calm', active: 'active', storm: 'storm', severe: 'severe storm' }, ozone: 'Ozone loss',
    recent: 'Latest earthquakes', noQuakes: 'No earthquake above M5 yet.', events: 'Active geological events', none: 'No geological event at the moment.', cosmic: 'Space weather & cosmic events', noCosmic: 'No cosmic event at the moment.',
    volcanoes: 'Restless and erupting volcanoes', noVolcano: 'All volcanoes are quiet at the moment.', plume: '{v} km plume',
    shaken: 'Most strongly shaken cities', noShake: 'No city has been shaken noticeably in the past days.', damaged: 'Heaviest building damage', noDamage: 'No city has noticeable building damage at the moment.',
    chart: 'Earthquakes above M5, total',
  },
});

/** Latest earthquakes, newest first: from the module's catalogue, otherwise from the event store. */
function quakeList(sim) {
  const own = tryQuery(sim, 'geology.earthquake', 'recent', undefined, null);
  if (Array.isArray(own)) return own.slice().sort((a, b) => b.tick - a.tick);
  const out = [];
  for (const list of [sim.events.active, sim.events.archive]) for (const e of list) if (e.type === 'earthquake') out.push({ tick: e.startTick, lat: e.lat, lon: e.lon, magnitude: e.params.magnitude || 0, depthKm: e.params.depthKm || 0, eventId: e.id });
  return out.sort((a, b) => b.tick - a.tick);
}

function mount(root, ctx) {
  const { game } = ctx;
  const world = game.world;
  const layers = layerButtons(ctx, ['geology:shake', 'geology:ash', 'hazard:ashAir']);
  let quakes = [], ashMax = 0;
  const live = (sim, type) => { let n = 0; for (const e of sim.events.active) if (e.type === type && e.phase !== 'recovery') n++; return n; };
  const stats = statGrid([
    { label: t('geology.largest'), get: (s) => { const m = largest(s); return { v: m > 0 ? `M ${fmtNum(m, 1)}` : '–', tone: m >= 8 ? 'bad' : m >= 7 ? 'warn' : '' }; } },
    { label: t('geology.eruptions'), get: (s) => ({ v: fmtInt(live(s, 'volcanic_eruption')) }) },
    { label: t('geology.tsunamis'), get: (s) => { const n = live(s, 'tsunami'); return { v: fmtInt(n), tone: n ? 'bad' : '' }; } },
    { label: t('geology.ash'), get: () => ({ v: fmtPct(ashMax), note: t('geology.ashNote'), tone: ashMax > 0.4 ? 'bad' : ashMax > 0.2 ? 'warn' : '' }) },
    { label: t('geology.kp'), get: (s) => { const k = s.globals.kp; return { v: `Kp ${fmtNum(k, 1)}`, note: t(`geology.kpNote.${k >= 8 ? 'severe' : k >= 5 ? 'storm' : k >= 4 ? 'active' : 'calm'}`), tone: k >= 8 ? 'bad' : k >= 5 ? 'warn' : '' }; } },
    { label: t('geology.ozone'), get: (s) => ({ v: fmtPct(s.globals.ozoneLoss), tone: s.globals.ozoneLoss > 0.2 ? 'bad' : s.globals.ozoneLoss > 0.05 ? 'warn' : '' }) },
  ]);
  function largest() { let m = 0; for (const q of quakes) if (q.magnitude > m) m = q.magnitude; return m; }
  const hist = h('div.ps-hist'), noQuakes = h('div.empty', t('geology.noQuakes'));
  const recent = keyedList(h('div.ps-plain'), { key: (q) => `${q.eventId}:${q.tick}`, create(q) {
    const el = h('button.ps-plain-row', { type: 'button', onclick: () => { const ev = game.sim.events.get(q.eventId); if (ev && ev.type === 'earthquake' && Math.abs(ev.lat - q.lat) < 0.2) goEvent(ctx, ev); else go(ctx, { kind: 'point', lat: q.lat, lon: q.lon }, 2500); } },
      h('span', h('b.num', `M ${fmtNum(q.magnitude, 1)}`), ` ${placeText(world, q.lat, q.lon)}`), h('span.num.dim', `${tickDateText(game.sim, q.tick)}`));
    return { el, update() {} };
  } });
  const chart = chartCard({ title: t('geology.chart'), small: true, series: [{ label: '', color: '#e0703a', get: (s) => s.metrics.series('geology.quakesM5') }] });
  const volcanoes = keyedList(h('div.ps-plain'), { key: (v) => v.eventId, empty: t('geology.noVolcano'), create(v0) {
    let v = v0;
    const a = h('span'), b = h('span.num.dim');
    return { el: h('button.ps-plain-row', { type: 'button', onclick: () => goEvent(ctx, game.sim.events.get(v.eventId)) }, a, b), update(n) {
      v = n;
      setText(a, v.volcanoId >= 0 && world.volcanoes[v.volcanoId] ? placeName(world.volcanoes[v.volcanoId]) : v.name || '');
      setText(b, `VEI ${v.vei ?? '–'}${v.plumeKm ? ` · ${t('geology.plume', { v: fmtInt(v.plumeKm) })}` : ''} · ${t(`common.phase.${v.phase}`)}`);
    } };
  } });
  const events = eventList(ctx, { empty: t('geology.none') }), cosmic = eventList(ctx, { empty: t('geology.noCosmic'), limit: 4 });
  const shaken = rankList({ empty: t('geology.noShake') }), damaged = rankList({ empty: t('geology.noDamage') });
  const scope = scopeBar(ctx, () => update(true));
  add(root, scope.el, layers.el, section(t('geology.state'), stats.el), section(t('geology.events'), events.el), section(t('geology.volcanoes'), volcanoes.el),
    section(t('geology.recent'), hist, recent.el, noQuakes, chart.el), section(t('geology.shaken'), shaken.el), section(t('geology.damaged'), damaged.el), section(t('geology.cosmic'), cosmic.el));

  let histKey = '';
  function drawHist(list) {
    const bins = [[5, 6], [6, 7], [7, 8], [8, 10]].map(([a, b]) => list.reduce((n, q) => n + (q.magnitude >= a && q.magnitude < b ? 1 : 0), 0));
    const key = bins.join();
    if (key === histKey) return;
    histKey = key;
    clear(hist);
    const max = Math.max(1, ...bins);
    ['M5–6', 'M6–7', 'M7–8', 'M8+'].forEach((label, i) => hist.append(h('div', h('span.num', fmtInt(bins[i])), h('i', { style: { height: `${Math.max(2, (bins[i] / max) * 44)}px` } }), h('span.faint', label))));
  }

  const quick = gate(400), slow = gate(1500);
  function update(force) {
    const sim = game.sim, c = scope.value, W = world;
    if (slow(force)) {
      quakes = quakeList(sim);
      ashMax = 0;
      const A = sim.fields.ashAir;
      for (let i = 0; i < A.length; i++) if (A[i] > ashMax) ashMax = A[i];
      const mine = c < 0 ? quakes : quakes.filter((q) => W.nearestCountry(q.lat, q.lon, 400) === c);
      drawHist(mine);
      hist.hidden = !mine.length; noQuakes.hidden = mine.length > 0;
      recent.update(mine.slice(0, 7), force);
      const S = sim.fields.shake, D = sim.cities.damage, own = (i) => c < 0 || W.cityCountry[i] === c;
      shaken.update(cityRows(ctx, (i) => (own(i) ? S[W.cityCell[i]] : 0), (v) => `MMI ${fmtNum(v, 1)}`, { min: 4, k: 6, tone: (v) => (v >= 8 ? 'bad' : v >= 6 ? 'warn' : '') }), { max: 12 });
      damaged.update(cityRows(ctx, (i) => (own(i) ? D[i] : 0), (v) => fmtPct(v, v < 0.1 ? 1 : 0), { min: 0.01, k: 6, tone: (v) => (v >= 0.3 ? 'bad' : v >= 0.1 ? 'warn' : '') }), { max: 1 });
    }
    if (!quick(force)) return;
    const here = (e) => c < 0 || e.country === c || (e.countries && e.countries[c] > 0);
    stats.update(sim);
    events.update(activeOf(sim, (e) => e.category === 'geological' && here(e)));
    cosmic.update(activeOf(sim, (e) => e.category === 'cosmic'));
    const act = tryQuery(sim, 'geology.volcano', 'activity', undefined, null) || activeOf(sim, (e) => e.type === 'volcanic_eruption').map((e) => ({ eventId: e.id, volcanoId: e.params.volcanoId ?? -1, name: e.params.volcanoName, vei: e.params.vei, plumeKm: e.params.plumeKm, phase: e.phase }));
    volcanoes.update(act.filter((v) => v.phase !== 'recovery' && (c < 0 || (W.volcanoes[v.volcanoId] || {}).country === c)).slice(0, 8), force);
    const hasSeries = !!sim.metrics.series('geology.quakesM5');
    chart.el.hidden = !hasSeries;
    if (hasSeries) chart.update(sim, null, force);
  }
  update(true);
  return { update: () => update(false), onShow: () => update(true), dispose() { chart.dispose(); layers.dispose(); } };
}

export function register(shell) {
  shell.registerPanel({ id: 'geology', icon: 'quake', title: { hu: 'Geológia és űridőjárás', en: 'Geology & space weather' }, slot: 'left', group: 2, order: 40, mount });
}
