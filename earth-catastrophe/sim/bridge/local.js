// Local scene: everything a renderer needs to show ONE place at the present tick — terrain
// patch, sun, weather, nearby cities with their damage and services, the events that are
// felt there with their effect parameters, and the six camera rigs. (A film of a whole
// event over time is scene.js → sceneDescriptor.) Pure; reads the simulation only.

import { clamp, haversineKm, wrapLon } from '../core/geo.js';
import { EVENT_TYPES } from '../core/event-types.js';
import { sunAngles } from './solar.js';
import { eventEffects, auroraIntensity, windAt } from './effects.js';
import { cameraRigs } from './cameras.js';
import { eventView, timeView } from './protocol.js';
import { terrainPatch, groundSampler, toLocalKm, placeView } from './scene.js';
import { head, DISCLAIMER } from './source.js';
import { q, roundTo } from './util.js';

export const LOCAL_SCENE_VERSION = 1;
const MAX_CITIES = 24;
const MAX_EVENTS = 24;

/** Resolves { eventId } | { cityId } | { lat, lon } to a position and a default radius. */
export function resolvePlace(sim, o) {
  if (Number.isInteger(o.eventId)) {
    const ev = sim.events.get(o.eventId);
    if (!ev) throw new Error(`No event ${o.eventId} in this simulation state`);
    return { lat: ev.lat, lon: ev.lon, radiusKm: ev.radiusKm > 0 ? ev.radiusKm * 1.25 : 120 };
  }
  if (Number.isInteger(o.cityId)) {
    const c = sim.world.cities[o.cityId];
    if (!c) throw new Error(`No city ${o.cityId}`);
    return { lat: c.lat, lon: c.lon, radiusKm: 60 };
  }
  if (Number.isFinite(o.lat) && Number.isFinite(o.lon) && Math.abs(o.lat) <= 90 && Math.abs(o.lon) <= 360) {
    return { lat: o.lat, lon: wrapLon(o.lon), radiusKm: 60 };
  }
  throw new Error('Give an event, a city, or lat and lon');
}

/** Terrain patch message (GET /v1/terrain). The patch is static: cache it by `ref`. */
export function terrainMessage(sim, { lat, lon, radiusKm, samples = 33 }) {
  const n = clamp(Math.floor(samples), 5, 257), r = clamp(radiusKm, 1, 3000);
  return { ...head(sim, 'terrain'), ref: terrainRef(sim, lat, lon, r, n), lat: roundTo(lat, 4), lon: roundTo(lon, 4), radiusKm: r, terrain: terrainPatch(sim.world, lat, lon, r, n) };
}

const terrainRef = (sim, lat, lon, r, n) => `${sim.world.signature}:${roundTo(lat, 4)}:${roundTo(lon, 4)}:${roundTo(r, 2)}:${n}`;

/**
 * @param {object} o { eventId | cityId | lat+lon, radiusKm?, terrainSamples = 33, terrain = false (inline the patch), maxCities = 12 }
 */
