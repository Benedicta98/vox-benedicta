// Infrastructure dashboard: electricity, communications, water, transport and hospital
// service; aviation and ports; outages with restoration estimates; worst-served places.

import { h, setText } from '../dom.js';
import { iconSvg } from '../icons.js';
import { registerStrings } from '../../i18n.js';
import { t, fmtInt, fmtCompact, fmtPct, fmtDuration, tryQuery, eventTitle, countryName, EVENT_TYPES } from './common.js';
import { add, section, statGrid, meterList, chartCard, pctAxis, layerButtons, eventList, rankList, countryRows, cityRows, activeOf, gate, scopeBar, keyedList, goEvent, goCity, popMean, optionLabel } from './layers.js';

registerStrings('infra', {
  hu: {
    services: 'Ellátottság', power: 'Áramellátás', comms: 'Távközlés', water: 'Víz és csatorna', transport: 'Közlekedés', health: 'Kórházak működése',
    traffic: 'Forgalom', air: 'Légi forgalom', airNote: 'a megszokotthoz képest', airports: 'Korlátozott repülőtér', ports: 'Korlátozott kikötő', dark: 'Áram nélkül', plants: 'Kiesett erőmű', closed: 'Lezárt vagy korlátozott csomópontok', noClosed: 'Minden nagyobb repülőtér és kikötő működik.', airport: 'repülőtér', port: 'kikötő',
    chart: 'Ellátottság a világon', chartC: 'Áramellátás', chartAir: 'Légi forgalom', outages: 'Üzemzavarok', noOutage: 'Jelenleg nincs számottevő üzemzavar.', eta: 'várhatóan még {d}', people: '{n} érintett',
    events: 'Balesetek és fennakadások', noEvents: 'Jelenleg nincs ipari baleset vagy közlekedési fennakadás.', worst: 'Legrosszabb ellátottságú országok', worstCity: 'Legrosszabb ellátottságú városok', allGood: 'Mindenütt zavartalan az ellátás.', sys: 'Rendszer', capacity: 'Elérhető termelés', demand: 'a fogyasztás {p}-a',
  },
  en: {
    services: 'Service levels', power: 'Electricity', comms: 'Communications', water: 'Water & sanitation', transport: 'Transport', health: 'Working hospitals',
    traffic: 'Traffic', air: 'Air traffic', airNote: 'relative to normal', airports: 'Restricted airports', ports: 'Restricted ports', dark: 'Without power', plants: 'Power plants down', closed: 'Closed or restricted hubs', noClosed: 'All major airports and ports are working.', airport: 'airport', port: 'port',
    chart: 'Service levels worldwide', chartC: 'Electricity', chartAir: 'Air traffic', outages: 'Outages', noOutage: 'No significant outage at the moment.', eta: 'about {d} left', people: '{n} affected',
    events: 'Accidents & disruptions', noEvents: 'No industrial accident or transport disruption at the moment.', worst: 'Countries with the poorest service', worstCity: 'Cities with the poorest service', allGood: 'Service is undisturbed everywhere.', sys: 'System', capacity: 'Available generation', demand: '{p} of demand',
  },
});

const SYS = [['power', 'power', '#e8c84a'], ['comms', 'comms', '#b58cf0'], ['water', 'water', '#6cc4ff'], ['transport', 'transport', '#ff7a5c'], ['health', 'hospital', '#56d39c']];
let rankSys = 'power';

