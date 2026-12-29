// Földrajzi adatcsővezeték: Natural Earth (közkincs) → egyszerűsített, közös élű topológia.
// Kimenet: data/geo/world.json (régiók és országok), data/geo/cities.json, data/geo/water.json
// Használat: node tools/data/geo.mjs [gyorsítótár-mappa]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import mapshaper from 'mapshaper';

const cache = process.argv[2] ?? path.join(os.tmpdir(), 'gps-cache');
fs.mkdirSync(cache, { recursive: true });
const BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson';
async function get(name) {
  const file = path.join(cache, name + '.geojson');
  if (!fs.existsSync(file)) {
    const res = await fetch(`${BASE}/${name}.geojson`);
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// Országok, ahol az admin-1 szint túl aprózott: a statisztikai/történeti régió a játékbeli egység.
const BY_REGION = new Set(['GBR', 'SVN', 'LVA', 'PHL', 'ITA', 'FRA', 'MKD', 'AZE', 'MLT', 'ESP', 'BFA', 'UGA']);
// Magyarország: a megyei jogú városok a vármegyéjükhöz tartoznak.
const HU_MERGE = { SN: 'GS', GY: 'GS', SD: 'CS', HV: 'CS', ST: 'NO', SK: 'JN', ED: 'PE', EG: 'HE', MI: 'BZ', DU: 'FE', SF: 'FE', KM: 'BK', TB: 'KE', SH: 'VA', ZE: 'ZA', NK: 'ZA', VM: 'VE', KV: 'SO', PS: 'BA', SS: 'TO', BC: 'BE', DE: 'HB', NY: 'SZ' };
// De facto igazgatott területek a széles körben elismert államhoz rendelve (lásd docs/ADATFORRASOK.md).
const REASSIGN = { SOL: 'SOM', CYN: 'CYP', WSB: 'CYP', ESB: 'CYP', USG: 'CUB', KAB: 'KAZ', KAS: 'IND', CNM: 'CYP' };
const DROP = new Set(['CLP', 'PGA', 'CSI', 'UMI', 'SCR', 'BJN', 'SER', 'BRT', 'SPI', 'ATA']);

const adm1 = await get('ne_10m_admin_1_states_provinces');
const adm0 = await get('ne_50m_admin_0_countries');
const places = await get('ne_10m_populated_places_simple');
const lakes = await get('ne_50m_lakes');
const rivers = await get('ne_50m_rivers_lake_centerlines');

const features = [];
for (const f of adm1.features) {
  const p = f.properties;
  let c = REASSIGN[p.adm0_a3] ?? p.adm0_a3;
  if (DROP.has(c) || !f.geometry) continue;
  if (/^(Crimea|Sevastopol)$/.test(p.name ?? '') || ['UA-43', 'UA-40'].includes(p.iso_3166_2)) c = 'UKR';
  let id = p.iso_3166_2 && !/~|-99/.test(p.iso_3166_2) ? p.iso_3166_2 : p.adm1_code;
  let name = p.name_hu && c === 'HUN' ? p.name_hu : p.name;
  if (c === 'HUN') {
    const k = p.iso_3166_2.slice(3);
    id = 'HU-' + (HU_MERGE[k] ?? k);
    name = HU_MERGE[k] ? null : p.name_hu;
  } else if (BY_REGION.has(c)) {
    const r = p.region ?? p.name;
    id = c + ':' + r;
    name = r;
  }
  features.push({ type: 'Feature', geometry: f.geometry, properties: { c, id: c + '|' + id, n: name ?? id, main: c === 'HUN' && name == null ? 0 : 1 } });
}
console.log('admin-1 egységek:', features.length);

const input = { 'a.json': JSON.stringify({ type: 'FeatureCollection', features }) };
const keep = `c=='HUN' ? 0.6 : (['AUT','SVK','SVN','HRV','SRB','ROU','UKR'].indexOf(c)>=0 ? 0.09 : 0.028)`;
const out = await mapshaper.applyCommands(
  `-i a.json snap -simplify variable weighted keep-shapes percentage="${keep}" -dissolve id copy-fields=c,n where="true" -filter-islands min-area=60km2 keep-shapes -clean -o w.json format=topojson quantization=200000 id-field=id`, input);
const topo = JSON.parse(out['w.json']);
const layer = topo.objects[Object.keys(topo.objects)[0]];
// a dissolve az első elem nevét viszi tovább; a főegység nevét állítjuk vissza
const mainName = new Map();
for (const f of features) if (f.properties.main) mainName.set(f.properties.id, f.properties.n);

// ---- bináris kódolás: zigzag-varint a kvantált íveken ----
const bytes = [];
const varint = (n) => { let z = n < 0 ? -2 * n - 1 : 2 * n; while (z >= 128) { bytes.push((z % 128) | 128); z = Math.floor(z / 128); } bytes.push(z); };
varint(topo.arcs.length);
let pts = 0;
for (const arc of topo.arcs) { varint(arc.length); for (const [x, y] of arc) { varint(x); varint(y); pts++; } }
const regions = layer.geometries.filter((g) => g.arcs?.length).map((g) => {
  const [c, id] = [g.properties.c, String(g.id ?? g.properties.id).split('|').slice(1).join('|')];
  return { c, id, n: mainName.get(c + '|' + id) ?? g.properties.n, a: g.type === 'Polygon' ? [g.arcs] : g.arcs };
}).sort((p, q) => (p.c < q.c ? -1 : p.c > q.c ? 1 : p.id < q.id ? -1 : 1));

const world = { source: 'Natural Earth 5.2.0-pre, 1:10m admin-1 (közkincs)', transform: topo.transform, arcs: Buffer.from(bytes).toString('base64'), regions };
fs.writeFileSync('data/geo/world.json', JSON.stringify(world));
console.log('ívek', topo.arcs.length, 'pontok', pts, 'régiók', regions.length, 'országok', new Set(regions.map((r) => r.c)).size, 'KB', Math.round(fs.statSync('data/geo/world.json').size / 1024));

// ---- országcímkék és azonosítók ----
const meta = {};
for (const f of adm0.features) {
  const p = f.properties;
  meta[p.ADM0_A3] = { iso2: p.ISO_A2_EH, iso3: p.ISO_A3_EH, fips: p.FIPS_10, hu: p.NAME_HU, en: p.NAME_EN, type: p.TYPE, sov: p.SOV_A3, sovName: p.SOVEREIGNT, cont: p.CONTINENT, sub: p.SUBREGION, lx: p.LABEL_X, ly: p.LABEL_Y, rank: p.LABELRANK, pop: p.POP_EST, popY: p.POP_YEAR, gdp: p.GDP_MD, gdpY: p.GDP_YEAR };
}
fs.writeFileSync(path.join(cache, 'meta.json'), JSON.stringify(meta));

// ---- városok (éjszakai fények, régiós súlyok, nevek) ----
const cities = places.features.map((f) => { const p = f.properties; return [REASSIGN[p.adm0_a3] ?? p.adm0_a3, p.name, +p.longitude.toFixed(2), +p.latitude.toFixed(2), Math.round(Math.max(p.pop_max, p.pop_min, 0) / 1000), p.adm0cap ? 1 : 0]; }).filter((c) => c[4] >= 5).sort((a, b) => b[4] - a[4]);
fs.writeFileSync('data/geo/cities.json', JSON.stringify({ source: 'Natural Earth 1:10m populated places (közkincs)', columns: ['ország', 'név', 'lon', 'lat', 'népesség (ezer)', 'főváros'], rows: cities }));
console.log('városok', cities.length, Math.round(fs.statSync('data/geo/cities.json').size / 1024), 'KB');

// ---- tavak, folyók ----
const simp = async (feats) => (await mapshaper.applyCommands('-i i.json -simplify 12% keep-shapes -filter-fields -o o.json precision=0.02 format=geojson', { 'i.json': JSON.stringify({ type: 'FeatureCollection', features: feats.map((f) => ({ ...f, properties: {} })) }) }))['o.json'];
const w = { 'l.json': await simp(lakes.features.filter((f) => f.properties.scalerank <= 3)), 'r.json': await simp(rivers.features.filter((f) => f.properties.scalerank <= 5 && f.geometry)) };
const geoms = (s) => { const j = JSON.parse(s); return (j.geometries ?? j.features.map((f) => f.geometry)).filter(Boolean); };
const flat = (r) => r.map(([x, y]) => [Math.round(x * 50), Math.round(y * 50)]).reduce((acc, [x, y], i, a) => { if (i === 0) acc.push(x, y); else acc.push(x - a[i - 1][0], y - a[i - 1][1]); return acc; }, []);
const lk = geoms(w['l.json']).flatMap((g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)).map((poly) => flat(poly[0]));
const rv = geoms(w['r.json']).flatMap((g) => (g.type === 'LineString' ? [g.coordinates] : g.coordinates)).map(flat);
fs.writeFileSync('data/geo/water.json', JSON.stringify({ source: 'Natural Earth 1:50m lakes, rivers (közkincs)', scale: 50, lakes: lk, rivers: rv }));
console.log('víz', lk.length, rv.length, Math.round(fs.statSync('data/geo/water.json').size / 1024), 'KB');
