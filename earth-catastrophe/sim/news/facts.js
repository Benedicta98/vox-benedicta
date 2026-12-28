// Fact extraction: reads the simulation and returns small, language-free records
// (numbers, ids, enums; the only strings are enum values and proper names that come from
// the simulation data itself, such as a cyclone or volcano name). Nothing here words
// anything — the realisers do that at display time.
//
// All functions are read-only with respect to the simulation.

import { EVENT_TYPES } from '../core/event-types.js';
import { bearingDeg, haversineKm } from '../core/geo.js';
import { dlog10 } from '../core/dmath.js';
import { orderOf, pow10 } from './format.js';

const R = Math.round;
const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;
const fin = (x) => (Number.isFinite(x) ? x : 0);

/** Keeps a number compact but meaningful (4 significant digits). */
function sig4(x) {
  if (!Number.isFinite(x)) return 0;
  if (x === 0) return 0;
  const p = pow10(3 - orderOf(Math.abs(x)));
  return Math.round(x * p) / p;
}

/** Catalogue parameters as plain data: finite numbers, booleans, non-empty strings. */
export function cleanParams(params) {
  const out = {};
  if (!params) return out;
  for (const k of Object.keys(params)) {
    const v = params[k];
    if (typeof v === 'number') { if (Number.isFinite(v)) out[k] = Math.abs(v) >= 1000 ? R(v) : sig4(v); }
    else if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string') { if (v) out[k] = v; }
  }
  return out;
}

/** Death toll of an event; epidemics keep theirs in params.totalDeaths. */
export function tollOf(ev) {
  const d = fin(ev.impact && ev.impact.deaths);
  const p = ev.params && typeof ev.params.totalDeaths === 'number' ? fin(ev.params.totalDeaths) : 0;
  return Math.max(d, p);
}

/** 8-wind compass index (0 = N, 1 = NE … 7 = NW) of point 2 as seen from point 1. */
export function compass8(lat1, lon1, lat2, lon2) {
  return R(bearingDeg(lat1, lon1, lat2, lon2) / 45) % 8;
}

/**
 * Where a point is, as data.
 * { lat, lon, country, city, cityDistKm, bearing, capital, cityPop, offshore, global }
 */
export function placeFacts(world, lat, lon, isGlobal = false) {
  const out = { lat: r2(fin(lat)), lon: r2(fin(lon)), country: -1, city: -1, cityDistKm: -1, bearing: -1, capital: false, cityPop: 0, offshore: false, global: !!isGlobal };
  if (isGlobal) return out;
  const d = world.describePlace(fin(lat), fin(lon));
  out.country = d.country;
  out.offshore = !!d.offshore;
  if (d.city >= 0 && world.cities[d.city]) {
    const c = world.cities[d.city];
    out.city = d.city;
    out.cityDistKm = R(d.cityDistKm);
    out.cityPop = R(c.pop);
    out.capital = !!c.capital;
    out.bearing = d.cityDistKm >= 15 ? compass8(c.lat, c.lon, lat, lon) : -1;
    // an offshore point described through a city of another country: trust the city's country
    if (out.country < 0 && c.country >= 0) out.country = c.country;
  }
  return out;
}

/** Country the event is "about": societal events name it in params.country. */
export function eventCountry(sim, ev) {
  const pc = ev.params ? ev.params.country : undefined;
  if (Number.isInteger(pc) && pc >= 0 && pc < sim.world.countries.length) return pc;
  return ev.country;
}

/** A name the simulation gives as text or as { hu, en }; anything else becomes ''. */
function nameOf(n) {
  if (typeof n === 'string') return n;
  if (n && typeof n === 'object' && (n.hu || n.en)) return { hu: String(n.hu || n.en), en: String(n.en || n.hu) };
  return '';
}

/** Display name of the subject of an event: storm name, volcano or pathogen (possibly bilingual). */
function properName(sim, ev) {
  const p = ev.params || {}, world = sim.world;
  if (ev.type === 'volcanic_eruption') {
    const v = Number.isInteger(p.volcanoId) ? world.volcanoes[p.volcanoId] : null;
    if (v) return { hu: v.nameHu || v.name, en: v.name };
    return nameOf(p.volcanoName) || nameOf(ev.name);
  }
  if (ev.type === 'epidemic') {
    const list = p.pathogenId ? sim.query('epidemic.core', 'pathogens') : null;
    const hit = Array.isArray(list) ? list.find((x) => x && x.id === p.pathogenId) : null;
    return (hit && nameOf(hit.name)) || nameOf(p.pathogenName) || nameOf(ev.name);
  }
  if (ev.type === 'tropical_cyclone') return nameOf(p.name) || nameOf(ev.name);
  return nameOf(ev.name);
}

