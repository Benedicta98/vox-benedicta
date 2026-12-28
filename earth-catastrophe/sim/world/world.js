// Static world model, built once from the data pack (docs/WORLD_DATA.md).
// Nothing here changes during a simulation; dynamic values live in the simulation state.

import { Grid, haversineKm, clamp, KM_PER_DEG } from '../core/geo.js';
import { decodeTyped, hashValue } from '../core/codec.js';
import { dexp, dlog10 } from '../core/dmath.js';
import { applyPoliticalIdentity } from '../link/countries.js';

/** How far from a listed city its warnings and evacuation orders still reach the countryside. */
const RURAL_WARNING_KM = 350;

/** Lower-cases and strips accents, for name search. */
export function foldName(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

const OCEANS = [
  // [name en, name hu, test(lat, lon)] — coarse boxes, checked in order
  ['Arctic Ocean', 'Jeges-tenger', (lat) => lat > 66],
  ['Southern Ocean', 'Déli-óceán', (lat) => lat < -60],
  ['Mediterranean Sea', 'Földközi-tenger', (lat, lon) => lat > 30 && lat < 46 && lon > -6 && lon < 36],
  ['Caribbean Sea', 'Karib-tenger', (lat, lon) => lat > 9 && lat < 22 && lon > -88 && lon < -60],
  ['Gulf of Mexico', 'Mexikói-öböl', (lat, lon) => lat > 18 && lat < 31 && lon > -98 && lon < -81],
  ['South China Sea', 'Dél-kínai-tenger', (lat, lon) => lat > 0 && lat < 23 && lon > 105 && lon < 121],
  ['Bay of Bengal', 'Bengáli-öböl', (lat, lon) => lat > 5 && lat < 23 && lon > 80 && lon < 95],
  ['Arabian Sea', 'Arab-tenger', (lat, lon) => lat > 5 && lat < 26 && lon > 50 && lon < 77],
  ['Indian Ocean', 'Indiai-óceán', (lat, lon) => lon > 20 && lon < 120 && lat < 30 || (lon >= 120 && lon < 147 && lat < -10)],
  ['Atlantic Ocean', 'Atlanti-óceán', (lat, lon) => lon > -70 && lon <= 20 || (lon > -100 && lon <= -70 && lat > 8)],
  ['Pacific Ocean', 'Csendes-óceán', () => true],
];

export class World {
  /** @param {object} data parsed data/world/world.json */
  constructor(data) {
    if (data.format !== 'earth-catastrophe-world') throw new Error('Not an Earth: Catastrophe world data pack');
    this.version = data.version;
    const g = data.grid;
    this.grid = new Grid(g.w, g.h, g.cellDeg);
    /** Static grid layers (typed arrays), see docs/WORLD_DATA.md. */
    this.layers = {};
    for (const name of Object.keys(g.layers)) {
      const arr = decodeTyped(g.layers[name]);
      if (arr.length !== this.grid.size) throw new Error(`Grid layer "${name}" has ${arr.length} cells, expected ${this.grid.size}`);
      this.layers[name] = arr;
    }
    this.countries = data.countries;
    /** Political simulator id → country index (see sim/link/countries.js). */
    this.byGps = applyPoliticalIdentity(this.countries);
    this.cities = data.cities;
    this.plates = data.plates || [];
    this.plateBoundaries = data.plateBoundaries || [];
    this.volcanoes = data.volcanoes || [];
    this.airports = data.airports || [];
    this.ports = data.ports || [];
    this.powerPlants = data.powerPlants || [];
    this.rivers = data.rivers || [];
    this.countryEnergyMix = data.countryEnergyMix || {};
    /** Per-module derived static data, filled by module.buildStatic(world). */
    this.derived = {};
    this._buildDerived();
    this.signature = hashValue({
      v: this.version, w: g.w, h: g.h,
      c: this.countries.map((c) => c.iso3 + ':' + c.pop),
      n: this.cities.length,
      p: this.cities.map((c) => Math.round(c.pop)),
    });
  }

  _buildDerived() {
    const grid = this.grid, L = this.layers;
    const nC = this.countries.length, nCity = this.cities.length;

    /** GDP per person, USD. */
    this.gdpPerCap = new Float64Array(nC);
    /** Resilience 0..1 (building quality, preparedness, institutions) — from income per person. */
    this.resilience = new Float32Array(nC);
    this.byIso3 = {};
    for (let i = 0; i < nC; i++) {
      const c = this.countries[i];
      const pc = c.pop > 0 ? c.gdpUsd / c.pop : 0;
      this.gdpPerCap[i] = pc;
      this.resilience[i] = clamp((dlog10(Math.max(pc, 1)) - 2.5) / 2.4, 0, 1);
      this.byIso3[c.iso3] = i;
    }

    /** Country id per city. */
    this.cityCountry = new Int32Array(nCity);
    /** Grid cell per city. */
    this.cityCell = new Int32Array(nCity);
    /** City ids per country, largest first. */
    this.countryCities = Array.from({ length: nC }, () => []);
    const cellLists = new Map();
    for (let i = 0; i < nCity; i++) {
      const c = this.cities[i];
      this.cityCountry[i] = c.country;
      const cell = grid.index(c.lat, c.lon);
      this.cityCell[i] = cell;
      if (c.country >= 0) this.countryCities[c.country].push(i);
      let list = cellLists.get(cell);
      if (!list) cellLists.set(cell, (list = []));
      list.push(i);
    }
    for (const list of this.countryCities) list.sort((a, b) => this.cities[b].pop - this.cities[a].pop || a - b);
    /** City ids located in each grid cell (undefined for cells without a listed city). */
    this.cellCities = new Array(grid.size);
    for (const [cell, list] of cellLists) this.cellCities[cell] = list;

    /** Grid cells owned by each country. */
    this.countryCells = Array.from({ length: nC }, () => []);
    for (let i = 0; i < grid.size; i++) {
      const k = L.country[i];
      if (k >= 0 && k < nC) this.countryCells[k].push(i);
    }

    // Rural population: what is left of a country's population after its listed cities,
    // spread over the country's land cells — denser in habitable lowlands and near cities.
    /** People per cell who do not live in a listed city. */
    this.cellRuralPop = new Float32Array(grid.size);
    const weights = new Float64Array(grid.size);
    for (let k = 0; k < nC; k++) {
      const cells = this.countryCells[k];
      const cityIds = this.countryCities[k];
      let cityPop = 0;
      for (const id of cityIds) cityPop += this.cities[id].pop;
      const rural = Math.max(0, this.countries[k].pop - cityPop);
      if (rural <= 0 || cells.length === 0) continue;
      let sum = 0;
      for (const i of cells) {
        const lat = grid.latOf(i), lon = grid.lonOf(i);
        const elev = L.elevation[i];
        let wgt = (L.landFrac[i] / 255) * grid.cellAreaKm2(i);
        wgt *= Math.abs(lat) > 72 ? 0.002 : Math.abs(lat) > 62 ? 0.08 : 1;       // polar
        wgt *= elev > 4500 ? 0.03 : elev > 3000 ? 0.25 : elev > 1500 ? 0.6 : 1;   // altitude
        let near = 0;
        for (const id of cityIds) {
          const c = this.cities[id];
          const d = haversineKm(lat, lon, c.lat, c.lon);
          if (d < 600) near += Math.sqrt(c.pop / 1e6) * dexp(-d / 180);
        }
        wgt *= 0.15 + near;
        weights[i] = wgt;
        sum += wgt;
      }
      if (sum > 0) for (const i of cells) this.cellRuralPop[i] = (rural * weights[i]) / sum;
    }

    // The countryside hears warnings through the nearest city of its own country.
    /** For each cell with rural population: the listed city whose alert and evacuation status reaches it, or -1. */
    this.cellWarnCity = new Int32Array(grid.size).fill(-1);
    for (let i = 0; i < grid.size; i++) {
      if (!(this.cellRuralPop[i] > 0)) continue;
      const k = L.country[i];
      let best = -1, bestD = Infinity;
      this.forCitiesWithin(grid.latOf(i), grid.lonOf(i), RURAL_WARNING_KM, (id, d) => {
        if (this.cityCountry[id] !== k) return;
        if (d < bestD || (d === bestD && id < best)) { bestD = d; best = id; }
      });
      this.cellWarnCity[i] = best;
    }
  }

  isLand(cell) {
    return this.layers.landFrac[cell] >= 128;
  }

  /** Country id of the grid cell containing the point, or -1 (open ocean / unclaimed). */
  countryAt(lat, lon) {
    return this.layers.country[this.grid.index(lat, lon)];
  }

  /**
   * Country at the point, or — over water — the country owning the nearest land cell
   * within maxKm. Returns -1 if there is none. Deterministic tie-break by cell order.
   */
  nearestCountry(lat, lon, maxKm = 500) {
    const here = this.countryAt(lat, lon);
    if (here >= 0) return here;
    let best = -1, bestD = Infinity;
    const country = this.layers.country;
    this.grid.forCellsWithin(lat, lon, maxKm, (cell, d) => {
      if (country[cell] >= 0 && d < bestD) { bestD = d; best = country[cell]; }
    });
    return best;
  }

  /** Mean elevation (m) of the cell containing the point; negative below sea level. */
  elevationAt(lat, lon) {
    return this.layers.elevation[this.grid.index(lat, lon)];
  }

  /** Calls fn(cityId, distKm) for every listed city within radiusKm, in ascending cell order. */
  forCitiesWithin(lat, lon, radiusKm, fn) {
    const grid = this.grid, cellCities = this.cellCities, cities = this.cities;
    // Cities sit anywhere inside their cell, so widen the cell search by one cell diagonal.
    const pad = grid.cellDeg * KM_PER_DEG * 0.75;
    grid.forCellsWithin(lat, lon, radiusKm + pad, (cell) => {
      const list = cellCities[cell];
      if (!list) return;
      for (let k = 0; k < list.length; k++) {
        const c = cities[list[k]];
        const d = haversineKm(lat, lon, c.lat, c.lon);
        if (d <= radiusKm) fn(list[k], d);
      }
    });
  }

  /** Nearest listed city within maxKm: { id, distKm } or null. */
  nearestCity(lat, lon, maxKm = 500) {
    let best = -1, bestD = Infinity;
    this.forCitiesWithin(lat, lon, maxKm, (id, d) => {
      if (d < bestD || (d === bestD && id < best)) { bestD = d; best = id; }
    });
    return best < 0 ? null : { id: best, distKm: bestD };
  }

  /** Largest listed city within maxKm: { id, distKm } or null. */
  largestCityWithin(lat, lon, maxKm) {
    let best = -1, bestPop = -1, bestD = 0;
    this.forCitiesWithin(lat, lon, maxKm, (id, d) => {
      const p = this.cities[id].pop;
      if (p > bestPop || (p === bestPop && id < best)) { bestPop = p; best = id; bestD = d; }
    });
    return best < 0 ? null : { id: best, distKm: bestD };
  }

  /** Name of the ocean / sea around a point: { en, hu }. */
  oceanAt(lat, lon) {
    for (const [en, hu, test] of OCEANS) if (test(lat, lon)) return { en, hu };
    return { en: 'ocean', hu: 'óceán' };
  }

  /**
   * Human-readable description of where a point is, as data (the news desk words it):
   * { city, cityDistKm, cityBearing, country, ocean, offshore }
   */
  describePlace(lat, lon) {
    const cell = this.grid.index(lat, lon);
    const country = this.nearestCountry(lat, lon, 700);
    const near = this.largestCityWithin(lat, lon, 150) || this.nearestCity(lat, lon, 600);
    const offshore = !this.isLand(cell);
    return {
      city: near ? near.id : -1,
      cityDistKm: near ? near.distKm : -1,
      country,
      offshore,
      ocean: offshore ? this.oceanAt(lat, lon) : null,
    };
  }

  /**
   * Finds a place by (partial, accent-insensitive) name in Hungarian or English.
   * Returns { kind: 'city'|'country'|'volcano', id, name, nameHu, lat, lon } or null.
   */
  findPlace(query) {
    const q = foldName(query);
    if (!q) return null;
    if (!this._gazetteer) {
      const g = [];
      this.countries.forEach((c, id) => g.push({ kind: 'country', id, name: c.name, nameHu: c.nameHu || c.name, lat: c.lat, lon: c.lon, w: 3e9 + c.pop, keys: [foldName(c.name), foldName(c.nameHu || ''), foldName(c.iso3)] }));
      this.cities.forEach((c, id) => g.push({ kind: 'city', id, name: c.name, nameHu: c.nameHu || c.name, lat: c.lat, lon: c.lon, w: c.pop, keys: [foldName(c.name), foldName(c.nameHu || '')] }));
      this.volcanoes.forEach((v, id) => g.push({ kind: 'volcano', id, name: v.name, nameHu: v.nameHu || v.name, lat: v.lat, lon: v.lon, w: 1, keys: [foldName(v.name), foldName(v.nameHu || '')] }));
      this._gazetteer = g;
    }
    let best = null, bestScore = 0;
    for (const e of this._gazetteer) {
      let score = 0;
      for (const k of e.keys) {
        if (!k) continue;
        if (k === q) score = Math.max(score, 3);
        else if (k.startsWith(q) && q.length >= 3) score = Math.max(score, 2);
        else if (q.length >= 4 && k.includes(q)) score = Math.max(score, 1);
      }
      if (score > bestScore || (score === bestScore && score > 0 && e.w > best.w)) { best = e; bestScore = score; }
    }
    if (!best) return null;
    return { kind: best.kind, id: best.id, name: best.name, nameHu: best.nameHu, lat: best.lat, lon: best.lon };
  }
}
