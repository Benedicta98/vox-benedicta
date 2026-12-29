// Impact service: hazard intensity → exposure → vulnerability → consequences.
//
// Hazard modules describe WHAT physically happens (ground shaking of MMI 8.3 in this city,
// 2.1 m of water in that one). This service turns it into consequences in the shared
// state — building damage, infrastructure integrity, deaths, injuries, displacement,
// direct economic loss — using one set of vulnerability curves, so that every hazard is
// judged consistently and countries differ only through their resilience and preparedness.
//
// Two kinds of hazards:
//   peak — consequences depend on the strongest intensity a place has experienced during
//          the event. Calling again with the same or a lower intensity changes nothing;
//          a higher intensity adds only the increment. Modules may therefore call every tick.
//   rate — consequences accrue per day of exposure (heat, cold). Pass opts.days.
//
// Intensity units per hazard are listed in HAZARDS below.

import { clamp } from './geo.js';
import { dlog10, dpow, sigmoid } from './dmath.js';



/**
 * Vulnerability table.
 *  unit      what `intensity` means
 *  dmg(I,r)  building damage ratio 0..1 for intensity I and country resilience r (0 fragile … 1 robust)
 *  inf(I,r)  infrastructure damage ratio 0..1 (networks usually fail earlier than buildings)
 *  L, p      deaths among exposed people = L · dmg^p (numbers, or functions of the resilience r)
 *  inj       injured per death
 *  warn      [x1, x2, x3] death multipliers at alert level 1, 2, 3 (people sheltering / prepared)
 *  sys       how strongly each infrastructure system is hit by `inf`
 *  felt      intensity above which people count as "affected"
 */
