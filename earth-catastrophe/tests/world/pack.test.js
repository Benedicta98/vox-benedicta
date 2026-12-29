// The world data pack against independent facts: values that were not taken from the pipeline's
// sources but are common knowledge (city coordinates, the height of Everest, the land share of
// the Earth ...). The format itself is checked in detail by tools/geodata/validate_world.py.
//
// EC_WORLD_PACK=/path/world.json tests another pack (build_world.py --out DIR).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadWorld } from '../../sim/world/load-node.js';
import { haversineKm } from '../../sim/core/geo.js';
import { GPS_COUNTRIES } from '../../sim/foundation/countries.js';

const PACK = process.env.EC_WORLD_PACK || fileURLToPath(new URL('../../data/world/world.json', import.meta.url));
const world = process.env.EC_WORLD_PACK ? loadWorld(PACK) : loadWorld();
const meta = JSON.parse(readFileSync(PACK.replace(/world\.json$/, 'world.meta.json'), 'utf8'));
const { countries, cities, layers: L, grid } = world;

const country = (iso3) => countries[world.byIso3[iso3]];
const isoOfCity = (id) => (id >= 0 ? countries[cities[id].country].iso3 : null);
const airport = (iata) => world.airports.find((a) => a.iata === iata);

test('no NaN, null or infinite number anywhere', () => {
  const raw = JSON.parse(readFileSync(PACK, 'utf8'));
  const bad = [];
  (function walk(v, path) {
    if (v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v))) bad.push(path);
    else if (typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], `${path}.${k}`);
  })(raw, '$');
  assert.deepEqual(bad, []);
});

test('coordinates are in range and ids equal indices', () => {
  for (const key of ['countries', 'cities', 'volcanoes', 'airports', 'ports', 'powerPlants']) {
    world[key].forEach((o, i) => {
      assert.equal(o.id, i, `${key}[${i}].id`);
      assert.ok(o.lat >= -90 && o.lat <= 90 && o.lon >= -180 && o.lon < 180, `${key}[${i}] ${o.name}: ${o.lat}, ${o.lon}`);
    });
  }
  for (const b of world.plateBoundaries) for (const [la, lo] of b.points) assert.ok(Math.abs(la) <= 90 && lo >= -180 && lo < 180);
});

test('number and order of countries and cities are frozen (saved games index into them)', () => {
  assert.equal(countries.length, 240);
  assert.equal(cities.length, 1634);
  const iso = countries.map((c) => c.iso3);
  assert.deepEqual(iso, [...iso].sort(), 'countries are sorted by ISO code');
  for (let i = 1; i < cities.length; i++) assert.ok(cities[i - 1].pop >= cities[i].pop, `city ${i} is out of order`);
  assert.deepEqual([0, 100, 500, 1000, 1633].map((i) => cities[i].name), ['Tokyo', 'Rome', 'Aden', 'Mazatlán', 'Bir Lehlou']);
});

test('world population is plausible and matches the UN total', () => {
  const sum = countries.reduce((s, c) => s + c.pop, 0);
  assert.ok(sum > 7.9e9 && sum < 8.5e9, `sum of countries: ${sum}`);
  const cityPop = new Float64Array(countries.length);
  for (const c of cities) cityPop[c.country] += c.pop;
  countries.forEach((c, i) => assert.ok(cityPop[i] <= c.pop, `${c.iso3}: cities ${cityPop[i]} > country ${c.pop}`));
  // what the simulation spreads over the map must give back the whole population
  const rural = world.cellRuralPop.reduce((s, v) => s + v, 0), urban = cityPop.reduce((s, v) => s + v, 0);
  assert.ok(Math.abs(rural + urban - sum) / sum < 0.005, `rural + urban = ${rural + urban}, countries = ${sum}`);
  const order = [...countries].sort((a, b) => b.pop - a.pop).slice(0, 5).map((c) => c.iso3);
  assert.deepEqual(order, ['IND', 'CHN', 'USA', 'IDN', 'PAK']);
});

