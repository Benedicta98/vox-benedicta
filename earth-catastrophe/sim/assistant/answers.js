// The answers: every sentence is made from the simulation's present state (via the same fact
// extraction and language packs the news desk uses). No side effects — index.js acts.

import { EVENT_TYPES } from '../core/event-types.js';
import { PACKS, makeContext } from '../news/realize.js';
import { LABEL } from '../news/channel.js';
import { cityFacts, countryFacts, eventFacts, globalFacts, chainFacts, epidemicFacts, tollOf, distanceKm } from '../news/facts.js';
import { fmtNum, fmtDec, fmtDate, fmtTime, fmtDuration, money, pctInt, quantity, tidy, sentence, capFirst, joinList } from '../news/format.js';
import { METRICS } from './lexicon.js';

const fin = (x) => (Number.isFinite(x) ? x : 0);

/** Everything the answer functions share for one question. */
export function makeTools(sim, lang) {
  const base = { world: sim.world, startEpochMs: sim.state.startEpochMs, seed: String(sim.state.seed) };
  const c = makeContext(base, lang, 'assistant'), pack = PACKS[lang], hu = lang === 'hu';
  const t = {
    sim, lang, hu, c, pack, world: sim.world,
    T: (h, e) => (hu ? h : e),
    q: (n) => quantity(n, lang), n0: (n) => fmtNum(n, lang, 0), usd: (n) => money(n, lang),
    pct: (x) => (hu ? `${pctInt(x)} százalék` : `${pctInt(x)} percent`),
    city: (id) => pack.city(c, id), country: (id) => pack.country(c, id), countryIn: (id) => pack.countryIn(c, id),
    date: (tick, style = 'full') => fmtDate(c.at(tick), lang, style),
    facts: (ev) => eventFacts(sim, ev), S: sentence, join: (l) => joinList(l, lang),
    /** the same inside a sentence */
    phrase: (ev) => lower(t, ev),
    title: (ev) => { const f = eventFacts(sim, ev, { chain: false }); return `${capFirst(pack.np(f))} ${pack.place(c, f)}`; },
    placeName: (p) => (p.kind === 'city' ? pack.city(c, p.id) : p.kind === 'country' ? pack.country(c, p.id) : (hu ? sim.world.volcanoes[p.id].nameHu : '') || sim.world.volcanoes[p.id].name),
    /** "Japán területén" / "in Japan" */
    inPlace: (p) => (p.kind === 'country' ? (hu ? `${pack.countryIn(c, p.id)} területén` : `in ${pack.countryIn(c, p.id)}`) : hu ? `${t.placeName(p)} térségében` : `in the ${t.placeName(p)} area`),
  };
  return t;
}

export const focusEventAction = (t, ev) => ({ type: 'focusEvent', id: ev.id, label: t.T('Mutasd: ', 'Show: ') + t.title(ev) });
export const focusAction = (t, p) => ({ type: 'focus', lat: p.lat, lon: p.lon, altitudeKm: p.kind === 'country' ? 3200 : p.kind === 'city' ? 700 : 400, label: t.T('Odarepülök: ', 'Fly to ') + t.placeName(p), selection: p.kind === 'volcano' ? null : { kind: p.kind, id: p.id, lat: p.lat, lon: p.lon } });

/** Active events by weight: toll first, then severity. */
export function topEvents(sim, n = 5, filter = () => true) {
  const w = (e) => Math.min(1, tollOf(e) / 1000) + e.severity;
  return sim.events.active.filter(filter).sort((a, b) => w(b) - w(a) || a.id - b.id).slice(0, n);
}

export function inCountry(sim, ev, k) {
  return ev.country === k || (ev.params && ev.params.country === k) || !!(ev.countries && ev.countries[k] !== undefined);
}

function eventsTable(t, list) {
  return {
    type: 'table', title: t.T('Aktív események', 'Active events'),
    columns: t.hu ? ['Esemény', 'Kezdete', 'Halálos áldozat', 'Otthonát elhagyta'] : ['Event', 'Since', 'Deaths', 'Displaced'],
    rows: list.map((e) => [t.title(e), t.date(e.startTick, 'day'), t.n0(tollOf(e)), t.n0(e.impact.displaced)]),
  };
}