export const HAZARDS = {
  shaking: {
    mode: 'peak', unit: 'MMI', felt: 6,
    // Engineered building stock (the upper half of the resilience range) takes strong shaking with little damage.
    dmg: (I, r) => sigmoid((I - (7.8 + 2.2 * r + 2.4 * (r > 0.5 ? (r - 0.5) * (r - 0.5) : 0))) / 0.7),
    inf: (I, r) => sigmoid((I - (7.2 + 1.8 * r)) / 0.8),
    // Robust building stock rarely kills below heavy damage; fragile stock collapses on its occupants.
    L: (r) => 0.2 - 0.14 * r, p: (r) => 2 + 1.2 * r, inj: 4, warn: [1, 0.9, 0.85],
    sys: { power: 0.9, comms: 0.6, water: 0.9, transport: 0.7, health: 0.7 },
  },
  wind: {
    mode: 'peak', unit: 'm/s sustained', felt: 25,
    dmg: (I, r) => sigmoid((I - (48 + 20 * r)) / 7),
    inf: (I, r) => sigmoid((I - (32 + 12 * r)) / 6),
    L: 0.0015, p: 1.5, inj: 8, warn: [0.8, 0.5, 0.3],
    sys: { power: 1, comms: 0.7, water: 0.35, transport: 0.6, health: 0.3 },
  },
  tornado: {
    mode: 'peak', unit: 'EF scale', felt: 0.5,
    dmg: (I, r) => sigmoid((I - (2.4 + 1.1 * r)) / 0.55),
    inf: (I, r) => sigmoid((I - (1.8 + 0.8 * r)) / 0.6),
    L: 0.03, p: 1.5, inj: 10, warn: [0.75, 0.45, 0.35],
    sys: { power: 1, comms: 0.6, water: 0.2, transport: 0.4, health: 0.3 },
  },
  hail: {
    mode: 'peak', unit: 'cm', felt: 2,
    dmg: (I) => clamp(0.012 * (I - 2), 0, 0.12),
    inf: (I) => clamp(0.02 * (I - 3), 0, 0.15),
    L: 0.0002, p: 1, inj: 30, warn: [0.6, 0.4, 0.4],
    sys: { power: 0.5, comms: 0.3, water: 0, transport: 0.4, health: 0 },
  },
  flood: {
    mode: 'peak', unit: 'm water depth', felt: 0.3,
    dmg: (I, r) => sigmoid((I - (1.6 + 2.2 * r)) / 0.8) * 0.9,
    inf: (I, r) => sigmoid((I - (0.8 + 1.4 * r)) / 0.6),
    L: 0.006, p: 1.3, inj: 3, warn: [0.7, 0.4, 0.2],
    sys: { power: 0.7, comms: 0.4, water: 1, transport: 0.9, health: 0.5 },
  },
  surge: {
    mode: 'peak', unit: 'm water depth', felt: 0.5,
    dmg: (I, r) => sigmoid((I - (1.7 + 1.8 * r)) / 0.8),
    inf: (I, r) => sigmoid((I - (1.0 + 1.5 * r)) / 0.6),
    // Where houses are light and shelters few, a surge drowns many of those it reaches.
    L: (r) => 0.3 - 0.2 * r, p: 1.3, inj: 2, warn: [0.6, 0.35, 0.25],   // those who stay behind are the least able to help themselves
    sys: { power: 0.8, comms: 0.5, water: 1, transport: 0.9, health: 0.6 },
  },
  tsunami: {
    mode: 'peak', unit: 'm flow depth', felt: 0.5,
    dmg: (I, r) => sigmoid((I - (2.0 + 2.5 * r)) / 0.9),
    inf: (I, r) => sigmoid((I - (1.2 + 1.6 * r)) / 0.7),
    L: 0.3, p: 1.2, inj: 0.6, warn: [0.6, 0.3, 0.1],
    sys: { power: 0.9, comms: 0.7, water: 1, transport: 1, health: 0.8 },
  },
  ashfall: {
    mode: 'peak', unit: 'mm deposited', felt: 1,
    dmg: (I, r) => sigmoid((I - (180 + 260 * r)) / 60),
    inf: (I) => clamp(dlog10(1 + I) / 2.3, 0, 1),
    L: 0.004, p: 1, inj: 6, warn: [0.7, 0.4, 0.2],
    sys: { power: 0.7, comms: 0.4, water: 0.7, transport: 1, health: 0.3 },
  },
  pyroclastic: {
    mode: 'peak', unit: '0..1 flow reach', felt: 0.05,
    dmg: (I) => clamp(I, 0, 1),
    inf: (I) => clamp(I, 0, 1),
    L: 0.9, p: 1, inj: 0.2, warn: [0.9, 0.7, 0.5],
    sys: { power: 1, comms: 1, water: 1, transport: 1, health: 1 },
  },
  fire: {
    mode: 'peak', unit: '0..1 burning fraction of the surroundings', felt: 0.05,
    dmg: (I, r) => clamp(I * (0.7 - 0.35 * r), 0, 1),
    inf: (I) => clamp(I * 0.6, 0, 1),
    L: 0.01, p: 1, inj: 5, warn: [0.6, 0.3, 0.1],
    sys: { power: 1, comms: 0.7, water: 0.3, transport: 0.6, health: 0.3 },
  },
  blast: {
    mode: 'peak', unit: 'kPa overpressure', felt: 3,
    dmg: (I, r) => sigmoid((I - (22 + 14 * r)) / 7),
    inf: (I, r) => sigmoid((I - (18 + 10 * r)) / 7),
    L: 0.5, p: 1.5, inj: 2, warn: [0.9, 0.7, 0.6],
    sys: { power: 1, comms: 0.9, water: 0.8, transport: 0.8, health: 0.9 },
  },
  thermal: {
    mode: 'peak', unit: '0..1 radiant exposure', felt: 0.1,
    dmg: (I) => clamp(I * 0.7, 0, 1),
    inf: (I) => clamp(I * 0.5, 0, 1),
    L: 0.5, p: 1.5, inj: 2, warn: [0.8, 0.5, 0.35],
    sys: { power: 0.8, comms: 0.6, water: 0.3, transport: 0.5, health: 0.6 },
  },
  landslide: {
    mode: 'peak', unit: '0..1 buried fraction', felt: 0.01,
    dmg: (I) => clamp(I, 0, 1),
    inf: (I) => clamp(I * 1.5, 0, 1),
    L: 0.35, p: 1, inj: 1, warn: [0.7, 0.4, 0.15],
    sys: { power: 0.6, comms: 0.5, water: 0.6, transport: 1, health: 0.3 },
  },
  subsidence: {
    mode: 'peak', unit: '0..1 affected fraction', felt: 0.01,
    dmg: (I) => clamp(I, 0, 1),
    inf: (I) => clamp(I * 1.2, 0, 1),
    L: 0.004, p: 1, inj: 4, warn: [0.6, 0.3, 0.1],
    sys: { power: 0.5, comms: 0.4, water: 0.9, transport: 0.9, health: 0.2 },
  },
  snow: {
    mode: 'peak', unit: 'cm snowfall (wind-adjusted)', felt: 20,
    dmg: (I, r) => sigmoid((I - (170 + 110 * r)) / 30) * 0.4,
    inf: (I, r) => sigmoid((I - (45 + 55 * r)) / 18),
    L: 0.002, p: 1, inj: 12, warn: [0.7, 0.5, 0.4],
    sys: { power: 0.6, comms: 0.3, water: 0.15, transport: 1, health: 0.2 },
  },
  geomagnetic: {
    mode: 'peak', unit: '0..1 induced-current stress', felt: 0.3,
    dmg: () => 0,
    inf: (I) => clamp(I, 0, 1),
    L: 0, p: 1, inj: 0, warn: [1, 1, 1],
    sys: { power: 1, comms: 0.6, water: 0, transport: 0.15, health: 0 },
  },
  contamination: {
    mode: 'peak', unit: '0..1 dose index', felt: 0.05,
    dmg: () => 0,
    inf: (I) => clamp(I * 0.3, 0, 1),
    L: 0.004, p: 1, inj: 15, warn: [0.6, 0.3, 0.1], uninhabitable: 0.8,
    sys: { power: 0.1, comms: 0, water: 1, transport: 0.2, health: 0.3 },
  },
  // ---- rate hazards: `intensity` is degrees beyond what the place is used to, per day of exposure
  heat: {
    mode: 'rate', unit: '°C above the local heat threshold', felt: 3,
    rate: (I, r) => 8e-7 * dpow(I, 1.5) * (1.6 - r),
    inj: 6, warn: [0.85, 0.65, 0.55], powerSensitive: 1.0,
  },
  cold: {
    mode: 'rate', unit: '°C below the local cold threshold', felt: 3,
    rate: (I, r) => 5e-7 * dpow(I, 1.5) * (1.6 - r),
    inj: 4, warn: [0.85, 0.65, 0.55], powerSensitive: 2.0,
  },
};