test('land covers about 29 % of the globe', () => {
  let land = 0, all = 0;
  for (let i = 0; i < grid.size; i++) { const a = grid.cellAreaKm2(i); all += a; land += (a * L.landFrac[i]) / 255; }
  assert.ok(Math.abs(all / 510.07e6 - 1) < 0.01, `globe area ${all}`);
  assert.ok(land / all > 0.28 && land / all < 0.305, `land fraction ${land / all}`);
});

test('well-known cities are at the right place, in the right country', () => {
  const known = [
    ['Budapest', 'HUN', 47.50, 19.04], ['Tokyo', 'JPN', 35.68, 139.69], ['Manila', 'PHL', 14.60, 120.98],
    ['New Orleans', 'USA', 29.95, -90.07], ['Jakarta', 'IDN', -6.20, 106.82], ['Reykjavík', 'ISL', 64.15, -21.94],
    ['London', 'GBR', 51.51, -0.13], ['Sydney', 'AUS', -33.87, 151.21], ['Cairo', 'EGY', 30.04, 31.24],
    ['São Paulo', 'BRA', -23.55, -46.63], ['Lagos', 'NGA', 6.45, 3.39], ['Mexico City', 'MEX', 19.43, -99.13],
    ['Naples', 'ITA', 40.85, 14.27], ['Santiago', 'CHL', -33.45, -70.67], ['Istanbul', 'TUR', 41.01, 28.98],
    ['Dhaka', 'BGD', 23.81, 90.41], ['Kathmandu', 'NPL', 27.72, 85.32], ['Port-au-Prince', 'HTI', 18.54, -72.34],
    ['Honolulu', 'USA', 21.31, -157.86], ['Wellington', 'NZL', -41.29, 174.78],
  ];
  for (const [name, iso3, lat, lon] of known) {
    const hit = cities.filter((c) => c.name === name && countries[c.country].iso3 === iso3);
    assert.ok(hit.length >= 1, `${name} (${iso3}) is missing`);
    const d = haversineKm(hit[0].lat, hit[0].lon, lat, lon);
    assert.ok(d < 20, `${name} is ${d.toFixed(0)} km off`);
  }
});

test('seaOpen: bays and enclosed seas are sheltered, open coasts are not', () => {
  const open = (name, iso3) => cities.find((c) => c.name === name && countries[c.country].iso3 === iso3).seaOpen;
  for (const c of cities) {
    assert.ok(c.seaOpen >= 0 && c.seaOpen <= 1, `${c.name}: ${c.seaOpen}`);
    if (!c.coastal) assert.equal(c.seaOpen, 0, `${c.name} is inland`);
  }
  for (const [name, iso3, max] of [['Tokyo', 'JPN', 0.12], ['Kawasaki', 'JPN', 0.12], ['Yokohama', 'JPN', 0.12], ['Nagoya', 'JPN', 0.1],
    ['Ōsaka', 'JPN', 0.1], ['New Orleans', 'USA', 0.15], ['Istanbul', 'TUR', 0.1], ['Odessa', 'UKR', 0.2], ['Baku', 'AZE', 0.2]]) {
    assert.ok(open(name, iso3) <= max, `${name}: ${open(name, iso3)} > ${max}`);
  }
  // On a straight open coast half of the rays point inland, so 0.5 is a high value. Miami is not
  // here: the Bahamas and Cuba stand within 400 km and leave 0.15.
  for (const [name, iso3, min] of [['Sendai', 'JPN', 0.3], ['Banda Aceh', 'IDN', 0.35], ['Honolulu', 'USA', 0.35], ['Chennai', 'IND', 0.35],
    ['Sydney', 'AUS', 0.35], ['Valparaíso', 'CHL', 0.35]]) {
    assert.ok(open(name, iso3) >= min, `${name}: ${open(name, iso3)} < ${min}`);
  }
});

