// Describes the patch of the planet shown by the local view: its origin, the listed
// cities, volcanoes and power plants inside it, all in local scene coordinates
// (kilometres; +X east, +Z south, origin at lat0/lon0). Purely static world data — the
// same place always yields the same description.

import { KM_PER_DEG, DEG, clamp, hash01, placeSeed } from './mathx.js';

const MAX_CITIES = 10;
const MAX_VOLCANOES = 4;
const MAX_PLANTS = 6;

/** Built-up radius of a city in km, from its population. */
export function cityRadiusKm(pop) {
  return clamp(1.1 + 1.55 * Math.pow(Math.max(pop, 1e4) / 1e6, 0.42), 1.3, 13);
}

/**
 * @param {import('../../../sim/world/world.js').World} world
 * @param {object} relief  GridRelief | ImageRelief (already prepared for this place)
 * @param {number} lat0
 * @param {number} lon0
 * @param {object} o { sizeKm, cityId }
 */
export function describePlace(world, relief, lat0, lon0, o = {}) {
  const sizeKm = o.sizeKm || 96;
  const half = sizeKm / 2;
  const kmPerLon = KM_PER_DEG * Math.max(0.05, Math.cos(lat0 * DEG));
  const toX = (lon) => {
    let d = lon - lon0;
    if (d > 180) d -= 360; else if (d < -180) d += 360;
    return d * kmPerLon;
  };
  const toZ = (lat) => (lat0 - lat) * KM_PER_DEG;
  const seed = placeSeed(lat0, lon0, o.cityId != null && o.cityId >= 0 ? o.cityId + 1 : 0);
  const tmpA = { elev: 0, coastKm: 0, rugM: 0 }, tmpB = { elev: 0, coastKm: 0, rugM: 0 };
  const coastAt = (x, z) => relief.sample(lat0 - z / KM_PER_DEG, lon0 + x / kmPerLon, tmpA).coastKm;

  // ---- cities ---------------------------------------------------------------------------
  const found = [];
  world.forCitiesWithin(lat0, lon0, half * 1.5, (id) => {
    const c = world.cities[id];
    const x = toX(c.lon), z = toZ(c.lat);
    if (Math.abs(x) > half - 2 || Math.abs(z) > half - 2) return;
    found.push({ id, x, z, pop: c.pop });
  });
  found.sort((a, b) => b.pop - a.pop || a.id - b.id);
  if (o.cityId != null && o.cityId >= 0) {
    const k = found.findIndex((f) => f.id === o.cityId);
    if (k > 0) found.unshift(found.splice(k, 1)[0]);
  }
  const cities = [];
  for (const f of found.slice(0, MAX_CITIES)) {
    const c = world.cities[f.id];
    const radius = cityRadiusKm(c.pop);
    const cseed = placeSeed(c.lat, c.lon, f.id + 1);
    // Inland direction: gradient of the coast-distance field around the city.
    const span = Math.max(12, relief.detailKm * 0.35);
    let gx = coastAt(f.x + span, f.z) - coastAt(f.x - span, f.z);
    let gz = coastAt(f.x, f.z + span) - coastAt(f.x, f.z - span);
    let gl = Math.hypot(gx, gz);
    if (gl < 0.02 * span) {
      const a = hash01(f.id, 77, cseed) * Math.PI * 2;
      gx = Math.cos(a); gz = Math.sin(a); gl = 1;
    }
    const inX = gx / gl, inZ = gz / gl;
    const coastHere = relief.sample(c.lat, c.lon, tmpB).coastKm;
    // A city counts as coastal when the data pack flags it, or when the relief puts the
    // shore within reach of its built-up area.
    const coastal = !!c.coastal || (coastHere > -2 && coastHere < radius * 1.2);
    const shoreDist = radius * 0.55 + 0.6;
    // How far the relief's coast is from where a harbour city needs it: the wider the gap,
    // the wider the area over which the local shoreline model takes over.
    const coastSigma = clamp(Math.abs(coastHere - shoreDist) * 1.5 + 25, 25, 170);
    cities.push({
      index: cities.length,
      id: f.id, name: c.name, nameHu: c.nameHu || c.name, pop: c.pop, country: c.country, capital: !!c.capital,
      x: f.x, z: f.z, radius, seed: cseed,
      coastal, inX, inZ, coastSig2: 2 * coastSigma * coastSigma,
      shoreX: f.x - inX * shoreDist, shoreZ: f.z - inZ * shoreDist,
      elevM: Math.max(3, c.elev || 0),
      // Street grid follows the shore in coastal cities, otherwise a seeded bearing.
      angle: coastal ? Math.atan2(inZ, inX) : hash01(f.id, 3, cseed) * Math.PI * 0.5,
    });
  }

  // ---- volcanoes ------------------------------------------------------------------------
  const volcanoes = [];
  for (let i = 0; i < world.volcanoes.length && volcanoes.length < MAX_VOLCANOES; i++) {
    const v = world.volcanoes[i];
    if (Math.abs(v.lat - lat0) > 1.2) continue;
    const x = toX(v.lon), z = toZ(v.lat);
    if (Math.abs(x) > half - 3 || Math.abs(z) > half - 3) continue;
    volcanoes.push({ id: v.id ?? i, name: v.name, nameHu: v.nameHu || v.name, x, z, summitM: Math.max(400, v.elev || 1500), kind: v.kind || '' });
  }

  // ---- power plants (drawn as facilities) -------------------------------------------------
  const plants = [];
  const pp = world.powerPlants || [];
  for (let i = 0; i < pp.length && plants.length < MAX_PLANTS; i++) {
    const p = pp[i];
    if (Math.abs(p.lat - lat0) > 0.6) continue;
    const x = toX(p.lon), z = toZ(p.lat);
    if (Math.abs(x) > half - 3 || Math.abs(z) > half - 3) continue;
    plants.push({ id: p.id ?? i, name: p.name || '', x, z, fuel: p.fuel || '', mw: p.mw || 0 });
  }

  const country = world.nearestCountry(lat0, lon0, 600);
  return {
    lat0, lon0, sizeKm, half, kmPerLon, seed, cities, volcanoes, plants, country,
    toX, toZ,
    latOf: (z) => lat0 - z / KM_PER_DEG,
    lonOf: (x) => lon0 + x / kmPerLon,
  };
}