const SYSTEMS = ['power', 'comms', 'water', 'transport', 'health'];
const INT_COLS = { power: 'powerInt', comms: 'commsInt', water: 'waterInt', transport: 'transportInt', health: 'healthInt' };
/** Physical capital at risk per resident, as a multiple of GDP per capita. */
const CAPITAL_PER_GDP = 3.2;
/** Share of a city's warning and evacuation effect that reaches the surrounding countryside. */
const RURAL_REACH = 0.6;

export class ImpactService {
  constructor(sim) {
    this.sim = sim;
  }

  /**
   * Applies a hazard intensity to one city.
   * @param {object|null} ev   event the consequences are attributed to (may be null for unattributed effects)
   * @param {string} hazard    key of HAZARDS
   * @param {number} city      city id
   * @param {number} intensity in the hazard's unit
   * @param {object} [opts]    { exposure: 0..1 share of the city reached (default 1),
   *                             lethality: multiplier on deaths (default 1),
   *                             days: exposure time for rate hazards (default 1) }
   * @returns {{deaths:number, injured:number, displaced:number, lossUsd:number}|null} increment, or null if nothing changed
   */
  city(ev, hazard, city, intensity, opts) {
    const H = HAZARDS[hazard];
    if (!H) throw new Error(`Unknown hazard "${hazard}"`);
    if (!(intensity > 0)) return null;
    const sim = this.sim, world = sim.world, C = sim.cities, K = sim.countries;
    const country = world.cityCountry[city];
    const r = world.resilience[country];
    const exposure = opts && opts.exposure !== undefined ? clamp(opts.exposure, 0, 1) : 1;
    const lethality = opts && opts.lethality !== undefined ? opts.lethality : 1;
    const pop = C.pop[city];
    if (pop <= 0) return null;
    const present = Math.max(0, pop - C.evacuated[city]);
    const alert = C.alert[city];
    const warnMul = alert > 0 ? H.warn[alert - 1] : 1;

    if (H.mode === 'rate') {
      const days = opts && opts.days !== undefined ? opts.days : 1;
      const powerMul = 1 + H.powerSensitive * (1 - C.power[city]);
      const frac = Math.min(0.2, H.rate(intensity, r) * days * powerMul * warnMul * lethality);
      const deaths = present * exposure * frac;
      const injured = deaths * H.inj;
      this._book(ev, city, country, deaths, injured, 0, 0);
      if (ev && intensity >= H.felt) this._touch(ev, hazard, city, intensity, present * exposure);
      return { deaths, injured, displaced: 0, lossUsd: 0 };
    }

    // ---- peak hazard: only the increment over what this event already did here counts
    let prev = -1;
    if (ev) {
      const rec = ev.hits[hazard] || (ev.hits[hazard] = {});
      if (rec[city] !== undefined) prev = rec[city];
      if (intensity <= prev) return null;
      if (prev < 0 && intensity >= H.felt) { ev.impact.cities++; ev.impact.affected += present * exposure; }
      rec[city] = intensity;
    }
    const d1 = H.dmg(intensity, r) * exposure;
    const d0 = prev > 0 ? H.dmg(prev, r) * exposure : 0;
    const dInc = Math.max(0, d1 - d0);
    // Damage from different events combines as 1 - (1-a)(1-b); within one event the
    // contribution simply grows from d0 to d1.
    if (ev) C.lastEvent[city] = ev.id;
    const before = C.damage[city];
    const applied = d0 < 1 ? Math.min(1 - before, ((1 - before) * dInc) / (1 - d0)) : 0;
    C.damage[city] = clamp(before + applied, 0, 1);

    // infrastructure integrity
    const i1 = H.inf(intensity, r), i0 = prev > 0 ? H.inf(prev, r) : 0;
    const iInc = Math.max(0, i1 - i0) * Math.sqrt(exposure);
    if (iInc > 0) {
      for (let k = 0; k < SYSTEMS.length; k++) {
        const f = H.sys[SYSTEMS[k]];
        if (f > 0) {
          const col = C[INT_COLS[SYSTEMS[k]]];
          col[city] = clamp(col[city] * (1 - Math.min(1, f * iInc)), 0, 1);
        }
      }
    }

    // people
    const p = typeof H.p === 'function' ? H.p(r) : H.p, L = typeof H.L === 'function' ? H.L(r) : H.L;
    let deathFrac = L * (dpow(d1, p) - dpow(d0, p)) * warnMul * lethality;
    if (deathFrac < 0) deathFrac = 0;
    const deaths = Math.min(present, present * deathFrac);
    const injured = Math.min(present - deaths, deaths * H.inj + present * dInc * 0.02);
    let displaced = pop * applied * 0.85;
    if (H.uninhabitable) displaced += pop * exposure * H.uninhabitable * Math.max(0, clamp(intensity, 0, 1) - clamp(Math.max(prev, 0), 0, 1));
    displaced = Math.min(displaced, Math.max(0, pop - deaths - C.displaced[city]));
    const lossUsd = applied * pop * world.gdpPerCap[country] * CAPITAL_PER_GDP;
    this._book(ev, city, country, deaths, injured, displaced, lossUsd);
    return { deaths, injured, displaced, lossUsd };
  }