function topCities(sim, ev, max = 3) {
  const world = sim.world;
  const out = [];
  if (ev.topCities) {
    for (const t of ev.topCities) {
      if (!world.cities[t.id]) continue;
      out.push({ city: t.id, deaths: R(fin(t.deaths)), hazard: t.hazard || '', intensity: r2(fin(t.intensity)) });
      if (out.length >= max) break;
    }
    return out;
  }
  const best = new Map();
  const hits = ev.hits || {};
  for (const hazard of Object.keys(hits)) {
    const rec = hits[hazard];
    for (const cid of Object.keys(rec)) {
      const id = +cid;
      if (!world.cities[id]) continue;
      const prev = best.get(id);
      if (!prev || rec[cid] > prev.intensity) best.set(id, { city: id, hazard, intensity: rec[cid] });
    }
  }
  const cd = ev.cityDeaths || {};
  for (const cid of Object.keys(cd)) {
    const id = +cid;
    if (!world.cities[id]) continue;
    if (!best.has(id)) best.set(id, { city: id, hazard: '', intensity: 0 });
  }
  const list = [...best.values()];
  for (const t of list) {
    t.deaths = fin(cd[t.city]);
    t.score = t.deaths * 1000 + fin(sim.cities.damage[t.city]) * fin(sim.cities.pop[t.city]);
  }
  list.sort((a, b) => b.score - a.score || b.intensity - a.intensity || a.city - b.city);
  for (const t of list.slice(0, max)) {
    if (t.score <= 0 && out.length > 0) break;
    out.push({ city: t.city, deaths: R(t.deaths), hazard: t.hazard, intensity: r2(t.intensity) });
  }
  return out;
}

function topCountries(sim, ev, max = 3) {
  const rec = ev.countries || {};
  const list = [];
  for (const k of Object.keys(rec)) {
    const id = +k;
    if (sim.world.countries[id] && rec[k] >= 0.5) list.push({ country: id, deaths: R(rec[k]) });
  }
  list.sort((a, b) => b.deaths - a.deaths || a.country - b.country);
  return list.slice(0, max);
}

function threatList(sim, ev, max = 5) {
  const world = sim.world;
  const src = Array.isArray(ev.threats) ? ev.threats : [];
  const list = [];
  for (const t of src) {
    if (!t || !world.cities[t.city]) continue;
    const etaH = R(fin(t.eta) - sim.tick);
    if (etaH < 0) continue;
    list.push({ city: t.city, etaH, level: r2(fin(t.level)), hazard: t.hazard || '', w: fin(t.level) * dlog10(10 + world.cities[t.city].pop) });
  }
  list.sort((a, b) => b.w - a.w || a.etaH - b.etaH || a.city - b.city);
  const top = list.slice(0, max);
  top.sort((a, b) => a.etaH - b.etaH || a.city - b.city);
  return top.map(({ w, ...t }) => t);
}

/** Only these can have their centre at sea; for the rest a "sea" cell of the 1° grid is just a coastal city's. */
const AT_SEA = new Set(['earthquake', 'tsunami', 'volcanic_eruption', 'tropical_cyclone', 'extratropical_storm', 'thunderstorm', 'meteor_impact']);

/** Corrects the coarse sea flag. */
function onLand(ev, place) {
  if (!AT_SEA.has(ev.type) || (place.city >= 0 && place.cityDistKm <= 25)) place.offshore = false;
  return place;
}

/** Compact description of an event for references from other stories. */
export function eventBrief(sim, ev) {
  const info = EVENT_TYPES[ev.type] || {};
  return {
    id: ev.id, type: ev.type, name: properName(sim, ev), start: ev.startTick, phase: ev.phase,
    sev: r3(fin(ev.severity)), p: cleanParams(ev.params), deaths: R(tollOf(ev)),
    ...onLand(ev, placeFacts(sim.world, ev.lat, ev.lon, !!info.global)),
    country: info.global ? -1 : eventCountry(sim, ev),
    countryLevel: Number.isInteger(ev.params && ev.params.country) && ev.params.country >= 0,
  };
}