// ---- situation ---------------------------------------------------------------------------

export function worldSituation(t) {
  const { sim, T, S } = t, g = globalFacts(sim), top = topEvents(sim);
  const out = [S(T(`${t.date(sim.tick)}, világidő szerint ${fmtTime(sim.epochMs)}`, `${t.date(sim.tick)}, ${fmtTime(sim.epochMs)} UTC`)), t.pack.board(g)];
  if (top.length) out.push(S(T(`a legsúlyosabb: ${t.join(top.slice(0, 3).map((e) => lower(t, e)))}`, `the most serious: ${t.join(top.slice(0, 3).map((e) => lower(t, e)))}`)));
  else out.push(T('Jelenleg nincs aktív esemény.', 'There is no active event at the moment.'));
  if (g.infectious >= 1000) out.push(S(T(`a fertőzőképes betegek száma ${t.q(g.infectious)}`, `${t.q(g.infectious)} people are currently infectious`)));
  if (g.trade < 0.95 || g.air < 0.95) out.push(S(T(`a világkereskedelem a szokásos ${pctInt(g.trade)} százaléka, a légiforgalom ${pctInt(g.air)} százaléka`, `world trade runs at ${pctInt(g.trade)} percent of normal, air traffic at ${pctInt(g.air)} percent`)));
  return { text: out.join(' '), blocks: top.length ? [eventsTable(t, top)] : [], actions: top.slice(0, 3).map((e) => focusEventAction(t, e)) };
}

/** Event as a phrase inside a sentence. */
const lower = (t, e) => { const f = eventFacts(t.sim, e, { chain: false }); return `${t.pack.np(f)} ${t.pack.place(t.c, f)}`; };

export function countrySituation(t, p) {
  const { sim, T, S } = t, k = p.id, f = countryFacts(sim, k), evs = topEvents(sim, 5, (e) => inCountry(sim, e, k)), out = [];
  const N = t.countryIn(k);
  out.push(S(evs.length ? T(`${N} területét jelenleg ${t.n0(evs.length)} jelentősebb esemény érinti: ${t.join(evs.map((e) => lower(t, e)))}`, `${N} is currently affected by ${t.n0(evs.length)} notable event${evs.length > 1 ? 's' : ''}: ${t.join(evs.map((e) => lower(t, e)))}`)
    : T(`${N} területén jelenleg nincs aktív esemény`, `there is no active event in ${N} at the moment`)));
  const dead = f.deaths + f.deathsEpi;
  out.push(S(dead >= 1 ? T(`a szimuláció kezdete óta ${t.n0(dead)} ember halt meg katasztrófákban és járványokban`, `${t.n0(dead)} people have died in disasters and epidemics since the start of the simulation`) : T('a szimuláció kezdete óta nem volt halálos áldozat', 'nobody has died in disasters since the start of the simulation')));
  if (f.displaced >= 1) out.push(S(T(`${t.q(f.displaced)} ember él az otthonán kívül`, `${t.q(f.displaced)} people are living away from home`)));
  out.push(S(T(`a kórházak terheltsége a kapacitás ${pctInt(f.hospRatio)} százaléka, az áramellátás ${pctInt(f.power)} százalékos, a vízellátás ${pctInt(f.water)} százalékos`, `hospitals run at ${pctInt(f.hospRatio)} percent of capacity, electricity supply is at ${pctInt(f.power)} percent and water supply at ${pctInt(f.water)} percent`)));
  if (f.infectious >= 1) out.push(S(T(`a fertőzőképes betegek száma ${t.q(f.infectious)}, a járványügyi korlátozások szigorúsága ${pctInt(f.npi)} százalék`, `${t.q(f.infectious)} people are infectious; public-health measures stand at ${pctInt(f.npi)} percent strictness`)));
  out.push(S(T(`a válságkeretben ${t.usd(f.budget)} van`, `the emergency budget holds ${t.usd(f.budget)}`)));
  return { text: out.join(' '), blocks: evs.length ? [eventsTable(t, evs)] : [], actions: [focusAction(t, p), ...evs.slice(0, 2).map((e) => focusEventAction(t, e))] };
}

