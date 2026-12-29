// Society & economy dashboard: population, output against potential, trade, food, stability,
// displaced people; crises under way; most affected countries.

import { registerStrings, fmtNum } from '../../i18n.js';
import { t, fmtInt, fmtCompact, fmtPct, fmtUsd, tryQuery } from './common.js';
import { add, section, statGrid, meterList, chartCard, pctAxis, numAxis, layerButtons, eventList, rankList, countryRows, activeOf, gate, scopeBar, sumOf, popMean } from './layers.js';

registerStrings('society', {
  hu: {
    people: 'Emberek', pop: 'Népesség', deaths: 'Halálos áldozat', displaced: 'Otthonát elhagyta', injured: 'Ellátandó sérült', loss: 'Anyagi kár', share: 'a népesség {p}-a', total: 'összesen',
    economy: 'Gazdaság', gdp: 'Kibocsátás (GDP)', gap: 'Elmaradás', gapNote: 'a zavartalan szinttől', trade: 'Kereskedelem', price: 'Élelmiszerár-index', normal: 'megszokott: {v}', budget: 'Vészhelyzeti keret', stock: 'Élelmiszerkészlet', days: '{n} nap',
    gdpChart: 'Kibocsátás a potenciál arányában', foodChart: 'Kereskedelem és élelmiszerárak (1 = megszokott)', dispChart: 'Otthonukat elhagyni kényszerülők', tradeS: 'kereskedelem', priceS: 'élelmiszerárak',
    state: 'Társadalmi állapot', food: 'Élelmiszer-biztonság', stability: 'Stabilitás', trust: 'Bizalom a hatóságokban', labor: 'Munkaerő', agri: 'Mezőgazdaság', tradeC: 'Kereskedelem',
    crises: 'Társadalmi és gazdasági válságok', none: 'Jelenleg nincs társadalmi vagy gazdasági válság.',
    worstGdp: 'Legnagyobb gazdasági visszaesés', noGdp: 'Jelenleg egyetlen ország kibocsátása sem esett vissza számottevően.', worstFood: 'Legrosszabb élelmezési helyzet', noFood: 'Jelenleg egyetlen országot sem fenyeget élelmiszerhiány.', mostDisp: 'Legtöbb otthonát elhagyó ember', noDisp: 'Jelenleg senki sem kényszerül otthona elhagyására.', mostDead: 'Legtöbb áldozat', noDead: 'Még egyetlen országban sincs áldozat.', unstable: 'Leginkább meggyengült stabilitás', noUnst: 'Az országok stabilitása a megszokott szinten van.',
  },
  en: {
    people: 'People', pop: 'Population', deaths: 'Deaths', displaced: 'Displaced', injured: 'Injured needing care', loss: 'Damage', share: '{p} of the population', total: 'in total',
    economy: 'Economy', gdp: 'Output (GDP)', gap: 'Shortfall', gapNote: 'from undisturbed output', trade: 'World trade', price: 'Food price index', normal: 'normal: {v}', budget: 'Emergency funds', stock: 'Food reserves', days: '{n} days',
    gdpChart: 'Output relative to potential', foodChart: 'Trade and food prices (1 = normal)', dispChart: 'Displaced people', tradeS: 'trade', priceS: 'food prices',
    state: 'State of society', food: 'Food security', stability: 'Stability', trust: 'Trust in authorities', labor: 'Workforce', agri: 'Agriculture', tradeC: 'Trade',
    crises: 'Societal & economic crises', none: 'No societal or economic crisis at the moment.',
    worstGdp: 'Deepest economic downturn', noGdp: 'No country\'s output has fallen noticeably at the moment.', worstFood: 'Worst food situation', noFood: 'No country is threatened by food shortage at the moment.', mostDisp: 'Most displaced people', noDisp: 'Nobody is displaced at the moment.', mostDead: 'Most deaths', noDead: 'No deaths in any country yet.', unstable: 'Most weakened stability', noUnst: 'The stability of countries is at its usual level.',
  },
});