/** Depth of an event in its causal chain (0 for a root). */
export function chainDepth(sim, ev) {
  let d = 0, cur = ev;
  while (cur && cur.causeId >= 0 && d < 32) { cur = sim.events.get(cur.causeId); d++; }
  return d;
}

/**
 * Full snapshot of an event — the facts every event-related story carries.
 * opts.chain = false skips the (more expensive) causal-chain scan.
 */
export function eventFacts(sim, ev, opts = {}) {
  const world = sim.world;
  const info = EVENT_TYPES[ev.type] || {};
  const place = onLand(ev, placeFacts(world, ev.lat, ev.lon, !!info.global));
  const country = info.global ? -1 : eventCountry(sim, ev);
  const f = {
    type: ev.type, cat: ev.category, phase: ev.phase, sev: r3(fin(ev.severity)), radiusKm: R(fin(ev.radiusKm)),
    name: properName(sim, ev),
    start: ev.startTick, end: ev.endTick,
    p: cleanParams(ev.params),
    deaths: R(tollOf(ev)), injured: R(fin(ev.impact.injured)), displaced: R(fin(ev.impact.displaced)),
    lossUsd: R(fin(ev.impact.lossUsd)), affected: R(fin(ev.impact.affected)), citiesHit: R(fin(ev.impact.cities)),
    ...place,
    country,
    countryLevel: Number.isInteger(ev.params && ev.params.country) && ev.params.country >= 0,
    top: topCities(sim, ev),
    byCountry: topCountries(sim, ev),
    threats: threatList(sim, ev),
    cause: null, chainN: 1, chainDepth: 0, chainTypes: [ev.type],
  };
  if (ev.causeId >= 0) {
    const cause = sim.events.get(ev.causeId);
    if (cause) f.cause = eventBrief(sim, cause);
    f.chainDepth = chainDepth(sim, ev);
  }
  if (opts.chain !== false && (ev.causeId >= 0 || (ev.children && ev.children.length))) {
    const chain = sim.events.chain(ev);
    f.chainN = chain.length;
    const types = [];
    for (const e of chain) if (!types.includes(e.type)) types.push(e.type);
    f.chainTypes = types.slice(0, 8);
  }
  return f;
}

/** State of one city, for field reports. */
export function cityFacts(sim, city, ev) {
  const C = sim.cities, world = sim.world;
  const c = world.cities[city];
  const f = {
    city, country: world.cityCountry[city], lat: r2(c.lat), lon: r2(c.lon),
    pop: R(fin(C.pop[city])), pop0: R(c.pop), capital: !!c.capital, coastal: !!c.coastal,
    damage: r3(fin(C.damage[city])), injured: R(fin(C.injured[city])), displaced: R(fin(C.displaced[city])),
    evacuated: R(fin(C.evacuated[city])), alert: C.alert[city] | 0,
    power: r2(fin(C.power[city])), water: r2(fin(C.water[city])), comms: r2(fin(C.comms[city])),
    transport: r2(fin(C.transport[city])), health: r2(fin(C.health[city])),
    cityDeaths: 0, hazard: '', intensity: 0,
  };
  if (ev) {
    if (ev.cityDeaths && ev.cityDeaths[city] !== undefined) f.cityDeaths = R(fin(ev.cityDeaths[city]));
    const hits = ev.hits || {};
    for (const hazard of Object.keys(hits)) {
      const v = hits[hazard][city];
      if (v !== undefined && (f.hazard === '' || hazard === 'shaking' || v > f.intensity)) { f.hazard = hazard; f.intensity = r2(fin(v)); }
    }
    if (ev.topCities) {
      const t = ev.topCities.find((x) => x.id === city);
      if (t) { f.cityDeaths = R(fin(t.deaths)); f.hazard = t.hazard || ''; f.intensity = r2(fin(t.intensity)); }
    }
  }
  return f;
}