export function citySituation(t, p) {
  const { sim, T, S } = t, f = cityFacts(sim, p.id), N = t.city(p.id), out = [];
  out.push(S(T(`${N} (${t.country(f.country)}): a városban ${t.q(f.pop)} ember él`, `${N}, ${t.country(f.country)}: ${t.q(f.pop)} people live in the city`)));
  out.push(S(f.damage >= 0.005 ? T(`az épületállomány károsodása ${pctInt(f.damage)} százalék`, `damage to the building stock is ${pctInt(f.damage)} percent`) : T('az épületállományban nincs számottevő kár', 'there is no significant damage to buildings')));
  const dead = cityDeaths(sim, p.id);
  if (dead >= 1) out.push(S(T(`a katasztrófák halálos áldozatainak száma a városban ${t.n0(dead)}`, `disasters have killed ${t.n0(dead)} people in the city`)));
  if (f.displaced >= 1 || f.evacuated >= 1) out.push(S(T(`otthonát elhagyta: ${t.q(f.displaced)} ember, ebből szervezetten kitelepítve: ${t.n0(f.evacuated)}`, `displaced: ${t.q(f.displaced)} people; evacuated under orders: ${t.n0(f.evacuated)}`)));
  out.push(S(T(`áram: ${pctInt(f.power)}%, víz: ${pctInt(f.water)}%, hírközlés: ${pctInt(f.comms)}%, közlekedés: ${pctInt(f.transport)}%, kórházak: ${pctInt(f.health)}%`, `power ${pctInt(f.power)}%, water ${pctInt(f.water)}%, communications ${pctInt(f.comms)}%, transport ${pctInt(f.transport)}%, hospitals ${pctInt(f.health)}%`)));
  const th = threatsTo(sim, (id) => id === p.id);
  for (const x of th.slice(0, 2)) out.push(S(T(`${t.pack.subj(t.facts(x.ev))} várhatóan ${fmtDuration(Math.max(1, x.eta - sim.tick), 'hu', 'within')} érheti el a várost`, `${t.pack.subj(t.facts(x.ev))} may reach the city within ${fmtDuration(Math.max(1, x.eta - sim.tick), 'en')}`)));
  const near = topEvents(sim, 3, (e) => (e.cityDeaths && e.cityDeaths[p.id] !== undefined) || (!(EVENT_TYPES[e.type] || {}).global && distanceKm(e, p) < Math.max(150, e.radiusKm)));
  if (near.length) out.push(S(T(`a várost érintő vagy közeli események: ${t.join(near.map((e) => lower(t, e)))}`, `events affecting or near the city: ${t.join(near.map((e) => lower(t, e)))}`)));
  return { text: out.join(' '), blocks: [], actions: [focusAction(t, p), ...near.slice(0, 2).map((e) => focusEventAction(t, e))] };
}

export function cityDeaths(sim, id) {
  let d = 0;
  for (const list of [sim.events.archive, sim.events.active]) for (const e of list) if (e.cityDeaths && e.cityDeaths[id]) d += e.cityDeaths[id];
  return Math.round(d);
}

/** Threatened cities, soonest first: [{ ev, city, eta, level }]. */
export function threatsTo(sim, test = () => true) {
  const out = [];
  for (const ev of sim.events.active) for (const x of ev.threats || []) if (x.eta >= sim.tick && test(x.city)) out.push({ ev, city: x.city, eta: x.eta, level: x.level });
  return out.sort((a, b) => a.eta - b.eta || b.level - a.level || a.city - b.city);
}

const PHASE = {
  hu: { forecast: 'előrejelzés szerint közeledik', onset: 'kibontakozóban van', peak: 'a csúcspontján van', decay: 'gyengül', recovery: 'a helyreállítás szakaszában van', ended: 'lezárult' },
  en: { forecast: 'is forecast', onset: 'is developing', peak: 'is at its peak', decay: 'is weakening', recovery: 'is in its recovery phase', ended: 'is over' },
};