test('cities lie in or next to a grid cell of their own country', () => {
  const off = cities.filter((c) => {
    const own = [];
    for (const dla of [-1, 0, 1]) for (const dlo of [-1, 0, 1]) {
      own.push(world.countryAt(Math.max(-89.9, Math.min(89.9, c.lat + dla)), ((c.lon + dlo + 540) % 360) - 180));
    }
    return !own.includes(c.country) && world.countryCells[c.country].length > 0;
  });
  assert.ok(off.length <= 3, off.map((c) => `${c.name}/${countries[c.country].iso3}`).join(', '));
});

test('every sovereign country of the political simulator is present with usable values', () => {
  const sovereign = GPS_COUNTRIES.filter((c) => c[4] === 1);
  assert.equal(sovereign.length, 197);
  for (const [id, , , name] of sovereign) {
    const c = countries[world.byGps[id]];
    assert.ok(c, `${id} ${name} is missing`);
    assert.ok(c.pop > 0 && c.popYear >= 2010, `${id} population ${c.pop} (${c.popYear})`);
    const pc = c.gdpUsd / c.pop;
    assert.ok(pc > 150 && pc < 350000, `${id} GDP per person ${pc}`);
    assert.ok(c.bedsPer1000 > 0.05 && c.bedsPer1000 < 25, `${id} beds ${c.bedsPer1000}`);
    assert.ok(c.physiciansPer1000 > 0 && c.physiciansPer1000 < 12, `${id} physicians ${c.physiciansPer1000}`);
    assert.ok(c.lifeExpectancy > 45 && c.lifeExpectancy < 90, `${id} life expectancy ${c.lifeExpectancy}`);
    // real (dated, 2000 or later) or explicitly marked as an estimate
    for (const f of ['pop', 'gdpUsd', 'bedsPer1000', 'physiciansPer1000', 'urbanPct', 'electricityAccessPct',
      'internetPct', 'airPassengers', 'agriGdpPct', 'tradeGdpPct', 'lifeExpectancy']) {
      const year = meta.indicatorYears[f][c.iso3];
      assert.ok(c.estimated.includes(f) || year >= 2000, `${id}.${f}: year ${year}, not marked as estimated`);
    }
  }
});

test('hospital beds: published values where they exist', () => {
  // WHO / OECD order of magnitude, wide bands
  for (const [iso3, lo, hi] of [['HUN', 6, 7.5], ['JPN', 12, 14], ['USA', 2.4, 3.2], ['DEU', 7, 8.5], ['GBR', 2.1, 2.9], ['IND', 0.4, 1.8], ['HKG', 4, 6]]) {
    const c = country(iso3);
    assert.ok(!c.estimated.includes('bedsPer1000'), `${iso3} is an estimate`);
    assert.ok(c.bedsPer1000 >= lo && c.bedsPer1000 <= hi, `${iso3}: ${c.bedsPer1000}`);
  }
  const sov = countries.filter((c) => c.sovereign && c.estimated.includes('bedsPer1000')).map((c) => c.iso3);
  assert.deepEqual(sov, ['LIE', 'SLB', 'SSD', 'TWN', 'VAT', 'XKX'], 'sovereign countries with an estimated bed count');
});

test('capitals', () => {
  for (const c of countries) {
    if (c.capitalCity >= 0) {
      assert.equal(cities[c.capitalCity].country, c.id, c.iso3);
      assert.equal(cities[c.capitalCity].capital, true, c.iso3);
    }
    if (c.sovereign) assert.ok(c.capitalCity >= 0 || c.capitalPlace, `${c.iso3} has no capital`);
  }
  assert.equal(cities.filter((c) => c.capital).length, countries.filter((c) => c.capitalCity >= 0).length);
  for (const [iso3, name] of [['HUN', 'Budapest'], ['JPN', 'Tokyo'], ['PHL', 'Manila'], ['ISL', 'Reykjavík'], ['AUS', 'Canberra'],
    ['BRA', 'Brasília'], ['TUR', 'Ankara'], ['NGA', 'Abuja'], ['KAZ', 'Astana'], ['MMR', 'Naypyidaw'], ['TZA', 'Dodoma'],
    ['ZAF', 'Pretoria'], ['CIV', 'Yamoussoukro'], ['PRI', 'San Juan']]) {
    assert.equal(cities[country(iso3).capitalCity].name, name, iso3);
  }
});