function mount(root, ctx) {
  const { game } = ctx;
  const K = () => game.sim.countries;
  const val = (c, col) => (c >= 0 ? K()[col][c] : sumOf(K()[col]));
  const ratio = (c) => { const p = val(c, 'gdpPot'); return p > 0 ? val(c, 'gdp') / p : 1; };
  const econ = (s, c) => (c >= 0 ? tryQuery(s, 'society.economy', 'status', { country: c }, null) : null);
  const layers = layerButtons(ctx, ['economy', 'population']);
  const people = statGrid([
    { label: t('society.pop'), get: (s, c) => ({ v: fmtCompact(val(c, 'pop')) }) },
    { label: t('society.deaths'), get: (s, c) => { const v = val(c, 'deaths') + val(c, 'deathsEpi'); return { v: fmtCompact(Math.floor(v)), tone: v >= 1 ? 'bad' : '' }; } },
    { label: t('society.displaced'), get: (s, c) => { const v = val(c, 'displaced'), p = v / Math.max(1, val(c, 'pop')); return { v: fmtCompact(Math.floor(v)), note: v >= 1 ? t('society.share', { p: fmtPct(p, 2) }) : '', tone: p > 0.01 ? 'bad' : '' }; } },
    { label: t('society.injured'), get: (s, c) => ({ v: fmtCompact(Math.floor(val(c, 'injured'))) }) },
    { label: t('society.loss'), get: (s, c) => ({ v: fmtUsd(Math.floor(val(c, 'lossUsd'))), note: t('society.total') }) },
  ]);
  const economy = statGrid([
    { label: t('society.gdp'), get: (s, c) => ({ v: fmtUsd(val(c, 'gdp')) }) },
    { label: t('society.gap'), get: (s, c) => { const g = 1 - ratio(c); return { v: fmtPct(Math.max(0, g), 1), note: t('society.gapNote'), tone: g > 0.08 ? 'bad' : g > 0.02 ? 'warn' : '' }; } },
    { label: t('society.price'), get: (s) => ({ v: fmtNum(s.globals.foodPriceIndex, 2), note: t('society.normal', { v: fmtNum(1, 2) }), tone: s.globals.foodPriceIndex > 1.5 ? 'bad' : s.globals.foodPriceIndex > 1.15 ? 'warn' : '' }) },
    { label: t('society.trade'), get: (s) => ({ v: fmtPct(s.globals.tradeIndex), tone: s.globals.tradeIndex < 0.8 ? 'bad' : s.globals.tradeIndex < 0.93 ? 'warn' : '' }) },
    { label: t('society.budget'), get: (s, c) => ({ v: fmtUsd(val(c, 'budget')) }) },
    { label: t('society.stock'), get: (s, c) => { const e = econ(s, c); return { v: e && Number.isFinite(e.foodStockDays) ? t('society.days', { n: fmtInt(e.foodStockDays) }) : '–' }; } },
  ]);
  economy.el.lastChild.classList.add('ps-country-only');
  const one = (col) => (s, c) => (c >= 0 ? s.countries[col][c] : popMean(s, col));
  const state = meterList([
    { label: t('society.food'), icon: 'food', get: one('food') }, { label: t('society.stability'), icon: 'scale', get: one('stability') }, { label: t('society.trust'), icon: 'heart', get: one('trust') },
    { label: t('society.labor'), icon: 'users', get: one('labor') }, { label: t('society.agri'), icon: 'wheat', get: one('agri') }, { label: t('society.tradeC'), icon: 'container', get: one('trade') },
  ]);
  const chGdp = chartCard({ title: t('society.gdpChart'), format: pctAxis, zeroBased: false, series: [{ label: '', color: '#6cc4ff', area: false, get: (s, c) => {
    if (c >= 0) return s.metrics.countrySeries('gdpRatio', c);
    const own = s.metrics.series('economy.gdpGapPct');
    if (own) return { ticks: own.ticks, values: own.values.map((v) => 1 - v / 100) };
    const g = s.metrics.series('gdp'), pot = sumOf(s.countries.gdpPot);
    return g && pot > 0 ? { ticks: g.ticks, values: g.values.map((v) => v / pot) } : null;
  } }] });
  const chFood = chartCard({ title: t('society.foodChart'), format: numAxis, zeroBased: false, series: [
    { label: t('society.priceS'), color: '#ffb454', get: (s) => s.metrics.series('foodPriceIndex') }, { label: t('society.tradeS'), color: '#6cc4ff', get: (s) => s.metrics.series('tradeIndex') }] });
  const chDisp = chartCard({ title: t('society.dispChart'), small: true, series: [{ label: '', color: '#e06a8a', get: (s, c) => (c >= 0 ? s.metrics.countrySeries('displaced', c) : s.metrics.series('displaced')) }] });
  const crises = eventList(ctx, { empty: t('society.none') });
  const R = { gdp: rankList({ empty: t('society.noGdp') }), food: rankList({ empty: t('society.noFood') }), disp: rankList({ empty: t('society.noDisp') }), dead: rankList({ empty: t('society.noDead') }), unst: rankList({ empty: t('society.noUnst') }) };
  const ranks = [section(t('society.mostDead'), R.dead.el), section(t('society.mostDisp'), R.disp.el), section(t('society.worstGdp'), R.gdp.el), section(t('society.worstFood'), R.food.el), section(t('society.unstable'), R.unst.el)];
  const scope = scopeBar(ctx, () => update(true));
  add(root, scope.el, layers.el, section(t('society.people'), people.el, chDisp.el), section(t('society.economy'), economy.el, chGdp.el, chFood.el), section(t('society.state'), state.el), section(t('society.crises'), crises.el), ranks);

  const quick = gate(400), slow = gate(1000);
  function update(force) {
    const sim = game.sim, c = scope.value, w = game.world;
    if (quick(force)) {
      economy.el.lastChild.hidden = c < 0;
      people.update(sim, c); economy.update(sim, c); state.update(sim, c);
      chGdp.update(sim, c, force); chDisp.update(sim, c, force);
      chFood.update(sim, null, force);
      crises.update(activeOf(sim, (e) => (e.category === 'societal' || e.type === 'supply_chain_disruption') && (c < 0 || e.country === c || e.params.country === c)));
    }
    for (const r of ranks) r.hidden = c >= 0;
    if (c < 0 && slow(force)) {
      const C = sim.countries, big = (i) => C.pop[i] > 1e5;
      R.dead.update(countryRows(ctx, (i) => C.deaths[i] + C.deathsEpi[i], (v) => fmtCompact(Math.floor(v)), { min: 1, k: 7, tone: () => 'bad' }));
      R.disp.update(countryRows(ctx, (i) => C.displaced[i], (v) => fmtCompact(v), { min: 100, k: 6, sub: (i) => t('society.share', { p: fmtPct(C.displaced[i] / Math.max(1, C.pop[i]), 1) }) }));
      R.gdp.update(countryRows(ctx, (i) => (big(i) && C.gdpPot[i] > 0 ? 1 - C.gdp[i] / C.gdpPot[i] : 0), (v) => `−${fmtPct(v, 1)}`, { min: 0.01, k: 6, sub: (i) => fmtUsd(C.gdp[i]), tone: (v) => (v > 0.1 ? 'bad' : 'warn') }));
      R.food.update(countryRows(ctx, (i) => (big(i) ? 1 - C.food[i] : 0), (_, i) => fmtPct(C.food[i]), { min: 0.05, k: 6, tone: (v) => (v > 0.4 ? 'bad' : 'warn') }), { max: 1 });
      R.unst.update(countryRows(ctx, (i) => (big(i) ? 0.55 + 0.4 * w.resilience[i] - C.stability[i] : 0), (_, i) => fmtPct(C.stability[i]), { min: 0.04, k: 5, tone: (v) => (v > 0.2 ? 'bad' : 'warn') }), { max: 0.6 });
    }
  }
  update(true);
  return { update: () => update(false), onShow: () => update(true), dispose() { for (const ch of [chGdp, chFood, chDisp]) ch.dispose(); layers.dispose(); } };
}

export function register(shell) {
  shell.registerPanel({ id: 'society', icon: 'people', title: { hu: 'Társadalom és gazdaság', en: 'Society & economy' }, slot: 'left', group: 2, order: 60, mount });
}
