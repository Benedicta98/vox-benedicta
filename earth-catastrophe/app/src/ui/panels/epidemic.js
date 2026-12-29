// Epidemic dashboard: world or one country — active cases, waves per pathogen, immunity,
// vaccination, hospital load, public-health measures, most affected countries.

import { h, setText } from '../dom.js';
import { iconSvg } from '../icons.js';
import { SERIES_COLORS } from '../charts.js';
import { registerStrings, fmtNum } from '../../i18n.js';
import { t, L, fmtInt, fmtCompact, fmtPct, tryQuery, commandCatalogue, EVENT_TYPES } from './common.js';
import { add, section, statGrid, meterList, chartCard, layerButtons, rankList, countryRows, activeOf, gate, scopeBar, keyedList, goEvent, hospRatio, sumOf, popMean, setChip, tx, effectiveConfig } from './layers.js';
import { commandCard } from './crisis.js';

registerStrings('epidemic', {
  hu: {
    overview: 'Helyzetkép', infectious: 'Fertőző most', newCases: 'Új fertőzés naponta', cases: 'Összes fertőzés', deaths: 'Járványhalott', patients: 'Kórházi beteg', hospital: 'Kórházi terhelés', perPop: 'a népesség {p}-a', countries: 'Érintett ország',
    pathogens: 'Kórokozók', none: 'Jelenleg egyetlen járvány sem zajlik.', r: 'R {v}', wave: '{n}. hullám', active: '{n} fertőző', total: '{n} összesen', dead: '{n} halott', inCountries: '{n} ország', endemic: 'állandósult',
    vaccine: { ready: 'van oltóanyag', progress: 'oltóanyag: {p}' },
    chartInf: 'Fertőzőképes betegek', chartNew: 'Új fertőzések naponta', chartDead: 'Járvány halálos áldozatai', chartWaves: 'Új esetek hetente, járványonként', chartHosp: 'Kórházi terhelés', chartPrev: 'Fertőzött arány', chartNpi: 'Intézkedések szigora',
    protection: 'Védettség és ellátás', immunity: 'Védettség', vaccinated: 'Oltottság', hospLoad: 'Kórházak kihasználtsága',
    measures: 'Intézkedések', npi: 'Korlátozások szigora', travel: 'Utazás nyitottsága', compliance: 'Betartás', control: { manual: 'Saját döntés szerint', ai: 'A kormány önállóan dönt', none: 'Nincs beavatkozás' },
    most: 'Legnagyobb fertőzöttség', noneMost: 'Jelenleg egyetlen ország sem jelent számottevő fertőzöttséget.', load: 'Leginkább túlterhelt kórházak', noneLoad: 'Egyetlen ország kórházai sincsenek teltház közelében.', dead2: 'Legtöbb járványhalott', noneDead: 'Még nincs járványhalott.', perM: '{v} / millió fő',
    hint: 'A terjedést a térképen is követheted: kapcsold be a járványréteget, és gyorsítsd fel az időt.', order: 'Beavatkozás',
  },
  en: {
    overview: 'Overview', infectious: 'Infectious now', newCases: 'New infections a day', cases: 'Total infections', deaths: 'Epidemic deaths', patients: 'In hospital', hospital: 'Hospital load', perPop: '{p} of the population', countries: 'Countries affected',
    pathogens: 'Pathogens', none: 'No epidemic is under way at the moment.', r: 'R {v}', wave: 'wave {n}', active: '{n} infectious', total: '{n} in total', dead: '{n} deaths', inCountries: '{n} countries', endemic: 'endemic',
    vaccine: { ready: 'vaccine available', progress: 'vaccine: {p}' },
    chartInf: 'Currently infectious people', chartNew: 'New infections a day', chartDead: 'Epidemic deaths', chartWaves: 'New cases a week, by epidemic', chartHosp: 'Hospital load', chartPrev: 'Share infected', chartNpi: 'Strictness of measures',
    protection: 'Protection & care', immunity: 'Immunity', vaccinated: 'Vaccinated', hospLoad: 'Hospital occupancy',
    measures: 'Measures', npi: 'Strictness of restrictions', travel: 'Openness to travel', compliance: 'Compliance', control: { manual: 'Set by you', ai: 'The government decides on its own', none: 'No intervention' },
    most: 'Highest prevalence', noneMost: 'No country reports noticeable infection levels at the moment.', load: 'Most overloaded hospitals', noneLoad: 'No country\'s hospitals are close to full.', dead2: 'Most epidemic deaths', noneDead: 'No epidemic deaths yet.', perM: '{v} per million',
    hint: 'You can follow the spread on the map: switch on the epidemic layer and speed up time.', order: 'Intervene',
  },
});

