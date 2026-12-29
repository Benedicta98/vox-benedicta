// Inspector (right slot): the current selection — a country, city, event, volcano or point —
// with live values, small charts, relevant measures, "zoom here" and the local view.

import { h, clear, setText } from '../dom.js';
import { iconSvg } from '../icons.js';
import { registerStrings, fmtNum } from '../../i18n.js';
import { t, L, fmtInt, fmtCompact, fmtPct, fmtUsd, placeName, placeText, countryName, eventTitle, eventTypeLabel, commandCatalogue, tryQuery, EVENT_TYPES } from './common.js';
import { add, section, statGrid, liveKv, meterList, chartCard, pctAxis, eventList, rankList, cityRows, activeOf, gate, goCity, goCountry, hospRatio, effectiveConfig, fmtAuto, tx } from './layers.js';
import { commandCard, threatsFor, threatList, alertText } from './crisis.js';
import { eventDetail } from './events.js';
import { openToolbox } from './toolbox.js';
import { degC } from './weather.js';

registerStrings('inspector', {
  hu: {
    kind: { country: 'Ország', city: 'Város', event: 'Esemény', volcano: 'Vulkán', point: 'Kijelölt pont' }, capital: 'főváros',
    close: 'Bezárás', fold: 'Összecsukás', unfold: 'Kinyitás', zoom: 'Ráközelítés', local: 'Helyi nézet', here: 'Esemény indítása itt', erupt: 'Kitörés indítása',
    pop: 'Népesség', deaths: 'Halálos áldozat', injured: 'Ellátandó sérült', displaced: 'Otthonát elhagyta', evacuated: 'Kitelepítve', damage: 'Épületkár', alert: 'Riasztás', gdp: 'Kibocsátás', gdpNote: 'a lehetséges {p}-a', hosp: 'Kórházi terhelés', epi: 'Fertőzött arány', loss: 'Anyagi kár', budget: 'Vészhelyzeti keret',
    services: 'Ellátottság', power: 'Áram', comms: 'Távközlés', water: 'Víz', transport: 'Közlekedés', health: 'Kórházak',
    society: 'Társadalom', stability: 'Stabilitás', trust: 'Bizalom', food: 'Élelmiszer-biztonság', governance: 'Kormányzás',
    chGdp: 'Kibocsátás a potenciálhoz képest', chEpi: 'Fertőzött arány', chHosp: 'Kórházi terhelés', trends: 'Alakulás', events: 'Események itt', threats: 'Közeledő veszélyek', noEvents: 'Itt most nincs aktív esemény.', measures: 'Intézkedések', worst: 'Leginkább sújtott városok',
    facts: 'Adatok', area: 'Terület', capitalCity: 'Főváros', continent: 'Földrész', elev: 'Tengerszint feletti magasság', depth: 'Tengermélység', coords: 'Koordináták', nearest: 'Legközelebbi város', country: 'Ország', temp: 'Hőmérséklet', rain: 'Csapadék', wind: 'Szél', soil: 'Talajnedvesség', flood: 'Elöntés', fire: 'Égő terület', ash: 'Hamulerakódás', shake: 'Rengés erőssége', contam: 'Szennyezettség', km: '{v} km', volcKind: 'Típus', restless: 'Állapot', quiet: 'nyugodt', player: 'a te hatásköröd', kindV: { stratovolcano: 'rétegvulkán', shield: 'pajzsvulkán', caldera: 'kaldera', volcano: 'vulkán', submarine: 'tenger alatti', cinder: 'salakkúp' },
    continents: { Europe: 'Európa', Asia: 'Ázsia', Africa: 'Afrika', 'North America': 'Észak-Amerika', 'South America': 'Dél-Amerika', Oceania: 'Óceánia', Antarctica: 'Antarktisz' },
  },
  en: {
    kind: { country: 'Country', city: 'City', event: 'Event', volcano: 'Volcano', point: 'Selected point' }, capital: 'capital',
    close: 'Close', fold: 'Collapse', unfold: 'Expand', zoom: 'Zoom here', local: 'Local view', here: 'Start an event here', erupt: 'Start an eruption',
    pop: 'Population', deaths: 'Deaths', injured: 'Injured needing care', displaced: 'Displaced', evacuated: 'Evacuated', damage: 'Building damage', alert: 'Alert', gdp: 'Output', gdpNote: '{p} of potential', hosp: 'Hospital load', epi: 'Share infected', loss: 'Damage', budget: 'Emergency funds',
    services: 'Service levels', power: 'Electricity', comms: 'Communications', water: 'Water', transport: 'Transport', health: 'Hospitals',
    society: 'Society', stability: 'Stability', trust: 'Trust', food: 'Food security', governance: 'Governance',
    chGdp: 'Output relative to potential', chEpi: 'Share infected', chHosp: 'Hospital load', trends: 'Trends', events: 'Events here', threats: 'Approaching threats', noEvents: 'No active event here at the moment.', measures: 'Measures', worst: 'Worst-hit cities',
    facts: 'Facts', area: 'Area', capitalCity: 'Capital', continent: 'Continent', elev: 'Elevation', depth: 'Sea depth', coords: 'Coordinates', nearest: 'Nearest city', country: 'Country', temp: 'Temperature', rain: 'Rainfall', wind: 'Wind', soil: 'Soil moisture', flood: 'Flooding', fire: 'Burning area', ash: 'Ash deposit', shake: 'Shaking', contam: 'Contamination', km: '{v} km', volcKind: 'Type', restless: 'State', quiet: 'quiet', player: 'your responsibility',
  },
});