export function eventSituation(t, ev) {
  const { T, S, pack, c } = t, f = t.facts(ev), out = [];
  out.push(S(`${capFirst(pack.np(f))} ${pack.place(c, f)}: ${T(`az esemény ${t.date(ev.startTick, 'on')} kezdődött, és jelenleg ${PHASE.hu[ev.phase]}`, `it began ${t.date(ev.startTick, 'on')} and ${PHASE.en[ev.phase]}`)}`));
  out.push(...pack.details(f).slice(0, 3), ...pack.impact(c, f, false).slice(0, 3), pack.worstPlaces(c, f), ...pack.threats(c, f), pack.causeLine(c, f), pack.chainLine(c, f));
  return { text: out.filter(Boolean).map(tidy).join(' '), blocks: [], actions: [focusEventAction(t, ev)] };
}

// ---- causes ------------------------------------------------------------------------------

export function explainEvent(t, ev) {
  const { sim, T, S, pack, c } = t, f = t.facts(ev), ch = chainFacts(sim, ev, 12), out = [];
  const list = ch.events;
  if (ev.causeId >= 0 && f.cause) {
    const steps = [];
    for (let e = ev; e && steps.length < 10; e = e.causeId >= 0 ? sim.events.get(e.causeId) : null) steps.unshift(e);
    out.push(S(T(`${pack.subj(f)} nem magától alakult ki, az előzménye: ${lower(t, sim.events.get(ev.causeId))}`, `${pack.subj(f)} did not arise on its own; what triggered it: ${lower(t, sim.events.get(ev.causeId))}`)));
    if (steps.length > 2) out.push(S(T(`az okok sora: ${steps.map((e) => lower(t, e)).join(' → ')}`, `the causes in order: ${steps.map((e) => lower(t, e)).join(' → ')}`)));
  } else {
    out.push(S(T(`${pack.subj(f)} ${pack.place(c, f)} a láncolat kiinduló eseménye, a szimuláció nem rögzített hozzá korábbi kiváltó eseményt`, `${pack.subj(f)} ${pack.place(c, f)} is the starting point of its chain; the simulation has recorded no earlier event behind it`)));
  }
  out.push(...pack.details(f).slice(0, 4));
  const kids = (ev.children || []).map((id) => sim.events.get(id)).filter(Boolean);
  out.push(S(kids.length ? T(`közvetlen következményei: ${t.join(kids.slice(0, 5).map((e) => lower(t, e)))}`, `its direct consequences: ${t.join(kids.slice(0, 5).map((e) => lower(t, e)))}`) : T('további eseményt eddig nem váltott ki', 'it has not triggered any further event so far')));
  if (ch.n > 1) out.push(S(T(`a teljes láncolat ${t.n0(ch.n)} eseményből áll, összesen ${t.n0(ch.deaths)} halálos áldozattal és ${t.usd(ch.lossUsd)} közvetlen kárral`, `the whole chain consists of ${t.n0(ch.n)} events with ${t.n0(ch.deaths)} deaths and ${t.usd(ch.lossUsd)} of direct damage in all`)));
  const blocks = ch.n > 1 ? [{
    type: 'table', title: T('Az okozati láncolat', 'The causal chain'), columns: t.hu ? ['Esemény', 'Kezdete', 'Kiváltója', 'Halálos áldozat'] : ['Event', 'Began', 'Triggered by', 'Deaths'],
    rows: list.map((b) => { const e = sim.events.get(b.id), by = b.causeId >= 0 ? sim.events.get(b.causeId) : null; return [t.title(e), t.date(e.startTick, 'day'), by ? t.title(by) : '–', t.n0(tollOf(e))]; }),
  }] : [];
  return { text: out.filter(Boolean).map(tidy).join(' '), blocks, actions: [focusEventAction(t, ev), ...(f.cause ? [focusEventAction(t, sim.events.get(ev.causeId))] : [])] };
}

// ---- numbers -----------------------------------------------------------------------------

export function fmtMetric(t, m, v, exact = true) {
  if (m.fmt === 'usd') return t.usd(v);
  if (m.fmt === 'pct') return `${fmtDec(v * 100, t.lang, v < 0.1 ? 1 : 0)}%`;
  if (m.fmt === 'temp') return `${v > 0 ? '+' : ''}${fmtDec(v, t.lang, 2)} °C`;
  return exact ? t.n0(v) : t.q(v);
}