test('grid layers are in physical ranges', () => {
  let min = Infinity, max = -Infinity, maxCell = -Infinity;
  for (let i = 0; i < grid.size; i++) {
    min = Math.min(min, L.elevation[i]); max = Math.max(max, L.elevation[i]); maxCell = Math.max(maxCell, L.elevMax[i]);
    assert.ok(L.elevMax[i] >= L.elevation[i]);
    assert.ok(L.boundaryType[i] <= 4 && L.plate[i] < world.plates.length);
    // Point Nemo, the farthest point from land, is 2 690 km out; the 1:50m coast lacks the smallest atolls
    assert.ok(L.coastDistKm[i] <= 2900, `cell ${i}: ${L.coastDistKm[i]} km from the coast`);
  }
  assert.ok(min >= -11000 && min < -7000, `deepest cell ${min}`);
  assert.ok(max > 5000 && max < 6500, `highest cell mean ${max}`);       // Tibetan plateau
  assert.ok(maxCell > 8000 && maxCell <= 8900, `highest point ${maxCell}`); // Everest, 8 849 m
  assert.ok(world.elevationAt(52.5, 5.5) < 30, 'Netherlands are low');
  assert.ok(world.elevationAt(-16.5, -68.5) > 3000, 'Altiplano is high');
  assert.ok(world.elevationAt(11.3, 142.3) < -5000, 'Mariana trench is deep');
});

test('airports and ports belong to a plausible city and country', () => {
  for (const key of ['airports', 'ports']) {
    for (const a of world[key]) {
      if (a.city < 0) continue;
      const c = cities[a.city];
      assert.equal(c.country, a.country, `${key} ${a.name}: city ${c.name} is in another country`);
      assert.ok(haversineKm(a.lat, a.lon, c.lat, c.lon) <= 60.5, `${key} ${a.name} – ${c.name}`);
    }
    assert.ok(world[key].filter((a) => a.country < 0).length <= 1, key);
  }
  const codes = world.airports.map((a) => a.iata).filter(Boolean);
  assert.ok(codes.every((c) => /^[A-Z0-9]{3}$/.test(c)));
  assert.equal(new Set(codes).size, codes.length, 'IATA codes are unique');
  for (const [iata, name, iso3] of [['BUD', 'Budapest', 'HUN'], ['HND', 'Tokyo', 'JPN'], ['MNL', 'Manila', 'PHL'], ['MSY', 'New Orleans', 'USA'],
    ['CGK', 'Jakarta', 'IDN'], ['LHR', 'London', 'GBR'], ['CDG', 'Paris', 'FRA'], ['FCO', 'Rome', 'ITA'], ['REK', 'Reykjavík', 'ISL']]) {
    const a = airport(iata);
    assert.ok(a, iata);
    assert.equal(cities[a.city]?.name, name, iata);
    assert.equal(isoOfCity(a.city), iso3, iata);
  }
  for (const [port, name] of [['Yokohama', 'Yokohama'], ['Manila', 'Manila'], ['Rotterdam', 'Rotterdam'], ['Houston', 'Houston']]) {
    const p = world.ports.find((x) => x.name === port);
    assert.equal(cities[p.city]?.name, name, port);
  }
});