/** State of one country (services, health, economy, response), for press conferences and status stories. */
export function countryFacts(sim, country) {
  const K = sim.countries, C = sim.cities, world = sim.world;
  const cap = fin(K.hospCap[country]);
  const f = {
    country,
    pop: R(fin(K.pop[country])), deaths: R(fin(K.deaths[country])), deathsEpi: R(fin(K.deathsEpi[country])),
    injured: R(fin(K.injured[country])), displaced: R(fin(K.displaced[country])), lossUsd: R(fin(K.lossUsd[country])),
    power: r2(fin(K.power[country])), comms: r2(fin(K.comms[country])), water: r2(fin(K.water[country])),
    transport: r2(fin(K.transport[country])), health: r2(fin(K.health[country])), airTraffic: r2(fin(K.airTraffic[country])),
    trade: r2(fin(K.trade[country])),
    gdpRatio: r3(K.gdpPot[country] > 0 ? fin(K.gdp[country] / K.gdpPot[country]) : 1),
    food: r2(fin(K.food[country])), stability: r2(fin(K.stability[country])), trust: r2(fin(K.trust[country])),
    budget: R(fin(K.budget[country])), aid: R(fin(K.aid[country])),
    hospRatio: r2(cap > 0 ? fin(K.hospLoad[country]) / cap : 0), hospCap: R(cap),
    epiPrev: sig4(fin(K.epiPrev[country])), infectious: R(fin(K.pop[country]) * fin(K.epiPrev[country])),
    epiCases: R(fin(K.epiCases[country])), immunity: r2(fin(K.immunity[country])), vaccinated: r2(fin(K.vaccinated[country])),
    npi: r2(fin(K.npi[country])), travel: r2(fin(K.travel[country])),
    alert1: 0, alert2: 0, alert3: 0, alertCities: [], evacuated: 0,
  };
  const ids = world.countryCities[country] || [];
  let evac = 0;
  for (const id of ids) {
    const a = C.alert[id];
    if (a === 1) f.alert1++;
    else if (a === 2) f.alert2++;
    else if (a >= 3) f.alert3++;
    if (a >= 2 && f.alertCities.length < 3) f.alertCities.push(id); // ids are sorted largest first
    evac += fin(C.evacuated[id]);
  }
  f.evacuated = R(evac);
  return f;
}

/** Player / scenario / assistant commands applied in the last `hours`, grouped by type, for one country (or all). */
export function recentCommands(sim, country, hours) {
  const log = sim.state.commands.log;
  const world = sim.world;
  const since = sim.tick - hours;
  const out = { evacuate: 0, warn: 0, surge: 0, surgeBeds: 0, policy: 0, npi: -1, travel: -1, other: 0 };
  for (let i = log.length - 1; i >= 0; i--) {
    const c = log[i];
    if (c.tick < since) break;
    const p = c.payload || {};
    let k = -1;
    if (Number.isInteger(p.country)) k = p.country;
    else if (Number.isInteger(p.city) && world.cities[p.city]) k = world.cityCountry[p.city];
    if (country >= 0 && k !== country) continue;
    if (c.type === 'crisis:evacuate') out.evacuate++;
    else if (c.type === 'crisis:warn') out.warn++;
    else if (c.type === 'health:surge') { out.surge++; out.surgeBeds += R(fin(p.beds)); }
    else if (c.type === 'epi:setPolicy') {
      out.policy++;
      if (out.npi < 0 && typeof p.npi === 'number') out.npi = r2(p.npi);
      if (out.travel < 0 && typeof p.travel === 'number') out.travel = r2(p.travel);
    } else if (c.type !== 'spawn' && c.type !== 'config') out.other++;
  }
  return out;
}

/** Global sample of a daily metric series at sample index i (i = tick / 24), or undefined. */
export function metricAt(sim, name, index) {
  const s = sim.state.metrics;
  const a = s.g[name];
  if (!a || index < 0 || index >= s.n) return undefined;
  return a[index];
}

/** Planet-wide indicators right now. */
export function globalFacts(sim) {
  const G = sim.globals, K = sim.countries;
  let pop = 0, deaths = 0, deathsEpi = 0, displaced = 0, loss = 0, infectious = 0, cap = 0, load = 0;
  for (let i = 0; i < K.pop.length; i++) {
    pop += K.pop[i]; deaths += K.deaths[i]; deathsEpi += K.deathsEpi[i]; displaced += K.displaced[i];
    loss += K.lossUsd[i]; infectious += K.pop[i] * K.epiPrev[i]; cap += K.hospCap[i]; load += K.hospLoad[i];
  }
  return {
    pop: R(pop), deaths: R(deaths), deathsEpi: R(deathsEpi), displaced: R(displaced), lossUsd: R(loss),
    infectious: R(infectious), hospRatio: r2(cap > 0 ? load / cap : 0),
    air: r2(fin(G.airTrafficIndex)), trade: r2(fin(G.tradeIndex)), foodPrice: r2(fin(G.foodPriceIndex)),
    tempAnom: r2(fin(G.globalTempAnom)), sunlight: r2(fin(G.sunlight)), kp: r1(fin(G.kp)), ozoneLoss: r2(fin(G.ozoneLoss)),
    seaLevelM: r2(fin(G.seaLevelM)), activeEvents: sim.events.active.length,
  };
}

