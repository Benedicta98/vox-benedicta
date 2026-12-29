// Weather & climate dashboard: planetary climate state, extremes on the map right now,
// ongoing atmospheric events, temperature anomalies by city.

import { h, setText } from '../dom.js';
import { registerStrings, fmtNum } from '../../i18n.js';
import { t, fmtInt, fmtCompact, fmtPct, countryName, placeText, tryQuery } from './common.js';
import { add, section, statGrid, chartCard, layerButtons, eventList, rankList, cityRows, activeOf, gate, go, scopeBar } from './layers.js';

registerStrings('weather', {
  hu: {
    climate: 'Éghajlat', extremes: 'Szélsőségek most', events: 'Időjárási események', anomalies: 'Legnagyobb hőmérsékleti eltérés a megszokottól',
    anom: 'Globális eltérés', anomNote: 'a kezdethez képest', warming: 'Üvegházhatás', cooling: 'Aeroszolos hűtés', coolingNote: 'por és hamu a légkörben', sun: 'Napfény', sunNote: 'a megszokotthoz képest', sea: 'Tengerszint', enso: 'El Niño-index', nino: 'El Niño', nina: 'La Niña', neutral: 'semleges',
    chart: 'Globális hőmérsékleti eltérés (°C)', hottest: 'Legmelegebb', coldest: 'Leghidegebb', wettest: 'Legcsapadékosabb', windiest: 'Legszelesebb',
    burning: 'Égő terület', flooded: 'Elöntött terület', dry: 'Kiszáradt talaj', snow: 'Hóval borított', ofLand: 'a szárazföld {p}-a', mmday: '{v} mm/nap', ms: '{v} m/s',
    noClimate: 'Az éghajlati modell nem fut, ezért nincs hőmérsékleti és csapadékadat.', country: 'Országos átlagok', meanTemp: 'Középhőmérséklet', rain: 'Csapadék', soil: 'Talajnedvesség', crop: 'Terménykárosodás',
    none: 'Jelenleg nincs időjárási esemény.', noAnom: 'Jelenleg egyetlen városban sincs számottevő eltérés.',
  },
  en: {
    climate: 'Climate', extremes: 'Extremes now', events: 'Weather events', anomalies: 'Largest departures from normal temperature',
    anom: 'Global anomaly', anomNote: 'since the start', warming: 'Greenhouse warming', cooling: 'Aerosol cooling', coolingNote: 'dust and ash in the air', sun: 'Sunlight', sunNote: 'relative to normal', sea: 'Sea level', enso: 'El Niño index', nino: 'El Niño', nina: 'La Niña', neutral: 'neutral',
    chart: 'Global temperature anomaly (°C)', hottest: 'Hottest', coldest: 'Coldest', wettest: 'Wettest', windiest: 'Windiest',
    burning: 'Burning area', flooded: 'Flooded area', dry: 'Dried-out soil', snow: 'Snow-covered', ofLand: '{p} of the land', mmday: '{v} mm/day', ms: '{v} m/s',
    noClimate: 'The climate model is not running, so there are no temperature and rainfall data.', country: 'National averages', meanTemp: 'Mean temperature', rain: 'Rainfall', soil: 'Soil moisture', crop: 'Crop stress',
    none: 'No weather event at the moment.', noAnom: 'No city departs noticeably from normal at the moment.',
  },
});

