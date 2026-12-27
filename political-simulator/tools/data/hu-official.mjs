/**
 * Hivatalos választókerületi adatok a Nemzeti Választási Iroda nyilvános adatszolgáltatásából:
 * körzethatárok, választópolgárok száma, 2026-os egyéni és vármegyei listás eredmény, 2022-es egyéni eredmény.
 *   node tools/data/hu-official.mjs [gyorsítótár mappa]
 * Személynevet nem ment, csak pártonként összesített szavazatszámot.
 */
import fs from 'node:fs'; import path from 'node:path'; import mapshaper from 'mapshaper';
const BASE = 'https://vtr.valasztas.hu/ogy2026/data', cache = process.argv[2] ?? path.join(process.env.TMPDIR ?? '/tmp', 'nvi'); fs.mkdirSync(cache, { recursive: true });
const get = async (p) => { const f = path.join(cache, p.replace(/\//g, '_')); if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8')); const r = await fetch(`${BASE}/${p}`); if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`); const t = await r.text(); fs.writeFileSync(f, t); await new Promise((q) => setTimeout(q, 250)); return JSON.parse(t); };
const v = await get('config.json'), ver = (n) => get(`${v.ver}/ver/${n}.json`), res = (n) => get(`${v.szavossz}/szavossz/${n}.json`);
const [poly, adat, jel, elozo, evk, lista, listak] = [await ver('OevkPoligonok'), await ver('OevkAdatok'), await ver('EgyeniJeloltek'), await ver('ElozoOevkEredmenyek'), await res('OevkJkv'), await res('ListasJkv'), await ver('ListakEsJeloltek')];
const REG = { 'Budapest főváros': 'BU', 'Baranya vármegye': 'BA', 'Bács-Kiskun vármegye': 'BK', 'Békés vármegye': 'BE', 'Borsod-Abaúj-Zemplén vármegye': 'BZ', 'Csongrád-Csanád vármegye': 'CS', 'Fejér vármegye': 'FE', 'Győr-Moson-Sopron vármegye': 'GS', 'Hajdú-Bihar vármegye': 'HB', 'Heves vármegye': 'HE', 'Jász-Nagykun-Szolnok vármegye': 'JN', 'Komárom-Esztergom vármegye': 'KE', 'Nógrád vármegye': 'NO', 'Pest vármegye': 'PE', 'Somogy vármegye': 'SO', 'Szabolcs-Szatmár-Bereg vármegye': 'SZ', 'Tolna vármegye': 'TO', 'Vas vármegye': 'VA', 'Veszprém vármegye': 'VE', 'Zala vármegye': 'ZA' };
const party = (s) => (/^TISZA/i.test(s) ? 'TISZA' : /^FIDESZ/i.test(s) ? 'FIDESZ' : /^MI HAZÁNK/i.test(s) ? 'MH' : /^MKKP/i.test(s) ? 'MKKP' : /^DK-JOBBIK/i.test(s) ? 'ELL' : /^DK$/i.test(s) ? 'DK' : 'EGYEB');
const roman = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'XXII', 'XXIII'];
const reg = new Map(adat.list.map((a) => [a.maz, REG[a.maz_nev]])), id = (o) => reg.get(o.maz) + o.evk, add = (o, k, x) => { o[k] = (o[k] ?? 0) + x; };
// ---- határok: közös élek szerint egyszerűsítve, hogy a szomszédok illeszkedjenek ----
const feat = poly.list.map((o) => ({ type: 'Feature', properties: { id: id(o) }, geometry: { type: 'MultiPolygon', coordinates: o.poligon.split(/[|;]/).map((r) => { const q = r.split(',').map((p) => p.trim().split(/\s+/).map(Number)).map(([lat, lon]) => [lon, lat]); if (q[0][0] !== q.at(-1)[0] || q[0][1] !== q.at(-1)[1]) q.push([...q[0]]); return [q]; }) } }));
const out = await mapshaper.applyCommands('-i in.json snap snap-interval=0.0004 -clean gap-fill-area=1km2 -simplify weighted 9% keep-shapes -clean -o out.json format=geojson precision=0.0001', { 'in.json': JSON.stringify({ type: 'FeatureCollection', features: feat }) });
const geo = new Map(JSON.parse(out['out.json']).features.map((f) => [f.properties.id, (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map((p) => p[0].slice(0, -1).map(([x, y]) => [+x.toFixed(4), +y.toFixed(4)]))]));
// ---- eredmények ----
const cand = new Map(jel.list.map((x) => [x.ej_id, party(x.jlcs_nev)])), tl = new Map(listak.list.map((x) => [x.tl_id, party(x.jlcs_nev)]));
const smc = {}, turn = {}; for (const o of evk.list) { const k = id(o); smc[k] = {}; for (const t of o.egyeni_jkv.tetelek) add(smc[k], cand.get(t.ej_id), t.szavazat); turn[k] = +(o.egyeni_jkv.szavazott_osszesen / o.egyeni_jkv.vp_osszes).toFixed(4); }
const county = {}; for (const m of lista.list) if (m.oszint === '4') { const k = 'HU-' + reg.get(m.maz); county[k] = {}; for (const t of m.tetelek) add(county[k], tl.get(t.tl_id), t.osszes_szavazat); }
const old = {}, oldCounty = {}; for (const o of elozo.list) { const r = reg.get(o.maz), p = party(o.jlcs_nev); add((oldCounty['HU-' + r] ??= {}), p, o.szavazat); if (r !== 'BU' && r !== 'PE') add((old[id(o)] ??= {}), p, o.szavazat); }
const rows = adat.list.map((a) => { const r = reg.get(a.maz), k = id(a), c = poly.list.find((p) => p.maz === a.maz && p.evk === a.evk).centrum.split(' ').map(Number), s = /^Budapest (\d+)\. kerület$/.exec(a.szekhely); return { id: k, region: 'HU-' + r, no: +a.evk, name: `${a.maz_nev.replace(/ (főváros|vármegye)$/, '')} ${+a.evk}.`, seat: s ? `${roman[+s[1]]}. kerület` : a.szekhely, lon: +c[1].toFixed(4), lat: +c[0].toFixed(4), electors: a.oevk_jeloltre_szavhat, turnout: turn[k], geo: geo.get(k) }; });
// ---- ellenőrzés a kihirdetett országos adatokkal ----
const sum = (o) => Object.values(o).reduce((q, x) => { for (const [k, y] of Object.entries(x)) add(q, k, y); return q; }, {}), won = {}; for (const x of Object.values(smc)) add(won, Object.entries(x).sort((p, q) => q[1] - p[1])[0][0], 1);
if (rows.length !== 106 || rows.some((r) => !r.geo?.length || !r.electors) || won.TISZA !== 96 || won.FIDESZ !== 10) throw new Error('A letöltött adat nem egyezik a hivatalos végeredménnyel.');
fs.writeFileSync('data/hu/oevk.json', JSON.stringify({ status: 'official', source: 'Nemzeti Választási Iroda, 2026. évi országgyűlési választás', url: 'https://vtr.valasztas.hu/ogy2026', validFrom: '2026-04-12', generated: evk.PvOnHeader.generated.slice(0, 10), results: { smc26: smc, list26: county, smc22: old, county22: oldCounty }, rows }));
console.log('körzetek:', rows.length, '| egyéni győzelmek:', won, '| egyéni 2026:', sum(smc), '| listás (vármegyei):', sum(county), '| egyéni 2022:', sum(oldCounty), '|', Math.round(fs.statSync('data/hu/oevk.json').size / 1024), 'KB');
