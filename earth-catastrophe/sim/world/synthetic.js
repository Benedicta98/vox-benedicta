// A small invented world in data-pack format, for fast unit tests of the engine itself.
// (Module tests use the real data pack.) Two continents, seven countries, a plate boundary.
import { encodeTyped } from '../core/codec.js';
import { dcos, dhypot } from '../core/dmath.js';

export function makeSyntheticWorldData() {
  const w = 360, h = 180, n = w * h;
  const elevation = new Int16Array(n), elevMax = new Int16Array(n), ruggedness = new Uint8Array(n);
  const landFrac = new Uint8Array(n), country = new Int16Array(n).fill(-1), plate = new Uint8Array(n);
  const boundaryDistKm = new Uint16Array(n), boundaryType = new Uint8Array(n), coastDistKm = new Uint16Array(n);
  const boxes = [
    // [latS, latN, lonW, lonE, countryId]
    [10, 50, -20, 10, 0], [10, 50, 10, 40, 1], [-30, 10, -20, 10, 2], [-30, 10, 10, 40, 3],
    [10, 60, 80, 100, 4], [10, 60, 100, 120, 5], [10, 60, 120, 140, 6],
  ];
  for (let r = 0; r < h; r++) {
    const lat = 90 - (r + 0.5);
    for (let c = 0; c < w; c++) {
      const lon = -180 + (c + 0.5);
      const i = r * w + c;
      elevation[i] = -4000; elevMax[i] = -3800;
      plate[i] = lon < 60 ? 0 : 1;
      boundaryDistKm[i] = Math.min(65535, Math.round(Math.abs(lon - 60) * 111 * dcos((lat * Math.PI) / 180)));
      boundaryType[i] = lat > 20 ? 1 : lat > -10 ? 4 : 3; // subduction in the north, transform, then a spreading ridge
      let coast = 3000;
      for (const [s, nn, ww, e, id] of boxes) {
        if (lat > s && lat < nn && lon > ww && lon < e) {
          const edge = Math.min(lat - s, nn - lat, lon - ww, e - lon);
          const ridge = Math.max(0, 1 - Math.abs(lon - (ww + e) / 2) / 4);
          elevation[i] = Math.round(150 + 2500 * ridge); elevMax[i] = elevation[i] + 400;
          ruggedness[i] = Math.round(200 * ridge);
          landFrac[i] = 255; country[i] = id;
          coast = Math.min(coast, edge * 111);
        } else {
          const dLat = Math.max(s - lat, 0, lat - nn), dLon = Math.max(ww - lon, 0, lon - e);
          coast = Math.min(coast, dhypot(dLat, dLon) * 111);
        }
      }
      coastDistKm[i] = Math.round(coast);
    }
  }
  const mk = (id, iso3, name, pop, gdpPc, beds, lat, lon, neighbors) => ({
    id, iso3, iso2: iso3.slice(0, 2), name, nameHu: name + 'ia', continent: id < 4 ? 'West' : 'East', subregion: 'Test',
    lat, lon, areaKm2: 1e6, pop, popYear: 2025, gdpUsd: pop * gdpPc, gdpYear: 2025, incomeGroup: gdpPc > 20000 ? 1 : gdpPc > 5000 ? 2 : 4,
    bedsPer1000: beds, physiciansPer1000: beds / 2, urbanPct: 60, electricityAccessPct: 95, internetPct: 70,
    airPassengers: pop * 0.5, agriGdpPct: 5, tradeGdpPct: 60, lifeExpectancy: 75, estimated: [], neighbors, capitalCity: -1,
  });
  const countries = [
    mk(0, 'AAA', 'Alpha', 80e6, 45000, 6, 30, -5, [1, 2]),
    mk(1, 'BBB', 'Beta', 60e6, 12000, 3, 30, 25, [0, 3]),
    mk(2, 'CCC', 'Gamma', 120e6, 1500, 0.8, -10, -5, [0, 3]),
    mk(3, 'DDD', 'Delta', 40e6, 4000, 1.5, -10, 25, [1, 2]),
    mk(4, 'EEE', 'Epsilon', 300e6, 9000, 2.5, 35, 90, [5]),
    mk(5, 'FFF', 'Zeta', 150e6, 30000, 5, 35, 110, [4, 6]),
    mk(6, 'GGG', 'Eta', 30e6, 600, 0.4, 35, 130, [5]),
  ];
  const cities = [];
  const addCity = (name, c, lat, lon, pop, capital = false, coastal = false) => {
    cities.push({ id: cities.length, name, nameHu: name, country: c, lat, lon, pop, capital, coastal, elev: coastal ? 5 : 200, admin1: '' });
  };
  addCity('Alphaville', 0, 30.2, -5.3, 9e6, true); addCity('Port Alpha', 0, 11.2, -3.4, 4e6, false, true); addCity('Northgate', 0, 48.3, 2.2, 2e6, false, true);
  addCity('Betaburg', 1, 30.4, 25.6, 7e6, true); addCity('East Beta', 1, 28.7, 39.2, 3e6, false, true);
  addCity('Gammatown', 2, -10.4, -5.5, 14e6, true); addCity('South Gamma', 2, -28.6, -2.1, 5e6, false, true); addCity('West Gamma', 2, -5.2, -19.1, 3e6, false, true);
  addCity('Deltaport', 3, -10.6, 39.3, 6e6, true, true);
  addCity('Epsilon City', 4, 35.3, 90.4, 22e6, true); addCity('Lower Epsilon', 4, 11.3, 91.7, 11e6, false, true); addCity('Upper Epsilon', 4, 58.4, 85.2, 4e6, false, true);
  addCity('Zetapolis', 5, 35.5, 110.2, 18e6, true); addCity('Zeta Bay', 5, 11.4, 108.3, 8e6, false, true);
  addCity('Etaville', 6, 35.6, 139.2, 5e6, true, true); addCity('Eta South', 6, 12.3, 131.5, 2e6, false, true);
  cities.sort((a, b) => b.pop - a.pop);
  cities.forEach((c, i) => { c.id = i; });
  countries.forEach((c) => { c.capitalCity = cities.findIndex((x) => x.country === c.id && x.capital); });
  const enc = (arr) => { const e = encodeTyped(arr); return { dtype: e.$t, n: e.n, data: e.d }; };
  return {
    format: 'earth-catastrophe-world', version: 1, generatedAt: 'synthetic',
    grid: { w, h, cellDeg: 1, layers: {
      elevation: encodeTyped(elevation), elevMax: encodeTyped(elevMax), ruggedness: encodeTyped(ruggedness),
      landFrac: encodeTyped(landFrac), country: encodeTyped(country), plate: encodeTyped(plate),
      boundaryDistKm: encodeTyped(boundaryDistKm), boundaryType: encodeTyped(boundaryType), coastDistKm: encodeTyped(coastDistKm),
    } },
    countries, cities,
    plates: [{ id: 0, code: 'WP', name: 'West' }, { id: 1, code: 'EP', name: 'East' }],
    plateBoundaries: [
      { type: 1, plates: [0, 1], points: [[20, 60], [40, 60], [60, 60]] },
      { type: 4, plates: [0, 1], points: [[-10, 60], [5, 60], [20, 60]] },
      { type: 3, plates: [0, 1], points: [[-60, 60], [-35, 60], [-10, 60]] },
    ],
    volcanoes: [
      { id: 0, name: 'Mount Test', nameHu: 'Teszt-hegy', lat: 30, lon: 62, elev: 2500, country: -1, kind: 'stratovolcano' },
      { id: 1, name: 'Eta Peak', nameHu: 'Eta-csúcs', lat: 36.5, lon: 130.5, elev: 3100, country: 6, kind: 'stratovolcano' },
      { id: 2, name: 'Beta Caldera', nameHu: 'Béta-kaldera', lat: 29.5, lon: 38.5, elev: 1400, country: 1, kind: 'caldera' },
    ],
    airports: cities.slice(0, 8).map((c, i) => ({ id: i, iata: `T${String(i).padStart(2, '0')}`, name: c.name, lat: c.lat, lon: c.lon, city: c.id, rank: i < 3 ? 1 : 3 })),
    ports: cities.filter((c) => c.coastal).slice(0, 6).map((c, i) => ({ id: i, name: `Port of ${c.name}`, lat: c.lat, lon: c.lon, city: c.id, rank: i < 2 ? 1 : 2 })),
    powerPlants: [
      { id: 0, name: 'Alpha Nuclear', lat: 31.5, lon: -4.5, country: 0, fuel: 'nuclear', mw: 3200 },
      { id: 1, name: 'Zeta Bay Nuclear', lat: 11.6, lon: 108.6, country: 5, fuel: 'nuclear', mw: 2400 },
      { id: 2, name: 'Epsilon Dam', lat: 34.5, lon: 89.5, country: 4, fuel: 'hydro', mw: 6000 },
      { id: 3, name: 'Gamma Coal', lat: -9.5, lon: -4.5, country: 2, fuel: 'coal', mw: 1800 },
    ],
    countryEnergyMix: { AAA: { nuclear: 0.5, gas: 0.3, wind: 0.2 }, EEE: { hydro: 0.4, coal: 0.6 }, FFF: { nuclear: 0.3, gas: 0.7 }, CCC: { coal: 0.8, hydro: 0.2 } },
    rivers: [{ name: 'Test River', nameHu: 'Teszt-folyó', rank: 1, points: [[45, 90.5], [35, 90.5], [25, 91], [11.5, 91.5]] }],
  };
}