const coord = (lat, lon) => `${fmtNum(Math.abs(lat), 2)}° ${lat >= 0 ? (t('common.yes') === 'igen' ? 'É' : 'N') : (t('common.yes') === 'igen' ? 'D' : 'S')}, ${fmtNum(Math.abs(lon), 2)}° ${lon >= 0 ? (t('common.yes') === 'igen' ? 'K' : 'E') : (t('common.yes') === 'igen' ? 'Ny' : 'W')}`;

/** Is the selection something that still exists in this simulation? */
function valid(ctx, s) {
  if (!s) return false;
  const w = ctx.game.world;
  if (s.kind === 'event') return !!(ctx.game.sim && ctx.game.sim.events.get(s.id));
  if (s.kind === 'city') return !!w.cities[s.id];
  if (s.kind === 'country') return !!w.countries[s.id];
  if (s.kind === 'volcano') return !!w.volcanoes[s.id];
  return Number.isFinite(s.lat) && Number.isFinite(s.lon);
}

const ICON = { country: 'flag', city: 'building-2', volcano: 'volcano', point: 'map-pin' };
let folded = false;

function mount(root, ctx) {
  const { game } = ctx;
  const world = game.world;
  let key = '', view = null, headSet = () => {};

  function build(s) {
    if (view && view.dispose) view.dispose();
    clear(root);
    root.classList.add('ps-inspector');
    root.scrollTop = 0;
    const title = h('h2'), sub = h('div.row-sub');
    const icon = s.kind === 'event' ? (EVENT_TYPES[game.sim.events.get(s.id).type] || {}).icon : ICON[s.kind];
    const foldBtn = h('button.icon-btn', { type: 'button', onclick: () => { folded = !folded; fold(); } });
    const body = h('div.ps-insp-body');
    const fold = () => { root.classList.toggle('is-folded', folded); foldBtn.innerHTML = iconSvg(folded ? 'chevron-up' : 'chevron-down'); const l = t(folded ? 'inspector.unfold' : 'inspector.fold'); foldBtn.title = l; foldBtn.setAttribute('aria-label', l); foldBtn.setAttribute('aria-expanded', String(!folded)); };
    fold();
    root.append(h('div.ps-insp-head', h('span', { html: iconSvg(icon || 'map-pin', { size: 20 }) }), h('div.row-main', title, sub), foldBtn,
      h('button.icon-btn', { type: 'button', title: t('inspector.close'), 'aria-label': t('inspector.close'), html: iconSvg('x'), onclick: () => game.select(null) })), body);
    headSet = (a, b) => { setText(title, a); setText(sub, b); };
    const alt = s.kind === 'country' ? 3000 : s.kind === 'event' ? null : 500;
    const isGlobal = s.kind === 'event' && (EVENT_TYPES[game.sim.events.get(s.id).type] || {}).global;
    body.append(h('div.cluster',
      ctx.globe && !isGlobal ? h('button.btn.btn--sm', { type: 'button', html: iconSvg('locate', { size: 14 }), onclick: () => {
        const ev = s.kind === 'event' ? game.sim.events.get(s.id) : null;
        if (game.view === 'local') game.setView('globe');
        if (ev) game.focus(ev.lat, ev.lon, Math.max(300, Math.min(4000, (ev.radiusKm || 200) * 2.5)), { eventId: ev.id }); else game.focus(s.lat, s.lon, alt);
      } }, t('inspector.zoom')) : null,
      ctx.local && !isGlobal ? h('button.btn.btn--sm.btn--primary', { type: 'button', html: iconSvg('video', { size: 14 }), onclick: () => game.setView('local') }, t('inspector.local')) : null,
      s.kind !== 'event' ? h('button.btn.btn--sm', { type: 'button', html: iconSvg('zap', { size: 14 }), onclick: () => openToolbox(ctx, s.kind === 'volcano' ? { type: 'volcanic_eruption', lat: s.lat, lon: s.lon, params: { volcanoId: s.id } } : { lat: s.lat, lon: s.lon }) }, t(s.kind === 'volcano' ? 'inspector.erupt' : 'inspector.here')) : null,
    ));
    view = ({ city: cityView, country: countryView, event: eventView, volcano: volcanoView }[s.kind] || pointView)(body, s);
    view.update(true);
  }

  // the commands of a target, unless the player's role puts it out of reach
  function measures(target, id, countryId) {
    const role = effectiveConfig(game.sim).player;
    const allowed = (c) => {
      if (!role) return true;
      if (c.roles && !c.roles.includes(role.kind)) return false;
      if (role.kind === 'org') return target === 'country' && c.type !== 'epi:setPolicy';
      if (role.kind === 'city') return target === 'city' && id === role.id;
      return c.type === 'crisis:sendAid' ? countryId !== role.id : countryId === role.id;
    };
    const list = commandCatalogue(game.sim).filter((c) => c.target === target && allowed(c));
    if (!list.length) return null;
    const cards = list.map((c) => commandCard(ctx, c, () => id, { budget: () => (countryId >= 0 ? game.sim.countries.budget[countryId] : null) }));
    return { el: h('details.ps-measures', h('summary', h('h4', t('inspector.measures')), h('span.chip', fmtInt(cards.length))), h('div.list', cards.map((c) => c.el))), update() { for (const c of cards) c.update(); } };
  }

  const SYS = [['power', 'power'], ['comms', 'comms'], ['water', 'water'], ['transport', 'transport'], ['health', 'hospital']];

  function cityView(body, s) {
    const rec = world.cities[s.id], i = s.id, C = () => game.sim.cities;
    const role = effectiveConfig(game.sim).player;
    headSet(placeName(rec), [countryName(world, rec.country), rec.capital ? t('inspector.capital') : '', role && role.kind === 'city' && role.id === i ? t('inspector.player') : ''].filter(Boolean).join(' · '));
    const stats = statGrid([
      { label: t('inspector.pop'), get: () => ({ v: fmtCompact(C().pop[i]) }) },
      { label: t('inspector.deaths'), get: () => { const v = C().deaths[i]; return { v: fmtCompact(Math.floor(v)), tone: v >= 1 ? 'bad' : '' }; } },
      { label: t('inspector.damage'), get: () => { const v = C().damage[i]; return { v: fmtPct(v), tone: v > 0.2 ? 'bad' : v > 0.03 ? 'warn' : '' }; } },
      { label: t('inspector.injured'), get: () => ({ v: fmtCompact(Math.floor(C().injured[i])) }) },
      { label: t('inspector.displaced'), get: () => ({ v: fmtCompact(Math.floor(C().displaced[i])) }) },
      { label: t('inspector.evacuated'), get: () => ({ v: fmtCompact(Math.floor(C().evacuated[i])) }) },
    ]);
    const facts = liveKv();
    const services = meterList(SYS.map(([id, icon]) => ({ label: t(`inspector.${id}`), icon, get: (sim) => sim.cities[id][i] })));
    const threats = threatList(ctx), sThreat = section(t('inspector.threats'), threats.el);
    const events = eventList(ctx, { empty: t('inspector.noEvents'), limit: 4 });
    const orders = measures('city', i, rec.country);
    add(body, stats.el, sThreat, section(t('inspector.services'), services.el), orders && orders.el, section(t('inspector.events'), events.el), section(t('inspector.facts'), facts.el,
      h('button.btn.btn--sm', { type: 'button', onclick: () => goCountry(ctx, rec.country) }, countryName(world, rec.country))));
    return { update(force) {
      const sim = game.sim;
      stats.update(sim); services.update(sim);
      const th = threatsFor(sim, (c) => c === i);
      sThreat.hidden = !th.length; threats.update(th.slice(0, 4), force);
      events.update(activeOf(sim, (e) => e.hits && Object.values(e.hits).some((x) => x[i] !== undefined)));
      facts.set([[t('inspector.alert'), alertText(C().alert[i])], ...weatherRows(sim, world.cityCell[i]), [t('inspector.elev'), `${fmtInt(rec.elev)} m`], [t('inspector.coords'), coord(rec.lat, rec.lon)]]);
      if (orders) orders.update();
    } };
  }

  function countryView(body, s) {
    const rec = world.countries[s.id], i = s.id, K = () => game.sim.countries;
    const role = effectiveConfig(game.sim).player;
    headSet(placeName(rec), [tx(`inspector.continents.${rec.continent}`, rec.continent), role && role.kind === 'country' && role.id === i ? t('inspector.player') : ''].filter(Boolean).join(' · '));
    const stats = statGrid([
      { label: t('inspector.pop'), get: () => ({ v: fmtCompact(K().pop[i]) }) },
      { label: t('inspector.deaths'), get: () => { const v = K().deaths[i] + K().deathsEpi[i]; return { v: fmtCompact(Math.floor(v)), tone: v >= 1 ? 'bad' : '' }; } },
      { label: t('inspector.displaced'), get: () => ({ v: fmtCompact(Math.floor(K().displaced[i])) }) },
      { label: t('inspector.gdp'), get: () => { const r = K().gdpPot[i] > 0 ? K().gdp[i] / K().gdpPot[i] : 1; return { v: fmtUsd(K().gdp[i]), note: t('inspector.gdpNote', { p: fmtPct(r) }), tone: r < 0.9 ? 'bad' : r < 0.97 ? 'warn' : '' }; } },
      { label: t('inspector.hosp'), get: (sim) => { const r = hospRatio(sim, i); return { v: fmtPct(r), tone: r > 1 ? 'bad' : r > 0.8 ? 'warn' : '' }; } },
      { label: t('inspector.budget'), get: () => ({ v: fmtUsd(K().budget[i]) }) },
    ]);
    const services = meterList(SYS.map(([id, icon]) => ({ label: t(`inspector.${id}`), icon, get: (sim) => sim.countries[id][i] })));
    const soc = meterList([{ label: t('inspector.stability'), icon: 'scale', get: () => K().stability[i] }, { label: t('inspector.trust'), icon: 'heart', get: () => K().trust[i] }, { label: t('inspector.food'), icon: 'food', get: () => K().food[i] }]);
    const pct = (v) => fmtPct(v, v > 0 && v < 0.05 ? 1 : 0);
    const charts = [
      chartCard({ title: t('inspector.chGdp'), small: true, zeroBased: false, format: pctAxis, series: [{ label: '', color: '#6cc4ff', area: false, get: (sim) => sim.metrics.countrySeries('gdpRatio', i) }] }),
      chartCard({ title: t('inspector.chEpi'), small: true, format: pct, series: [{ label: '', color: '#5fd0a0', get: (sim) => sim.metrics.countrySeries('epiPrev', i) }] }),
    ];
    const events = eventList(ctx, { empty: t('inspector.noEvents'), limit: 5 });
    const threats = threatList(ctx), sThreat = section(t('inspector.threats'), threats.el);
    const worst = rankList(), sWorst = section(t('inspector.worst'), worst.el);
    const orders = measures('country', i, i);
    const facts = liveKv();
    facts.set([[t('inspector.capitalCity'), rec.capitalCity >= 0 ? placeName(world.cities[rec.capitalCity]) : ''], [t('inspector.area'), rec.areaKm2 ? `${fmtInt(rec.areaKm2)} km²` : ''], [t('inspector.governance'), fmtPct(game.sim.politics ? game.sim.politics(i).governance : 0)]]);
    add(body, stats.el, sThreat, section(t('inspector.events'), events.el), section(t('inspector.services'), services.el), section(t('inspector.society'), soc.el), orders && orders.el, sWorst, section(t('inspector.trends'), charts.map((c) => c.el)), section(t('inspector.facts'), facts.el));
    return { update(force) {
      const sim = game.sim, C = sim.cities;
      stats.update(sim); services.update(sim); soc.update(sim);
      const th = threatsFor(sim, (c) => world.cityCountry[c] === i);
      sThreat.hidden = !th.length; threats.update(th.slice(0, 4), force);
      events.update(activeOf(sim, (e) => e.country === i || e.params.country === i || (e.countries && e.countries[i] > 0)));
      const rows = cityRows(ctx, (c) => (world.cityCountry[c] === i ? C.damage[c] : 0), (v) => fmtPct(v, v < 0.1 ? 1 : 0), { min: 0.005, k: 5, sub: (c) => (C.deaths[c] >= 1 ? `${fmtCompact(Math.floor(C.deaths[c]))} ${t('common.deaths').toLowerCase()}` : ''), tone: (v) => (v > 0.2 ? 'bad' : 'warn') });
      sWorst.hidden = !rows.length; worst.update(rows, { max: 1 });
      for (const c of charts) c.update(sim, i, force);
      if (orders) orders.update();
    }, dispose() { for (const c of charts) c.dispose(); } };
  }

  function eventView(body, s) {
    const d = eventDetail(ctx, s.id, { header: false });
    const ev0 = game.sim.events.get(s.id);
    const orders = ev0.endTick < 0 ? measures('event', s.id, ev0.country) : null;
    add(body, d.el, orders && orders.el);
    return { update(force) { const ev = game.sim.events.get(s.id); if (!ev) return; headSet(eventTitle(game.sim, ev), eventTypeLabel(ev.type)); d.update(force); if (orders) orders.update(); } };
  }

  function weatherRows(sim, cell) {
    const F = sim.fields, out = [];
    if (sim.has('atmosphere.climate')) {
      out.push([t('inspector.temp'), degC(F.temp[cell])], [t('inspector.rain'), `${fmtNum(F.precip[cell], 1)} mm/${t('kit.unit.d')}`], [t('inspector.wind'), `${fmtNum(Math.sqrt(F.windU[cell] * F.windU[cell] + F.windV[cell] * F.windV[cell]), 1)} m/s`]);
      if (world.isLand(cell)) out.push([t('inspector.soil'), fmtPct(F.soil[cell])]);
    }
    if (F.flood[cell] > 0.05) out.push([t('inspector.flood'), `${fmtNum(F.flood[cell], 1)} m`]);
    if (F.fire[cell] > 0.001) out.push([t('inspector.fire'), fmtPct(F.fire[cell], 1)]);
    if (F.shake[cell] > 2) out.push([t('inspector.shake'), `MMI ${fmtNum(F.shake[cell], 1)}`]);
    if (F.ash[cell] > 0.1) out.push([t('inspector.ash'), `${fmtAuto(F.ash[cell])} mm`]);
    if (F.contam[cell] > 0.01) out.push([t('inspector.contam'), fmtPct(F.contam[cell])]);
    return out;
  }

  function pointView(body, s) {
    const cell = world.grid.index(s.lat, s.lon), d = world.describePlace(s.lat, s.lon);
    headSet(placeText(world, s.lat, s.lon), t('inspector.kind.point'));
    const facts = liveKv();
    const elev = world.elevationAt ? world.elevationAt(s.lat, s.lon) : world.layers.elevation[cell];
    const near = world.nearestCity(s.lat, s.lon, 1500);
    add(body, facts.el, h('div.cluster', near ? h('button.btn.btn--sm', { type: 'button', onclick: () => goCity(ctx, near.id) }, placeName(world.cities[near.id])) : null, d.country >= 0 ? h('button.btn.btn--sm', { type: 'button', onclick: () => goCountry(ctx, d.country) }, countryName(world, d.country)) : null));
    return { update() {
      facts.set([[t('inspector.coords'), coord(s.lat, s.lon)], [t(elev < 0 ? 'inspector.depth' : 'inspector.elev'), `${fmtInt(Math.abs(elev))} m`],
        near ? [t('inspector.nearest'), `${placeName(world.cities[near.id])}, ${t('inspector.km', { v: fmtInt(near.distKm) })}`] : null, ...weatherRows(game.sim, cell)]);
    } };
  }

  function volcanoView(body, s) {
    const v = world.volcanoes[s.id], cell = world.grid.index(v.lat, v.lon);
    headSet(placeName(v), [t('inspector.kind.volcano'), countryName(world, v.country)].filter(Boolean).join(' · '));
    const facts = liveKv(), events = eventList(ctx, { empty: t('inspector.noEvents') });
    add(body, facts.el, section(t('inspector.events'), events.el));
    return { update() {
      const act = (tryQuery(game.sim, 'geology.volcano', 'activity', undefined, []) || []).find((x) => x.volcanoId === s.id);
      facts.set([[t('inspector.restless'), act ? t(`common.phase.${act.phase}`) : t('inspector.quiet')], [t('inspector.volcKind'), tx(`inspector.kindV.${String(v.kind || '').toLowerCase()}`, L(v.kind))], [t('inspector.elev'), `${fmtInt(v.elev)} m`], [t('inspector.coords'), coord(v.lat, v.lon)], ...weatherRows(game.sim, cell)]);
      events.update(activeOf(game.sim, (e) => e.type === 'volcanic_eruption' && (e.params.volcanoId === s.id || (Math.abs(e.lat - v.lat) < 0.3 && Math.abs(e.lon - v.lon) < 0.3))));
    } };
  }

  const pass = gate(300);
  function update() {
    const s = game.selection;
    if (!valid(ctx, s)) return;
    const role = game.sim.config.player;
    const k = `${s.kind}|${s.id ?? ''}|${s.kind === 'point' ? `${s.lat}|${s.lon}` : ''}|${role ? role.kind + role.id : ''}`;
    if (k !== key) { key = k; build(s); return; }
    if (view && !folded && pass()) view.update(false);
  }
  const off = game.on('sim', () => { key = ''; });
  return { update, dispose() { off(); if (view && view.dispose) view.dispose(); } };
}

export function register(shell, ctx) {
  shell.registerPanel({ id: 'inspector', icon: 'info', title: { hu: 'Kijelölés', en: 'Selection' }, slot: 'right', group: 1, order: 10, visible: (c) => valid(c, c.game.selection), mount });
  // an event id of the previous game means nothing in a new one
  ctx.game.on('sim', ({ reason }) => { if ((reason === 'new' || reason === 'load') && ctx.game.selection && ctx.game.selection.kind === 'event') ctx.game.select(null); });
}