/** Weekly new cases of an epidemic event as a time series, or null. */
function weekly(ev) {
  const c = ev && ev.data && ev.data.curve;
  if (!Array.isArray(c) || !c.length) return null;
  return { ticks: c.map((_, i) => ev.startTick + (i + 1) * 168), values: c };
}

const nameOf = (sim, pathogenId) => {
  const p = (tryQuery(sim, 'epidemic.core', 'pathogens', undefined, []) || []).find((x) => x.id === pathogenId);
  return p ? L(p.name) : '';
};

function mount(root, ctx) {
  const { game } = ctx;
  const layers = layerButtons(ctx, ['epidemic', 'health']);
  const hint = h('p.faint', t('epidemic.hint'));
  hint.hidden = !ctx.globe;
  const K = () => game.sim.countries;
  const val = (c, col) => (c >= 0 ? K()[col][c] : sumOf(K()[col]));
  const infectious = (c) => { if (c >= 0) return K().epiPrev[c] * K().pop[c]; let s = 0; for (let i = 0; i < K().pop.length; i++) s += K().epiPrev[i] * K().pop[i]; return s; };
  const lastNew = (sim, c) => {
    if (c < 0) { const v = sim.metrics.latest('epidemic.newCases'); return v === undefined ? null : v; }
    const x = tryQuery(sim, 'epidemic.core', 'history', { country: c }, null);
    return x && x.cases.length ? x.cases[x.cases.length - 1] : null;
  };
  const patients = (sim, c) => { const p = tryQuery(sim, 'epidemic.core', 'patients', undefined, null); return p ? (c >= 0 ? p[c] : sumOf(p)) : null; };
  const stats = statGrid([
    { label: t('epidemic.infectious'), get: (s, c) => { const v = infectious(c), p = v / Math.max(1, val(c, 'pop')); return { v: fmtCompact(Math.floor(v)), note: t('epidemic.perPop', { p: fmtPct(p, 2) }), tone: p > 0.01 ? 'bad' : p > 0.002 ? 'warn' : '' }; } },
    { label: t('epidemic.newCases'), get: (s, c) => { const v = lastNew(s, c); return { v: v == null ? '–' : fmtCompact(Math.floor(v)) }; } },
    { label: t('epidemic.cases'), get: (s, c) => ({ v: fmtCompact(Math.floor(val(c, 'epiCases'))) }) },
    { label: t('epidemic.deaths'), get: (s, c) => { const v = val(c, 'deathsEpi'); return { v: fmtCompact(Math.floor(v)), tone: v >= 1 ? 'bad' : '' }; } },
    { label: t('epidemic.patients'), get: (s, c) => { const v = patients(s, c); return { v: v == null ? '–' : fmtCompact(Math.floor(v)) }; } },
    { label: t('epidemic.hospital'), get: (s, c) => { const cap = val(c, 'hospCap'), x = cap > 0 ? val(c, 'hospLoad') / cap : 0; return { v: fmtPct(x), tone: x > 1 ? 'bad' : x > 0.8 ? 'warn' : '' }; } },
  ]);

  // ongoing epidemics, one row each, with the colour of their curve
  const colorOf = new Map();
  const colour = (id) => { if (!colorOf.has(id)) colorOf.set(id, SERIES_COLORS[colorOf.size % SERIES_COLORS.length]); return colorOf.get(id); };
  const epidemics = keyedList(h('div.list'), { key: (e) => e.id, empty: t('epidemic.none'), create(ev0) {
    let ev = ev0;
    const title = h('span.row-title'), sub = h('span.row-sub'), chip = h('span.chip');
    const el = h('button.row.has-sev', { type: 'button', onclick: () => goEvent(ctx, ev) }, h('span.ps-row-icon', { html: iconSvg('virus', { size: 18 }), style: { color: colour(ev.id) } }), h('span.row-main', title, sub), chip);
    el.style.setProperty('--sev-color', colour(ev.id));
    return { el, update(n) {
      ev = n;
      const p = ev.params, st = (tryQuery(game.sim, 'epidemic.core', 'status', undefined, null) || []).find((x) => x.pathogenId === p.pathogenId);
      setText(title, `${(typeof p.pathogenName === 'object' ? L(p.pathogenName) : '') || nameOf(game.sim, p.pathogenId) || p.pathogenName || L(EVENT_TYPES.epidemic.label)}${p.scope ? ` – ${tx(`kit.opt.${p.scope}`, p.scope)}` : ''}`);
      const parts = [];
      if (p.activeCases != null) parts.push(t('epidemic.active', { n: fmtCompact(Math.floor(p.activeCases)) }));
      if (p.totalDeaths >= 1) parts.push(t('epidemic.dead', { n: fmtCompact(Math.floor(p.totalDeaths)) }));
      if (p.countriesAffected >= 1) parts.push(t('epidemic.inCountries', { n: fmtInt(p.countriesAffected) }));
      if (p.wave > 1) parts.push(t('epidemic.wave', { n: fmtInt(p.wave) }));
      if (st && st.vaccine) parts.push(st.vaccine.ready ? t('epidemic.vaccine.ready') : t('epidemic.vaccine.progress', { p: fmtPct(st.vaccine.progress) }));
      setText(sub, parts.join(' · '));
      const r = p.rEff;
      chip.hidden = r == null;
      if (r != null) setChip(chip, t('epidemic.r', { v: fmtNum(r, 2) }), r > 1.05 ? 'chip--bad' : r < 0.95 ? 'chip--good' : 'chip--warn');
    } };
  } });

  // the curves of the three largest epidemics share one chart; the series are resolved at draw time
  let shown = [];
  const ongoing = (sim, c) => activeOf(sim, (e) => e.type === 'epidemic' && (c < 0 || e.country === c || (e.countries && e.countries[c] > 0) || (tryQuery(sim, 'epidemic.core', 'country', { country: c }, null) || { pathogens: [] }).pathogens.some((p) => p.eventId === e.id)));
  const waves = [0, 1, 2].map((i) => ({ label: '', get: () => weekly(shown[i]) }));
  const waveChart = chartCard({ title: t('epidemic.chartWaves'), series: waves });
  waveChart.el.querySelector('.legend').remove();
  const chInf = chartCard({ title: t('epidemic.chartInf'), series: [{ label: '', color: '#5fd0a0', get: (s) => s.metrics.series('infectious') }] });
  const chDead = chartCard({ title: t('epidemic.chartDead'), small: true, series: [{ label: '', color: '#ff7a5c', get: (s) => s.metrics.series('deathsEpi') }] });
  const chNew = chartCard({ title: t('epidemic.chartNew'), series: [{ label: '', color: '#5fd0a0', get: (s, c) => { const x = tryQuery(s, 'epidemic.core', 'history', { country: c }, null); return x && x.cases.length ? { ticks: x.cases.map((_, i) => (x.firstDay + i) * 24), values: x.cases } : null; } }] });
  const chPrev = chartCard({ title: t('epidemic.chartPrev'), small: true, format: (v) => fmtPct(v, v && v < 0.1 ? 2 : 0), series: [{ label: '', color: '#5fd0a0', get: (s, c) => s.metrics.countrySeries('epiPrev', c) }] });
  const chHosp = chartCard({ title: t('epidemic.chartHosp'), small: true, format: (v) => fmtPct(v), series: [{ label: '', color: '#f2c14e', get: (s, c) => (c < 0 ? s.metrics.series('hospitalLoad') : s.metrics.countrySeries('hospitalLoad', c)) }] });
  const chNpi = chartCard({ title: t('epidemic.chartNpi'), small: true, yMax: 1, format: (v) => fmtPct(v), series: [{ label: '', color: '#b58cf0', get: (s, c) => (c < 0 ? s.metrics.series('epidemic.meanNpi') : s.metrics.countrySeries('npi', c)) }] });

  const one = (col) => (s, c) => (c >= 0 ? s.countries[col][c] : popMean(s, col));
  const protection = meterList([
    { label: t('epidemic.immunity'), icon: 'shield-check', get: one('immunity') },
    { label: t('epidemic.vaccinated'), icon: 'syringe', get: one('vaccinated') },
    { label: t('epidemic.hospLoad'), icon: 'hospital', invert: true, get: (s, c) => { const cap = val(c, 'hospCap'); return cap > 0 ? val(c, 'hospLoad') / cap : 0; } },
  ]);
  const measures = meterList([
    { label: t('epidemic.npi'), icon: 'shield-alert', get: one('npi') },
    { label: t('epidemic.travel'), icon: 'plane', get: one('travel') },
  ]);
  // these are levels, not grades: no warning colours
  for (const m of [...protection.el.querySelectorAll('.ps-meter')].slice(0, 2).concat([...measures.el.children])) m.classList.add('is-neutral');
  const control = h('p.dim');
  const orders = h('div.list');
  const orderSec = section(t('epidemic.order'), orders);
  let cards = [];

  const most = rankList({ empty: t('epidemic.noneMost') }), load = rankList({ empty: t('epidemic.noneLoad') }), dead = rankList({ empty: t('epidemic.noneDead') });
  const mostSec = section(t('epidemic.most'), most.el), loadSec = section(t('epidemic.load'), load.el), deadSec = section(t('epidemic.dead2'), dead.el);
  const scope = scopeBar(ctx, () => { buildOrders(); update(true); });
  add(root, scope.el, layers.el, hint, section(t('epidemic.overview'), stats.el, chInf.el, chNew.el, chPrev.el, chDead.el), section(t('epidemic.pathogens'), epidemics.el, waveChart.el),
    section(t('epidemic.protection'), protection.el, chHosp.el), section(t('epidemic.measures'), measures.el, control, chNpi.el), orderSec, mostSec, loadSec, deadSec);

  function buildOrders() {
    const c = scope.value, role = effectiveConfig(game.sim).player;
    orders.textContent = '';
    cards = [];
    if (c >= 0 && (!role || (role.kind === 'country' && role.id === c))) {
      for (const cmd of commandCatalogue(game.sim)) if (cmd.target === 'country' && /^(epi|health):/.test(cmd.type)) { const card = commandCard(ctx, cmd, () => c, { budget: () => game.sim.countries.budget[c] }); cards.push(card); orders.append(card.el); }
    }
    orderSec.hidden = !cards.length;
  }

  const quick = gate(400), slow = gate(1000);
  function update(force) {
    const sim = game.sim, c = scope.value, world = c < 0;
    if (quick(force)) {
      const list = ongoing(sim, c);
      shown = list.filter((e) => weekly(e)).slice(0, 3);
      shown.forEach((e, i) => { waves[i].color = colour(e.id); });
      stats.update(sim, c);
      epidemics.update(list.slice(0, 8), force);
      waveChart.el.hidden = !shown.length;
      if (shown.length) waveChart.update(sim, shown.map((e) => e.id), force);
      chInf.el.hidden = chDead.el.hidden = !world;
      chNew.el.hidden = world || !tryQuery(sim, 'epidemic.core', 'history', { country: c }, null);
      chPrev.el.hidden = world || !chNew.el.hidden;
      for (const ch of [chInf, chDead, chNew, chPrev]) if (!ch.el.hidden) ch.update(sim, c, force);
      chHosp.update(sim, c, force);
      chNpi.el.hidden = world && !sim.metrics.series('epidemic.meanNpi');
      if (!chNpi.el.hidden) chNpi.update(sim, c, force);
      protection.update(sim, c); measures.update(sim, c);
      const pol = world ? null : tryQuery(sim, 'epidemic.policy', 'country', { country: c }, null);
      control.hidden = !pol;
      if (pol) setText(control, `${t(`epidemic.control.${pol.control}`)} · ${t('epidemic.compliance')}: ${fmtPct(pol.compliance)}`);
      for (const x of cards) x.update();
    }
    for (const s of [mostSec, loadSec, deadSec]) s.hidden = !world;
    if (world && slow(force)) {
      const C = sim.countries;
      most.update(countryRows(ctx, (i) => C.epiPrev[i], (v) => fmtPct(v, 2), { min: 1e-5, k: 7, sub: (i) => t('epidemic.active', { n: fmtCompact(Math.floor(C.epiPrev[i] * C.pop[i])) }), tone: (v) => (v > 0.01 ? 'bad' : 'warn') }));
      load.update(countryRows(ctx, (i) => (C.pop[i] > 2e5 ? hospRatio(sim, i) : 0), (v) => fmtPct(v), { min: 0.8, k: 5, tone: (v) => (v > 1 ? 'bad' : 'warn') }));
      dead.update(countryRows(ctx, (i) => C.deathsEpi[i], (v) => fmtCompact(Math.floor(v)), { min: 1, k: 7, sub: (i) => t('epidemic.perM', { v: fmtInt((C.deathsEpi[i] / Math.max(1, C.pop[i])) * 1e6) }), tone: () => 'bad' }));
    }
  }
  buildOrders();
  update(true);
  return { update: () => update(false), onShow: () => update(true), dispose() { for (const ch of [waveChart, chInf, chDead, chNew, chPrev, chHosp, chNpi]) ch.dispose(); layers.dispose(); } };
}

export function register(shell) {
  shell.registerPanel({ id: 'epidemic', icon: 'virus', title: { hu: 'Járványhelyzet', en: 'Epidemics' }, slot: 'left', group: 2, order: 50, mount,
    badge(ctx) { let n = 0; for (const e of ctx.game.sim.events.active) if (e.type === 'epidemic' && e.severity >= 0.2) n++; return n; } });
}