export const signed = (v, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmtNum(Math.abs(v), d)}`;
export const degC = (v, d = 1) => `${v < 0 ? '−' : ''}${fmtNum(Math.abs(v), d)} °C`;
const anomC = (v, d = 1) => `${signed(v, d)} °C`;

/** Full-grid scan: extremes and affected areas. About a millisecond; run once per 1.5 s. */
function scan(sim) {
  const w = sim.world, F = sim.fields, n = w.grid.size;
  const land = w.layers.landFrac;
  const r = { hot: [-Infinity, -1], cold: [Infinity, -1], wet: [0, -1], wind: [0, -1], fire: 0, flood: 0, dry: 0, snow: 0, land: 0 };
  for (let i = 0; i < n; i++) {
    const isLand = land[i] > 128;
    const wind = F.windU[i] * F.windU[i] + F.windV[i] * F.windV[i];
    if (F.precip[i] > r.wet[0]) { r.wet[0] = F.precip[i]; r.wet[1] = i; }
    if (wind > r.wind[0]) { r.wind[0] = wind; r.wind[1] = i; }
    if (!isLand) continue;
    const a = w.grid.cellAreaKm2(i);
    r.land += a;
    if (F.temp[i] > r.hot[0]) { r.hot[0] = F.temp[i]; r.hot[1] = i; }
    if (F.temp[i] < r.cold[0]) { r.cold[0] = F.temp[i]; r.cold[1] = i; }
    if (F.fire[i] > 0) r.fire += a * F.fire[i];
    if (F.flood[i] > 0.1) r.flood += a * (land[i] / 255);
    if (F.soil[i] < 0.12) r.dry += a;
    if (F.snow[i] > 1) r.snow += a;
  }
  r.wind[0] = Math.sqrt(r.wind[0]);
  return r;
}

/** Area-weighted means over a country's cells. */
function countryMean(sim, c, field) {
  const w = sim.world, F = sim.fields[field], cells = w.countryCells[c] || [];
  let s = 0, a = 0;
  for (const i of cells) { const k = w.grid.cellAreaKm2(i); s += F[i] * k; a += k; }
  if (a > 0) return s / a;
  const rec = w.countries[c];
  return F[w.grid.index(rec.lat, rec.lon)];
}

function mount(root, ctx) {
  const { game } = ctx;
  const world = game.world;
  const layers = layerButtons(ctx, ['weather:temp', 'weather:anom', 'weather:precip', 'weather:wind', 'hazard:flood', 'hazard:fire']);
  const noClimate = h('div.note', t('weather.noClimate'));
  const climate = statGrid([
    { label: t('weather.anom'), get: (s) => ({ v: anomC(s.globals.globalTempAnom, 2), note: t('weather.anomNote'), tone: Math.abs(s.globals.globalTempAnom) > 1 ? 'bad' : Math.abs(s.globals.globalTempAnom) > 0.4 ? 'warn' : '' }) },
    { label: t('weather.cooling'), get: (s) => ({ v: s.globals.aerosolCooling > 0.005 ? anomC(-s.globals.aerosolCooling, 2) : '0', note: t('weather.coolingNote'), tone: s.globals.aerosolCooling > 0.5 ? 'bad' : '' }) },
    { label: t('weather.sun'), get: (s) => ({ v: fmtPct(s.globals.sunlight), note: t('weather.sunNote'), tone: s.globals.sunlight < 0.9 ? 'bad' : s.globals.sunlight < 0.98 ? 'warn' : '' }) },
    { label: t('weather.sea'), get: (s) => ({ v: `${signed(s.globals.seaLevelM * 100, 1)} cm`, note: t('weather.anomNote') }) },
    { label: t('weather.enso'), get: (s) => { const v = tryQuery(s, 'atmosphere.climate', 'enso', undefined, null); return typeof v === 'number' ? { v: signed(v, 1), note: t(v > 0.5 ? 'weather.nino' : v < -0.5 ? 'weather.nina' : 'weather.neutral') } : { v: '–' }; } },
  ]);
  const chart = chartCard({ title: t('weather.chart'), format: (v) => signed(v, Math.abs(v) < 1 && v ? 2 : 1), zeroBased: false, series: [{ label: '', color: '#ff7a5c', area: false, get: (s) => s.metrics.series('globalTempAnom') }] });
  const country = statGrid([
    { label: t('weather.meanTemp'), get: (s, c) => ({ v: degC(countryMean(s, c, 'temp')), note: anomC(countryMean(s, c, 'tempAnom')) }) },
    { label: t('weather.rain'), get: (s, c) => ({ v: t('weather.mmday', { v: fmtNum(countryMean(s, c, 'precip'), 1) }) }) },
    { label: t('weather.soil'), get: (s, c) => { const v = countryMean(s, c, 'soil'); return { v: fmtPct(v), tone: v < 0.12 ? 'warn' : '' }; } },
    { label: t('weather.crop'), get: (s, c) => { const v = countryMean(s, c, 'cropStress'); return { v: fmtPct(v), tone: v > 0.3 ? 'bad' : v > 0.1 ? 'warn' : '' }; } },
  ]);
  const extremes = h('div.ps-plain');
  const spot = (label) => {
    const v = h('b.num'), where = h('span.dim');
    let cell = -1;
    const el = h('button.ps-spot', { type: 'button', onclick: () => { if (cell >= 0) { const lat = world.grid.latOf(cell), lon = world.grid.lonOf(cell); go(ctx, { kind: 'point', lat, lon }, 2500); } } }, h('span', label), v, where);
    extremes.append(el);
    return (text, i) => { el.disabled = i < 0; setText(v, text); if (i !== cell) { cell = i; setText(where, i >= 0 ? placeText(world, world.grid.latOf(i), world.grid.lonOf(i)) : ''); } };
  };
  const hot = spot(t('weather.hottest')), cold = spot(t('weather.coldest')), wet = spot(t('weather.wettest')), wind = spot(t('weather.windiest'));
  let areas = null;
  const share = (km2) => t('weather.ofLand', { p: fmtPct(areas.land > 0 ? km2 / areas.land : 0, 1) });
  const area = statGrid([
    { label: t('weather.burning'), get: () => ({ v: `${fmtCompact(areas.fire)} km²`, tone: areas.fire > 5000 ? 'bad' : areas.fire > 200 ? 'warn' : '' }) },
    { label: t('weather.flooded'), get: () => ({ v: `${fmtCompact(areas.flood)} km²`, tone: areas.flood > 50000 ? 'bad' : areas.flood > 0 ? 'warn' : '' }) },
    { label: t('weather.dry'), get: () => ({ v: `${fmtCompact(areas.dry)} km²`, note: share(areas.dry) }) },
    { label: t('weather.snow'), get: () => ({ v: `${fmtCompact(areas.snow)} km²`, note: share(areas.snow) }) },
  ]);
  const events = eventList(ctx, { empty: t('weather.none') });
  const anomalies = rankList({ empty: t('weather.noAnom') });
  const countrySec = section(t('weather.country'), country.el);
  const extremeSec = section(t('weather.extremes'), extremes, area.el);
  const scope = scopeBar(ctx, () => update(true));
  add(root, scope.el, layers.el, noClimate, countrySec, section(t('weather.climate'), climate.el, chart.el), section(t('weather.events'), events.el), extremeSec, section(t('weather.anomalies'), anomalies.el));

  const quick = gate(400), slow = gate(1500);
  function update(force) {
    const sim = game.sim, has = sim.has('atmosphere.climate'), c = scope.value;
    if (quick(force)) {
      noClimate.hidden = has;
      countrySec.hidden = c < 0 || !has;
      extremeSec.hidden = !has || c >= 0;
      climate.update(sim);
      chart.update(sim, null, force);
      if (c >= 0 && has) country.update(sim, c);
      events.update(activeOf(sim, (e) => e.category === 'atmospheric' && (c < 0 || e.country === c || (e.countries && e.countries[c] > 0))));
    }
    if (slow(force) && has) {
      if (c < 0) {
        areas = scan(sim);
        hot(degC(areas.hot[0]), areas.hot[1]); cold(degC(areas.cold[0]), areas.cold[1]);
        wet(t('weather.mmday', { v: fmtInt(areas.wet[0]) }), areas.wet[1]); wind(t('weather.ms', { v: fmtInt(areas.wind[0]) }), areas.wind[1]);
        area.update(sim);
      }
      const A = sim.fields.tempAnom, T = sim.fields.temp, cell = world.cityCell;
      const rows = cityRows(ctx, (i) => (c < 0 || world.cityCountry[i] === c ? Math.abs(A[cell[i]]) : 0), (_, i) => anomC(A[cell[i]]), { min: 1.5, sub: (i) => `${countryName(world, world.cityCountry[i])} · ${degC(T[cell[i]])}` });
      anomalies.update(rows.map((r) => ({ ...r, tone: r.text.startsWith('−') ? 'cold' : 'bad' })), { max: 20 });
    } else if (!has) anomalies.update([]);
  }
  update(true);
  return { update: () => update(false), onShow: () => update(true), dispose() { chart.dispose(); layers.dispose(); } };
}

export function register(shell) {
  shell.registerPanel({ id: 'weather', icon: 'cloud-sun', title: { hu: 'Időjárás és éghajlat', en: 'Weather & climate' }, slot: 'left', group: 2, order: 30, mount });
}