export function localScene(sim, o = {}) {
  const world = sim.world, grid = world.grid, F = sim.fields;
  const at = resolvePlace(sim, o);
  // Origin on the wire grid (4 decimals), so that a reference round-trips exactly.
  const lat = roundTo(at.lat, 4), lon = roundTo(at.lon, 4);
  const radiusKm = roundTo(clamp(Number.isFinite(o.radiusKm) ? o.radiusKm : at.radiusKm, 1, 3000), 2);
  const samples = clamp(Math.floor(o.terrainSamples ?? 33), 5, 257);
  const cell = grid.index(lat, lon);
  const field = (name, c) => (F[name] ? q(F[name][c]) : 0);

  // ---- cities: largest first
  const near = [];
  world.forCitiesWithin(lat, lon, radiusKm, (id, d) => near.push({ id, d }));
  near.sort((a, b) => world.cities[b.id].pop - world.cities[a.id].pop || a.id - b.id);
  const cities = near.slice(0, clamp(Math.floor(o.maxCities ?? 12), 0, MAX_CITIES)).map(({ id, d }) => {
    const c = world.cities[id], S = sim.cities, k = world.cityCell[id];
    const p = toLocalKm(lat, lon, c.lat, c.lon);
    return {
      id, name: c.name, nameHu: c.nameHu || c.name, country: c.country,
      lat: roundTo(c.lat, 4), lon: roundTo(c.lon, 4), eastKm: roundTo(p.eastKm, 3), northKm: roundTo(p.northKm, 3), distKm: roundTo(d, 2),
      elevM: Math.round(c.elev || 0), coastal: !!c.coastal, capital: !!c.capital,
      popStatic: Math.round(c.pop), pop: q(S.pop[id]),
      deaths: q(S.deaths[id]), injured: q(S.injured[id]), displaced: q(S.displaced[id]), evacuated: q(S.evacuated[id]), alert: S.alert[id],
      damage: q(S.damage[id]), power: q(S.power[id]), comms: q(S.comms[id]), water: q(S.water[id]), transport: q(S.transport[id]), health: q(S.health[id]),
      lastEvent: S.lastEvent[id],
      floodM: field('flood', k), fire: field('fire', k), smoke: field('smoke', k), ashMm: field('ash', k), shakeMmi: field('shake', k),
    };
  });

  // ---- events felt here: most intense first
  let cityId = Number.isInteger(o.cityId) ? o.cityId : -1;
  if (cityId < 0 && cities.length) {
    let best = null;
    for (const c of cities) if (!best || c.damage > best.damage + 1e-9) best = c;
    cityId = best.id;
  }
  const list = [];
  const consider = (ev) => {
    const info = EVENT_TYPES[ev.type];
    const global = !!(info && info.global);
    const gap = global ? 0 : haversineKm(lat, lon, ev.lat, ev.lon) - (ev.radiusKm || 0);
    if (ev.id !== o.eventId && gap > radiusKm) return;
    const p = global ? { eastKm: 0, northKm: 0 } : toLocalKm(lat, lon, ev.lat, ev.lon);
    // The recorded intensity of the subject city stands for the place only if the place is that city.
    const own = cityId >= 0 && haversineKm(lat, lon, world.cities[cityId].lat, world.cities[cityId].lon) < 25 ? cityId : -1;
    list.push({ ...eventView(sim, ev), global, eastKm: roundTo(p.eastKm, 3), northKm: roundTo(p.northKm, 3), effects: eventEffects(sim, ev, { lat, lon, cityId: own }) });
  };
  for (const ev of sim.events.active) consider(ev);
  if (Number.isInteger(o.eventId) && !list.some((e) => e.id === o.eventId)) consider(sim.events.get(o.eventId));
  list.sort((a, b) => (b.id === o.eventId ? 1 : 0) - (a.id === o.eventId ? 1 : 0) || b.effects.intensity - a.effects.intensity || a.id - b.id);
  const events = list.slice(0, MAX_EVENTS);

  // ---- weather and sky
  const wind = windAt(sim, cell);
  let localWindMs = wind.speedMs, localWindFromDeg = wind.fromDeg;
  for (const e of events) {
    const v = e.effects.values;
    if (e.effects.kind === 'cyclone' && e.effects.phaseWeight > 0 && v.localWindMs > localWindMs) { localWindMs = v.localWindMs; localWindFromDeg = v.localWindFromDeg; }
  }
  const precip = field('precip', cell);
  const time = timeView(sim);
  const s = sunAngles(sim.epochMs, lat, lon);
  time.sunLocal = { elevationDeg: roundTo(s.elevationDeg, 2), azimuthDeg: roundTo(s.azimuthDeg, 2), localSolarHour: roundTo(s.localSolarHour, 3) };

  const ground = groundSampler(world, lat, lon, radiusKm);
  const groundM = (e, n) => Math.max(0, ground(e, n).elevationM);
  const lead = events.find((e) => !e.global && e.effects.kind !== 'none') || null;
  const subject = cities.find((c) => c.id === cityId) || null;
  const scene = {
    ...head(sim, 'local-scene'),
    sceneVersion: LOCAL_SCENE_VERSION,
    /** Presentation contract: stays visible on every broadcast, map and film made from this. */
    disclaimer: DISCLAIMER,
    time,
    origin: { lat, lon, radiusKm, ...placeView(world, lat, lon) },
    seaLevelM: q(sim.globals.seaLevelM || 0),
    terrain: {
      ref: terrainRef(sim, lat, lon, radiusKm, samples), n: samples, radiusKm,
      path: `/v1/terrain?lat=${lat}&lon=${lon}&radius=${radiusKm}&samples=${samples}`,
    },
    weather: {
      tempC: field('temp', cell), tempAnomC: field('tempAnom', cell), precipMmDay: precip, snowCm: field('snow', cell), soil: field('soil', cell),
      windMs: roundTo(localWindMs, 2), windFromDeg: roundTo(localWindFromDeg, 1),
      /** Not simulated: a rendering hint that follows from the rain rate (clear at 0, overcast from 15 mm/day). */
      cloudCoverHint: roundTo(clamp(0.15 + precip / 15, 0, 1), 3),
    },
    sky: {
      sunlight: q(sim.globals.sunlight ?? 1), smoke: field('smoke', cell), ashAir: field('ashAir', cell), ashMm: field('ash', cell),
      kp: q(sim.globals.kp || 0), aurora: roundTo(auroraIntensity(sim.globals.kp || 0, lat), 3),
    },
    ground: { floodM: field('flood', cell), fire: field('fire', cell), burned: field('burned', cell), shakeMmi: field('shake', cell), contam: field('contam', cell) },
    focusEventId: lead ? lead.id : -1,
    subjectCityId: subject ? subject.id : -1,
    cities,
    events,
    cameras: cameraRigs({
      radiusKm, sun: time.sunLocal, groundM, city: subject,
      hazard: lead ? { eastKm: lead.eastKm, northKm: lead.northKm, radiusKm: lead.radiusKm } : { eastKm: 0, northKm: 0, radiusKm: 0 },
    }),
  };
  if (o.terrain) Object.assign(scene.terrain, terrainPatch(world, lat, lon, radiusKm, samples));
  return scene;
}