/** Present value of a metric for { kind: 'world' } | place | { kind: 'event', ev }, or null if not modelled there. */
export function metricNow(t, m, scope) {
  const { sim } = t;
  if (scope.kind === 'event') {
    const f = { deaths: tollOf(scope.ev), deathsEpi: scope.ev.type === 'epidemic' ? tollOf(scope.ev) : null, displaced: scope.ev.impact.displaced, injured: scope.ev.impact.injured, lossUsd: scope.ev.impact.lossUsd, infectious: scope.ev.params.activeCases };
    return Number.isFinite(f[m.id]) ? f[m.id] : null;
  }
  if (scope.kind === 'city') {
    if (m.id === 'deaths') return cityDeaths(sim, scope.id);
    const f = cityFacts(sim, scope.id), v = { population: f.pop, displaced: f.displaced, injured: f.injured, power: f.power, water: f.water, comms: f.comms }[m.id];
    return v === undefined ? null : v;
  }
  if (scope.kind === 'country') {
    if (!m.country) return null;
    const f = countryFacts(sim, scope.id);
    if (m.id === 'gdp') return fin(sim.countries.gdp[scope.id]);
    if (m.id === 'hospitalLoad') return f.hospRatio;
    return Number.isFinite(f[m.country]) ? f[m.country] : null;
  }
  const g = globalFacts(sim), live = { deaths: g.deaths, deathsEpi: g.deathsEpi, displaced: g.displaced, lossUsd: g.lossUsd, infectious: g.infectious, population: g.pop, activeEvents: g.activeEvents, hospitalLoad: g.hospRatio, tradeIndex: g.trade, airTrafficIndex: g.air, foodPriceIndex: g.foodPrice, globalTempAnom: g.tempAnom }[m.id];
  if (live !== undefined) return live;
  const s = sim.metrics.series(m.id);
  return s && s.values.length ? s.values[s.values.length - 1] : null;
}

/** Series for a chart: world or one country. */
export function metricSeries(t, m, scope) {
  const { sim } = t;
  if (scope.kind === 'country') return m.country && sim.metrics.countryNames().includes(m.country) ? sim.metrics.countrySeries(m.country, scope.id) : null;
  const s = scope.kind === 'world' ? sim.metrics.series(m.id) : null;
  return s && s.values.length ? s : null;
}

export function valueAt(series, tick) {
  if (!series || !series.values.length || tick < series.ticks[0]) return null;
  let i = 0;
  while (i + 1 < series.ticks.length && series.ticks[i + 1] <= tick) i++;
  return { tick: series.ticks[i], value: series.values[i] };
}

