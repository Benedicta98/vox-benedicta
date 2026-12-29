// What the local view shows, in words and numbers — read from the simulation only.

import { EVENT_TYPES, CATEGORIES } from '../../../sim/core/event-types.js';
import { haversineKm } from './probe.js';

export const PHASE_LABEL = {
  forecast: { hu: 'előrejelzés', en: 'forecast' }, onset: { hu: 'kezdeti szakasz', en: 'onset' }, peak: { hu: 'tetőponton', en: 'peak' },
  decay: { hu: 'gyengül', en: 'weakening' }, recovery: { hu: 'helyreállítás', en: 'recovery' }, ended: { hu: 'lezárult', en: 'ended' },
};
/** Events whose place of interest is a town they affect rather than their reference point. */
const WIDE = {
  earthquake: 350, tsunami: 2500, tropical_cyclone: 260, flood: 300, heatwave: 900, cold_wave: 900, blizzard: 500, drought: 900, blackout: 400, comms_outage: 400,
  water_crisis: 300, epidemic: 400, thunderstorm: 160, transport_disruption: 400, supply_chain_disruption: 900,
};
const COUNTRY_WIDE = { health_system_overload: 1, food_crisis: 1, economic_crisis: 1, humanitarian_crisis: 1 };
const LOCAL_REACH = 38;

/**
 * Picks the place to show: the given city; the city an event strikes hardest (or threatens
 * first); or the point itself, moved onto a listed city when one is close enough.
 */
export function resolveFocus(world, sim, { lat = 0, lon = 0, eventId, cityId }) {
  const has = (id) => id != null && id >= 0 && id < world.cities.length;
  const ev = eventId != null && eventId >= 0 ? sim.events.get(eventId) : null;
  const atCity = (id) => ({ lat: world.cities[id].lat, lon: world.cities[id].lon, cityId: id, ev });
  if (has(cityId)) return atCity(cityId);
  if (ev) {
    lat = ev.lat; lon = ev.lon;
    const near = world.largestCityWithin(lat, lon, LOCAL_REACH);
    const reach = WIDE[ev.type];
    if (COUNTRY_WIDE[ev.type] && has(world.countries[ev.params.country]?.capitalCity)) return atCity(world.countries[ev.params.country].capitalCity);
    if (reach) {
      let best = -1, score = 0;
      const consider = (id, w) => { if (has(id) && (w > score || (w === score && id < best))) { best = id; score = w; } };
      for (const hz of Object.keys(ev.hits || {})) for (const id of Object.keys(ev.hits[hz])) consider(+id, ev.hits[hz][id] * (1 + Math.log10(Math.max(1, world.cities[+id]?.pop || 1))) * (0.3 + sim.cities.damage[+id]) * 10);
      for (const c of ev.topCities || []) consider(c.id, 1 + (c.deaths || 0));
      if (best < 0) for (const th of ev.threats || []) consider(th.city, (th.level || 0.1) / (1 + Math.max(0, th.eta - sim.tick) / 24));
      if (best >= 0) return atCity(best);
      if (near) return atCity(near.id);
      const big = world.largestCityWithin(lat, lon, Math.min(reach, Math.max(60, ev.radiusKm || reach)));
      if (big) return atCity(big.id);
      return { lat, lon, cityId: -1, ev };
    }
    return near ? atCity(near.id) : { lat, lon, cityId: -1, ev };
  }
  const near = world.nearestCity(lat, lon, 26);
  return near ? atCity(near.id) : { lat, lon, cityId: -1, ev: null };
}