/** Epidemic picture for a briefing: the event's own figures plus country breakdown and measures. */
export function epidemicFacts(sim, ev) {
  const K = sim.countries, world = sim.world;
  const n = K.pop.length;
  const rows = [];
  let strictNpi = 0, anyNpi = 0, travelLimited = 0, overloaded = 0, vaccW = 0, popW = 0, cap = 0, load = 0, affected = 0;
  for (let i = 0; i < n; i++) {
    const inf = K.pop[i] * K.epiPrev[i];
    if (K.epiCases[i] >= 1 || inf >= 1) affected++;
    if (inf >= 1 || K.deathsEpi[i] >= 1) rows.push({ country: i, infectious: R(inf), cases: R(fin(K.epiCases[i])), deaths: R(fin(K.deathsEpi[i])) });
    if (K.npi[i] >= 0.5) strictNpi++;
    if (K.npi[i] >= 0.15) anyNpi++;
    if (K.travel[i] <= 0.6) travelLimited++;
    const c = K.hospCap[i];
    if (c > 0 && K.hospLoad[i] / c > 1) overloaded++;
    cap += c; load += K.hospLoad[i];
    vaccW += K.vaccinated[i] * K.pop[i]; popW += K.pop[i];
  }
  rows.sort((a, b) => b.infectious - a.infectious || b.cases - a.cases || a.country - b.country);
  const p = cleanParams(ev.params);
  const worstHosp = [];
  for (let i = 0; i < n; i++) {
    const c = K.hospCap[i];
    if (c > 0 && K.hospLoad[i] / c > 1 && world.countries[i].pop >= 5e5) worstHosp.push({ country: i, ratio: r2(K.hospLoad[i] / c) });
  }
  worstHosp.sort((a, b) => b.ratio - a.ratio || a.country - b.country);
  return {
    totalCases: R(fin(p.totalCases)), activeCases: R(fin(p.activeCases)), totalDeaths: R(tollOf(ev)),
    rEff: typeof p.rEff === 'number' ? r2(p.rEff) : -1,
    scope: p.scope || '', wave: R(fin(p.wave)), countriesAffected: R(fin(p.countriesAffected)) || affected,
    topCountries: rows.slice(0, 3),
    strictNpi, anyNpi, travelLimited, overloaded, worstHosp: worstHosp.slice(0, 3),
    hospRatio: r2(cap > 0 ? load / cap : 0), vaccinated: r3(popW > 0 ? vaccW / popW : 0),
  };
}

/** Weather desk material: active atmospheric events, temperature extremes at big cities, threats. */
export function weatherFacts(sim, briefs) {
  const world = sim.world, F = sim.fields;
  const temps = [];
  const nCities = Math.min(world.cities.length, 60);
  for (let i = 0; i < nCities; i++) {
    const cell = world.cityCell[i];
    const anom = fin(F.tempAnom[cell]), temp = fin(F.temp[cell]);
    if (Math.abs(anom) >= 5) temps.push({ city: i, temp: r1(temp), anom: r1(anom) });
  }
  temps.sort((a, b) => Math.abs(b.anom) - Math.abs(a.anom) || a.city - b.city);
  const hot = temps.filter((t) => t.anom > 0).slice(0, 2);
  const cold = temps.filter((t) => t.anom < 0).slice(0, 2);
  return { events: briefs, hot, cold };
}

/**
 * Events that started in (fromTick, toTick], counted by type, and the ended ones.
 * Scans the active list and the tail of the archive (ordered by end time).
 */
export function eventsInPeriod(sim, fromTick, toTick) {
  const counts = {};
  const started = [];
  let ended = 0;
  const take = (e) => {
    if (e.startTick > fromTick && e.startTick <= toTick) {
      counts[e.type] = (counts[e.type] || 0) + 1;
      started.push(e);
    }
  };
  for (const e of sim.events.active) take(e);
  const arch = sim.events.archive;
  for (let i = arch.length - 1; i >= 0; i--) {
    const e = arch[i];
    if (e.endTick <= fromTick) break;
    if (e.endTick <= toTick) ended++;
    take(e);
  }
  const byType = Object.keys(counts).map((type) => ({ type, n: counts[type] }));
  byType.sort((a, b) => b.n - a.n || (a.type < b.type ? -1 : 1));
  return { byType, started, ended };
}