export function numbers(t, metrics, scope, tick = null) {
  const { sim, T, S } = t, out = [], actions = [];
  const where = scope.kind === 'world' ? T('világszerte', 'worldwide') : scope.kind === 'event' ? lower(t, scope.ev) : t.inPlace(scope);
  for (const m of metrics.slice(0, 3)) {
    const name = scope.kind !== 'world' && m.huLocal ? T(m.huLocal, m.enLocal) : t.hu ? m.hu : m.en;
    if (m.world === false && scope.kind === 'world') { out.push(T(`Ezt országonként tartja nyilván a szimuláció (${name}), ezért nevezz meg egy országot is.`, `The simulation keeps this per country (${name}), so please name a country as well.`)); continue; }
    if (m.id === 'globalTempAnom' && scope.kind === 'city') {
      const cell = t.world.cityCell[scope.id], v = (x) => fmtDec(x, t.lang, 1), an = fin(sim.fields.tempAnom[cell]);
      out.push(S(T(`a hőmérséklet ${t.inPlace(scope)} ${v(fin(sim.fields.temp[cell]))} °C, az eltérés a szokásostól ${an > 0 ? '+' : ''}${v(an)} °C`, `the temperature ${t.inPlace(scope)} is ${v(fin(sim.fields.temp[cell]))} °C, ${an > 0 ? '+' : ''}${v(an)} °C from normal`)));
      continue;
    }
    if (m.id === 'lossUsd' && scope.kind === 'city') { out.push(S(T(`pénzösszeget városokra bontva nem vezet a szimuláció; ${t.city(scope.id)} épületállományának károsodása ${pctInt(sim.cities.damage[scope.id])} százalék`, `the simulation keeps no money figure per city; damage to the building stock of ${t.city(scope.id)} is ${pctInt(sim.cities.damage[scope.id])} percent`))); continue; }
    if (tick !== null && tick < sim.tick - 12) {
      const v = tick < 0 ? null : valueAt(metricSeries(t, m, scope), tick);
      out.push(S(v ? T(`${name}, ${where}, ${t.date(v.tick, 'on')}: ${fmtMetric(t, m, v.value)}`, `${name}, ${where}, ${t.date(v.tick, 'on')}: ${fmtMetric(t, m, v.value)}`)
        : T(`${name}: erre a napra nincs mentett adatsor (${where})`, `${name}: there is no recorded series for that day (${where})`)));
      continue;
    }
    const v = metricNow(t, m, scope);
    if (v === null) { out.push(S(T(`${name}: ezt az adatot a szimuláció itt nem követi (${where})`, `${name}: the simulation does not track this figure here (${where})`))); continue; }
    out.push(S(T(`${name} (${where}): ${fmtMetric(t, m, v)}`, `${name} (${where}): ${fmtMetric(t, m, v)}`)));
    if (m.id === 'deaths' && scope.kind === 'world') { const e = globalFacts(sim).deathsEpi; if (e >= 1) out.push(S(T(`ezen felül a járványok ${t.n0(e)} ember életét követelték`, `on top of that, epidemics have claimed ${t.n0(e)} lives`))); }
    if (m.id === 'deaths' && scope.kind === 'country') { const e = countryFacts(sim, scope.id).deathsEpi; if (e >= 1) out.push(S(T(`ezen felül a járványok ${t.n0(e)} ember életét követelték`, `on top of that, epidemics have claimed ${t.n0(e)} lives`))); }
    const s = metricSeries(t, m, scope), week = s ? valueAt(s, sim.tick - 168) : null;
    if (week && week.value !== v && m.fmt === 'int') out.push(S(T(`egy héttel korábban ${fmtMetric(t, m, week.value)} volt`, `a week earlier it was ${fmtMetric(t, m, week.value)}`)));
  }
  if (scope.kind === 'event') actions.push(focusEventAction(t, scope.ev)); else if (scope.kind !== 'world') actions.push(focusAction(t, scope));
  return { text: `${out.join(' ')} ${S(T(`az adat a szimuláció állapota: ${t.date(sim.tick)}`, `figures as simulated on ${t.date(sim.tick)}`))}`, blocks: [], actions };
}

/** Countries ranked by a metric. */
export function ranking(t, m, n = 8) {
  const { sim, world, T } = t, rows = [];
  for (let i = 0; i < world.countries.length; i++) { const v = metricNow(t, m, { kind: 'country', id: i }); if (v !== null && v > 0) rows.push([i, v]); }
  const low = ['power', 'water', 'comms', 'food', 'stability', 'vaccinated'].includes(m.id);
  rows.sort((a, b) => (low ? a[1] - b[1] : b[1] - a[1]) || a[0] - b[0]);
  const top = rows.slice(0, n), name = t.hu ? m.hu : m.en;
  if (!top.length) return { text: t.S(T(`${name}: egyetlen országban sincs nullánál nagyobb érték`, `${name}: no country has a value above zero`)), blocks: [], actions: [] };
  return {
    text: t.S(T(`${name} szerint az első helyen: ${t.country(top[0][0])} (${fmtMetric(t, m, top[0][1])})`, `ranked by ${name}, first is ${t.country(top[0][0])} (${fmtMetric(t, m, top[0][1])})`)),
    blocks: [{ type: 'table', title: capFirst(name), columns: t.hu ? ['Ország', 'Érték'] : ['Country', 'Value'], rows: top.map(([i, v]) => [t.country(i), fmtMetric(t, m, v)]) }],
    actions: [focusAction(t, { kind: 'country', id: top[0][0], lat: world.countries[top[0][0]].lat, lon: world.countries[top[0][0]].lon })],
  };
}