  /**
   * Applies a hazard intensity to the rural population of one grid cell (people who do not
   * live in a listed city). Same arguments as city(); `cell` is a grid index.
   */
  cell(ev, hazard, cell, intensity, opts) {
    const H = HAZARDS[hazard];
    if (!H) throw new Error(`Unknown hazard "${hazard}"`);
    if (!(intensity > 0)) return null;
    const sim = this.sim, world = sim.world, K = sim.countries;
    const base = world.cellRuralPop[cell];
    if (!(base > 0)) return null;
    const country = world.layers.country[cell];
    if (country < 0) return null;
    const r = world.resilience[country];
    const exposure = opts && opts.exposure !== undefined ? clamp(opts.exposure, 0, 1) : 1;
    const lethality = opts && opts.lethality !== undefined ? opts.lethality : 1;
    const pop0 = world.countries[country].pop;
    let present = base * (pop0 > 0 ? K.pop[country] / pop0 : 0);
    // Warnings and evacuation orders of the nearest city of the same country reach the
    // countryside too, less completely.
    let warnMul = 1;
    const wc = world.cellWarnCity[cell];
    if (wc >= 0) {
      const C = sim.cities, alert = C.alert[wc], cityPop = C.pop[wc];
      if (alert > 0) warnMul = 1 - RURAL_REACH * (1 - H.warn[alert - 1]);
      if (cityPop > 0 && C.evacuated[wc] > 0) present *= 1 - RURAL_REACH * Math.min(1, C.evacuated[wc] / cityPop);
    }

    if (H.mode === 'rate') {
      const days = opts && opts.days !== undefined ? opts.days : 1;
      const powerMul = 1 + H.powerSensitive * (1 - K.power[country]);
      const frac = Math.min(0.2, H.rate(intensity, r) * days * powerMul * warnMul * lethality);
      const deaths = present * exposure * frac;
      this._book(ev, -1, country, deaths, deaths * H.inj, 0, 0);
      return { deaths, injured: deaths * H.inj, displaced: 0, lossUsd: 0 };
    }

    let prev = -1;
    if (ev) {
      const rec = ev.cellHits[hazard] || (ev.cellHits[hazard] = {});
      if (rec[cell] !== undefined) prev = rec[cell];
      if (intensity <= prev) return null;
      if (prev < 0 && intensity >= H.felt) ev.impact.affected += present * exposure;
      rec[cell] = intensity;
    }
    const d1 = H.dmg(intensity, r) * exposure;
    const d0 = prev > 0 ? H.dmg(prev, r) * exposure : 0;
    const dInc = Math.max(0, d1 - d0);
    const p = typeof H.p === 'function' ? H.p(r) : H.p, L = typeof H.L === 'function' ? H.L(r) : H.L;
    let deathFrac = L * (dpow(d1, p) - dpow(d0, p)) * warnMul * lethality;
    if (deathFrac < 0) deathFrac = 0;
    const deaths = present * deathFrac;
    const injured = deaths * H.inj + present * dInc * 0.02;
    const displaced = present * dInc * 0.85;
    const lossUsd = dInc * present * world.gdpPerCap[country] * CAPITAL_PER_GDP * 0.6;
    this._book(ev, -1, country, deaths, injured, displaced, lossUsd);
    return { deaths, injured, displaced, lossUsd };
  }