function mount(root, ctx) {
  const { game } = ctx;
  const world = game.world;
  const layers = layerButtons(ctx, ['infrastructure:power', 'infrastructure:comms', 'infrastructure:water', 'infrastructure:transport', 'health', 'hazard:contam']);
  const services = meterList(SYS.map(([id, icon]) => ({ label: t(`infra.${id}`), icon, get: (s, c) => (c >= 0 ? s.countries[id][c] : popMean(s, id)) })));
  const closures = (sim, mode) => tryQuery(sim, 'infrastructure.transport', 'closures', { mode, below: 0.5 }, null);
  const inScope = (c) => (x) => c < 0 || x.country === c;
  const dark = (sim, c) => { const C = sim.cities; let n = 0; for (let i = 0; i < C.pop.length; i++) if (C.power[i] < 1 && (c < 0 || world.cityCountry[i] === c)) n += C.pop[i] * (1 - C.power[i]); return n; };
  const traffic = statGrid([
    { label: t('infra.air'), get: (s, c) => { const v = c >= 0 ? s.countries.airTraffic[c] : s.globals.airTrafficIndex; return { v: fmtPct(v), note: t('infra.airNote'), tone: v < 0.6 ? 'bad' : v < 0.9 ? 'warn' : '' }; } },
    { label: t('infra.airports'), get: (s, c) => { const x = closures(s, 'air'); const n = x ? x.filter(inScope(c)).length : null; return { v: n == null ? '–' : fmtInt(n), tone: n ? 'warn' : '' }; } },
    { label: t('infra.ports'), get: (s, c) => { const x = closures(s, 'sea'); const n = x ? x.filter(inScope(c)).length : null; return { v: n == null ? '–' : fmtInt(n), tone: n ? 'warn' : '' }; } },
    { label: t('infra.dark'), get: (s, c) => { const n = dark(s, c); return { v: fmtCompact(Math.floor(n)), tone: n > 1e7 ? 'bad' : n > 1e5 ? 'warn' : '' }; } },
    { label: t('infra.plants'), get: (s) => { const n = s.metrics.latest('industry.plantsDown'); return { v: n === undefined ? '–' : fmtInt(n) }; } },
    { label: t('infra.capacity'), get: (s, c) => { const x = tryQuery(s, 'infrastructure.grid', 'supply', undefined, null); if (!x || c < 0) return { v: '–' }; const r = x.demand[c] > 0 ? x.supply[c] / x.demand[c] : 1; return { v: fmtPct(r), tone: r < 0.95 ? 'bad' : '' }; } },
  ]);
  const plantStat = traffic.el.children[4], capacityStat = traffic.el.children[5];
  const chart = chartCard({ title: t('infra.chart'), zeroBased: false, yMax: 1, format: pctAxis, series: SYS.slice(0, 3).map(([id, , color]) => ({ label: t(`infra.${id}`), color, get: (s) => s.metrics.series(id) })) });
  const chartC = chartCard({ title: t('infra.chartC'), yMax: 1, format: (v) => fmtPct(v), series: [{ label: '', color: '#e8c84a', get: (s, c) => s.metrics.countrySeries('power', c) }] });
  const chartAir = chartCard({ title: t('infra.chartAir'), small: true, format: (v) => fmtPct(v), series: [{ label: '', color: '#8fd3d0', get: (s) => s.metrics.series('airTrafficIndex') }] });

  const outages = keyedList(h('div.list'), { key: (o) => o.id, empty: t('infra.noOutage'), create(o0) {
    let o = o0;
    const ev0 = game.sim.events.get(o.id) || o, info = EVENT_TYPES[o.type] || {};
    const title = h('span.row-title'), sub = h('span.row-sub'), n = h('span.row-side.num');
    return { el: h('button.row', { type: 'button', onclick: () => goEvent(ctx, game.sim.events.get(o.id)) }, h('span.ps-row-icon', { html: iconSvg(info.icon || 'power', { size: 18 }), style: { color: '#e8c84a' } }), h('span.row-main', title, sub), n),
      update(x) { o = x; setText(title, eventTitle(game.sim, game.sim.events.get(o.id) || ev0)); setText(sub, [optionLabel(null, o.cause || 'technical'), o.etaHours >= 1 ? t('infra.eta', { d: fmtDuration(o.etaHours) }) : ''].filter(Boolean).join(' · ')); setText(n, t('infra.people', { n: fmtCompact(o.people || 0) })); } };
  } });
  const listOutages = (sim, c) => {
    const own = tryQuery(sim, 'infrastructure.grid', 'outages', undefined, null);
    const list = own ? own.slice() : sim.events.active.filter((e) => ['blackout', 'comms_outage', 'water_crisis'].includes(e.type)).map((e) => ({ id: e.id, type: e.type, cause: e.params.cause, people: e.params.peopleAffected, etaHours: Math.max(0, (e.params.durationHours || 0) - (sim.tick - e.startTick)) }));
    return list.filter((o) => { if (c < 0) return true; const e = sim.events.get(o.id); return e && e.country === c; }).sort((a, b) => (b.people || 0) - (a.people || 0) || a.id - b.id);
  };
  const events = eventList(ctx, { empty: t('infra.noEvents'), limit: 5 });
  const hubs = keyedList(h('div.ps-plain'), { key: (x) => `${x.mode}${x.id}`, empty: t('infra.noClosed'), create(x0) {
    const rec = (x0.mode === 'air' ? world.airports : world.ports)[x0.id] || {}, v = h('span.num.dim');
    return { el: h('button.ps-plain-row', { type: 'button', disabled: !(x0.city >= 0), onclick: () => goCity(ctx, x0.city) }, h('span', `${rec.name || ''} – ${t(x0.mode === 'air' ? 'infra.airport' : 'infra.port')}, ${countryName(world, x0.country)}`), v), update(x) { setText(v, fmtPct(x.level)); } };
  } });
  const hubSec = section(t('infra.closed'), hubs.el);
  const worst = rankList({ empty: t('infra.allGood') }), worstCity = rankList({ empty: t('infra.allGood') });
  const seg = h('div.seg', { role: 'group', 'aria-label': t('infra.sys') }, SYS.map(([id, icon]) => h('button', { type: 'button', dataset: { id }, title: t(`infra.${id}`), 'aria-label': t(`infra.${id}`), html: iconSvg(icon, { size: 16 }), onclick: () => { rankSys = id; update(true); } })));
  const segName = h('span.dim');
  const worstSec = section(t('infra.worst'), worst.el);
  const scope = scopeBar(ctx, () => update(true));
  add(root, scope.el, layers.el, section(t('infra.services'), services.el, chart.el, chartC.el), section(t('infra.traffic'), traffic.el, chartAir.el), section(t('infra.outages'), outages.el), section(t('infra.events'), events.el), hubSec,
    h('div.cluster', seg, segName), worstSec, section(t('infra.worstCity'), worstCity.el));

  const quick = gate(400), slow = gate(1000);
  function update(force) {
    const sim = game.sim, c = scope.value;
    if (quick(force)) {
      services.update(sim, c); traffic.update(sim, c);
      plantStat.hidden = c >= 0; capacityStat.hidden = c < 0;
      chart.el.hidden = chartAir.el.hidden = c >= 0; chartC.el.hidden = c < 0;
      if (c < 0) { chart.update(sim, null, force); chartAir.update(sim, null, force); } else chartC.update(sim, c, force);
      outages.update(listOutages(sim, c).slice(0, 6), force);
      events.update(activeOf(sim, (e) => (e.type === 'industrial_accident' || e.type === 'transport_disruption') && (c < 0 || e.country === c)));
    }
    if (slow(force)) {
      for (const b of seg.children) { const on = b.dataset.id === rankSys; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', String(on)); }
      setText(segName, t(`infra.${rankSys}`));
      const own = closures(sim);
      hubSec.hidden = !own;
      if (own) hubs.update(own.filter(inScope(c)).sort((a, b) => ((world.cities[b.city] || {}).pop || 0) - ((world.cities[a.city] || {}).pop || 0) || a.id - b.id).slice(0, 6), force);
      worstSec.hidden = c >= 0;
      const A = sim.countries[rankSys], C = sim.cities[rankSys], tone = (v) => (v > 0.5 ? 'bad' : 'warn');
      if (c < 0) worst.update(countryRows(ctx, (i) => (sim.countries.pop[i] > 1e5 ? 1 - A[i] : 0), (_, i) => fmtPct(A[i]), { min: 0.02, k: 6, tone }), { max: 1 });
      worstCity.update(cityRows(ctx, (i) => (c < 0 || world.cityCountry[i] === c ? 1 - C[i] : 0), (_, i) => fmtPct(C[i]), { min: 0.03, k: 8, tone }), { max: 1 });
    }
  }
  update(true);
  return { update: () => update(false), onShow: () => update(true), dispose() { chart.dispose(); chartC.dispose(); chartAir.dispose(); layers.dispose(); } };
}

export function register(shell) {
  shell.registerPanel({ id: 'infrastructure', icon: 'power', title: { hu: 'Infrastruktúra', en: 'Infrastructure' }, slot: 'left', group: 2, order: 70, mount });
}