export function chart(t, metrics, scopes) {
  const { T } = t, blocks = [], missing = [];
  for (const m of metrics.slice(0, 3)) {
    const series = [];
    for (const s of scopes) {
      const x = metricSeries(t, m, s), label = s.kind === 'world' ? T('Világ', 'World') : t.placeName(s);
      if (x && x.values.length > 1) series.push({ label, ticks: [...x.ticks], values: [...x.values] }); else missing.push(`${t.hu ? m.hu : m.en} – ${label}`);
    }
    if (series.length) blocks.push({ type: 'chart', title: capFirst(t.hu ? m.hu : m.en), series, startEpochMs: t.sim.state.startEpochMs, format: m.fmt === 'pct' ? 'pct' : m.fmt === 'usd' ? 'usd' : undefined });
  }
  const out = [];
  if (blocks.length) out.push(t.S(T(`íme a kért adatsor: ${t.join(blocks.map((b) => b.title.charAt(0).toLowerCase() + b.title.slice(1)))}`, `here is the series you asked for: ${t.join(blocks.map((b) => b.title.charAt(0).toLowerCase() + b.title.slice(1)))}`)));
  if (missing.length) out.push(t.S(T(`ehhez még nincs ábrázolható adatsor: ${t.join(missing)}. Az országos sorokat a szimuláció hetente rögzíti, városokra nem vezet idősort`, `there is no series to plot yet for: ${t.join(missing)}. Country series are recorded weekly, and none is kept for cities`)));
  return { text: out.join(' '), blocks, actions: [] };
}

export function report(t, place, ev) {
  const { sim, T } = t;
  const body = ev ? eventSituation(t, ev) : place && place.kind === 'country' ? countrySituation(t, place) : place && place.kind === 'city' ? citySituation(t, place) : worldSituation(t);
  const title = ev ? t.title(ev) : place ? t.placeName(place) : T('A világ helyzete', 'State of the world');
  const g = globalFacts(sim), top = topEvents(sim, 8, place && place.kind === 'country' ? (e) => inCountry(sim, e, place.id) : undefined);
  const items = (ev ? [] : top).map((e) => { const f = t.facts(e); return `${t.title(e)} – ${T(`halálos áldozat: ${t.n0(f.deaths)}; otthonát elhagyta: ${t.n0(f.displaced)}; kár: ${t.usd(f.lossUsd)}`, `deaths: ${t.n0(f.deaths)}; displaced: ${t.n0(f.displaced)}; damage: ${t.usd(f.lossUsd)}`)}`; });
  const sections = [{ title: T('Összefoglaló', 'Summary'), text: [body.text] }];
  if (ev) { const x = explainEvent(t, ev); sections.push({ title: T('Előzmények és következmények', 'Causes and consequences'), text: [x.text] }); }
  if (items.length) sections.push({ title: T('Aktív események', 'Active events'), items });
  const ep = sim.events.ofType('epidemic').sort((a, b) => tollOf(b) - tollOf(a))[0];
  if (ep && !ev && !place) { const e = epidemicFacts(sim, ep); sections.push({ title: T('Járványhelyzet', 'Epidemic situation'), items: [T(`összes fertőzés: ${t.n0(e.totalCases)}`, `total infections: ${t.n0(e.totalCases)}`), T(`aktív eset: ${t.n0(e.activeCases)}`, `active cases: ${t.n0(e.activeCases)}`), T(`haláleset: ${t.n0(e.totalDeaths)}`, `deaths: ${t.n0(e.totalDeaths)}`)] }); }
  if (!ev && !place) sections.push({ title: T('Világgazdaság', 'World economy'), items: t.pack.indicators(g) });
  const head = `${T('Jelentés', 'Report')}: ${title}`, note = `${LABEL[t.lang]} · ${t.date(sim.tick)}`;
  const markdown = [`# ${head}`, `*${note}*`, ...sections.flatMap((s) => [`## ${s.title}`, ...(s.text || []), ...(s.items ? [s.items.map((x) => `- ${x}`).join('\n')] : [])])].join('\n\n');
  return { text: T(`Elkészült a jelentés: ${title}.`, `The report is ready: ${title}.`), blocks: [{ type: 'report', title: head, lead: note, sections, markdown }], actions: ev ? [focusEventAction(t, ev)] : place ? [focusAction(t, place)] : [] };
}