test('power plants are in their country', () => {
  const find = (re) => world.powerPlants.find((p) => re.test(p.name));
  for (const [re, iso3, fuel, lat, lon] of [[/^Paks/, 'HUN', 'nuclear', 46.57, 18.85], [/Three Gorges/, 'CHN', 'hydro', 30.82, 111.0],
    [/^Itaipu/i, 'BRA', 'hydro', -25.41, -54.59], [/^Aguirre$/, 'PRI', 'oil', 17.95, -66.23], [/^ESCOMBRERAS GRUPO 1/, 'ESP', 'gas', 37.57, -0.94]]) {
    const p = find(re);
    assert.ok(p, String(re));
    assert.equal(countries[p.country].iso3, iso3, p.name);
    assert.equal(p.fuel, fuel, p.name);
    assert.ok(haversineKm(p.lat, p.lon, lat, lon) < 30, `${p.name} at ${p.lat}, ${p.lon}`);
  }
  // country label against the map; states without a grid cell near the plant are measured in the validator
  const far = world.powerPlants.filter((p) => p.country >= 0 && world.nearestCountry(p.lat, p.lon, 300) !== p.country
    && !world.countryCells[p.country].some((c) => haversineKm(p.lat, p.lon, grid.latOf(c), grid.lonOf(c)) < 200)
    && haversineKm(p.lat, p.lon, countries[p.country].lat, countries[p.country].lon) > 100);
  assert.deepEqual(far.map((p) => p.name), []);
});

test('plates, plate boundaries and volcanoes', () => {
  assert.equal(world.plates.length, 52, 'PB2002 has 52 plates');
  let km = 0;
  const byType = [0, 0, 0, 0, 0];
  for (const b of world.plateBoundaries) for (let i = 1; i < b.points.length; i++) {
    const [p, q] = [b.points[i - 1], b.points[i]];
    const d = haversineKm(p[0], p[1], q[0], q[1]);
    km += d; byType[b.type] += d;
  }
  assert.ok(km > 240000 && km < 275000, `total boundary length ${km} km (Bird 2003: about 260 000)`);
  assert.ok(byType[1] > 45000 && byType[1] < 58000, `subduction zones ${byType[1]} km (Bird 2003: about 51 000)`);
  assert.ok(world.volcanoes.length > 900 && world.volcanoes.length < 1600, `${world.volcanoes.length} volcanoes`);
  for (const [re, iso3, lat, lon, elev] of [[/Etna/, 'ITA', 37.75, 14.99, 3350], [/^(Mount )?Fuji/, 'JPN', 35.36, 138.73, 3776],
    [/Pinatubo/, 'PHL', 15.13, 120.35, 1486], [/St\. Helens/, 'USA', 46.2, -122.18, 2549], [/Vesuvius/, 'ITA', 40.82, 14.43, 1281]]) {
    const v = world.volcanoes.find((x) => re.test(x.name));
    assert.ok(v, String(re));
    assert.equal(countries[v.country].iso3, iso3, v.name);
    assert.ok(haversineKm(v.lat, v.lon, lat, lon) < 15, `${v.name} at ${v.lat}, ${v.lon}`);
    assert.ok(Math.abs(v.elev - elev) < 120, `${v.name}: ${v.elev} m`);
  }
  // most volcanoes sit near a plate boundary
  const near = world.volcanoes.filter((v) => L.boundaryDistKm[grid.index(v.lat, v.lon)] < 600).length;
  assert.ok(near / world.volcanoes.length > 0.75);
});

test('the meta file documents every source: licence, vintage, attribution, checksum', () => {
  assert.ok(meta.sources.length >= 8);
  for (const s of meta.sources) {
    for (const f of ['name', 'publisher', 'version', 'url', 'licence', 'licenceUrl', 'attribution', 'vintage', 'retrievedLast', 'sha256']) {
      assert.ok(typeof s[f] === 'string' && s[f].length > 0, `${s.group}.${f}`);
    }
    assert.match(s.licence, /^(Public domain|CC0|CC BY 4\.0|ODC-By)/, `${s.group}: ${s.licence}`);
  }
  assert.equal(meta.counts.cities, cities.length);
  assert.equal(meta.counts.countries, countries.length);
});