  /**
   * Applies a hazard to every city and rural cell within radiusKm of a point.
   * @param {(distKm:number, lat:number, lon:number, cityId:number) => number} intensityAt
   *        intensity at a distance from the centre (cityId is -1 for rural cells)
   * @returns {{deaths:number, injured:number, displaced:number, lossUsd:number, cities:number}}
   */
  area(ev, hazard, lat, lon, radiusKm, intensityAt, opts) {
    const world = this.sim.world;
    const total = { deaths: 0, injured: 0, displaced: 0, lossUsd: 0, cities: 0 };
    const add = (res) => {
      if (!res) return;
      total.deaths += res.deaths; total.injured += res.injured;
      total.displaced += res.displaced; total.lossUsd += res.lossUsd;
    };
    world.forCitiesWithin(lat, lon, radiusKm, (city, dist) => {
      const c = world.cities[city];
      const I = intensityAt(dist, c.lat, c.lon, city);
      if (I > 0) {
        const res = this.city(ev, hazard, city, I, opts);
        if (res) { add(res); total.cities++; }
      }
    });
    const grid = world.grid, rural = world.cellRuralPop;
    grid.forCellsWithin(lat, lon, radiusKm, (cell, dist) => {
      if (!(rural[cell] > 0)) return;
      const I = intensityAt(dist, grid.latOf(cell), grid.lonOf(cell), -1);
      if (I > 0) add(this.cell(ev, hazard, cell, I, opts));
    });
    return total;
  }