export function compareBranches(t, timeline, metrics) {
  const { T } = t, list = metrics.length ? metrics.slice(0, 3) : METRICS.filter((m) => ['deaths', 'displaced', 'lossUsd'].includes(m.id)).reverse();
  if (!timeline || timeline.branches.length < 2) return { text: T('Egyelőre csak egy idővonal van, nincs mivel összehasonlítani. Ugorj vissza egy korábbi napra, hozz ott más döntést vagy indíts elágazást, és utána összevetem a két történetet.', 'There is only one timeline so far, so there is nothing to compare. Jump back to an earlier day, decide differently or fork there, and I will compare the two histories.'), blocks: [], actions: [{ type: 'fork', label: T('Elágazás indítása most', 'Fork the timeline now') }] };
  const res = timeline.compare(list.map((m) => m.id)), blocks = [], heads = timeline.branches.map((b) => b.sim.tick), end = Math.min(...heads);
  const rows = res.map((r, i) => [capFirst(t.hu ? list[i].hu : list[i].en), ...r.branches.map((b) => { const v = valueAt(b, end); return v ? fmtMetric(t, list[i], v.value) : '–'; })]);
  blocks.push({ type: 'table', title: T(`Idővonalak ${t.date(end, 'onFull')}`, `Timelines on ${t.date(end)}`), columns: [T('Mutató', 'Measure'), ...res[0].branches.map((b) => b.name)], rows });
  res.forEach((r, i) => blocks.push({ type: 'chart', title: capFirst(t.hu ? list[i].hu : list[i].en), startEpochMs: t.sim.state.startEpochMs, series: r.branches.map((b) => ({ label: b.name, ticks: [...b.ticks], values: [...b.values] })) }));
  const vals = res[0].branches.map((b) => ({ name: b.name, v: (valueAt(b, end) || { value: 0 }).value })).sort((a, b) => a.v - b.v), lo = vals[0], hi = vals[vals.length - 1], nm = t.hu ? list[0].hu : list[0].en;
  const text = lo.v === hi.v ? T(`A ${t.n0(vals.length)} idővonal a közös utolsó napig (${t.date(end)}) azonos ebben a mutatóban: ${nm}.`, `The ${t.n0(vals.length)} timelines agree on this measure up to their last common day (${t.date(end)}): ${nm}.`)
    : T(`${t.n0(vals.length)} idővonalat vetettem össze a közös utolsó napjukon (${t.date(end)}). ${capFirst(nm)}: a legkevesebb „${lo.name}” (${fmtMetric(t, list[0], lo.v)}), a legtöbb „${hi.name}” (${fmtMetric(t, list[0], hi.v)}).`, `I compared ${t.n0(vals.length)} timelines on their last common day (${t.date(end)}). ${capFirst(nm)}: lowest in “${lo.name}” (${fmtMetric(t, list[0], lo.v)}), highest in “${hi.name}” (${fmtMetric(t, list[0], hi.v)}).`);
  return { text, blocks, actions: [] };
}

export function comparePlaces(t, places, metrics) {
  const list = metrics.length ? metrics : METRICS.filter((m) => ['deaths', 'displaced', 'lossUsd', 'hospitalLoad', 'power'].includes(m.id));
  return {
    text: t.S(t.T(`összevetés: ${t.join(places.map((p) => t.placeName(p)))}`, `comparison: ${t.join(places.map((p) => t.placeName(p)))}`)),
    blocks: [{ type: 'table', title: t.T('Összehasonlítás', 'Comparison'), columns: [t.T('Mutató', 'Measure'), ...places.map((p) => t.placeName(p))], rows: list.map((m) => [capFirst(t.hu ? m.hu : m.en), ...places.map((p) => { const v = metricNow(t, m, p); return v === null ? '–' : fmtMetric(t, m, v); })]) }],
    actions: places.slice(0, 2).map((p) => focusAction(t, p)),
  };
}