export function placeName(world, lat, lon, cityId) {
  if (cityId >= 0) {
    const c = world.cities[cityId], k = world.countries[c.country];
    return { place: { hu: c.nameHu || c.name, en: c.name }, region: k ? { hu: k.nameHu || k.name, en: k.name } : null };
  }
  const d = world.describePlace(lat, lon);
  const k = d.country >= 0 ? world.countries[d.country] : null;
  const c = d.city >= 0 ? world.cities[d.city] : null;
  const km = Math.round(d.cityDistKm);
  const region = c ? { hu: `${c.nameHu || c.name} · ${km} km`, en: `${c.name} · ${km} km` } : k ? { hu: k.nameHu || k.name, en: k.name } : null;
  for (const v of world.volcanoes) if (Math.abs(v.lat - lat) < 0.15 && Math.abs(v.lon - lon) < 0.2) return { place: { hu: v.nameHu || v.name, en: v.name }, region };
  if (d.offshore && d.ocean) return { place: { hu: d.ocean.hu[0].toUpperCase() + d.ocean.hu.slice(1), en: d.ocean.en }, region };
  return { place: k ? { hu: k.nameHu || k.name, en: k.name } : { hu: 'Nyílt terep', en: 'Open country' }, region };
}

export function eventTitle(ev) {
  const info = EVENT_TYPES[ev.type];
  const nm = ev.name || (ev.params && ev.params.name) || '';
  const own = ev.type === 'tropical_cyclone' && nm;
  return { hu: own ? `${nm} – ${info.label.hu.toLowerCase()}` : info.label.hu, en: own ? `${nm} – ${info.label.en.toLowerCase()}` : info.label.en, color: CATEGORIES[info.category].color, icon: info.icon };
}

const num = (v, d = 0) => ({
  hu: v.toLocaleString('hu-HU', { maximumFractionDigits: d }), en: v.toLocaleString('en-US', { maximumFractionDigits: d }),
});
/** People are only known roughly: two significant digits. */
export function people(v) {
  if (v < 100) return num(Math.round(v));
  const k = Math.pow(10, Math.floor(Math.log10(v)) - 1);
  v = Math.round(v / k) * k;
  if (v >= 1e6) return { hu: `${(v / 1e6).toLocaleString('hu-HU', { maximumFractionDigits: 1 })} millió`, en: `${(v / 1e6).toLocaleString('en-US', { maximumFractionDigits: 1 })} million` };
  return num(v);
}
const pct = (x) => { const s = `${Math.round(x * 100)}%`; return { hu: s, en: s }; };
const withUnit = (n, u) => ({ hu: `${n.hu} ${u}`, en: `${n.en} ${u}` });

/** Parameters that tell the most about each kind of event. */
const KEY_PARAMS = {
  earthquake: ['magnitude', 'depthKm'], volcanic_eruption: ['vei', 'plumeKm'], tsunami: ['maxRunupM'], tropical_cyclone: ['category', 'maxWindMs'], wildfire: ['areaKm2'],
  flood: ['depthM', 'areaKm2'], tornado_outbreak: ['maxEf', 'count'], thunderstorm: ['gustMs', 'rainMmH'], meteor_impact: ['energyMt', 'craterKm', 'diameterM'], heatwave: ['peakTempC', 'peakAnomC'],
  cold_wave: ['minTempC', 'peakAnomC'], blizzard: ['snowCm', 'windMs'], drought: ['soilDeficit'], blackout: ['peopleAffected'], epidemic: ['activeCases', 'rEff'], landslide: ['volumeMm3'],
  geomagnetic_storm: ['kp'], industrial_accident: ['severity'],
};