  /**
   * Direct damage to one infrastructure system of a city (for hazards that bypass the
   * vulnerability curves, e.g. a cascading grid failure). `loss` is the fraction of the
   * remaining integrity destroyed.
   */
  infra(ev, city, system, loss) {
    const col = this.sim.cities[INT_COLS[system]];
    if (!col) throw new Error(`Unknown infrastructure system "${system}"`);
    col[city] = clamp(col[city] * (1 - clamp(loss, 0, 1)), 0, 1);
    if (ev) {
      this.sim.cities.lastEvent[city] = ev.id;
      const rec = ev.hits.infra || (ev.hits.infra = {});
      if (rec[city] === undefined) { ev.impact.cities++; rec[city] = loss; } else if (loss > rec[city]) rec[city] = loss;
    }
  }

  /**
   * Books casualties that a module computed itself (country level, optionally in a city).
   * Use for effects that have no local intensity (famine, hospital overload, …).
   * `{ spread: true }` marks a country-wide cause: the cities lose their share of the dead.
   */
  casualties(ev, country, deaths, o) {
    const city = o && o.city !== undefined ? o.city : -1;
    if (o && o.spread && city < 0) this.thinCities(country, deaths);
    this._book(ev, city, country, Math.max(0, deaths), (o && o.injured) || 0, (o && o.displaced) || 0, (o && o.lossUsd) || 0);
  }

  /**
   * Country-wide mortality that is not tied to a place (an epidemic, a famine): takes the
   * cities' share of the dead out of the city populations, so that city and country totals
   * stay consistent. Books nothing — call it before the caller lowers countries.pop itself.
   */
  thinCities(country, deaths) {
    const sim = this.sim, pop = sim.countries.pop[country];
    if (!(deaths > 0) || !(pop > 0)) return;
    const keep = 1 - Math.min(1, deaths / pop), P = sim.cities.pop;
    const list = sim.world.countryCities[country];
    for (let i = 0; i < list.length; i++) P[list[i]] *= keep;
  }

  /** Books a direct economic loss without casualties. */
  loss(ev, country, usd) {
    this._book(ev, -1, country, 0, 0, 0, Math.max(0, usd));
  }

  _touch(ev, hazard, city, intensity, people) {
    const rec = ev.hits[hazard] || (ev.hits[hazard] = {});
    if (rec[city] === undefined) { ev.impact.cities++; ev.impact.affected += people; rec[city] = intensity; }
    else if (intensity > rec[city]) rec[city] = intensity;
  }

  _book(ev, city, country, deaths, injured, displaced, lossUsd) {
    const sim = this.sim, C = sim.cities, K = sim.countries;
    if (city >= 0) {
      if (deaths > C.pop[city]) deaths = C.pop[city];
      C.pop[city] -= deaths;
      C.deaths[city] += deaths;
      C.injured[city] += injured;
      C.displaced[city] += displaced;
    }
    if (country >= 0) {
      if (deaths > K.pop[country]) deaths = K.pop[country];
      K.pop[country] -= deaths;
      K.deaths[country] += deaths;
      K.injured[country] += injured;
      K.displaced[country] += displaced;
      K.lossUsd[country] += lossUsd;
    }
    if (ev) {
      const im = ev.impact;
      im.deaths += deaths; im.injured += injured; im.displaced += displaced; im.lossUsd += lossUsd;
      if (deaths > 0) {
        if (country >= 0) ev.countries[country] = (ev.countries[country] || 0) + deaths;
        if (city >= 0) ev.cityDeaths[city] = (ev.cityDeaths[city] || 0) + deaths;
      }
    }
  }
}