/** Deltas of the global daily series between two day indices (sample i is taken at tick 24·i). */
export function metricDeltas(sim, fromDay, toDay) {
  const d = (name) => {
    const a = metricAt(sim, name, fromDay), b = metricAt(sim, name, toDay);
    return a === undefined || b === undefined ? 0 : b - a;
  };
  const end = (name, def = 0) => {
    const b = metricAt(sim, name, toDay);
    return b === undefined ? def : b;
  };
  const start = (name, def = 0) => {
    const a = metricAt(sim, name, fromDay);
    return a === undefined ? def : a;
  };
  return {
    deaths: R(Math.max(0, d('deaths'))), deathsEpi: R(Math.max(0, d('deathsEpi'))),
    displacedNow: R(end('displaced')), displacedDelta: R(d('displaced')),
    lossUsd: R(Math.max(0, d('lossUsd'))),
    infectious: R(end('infectious')), infectiousPrev: R(start('infectious')),
    hospRatio: r2(end('hospitalLoad')), power: r2(end('power', 1)), powerPrev: r2(start('power', 1)),
    air: r2(end('airTrafficIndex', 1)), airPrev: r2(start('airTrafficIndex', 1)),
    trade: r2(end('tradeIndex', 1)), tradePrev: r2(start('tradeIndex', 1)),
    foodPrice: r2(end('foodPriceIndex', 1)), foodPricePrev: r2(start('foodPriceIndex', 1)),
    tempAnom: r2(end('globalTempAnom')), tempAnomPrev: r2(start('globalTempAnom')),
    totalDeaths: R(end('deaths') + end('deathsEpi')), activeEvents: R(end('activeEvents')),
  };
}

/** Countries with the largest rise in hazard + epidemic deaths between two weekly samples. */
export function countryDeathRises(sim, fromTick, toTick, max = 3) {
  const m = sim.metrics;
  const a1 = m.countrySnapshot('deaths', fromTick), b1 = m.countrySnapshot('deaths', toTick);
  const a2 = m.countrySnapshot('deathsEpi', fromTick), b2 = m.countrySnapshot('deathsEpi', toTick);
  if (!a1 || !b1) return [];
  const list = [];
  for (let i = 0; i < a1.length; i++) {
    const rise = (b1[i] - a1[i]) + (a2 && b2 ? b2[i] - a2[i] : 0);
    if (rise >= 1) list.push({ country: i, deaths: R(rise) });
  }
  list.sort((x, y) => y.deaths - x.deaths || x.country - y.country);
  return list.slice(0, max);
}

/** The causal chain of an event as a list of briefs with parent links, for studio discussions. */
export function chainFacts(sim, ev, max = 8) {
  const chain = sim.events.chain(ev);
  let deaths = 0, displaced = 0, loss = 0, cities = 0;
  for (const e of chain) {
    deaths += tollOf(e); displaced += fin(e.impact.displaced); loss += fin(e.impact.lossUsd); cities += fin(e.impact.cities);
  }
  const ranked = chain.slice().sort((a, b) => (a.id === ev.rootId ? -1 : b.id === ev.rootId ? 1 : 0) || b.severity - a.severity || a.id - b.id).slice(0, max);
  ranked.sort((a, b) => a.startTick - b.startTick || a.id - b.id);
  return {
    n: chain.length,
    deaths: R(deaths), displaced: R(displaced), lossUsd: R(loss), citiesHit: R(cities),
    events: ranked.map((e) => ({ ...eventBrief(sim, e), causeId: e.causeId, depth: chainDepth(sim, e) })),
  };
}

/** How an event ranks among events of the same type in this run (by death toll). */
export function rankFacts(sim, ev) {
  const mine = tollOf(ev);
  let n = 0, deadlier = 0, worst = 0;
  const scan = (e) => {
    if (e.type !== ev.type || e.id === ev.id) return;
    n++;
    const d = tollOf(e);
    if (d > mine) deadlier++;
    if (d > worst) worst = d;
  };
  for (const e of sim.events.archive) scan(e);
  for (const e of sim.events.active) scan(e);
  return { sameType: n + 1, rank: deadlier + 1, otherWorstDeaths: R(worst), runDays: R(sim.tick / 24) };
}

export function distanceKm(a, b) {
  return haversineKm(a.lat, a.lon, b.lat, b.lon);
}