/** Facts about the place and the event: [{ key, label, value, tone }] — label and value are { hu, en }. */
export function collectFacts(world, sim, lat, lon, cityId, ev) {
  const out = [];
  const add = (key, hu, en, value, tone = '') => out.push({ key, label: { hu, en }, value, tone });
  if (ev) {
    const spec = EVENT_TYPES[ev.type].params;
    for (const k of KEY_PARAMS[ev.type] || []) {
      const v = ev.params[k];
      if (typeof v !== 'number' || !Number.isFinite(v) || (k === 'craterKm' && v <= 0)) continue;
      const u = spec[k] && spec[k].unit ? spec[k].unit : '';
      const n = k === 'peopleAffected' || k === 'activeCases' ? people(v) : num(v, Math.abs(v) < 20 ? 1 : 0);
      add(k, spec[k].label.hu, spec[k].label.en, u && u !== '0–1' ? (/^(Mw|VEI|EF|MMI)$/.test(u) ? { hu: `${u} ${n.hu}`, en: `${u} ${n.en}` } : /Saffir/.test(u) ? n : withUnit(n, u)) : n);
    }
    if (cityId >= 0 && !EVENT_TYPES[ev.type].global) {
      const c = world.cities[cityId], d = haversineKm(lat, lon, ev.lat, ev.lon);
      if (d > 12 && c) add('distance', 'Távolság az esemény helyétől', 'Distance from the event', withUnit(num(Math.round(d)), 'km'));
      const th = (ev.threats || []).find((t) => t.city === cityId);
      if (th && th.eta > sim.tick) add('eta', 'Várható érkezés', 'Expected arrival', { hu: `${Math.round(th.eta - sim.tick)} óra múlva`, en: `in ${Math.round(th.eta - sim.tick)} h` }, 'warn');
    }
    if (ev.impact.deaths >= 1) add('deaths', 'Halálos áldozatok', 'Deaths', people(ev.impact.deaths), 'bad');
    if (ev.impact.injured >= 1) add('injured', 'Sérültek', 'Injured', people(ev.impact.injured), 'warn');
  }
  if (cityId >= 0) {
    const C = sim.cities, i = cityId;
    add('pop', 'Lakosság', 'Population', people(C.pop[i]));
    if (C.damage[i] > 0.005) add('damage', 'Épületkár', 'Building damage', pct(C.damage[i]), C.damage[i] > 0.25 ? 'bad' : 'warn');
    if (C.power[i] < 0.995) add('power', 'Áramellátás', 'Electricity', pct(C.power[i]), C.power[i] < 0.5 ? 'bad' : 'warn');
    if (C.water[i] < 0.95) add('water', 'Vízellátás', 'Water supply', pct(C.water[i]), 'warn');
    if (C.transport[i] < 0.9) add('transport', 'Közlekedés', 'Transport', pct(C.transport[i]), 'warn');
    if (C.displaced[i] >= 100) add('displaced', 'Otthonukat vesztettek', 'Displaced', people(C.displaced[i]), 'bad');
    if (C.evacuated[i] >= 100) add('evacuated', 'Kitelepítettek', 'Evacuated', people(C.evacuated[i]), 'warn');
  }
  const F = sim.fields, cell = world.grid.index(lat, lon);
  add('temp', 'Hőmérséklet', 'Temperature', withUnit(num(F.temp[cell]), '°C'));
  if (F.precip[cell] > 1) add('precip', 'Csapadék', 'Precipitation', { hu: `${num(F.precip[cell]).hu} mm/nap`, en: `${num(F.precip[cell]).en} mm/day` });
  if (F.flood[cell] > 0.05) add('flood', 'Vízmélység', 'Flood depth', withUnit(num(F.flood[cell], 1), 'm'), 'bad');
  if (F.snow[cell] > 1) add('snow', 'Hóvastagság', 'Snow depth', withUnit(num(F.snow[cell]), 'cm'));
  if (F.ash[cell] > 0.2) add('ash', 'Hamulerakódás', 'Ash fall', withUnit(num(F.ash[cell], 1), 'mm'), 'warn');
  if (F.shake[cell] > 3) add('shake', 'Rengés erőssége', 'Shaking', { hu: `MMI ${num(F.shake[cell], 1).hu}`, en: `MMI ${num(F.shake[cell], 1).en}` }, 'warn');
  if (F.smoke[cell] > 0.05) add('smoke', 'Füst', 'Smoke', pct(Math.min(1, F.smoke[cell])), 'warn');
  return out;
}
