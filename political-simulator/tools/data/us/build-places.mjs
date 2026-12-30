// places.json építője: az Egyesült Államok települései, nagy iskolakörzetei és a megyék helyi önkormányzati összesítői.
//  - `pl`: a 10 000 főnél népesebb bejegyzett települések (Census SUMLEV 162) és a településként működő kisebb közigazgatási
//    egységek (town, township; SUMLEV 061) egy táblában, a 2025-ös népesség csökkenő sorrendjében (holtversenynél a 7 jegyű
//    kód szerint); név, tagállam, fő megye, 5 jegyű FIPS-kód, a 2020. április 1-jei becslési alap és a 2025. július 1-jei
//    becslés, vetített pont a térkép rácsán; az első N12 sorhoz (legalább 25 000 fő) rövid társadalmi kép (ACS 2020–2024)
//    és a 2022-es önkormányzati cenzus egy főre jutó pénzügyi adatai;
//  - `sd`: a legalább 10 000 tanulós iskolarendszerek (F-33, 2024-es pénzügyi év);
//  - `ca`: megyénként (a közös megyesorrendben) a helyi önkormányzatok száma típusonként (2026), egy főre jutó saját
//    bevétele és közvetlen kiadása (2022), teljes munkaidős létszáma 10 000 lakosra (2022), valamint a választott
//    tisztségviselők száma típusonként (1992: az utolsó ilyen felmérés).
// Semmit nem tölt ki kitalált értékkel: ami a forrásban nincs, az −1 (vagy a sor jelzője 0) – a játékban „nincs dokumentált adat”.
// Futtatás: node tools/data/us/build-places.mjs   (bemenet: $US_STAGE és $US_RAW, lásd README-places.md)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { STAGE, RAW, encInts, encStrs, csv, spine, write, must } from './codec.mjs';

const MAX = 360000;
const S = (f) => path.join(STAGE, f);
const num = (v) => (v === '' || v == null ? NaN : Number(v));
const sp = spine();
const stIdx = new Map(sp.st.map((s, i) => [s.fips, i]));
const ctyIdx = new Map(sp.cty.map((g, i) => [g, i]));
const NC = sp.cty.length;
must(sp.st.length === 56 && NC === 3235, 'a közös sorrend 56 tagállamot és 3235 megyét tartalmaz');

// ---- vetület: a térképpel azonos összetett Albers-vetület (állandók: a felderítő proj.mjs-éből másolva) -----------------
// Gömbi Albers-féle területtartó kúpvetület keretenként (R = 6371,0088 km); kimenet: vászon-km, x keletre, y délre nő.
// A 10 000 főnél népesebb települések mind a tagállamokban vagy a fővárosi kerületben vannak, ezért csak három keret kell.
const R = 6371.0088, DEG = Math.PI / 180;
const FRAMES = {
  main: { lat1: 29.5, lat2: 45.5, lon0: -96, lat0: 37.5, k: 1, dx: 0, dy: 0 },
  '02': { lat1: 55, lat2: 65, lon0: -154, lat0: 58.5, k: 0.35, dx: -1750, dy: 1150 },
  '15': { lat1: 8, lat2: 18, lon0: -157.5, lat0: 20.5, k: 1, dx: -950, dy: 1350 },
};
const frameOf = (fips) => FRAMES[fips] ?? FRAMES.main;
function project(fips, lon, lat) {
  const f = frameOf(fips), s1 = Math.sin(f.lat1 * DEG), s2 = Math.sin(f.lat2 * DEG), n = (s1 + s2) / 2, C = Math.cos(f.lat1 * DEG) ** 2 + 2 * n * s1;
  const r0 = Math.sqrt(C - 2 * n * Math.sin(f.lat0 * DEG)) / n;
  let dl = lon - f.lon0; if (dl > 180) dl -= 360; else if (dl < -180) dl += 360;
  const r = Math.sqrt(C - 2 * n * Math.sin(lat * DEG)) / n, t = n * dl * DEG;
  return [R * r * Math.sin(t) * f.k + f.dx, -R * (r0 - r * Math.cos(t)) * f.k + f.dy];
}
/** A térkép rácsa (a geo építőjének `transform`-ja): egész rácsegység = Q km, a kezdőpont (X0, Y0). */
const Q = 0.05, X0 = -2520, Y0 = -1570;

// ---- a települések köre -------------------------------------------------------------------------------------------------
// Bejegyzett település: SUMLEV 162, 2025-ös népesség ≥ 10 000. Town/township: SUMLEV 061, ≥ 10 000, működő önkormányzat
// (FUNCSTAT A/B/C), és nem azonos egy bejegyzett településsel: sem a neve nem egyezik teljesen, sem – az utótag nélküli néven –
// nem esik 6 %-on belül egy azonos nevű település népességéhez (ugyanaz a szabály, mint a polgármesterek táblájánál).
const plAll = csv(S('census-people/popest_place_2020_2025.csv'));
const mcAll = csv(S('census-people/popest_mcd_2020_2025.csv'));
const placeNames = new Set(plAll.filter((r) => r.sumlev === '162').map((r) => r.state_fips + '|' + r.name));
const baseName = (n) => n.replace(/ (city|town|township|village|borough|City township|charter township|plantation)$/, '');
const baseP25 = new Map(); for (const r of plAll) baseP25.set(r.state_fips + '|' + baseName(r.name), +r.pop2025);
const coextensive = (r) => { const p = baseP25.get(r.geoid.slice(0, 2) + '|' + baseName(r.name)); return p !== undefined && Math.abs(p - +r.pop2025) <= 0.06 * +r.pop2025; };
const P = plAll.filter((r) => r.sumlev === '162' && +r.pop2025 >= 10000);
const M = mcAll.filter((r) => +r.pop2025 >= 10000 && !placeNames.has(r.geoid.slice(0, 2) + '|' + r.name) && 'ABC'.includes(r.funcstat) && !coextensive(r));
const concit = new Map(plAll.filter((r) => r.sumlev === '170').map((r) => [r.geoid, r]));
const cnt = (a, t) => a.filter((r) => +r.pop2025 >= t).length;
must(P.length === 3224 && cnt(P, 25000) === 1623 && cnt(P, 50000) === 824 && cnt(P, 100000) === 343, `bejegyzett települések: 3224 / 1623 / 824 / 343 (≥10e/25e/50e/100e), most ${P.length} / ${cnt(P, 25000)} / ${cnt(P, 50000)} / ${cnt(P, 100000)}`);
must(M.length === 1253 && cnt(M, 25000) === 470 && cnt(M, 50000) === 158 && cnt(M, 100000) === 44, `town/township: 1253 / 470 / 158 / 44, most ${M.length} / ${cnt(M, 25000)} / ${cnt(M, 50000)} / ${cnt(M, 100000)}`);

// ---- megjelenített név és fajta -------------------------------------------------------------------------------------------
// fajta: kisbetű = bejegyzett település (c city, t town, v village, b borough, m municipality, u összevont város–megye,
// d népszámlálási kijelölt hely), nagybetű = kisebb közigazgatási egység (T township, C charter township, N town).
const PLACE_FIX = {
  'Athens-Clarke County unified government (balance)': ['Athens', 'u'], 'Augusta-Richmond County consolidated government (balance)': ['Augusta', 'u'],
  'Macon-Bibb County': ['Macon', 'u'], 'Urban Honolulu CDP': ['Honolulu', 'd'], 'Lexington-Fayette urban county': ['Lexington', 'u'],
  'Louisville/Jefferson County metro government (balance)': ['Louisville', 'u'], 'Butte-Silver Bow (balance)': ['Butte', 'u'],
  'Nashville-Davidson metropolitan government (balance)': ['Nashville', 'u'], 'Hartsville/Trousdale County': ['Hartsville', 'u'],
  'Indianapolis city (balance)': ['Indianapolis', 'u'], 'Milford city (balance)': ['Milford', 'c'], 'Anchorage municipality': ['Anchorage', 'u'],
  'Carson City': ['Carson City', 'u'], 'Princeton': ['Princeton', 'm'], 'El Paso de Robles (Paso Robles) city': ['Paso Robles', 'c'],
  'San Buenaventura (Ventura) city': ['Ventura', 'c'], 'Boise City city': ['Boise', 'c'], 'Juneau city and borough': ['Juneau', 'u'], 'Town of Pecos city': ['Pecos', 'c'],
};
const MCD_FIX = { 'City of Orange township': ['Orange', 'T'] };
const PLACE_KIND = { city: 'c', town: 't', village: 'v', borough: 'b', municipality: 'm' };
const MCD_KIND = { township: 'T', 'charter township': 'C', town: 'N' };
function placeName(n) {
  if (PLACE_FIX[n]) return PLACE_FIX[n];
  const m = /^(.+) (city|town|village|borough|municipality)$/.exec(n); must(m, 'ismeretlen településnév-forma: ' + n);
  return [m[2] === 'city' ? m[1].replace(/ Town$/, '') : m[1], PLACE_KIND[m[2]]];   // Massachusetts: „Agawam Town city” → Agawam
}
function mcdName(n) { if (MCD_FIX[n]) return MCD_FIX[n]; const m = /^(.+?) (charter township|township|town)$/.exec(n); must(m, 'ismeretlen town/township-név: ' + n); return [m[1], MCD_KIND[m[2]]]; }

const rows = [
  ...P.map((r) => { const [name, kind] = placeName(r.name); return { g: r.geoid, src: r.geoid, town: false, raw: r.name, name, kind, st: r.state_fips, cty: r.primary_county_fips, p20: +r.base2020, p22: +r.pop2022, p25: +r.pop2025 }; }),
  ...M.map((r) => { const [name, kind] = mcdName(r.name); return { g: r.geoid.slice(0, 2) + r.geoid.slice(5), src: r.geoid, town: true, raw: r.name, name, kind, st: r.geoid.slice(0, 2), cty: r.county_fips, p20: +r.base2020, p22: +r.pop2022, p25: +r.pop2025 }; }),
].sort((a, b) => b.p25 - a.p25 || (a.g < b.g ? -1 : a.g > b.g ? 1 : 0));
const N = rows.length, N1 = rows.filter((r) => r.p25 >= 100000).length, N12 = rows.filter((r) => r.p25 >= 25000).length;
must(N === 4477 && N1 === 387 && N12 === 2093, `sorok: 4477, ebből ≥100e 387, ≥25e 2093; most ${N} / ${N1} / ${N12}`);
must(new Set(rows.map((r) => r.g)).size === N, 'a 7 jegyű kód (tagállam + település/town kódja) egyedi');
for (const r of rows) {
  must(/^\d{7}$/.test(r.g) && stIdx.has(r.st) && stIdx.get(r.st) <= 50, 'a település tagállamban vagy a fővárosi kerületben van: ' + r.raw);
  must(ctyIdx.has(r.cty) && r.cty.slice(0, 2) === r.st, 'a fő megye a közös megyesorrendben van: ' + r.raw + ' ' + r.cty);
  must(Number.isInteger(r.p20) && Number.isInteger(r.p22) && r.p20 >= 0 && r.p22 > 0, 'népességadat: ' + r.raw);
  must(r.name.length > 0 && !r.name.includes('|'), 'név: ' + r.raw);
}
const ny = rows[0];
must(ny.g === '3651000' && ny.p25 === 8584629 && ny.p20 === 8805594 && ny.name === 'New York', 'az első sor New York: 8 584 629 fő (2025), alap 8 805 594');
// a polgármesterek táblája (local-officials család): az 50 000 főnél népesebb 982 egység pontosan a tábla első 982 sora
const mayorsFile = S('local-officials/cities_50k_mayors.csv');
let mayorsNote = 'kihagyva (nincs ilyen fájl)';
if (fs.existsSync(mayorsFile)) {
  const may = csv(mayorsFile); must(may.length === 982, 'a polgármesterek táblája 982 soros');
  may.forEach((m, i) => must(rows[i].g === m.geoid && rows[i].town === (m.kind === 'mcd') && rows[i].p25 === +m.pop2025, `a ${i}. sor egyezik a polgármesterek táblájával: ${m.geoid} ${m.name}`));
  must(rows[982].p25 < 50000, 'a 983. sor már 50 000 fő alatti');
  mayorsNote = '982 / 982 sor azonos sorrendben';
}

// ---- pontok ---------------------------------------------------------------------------------------------------------------
// Település: a Gazetteer 2026 belső pontja (stage/census-geo/places.csv); town/township: a Gazetteer megye alatti egységeinek
// fájlja. South Orange Village (NJ) a becslésekben 69274, a Gazetteerben még 69270 kóddal szerepel: ugyanaz a község.
const geoPl = new Map(csv(S('census-geo/places.csv')).map((r) => [r.geoid, r]));
const gazFile = path.join(RAW, 'census-geo/x/gaz_2026_Gaz_cousubs_national/2026_Gaz_cousubs_national.txt');
const geoCs = new Map();
{
  const lines = fs.readFileSync(gazFile, 'utf8').split('\n').filter((l) => l.trim() !== ''), h = lines[0].split('|').map((x) => x.trim());
  const iG = h.indexOf('GEOID'), iLat = h.indexOf('INTPTLAT'), iLon = h.indexOf('INTPTLONG'); must(iG >= 0 && iLat >= 0 && iLon >= 0, 'a Gazetteer-fájl oszlopai');
  for (const l of lines.slice(1)) { const p = l.split('|'); geoCs.set(p[iG].trim(), { intptlat: p[iLat].trim(), intptlon: p[iLon].trim() }); }
}
const POINT_FIX = { '3401369274': '3401369270' };
const ctyPt = new Map(csv(S('census-geo/counties.csv')).map((r) => [r.geoid, [num(r.intptlon), num(r.intptlat)]]));
let maxCtyDist = 0, maxCtyRow = '';
for (const r of rows) {
  const src = r.town ? geoCs.get(POINT_FIX[r.src] ?? r.src) : geoPl.get(r.src); must(src, 'nincs belső pont: ' + r.raw + ' ' + r.src);
  const lon = num(src.intptlon), lat = num(src.intptlat); must(lat > 17 && lat < 72 && lon > -180 && lon < -64, 'a belső pont az országon belül van: ' + r.raw);
  const [x, y] = project(r.st, lon, lat);
  r.gx = Math.round((x - X0) / Q); r.gy = Math.round((y - Y0) / Q); r.xy = [x, y]; r.ll = [lon, lat];
  must(r.gx > 0 && r.gx < 110000 && r.gy > 0 && r.gy < 70000, 'a pont a vásznon van: ' + r.raw);
  const c = ctyPt.get(r.cty), [cx, cy] = project(r.st, c[0], c[1]), d = Math.hypot(x - cx, y - cy) / frameOf(r.st).k;
  if (d > maxCtyDist) { maxCtyDist = d; maxCtyRow = r.raw; }
}
// (a legnagyobb megyében, a kaliforniai San Bernardinóban Chino Hills 174 km-re van a megye belső pontjától)
must(maxCtyDist < 200, `minden pont 200 km-en belül van a fő megye belső pontjától (legnagyobb: ${maxCtyDist.toFixed(1)} km, ${maxCtyRow})`);
// önellenőrzés a felderítő proj.mjs-ével és a geo építő frames.mjs-ével (a census-geo család másolatai a repóban), ha elérhetők
const projNotes = [];
for (const [label, file] of [['proj.mjs', path.join(import.meta.dirname, 'stage/census-geo/proj.mjs')], ['frames.mjs', path.join(import.meta.dirname, 'stage/census-geo/frames.mjs')]]) {
  if (!fs.existsSync(file)) { projNotes.push(label + ': kihagyva (nincs ilyen fájl)'); continue; }
  const mod = await import(pathToFileURL(file).href); let worst = 0;
  for (const r of rows) { const [x, y] = mod.project(r.st, r.ll[0], r.ll[1]); worst = Math.max(worst, Math.abs(x - r.xy[0]), Math.abs(y - r.xy[1])); }
  must(worst < 1e-9, `a vetület azonos a ${label} vetületével (legnagyobb eltérés ${worst} km)`);
  if (mod.Q !== undefined) must(mod.Q === Q && mod.X0 === X0 && mod.Y0 === Y0, 'a rács azonos a geo építőjének rácsával');
  projNotes.push(`${label}: ${N} pont azonos` + (mod.Q !== undefined ? ', a rács is' : ''));
}

// ha a térképcsomag már elkészült: a rács és a három keret állandói azonosak a data/usa/geo.json-ban szállítottakkal
const geoFile = path.join(import.meta.dirname, '../../../data/usa/geo.json');
if (fs.existsSync(geoFile)) {
  const geo = JSON.parse(fs.readFileSync(geoFile, 'utf8'));
  must(geo.transform.scale[0] === Q && geo.transform.scale[1] === Q && geo.transform.translate[0] === X0 && geo.transform.translate[1] === Y0, 'a rács azonos a geo.json transform-jával');
  must(geo.albers.R === R, 'a földsugár azonos a geo.json-éval');
  for (const [id, f] of Object.entries(FRAMES)) { const g = geo.albers.frames.find((x) => x.id === id); must(g && ['lat1', 'lat2', 'lon0', 'lat0', 'k', 'dx', 'dy'].every((k) => g[k] === f[k]), 'a keret azonos a geo.json-éval: ' + id); }
  const inPoly = (x, y, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  for (const r of rows) { const ins = geo.insets.find((x) => x.fips.includes(r.st)); if (ins) must(inPoly(r.xy[0], r.xy[1], ins.poly), 'a betétkeretes tagállam pontja a keretében van: ' + r.raw); else must(!geo.insets.some((x) => inPoly(r.xy[0], r.xy[1], x.poly)), 'szárazföldi pont nem esik betétkeretbe: ' + r.raw); }
  projNotes.push('geo.json: a rács, a keretek és a betétkeretek rendben');
} else must(false, 'a data/usa/geo.json hiányzik: előbb a build-geo.mjs fusson le');

// ---- vízre eső belső pontok -------------------------------------------------------------------------------------------------
// A Gazetteer belső pontja néhány parti településnél vízre esik, vagy a térkép egyszerűsített partvonalán kívül van. Az ilyen pont a fő
// megye partvonalának legközelebbi pontjára kerül, 0,4 km-rel beljebb (a megye alakzatain belülre). San Francisco pontja a nyílt óceánon,
// a Farallon-szigetek közelében van, több mint 40 km-re a várostól: ott a megye legnépesebb lapjának címkepontja áll. Számított (est)
// helyek; a sorok indexe a `pl.snap` listában van.
const SNAP = [];
{
  const G = await import('../../../src/usa/pack-geo.ts'), pop = G.facePop20(), cu = G.pieceUnits('cty');
  const at = (r) => G.pieceAt(r.gx * Q + X0, r.gy * Q + Y0);
  rows.forEach((r, i) => {
    if (at(r) >= 0) return;
    const c = ctyIdx.get(r.cty), fs1 = [...G.unitPieces('cty', c)].filter((f) => G.hasShape(f)), [px, py] = r.xy; let best = null;
    if (r.g === '0667000') { const f = fs1.reduce((a, b) => (pop[b] > pop[a] ? b : a)), [x, y] = G.labelPoint(f); best = { x, y, d: Math.hypot(x - px, y - py) }; } else {
      const cand = [];
      for (const f of fs1) for (const ring of G.faceRings(f)) { const z = G.ringPoints(ring), n = z.length / 2;
        for (let k = 0; k < n; k++) { const ax = z[2 * k], ay = z[2 * k + 1], bx = z[2 * ((k + 1) % n)], by = z[2 * ((k + 1) % n) + 1], l2 = (bx - ax) ** 2 + (by - ay) ** 2; if (l2 === 0) continue;
          const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l2)), x = ax + t * (bx - ax), y = ay + t * (by - ay); cand.push({ x, y, d: Math.hypot(x - px, y - py) }); } }
      cand.sort((a, b) => a.d - b.d || a.x - b.x || a.y - b.y);
      // a parti ponttól befelé lépve az első hely, amely a megye alakzatán belül van
      for (const q of cand) { for (let j = 0; j < 16 && !best; j++) { const x = q.x + 0.4 * Math.cos(j * Math.PI / 8), y = q.y + 0.4 * Math.sin(j * Math.PI / 8), f = G.pieceAt(x, y); if (f >= 0 && cu[f] === c) best = { x, y, d: Math.hypot(x - px, y - py) }; } if (best) break; }
      must(best && best.d < 5, 'a vízre eső pont 5 km-en belül szárazföldre tehető: ' + r.raw);
    }
    r.gx = Math.round((best.x - X0) / Q); r.gy = Math.round((best.y - Y0) / Q); SNAP.push(i);
    const f = at(r); must(f >= 0 && cu[f] === c, 'az áthelyezett pont a fő megyében van: ' + r.raw);
    projNotes.push(`${r.name}: a belső pont vízre esik, ${best.d.toFixed(1)} km-rel áthelyezve`);
  });
  must(SNAP.length === 17 && rows.every((r) => at(r) >= 0), '17 vízre eső pont, a javítás után mind a térképen; most ' + SNAP.length);
}

// ---- a town/township saját népessége --------------------------------------------------------------------------------------
// A town/township népessége tartalmazza a területén fekvő bejegyzett településekét is. A becslések SUMLEV 071 sorai adják
// a részeket; a „Balance of …” rész (PLACE = 99990) a településeken kívüli népesség. Ahol nincs 071 sor, ott nincs benne település.
function parseCsv(t) {
  const out = []; let row = [], cur = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; } else if (c === '\n') { row.push(cur); cur = ''; out.push(row); row = []; } else if (c !== '\r') cur += c; }
  if (cur !== '' || row.length) { row.push(cur); out.push(row); }
  return out;
}
const sub = parseCsv(fs.readFileSync(path.join(RAW, 'census-people/popest/2020-2025/cities/totals/sub-est2025.csv'), 'latin1'));
const sh = sub[0], cSum = sh.indexOf('SUMLEV'), cSt = sh.indexOf('STATE'), cCo = sh.indexOf('COUNTY'), cPl = sh.indexOf('PLACE'), cCs = sh.indexOf('COUSUB'), cP25 = sh.indexOf('POPESTIMATE2025');
must(cSum === 0 && cSt > 0 && cCo > 0 && cPl > 0 && cCs > 0 && cP25 > 0, 'a becslésfájl oszlopai');
const parts = new Map();
for (const r of sub) if (r[cSum] === '071') { const k = r[cSt] + r[cCo] + r[cCs]; let a = parts.get(k); if (!a) parts.set(k, (a = [])); a.push([r[cPl], +r[cP25]]); }
let nParts = 0, nInside = 0;
for (const r of rows) {
  if (!r.town) continue;
  const a = parts.get(r.src);
  if (!a) { r.own = r.p25; continue; }
  must(a.reduce((s, x) => s + x[1], 0) === r.p25, 'a részek összege a town/township népessége: ' + r.raw);
  r.own = a.filter((x) => x[0] === '99990').reduce((s, x) => s + x[1], 0); nParts++; if (r.own === 0) nInside++;
}
must(nParts === 488 && nInside === 23, `488 town/township területén van bejegyzett település, 23 teljesen azokban fekszik; most ${nParts} / ${nInside}`);

// ---- társadalmi kép (ACS 2020–2024, 5 éves) az első N12 sorhoz ---------------------------------------------------------------
// Arányok 0,1 %-ban; −1 = nincs adat. Mount Lebanon és Penn Hills (PA) az ACS-ben csak megye alatti egységként szerepel.
const acsPl = new Map(csv(S('census-people/acs5_2024_place.csv')).map((r) => [r.geoid, r]));
const acsCs = new Map(csv(S('census-people/acs5_2024_cousub.csv')).map((r) => [r.geoid, r]));
const ACS_FIX = { '4251794': '4200351696', '4259040': '4200359032' };
const share = (a, b) => (Number.isFinite(a) && Number.isFinite(b) && b > 0 ? Math.round(1000 * a / b) : -1);
const prof = { wh: [], bl: [], hi: [], as: [], ba: [], inc: [], pov: [], a65: [] };
const noProf = [];
for (const r of rows.slice(0, N12)) {
  const a = r.town ? acsCs.get(r.src) : acsPl.get(r.src) ?? (ACS_FIX[r.src] ? acsCs.get(ACS_FIX[r.src]) : undefined);
  if (!a) { noProf.push(r.raw + ' (' + sp.st[stIdx.get(r.st)].usps + ')'); for (const k in prof) prof[k].push(-1); continue; }
  const pop = num(a.pop); must(pop > 0 && Math.abs(pop - r.p22) <= 0.15 * r.p22, 'az ACS-népesség a becsléshez illik: ' + r.raw + ' ' + pop + ' / ' + r.p22);
  prof.wh.push(share(num(a.nh_white), pop)); prof.bl.push(share(num(a.nh_black), pop)); prof.hi.push(share(num(a.hispanic), pop)); prof.as.push(share(num(a.nh_asian), pop));
  prof.ba.push(share(num(a.edu_ba) + num(a.edu_grad), num(a.edu_pop25))); prof.pov.push(share(num(a.pov_below), num(a.pov_universe)));
  prof.a65.push(share(num(a.age_65_74) + num(a.age_75p), pop));
  const inc = num(a.med_hh_income); prof.inc.push(Number.isFinite(inc) && inc > 0 ? Math.round(inc) : -1);
}
must(noProf.length === 2, 'két sornak nincs ACS-képe (Mulberry GA, St. George LA), most: ' + noProf.join(', '));
for (const k in prof) must(prof[k].every((v) => v === -1 || (k === 'inc' ? v >= 20000 && v <= 250001 : v >= 0 && v <= 1000)), 'a társadalmi kép értéktartománya: ' + k);
must(prof.inc.filter((v) => v === -1).length === 2 && prof.ba.filter((v) => v === -1).length === 2, 'a meglévő ACS-sorokban nincs hiányzó érték');

let finNote = '';
// ---- pénzügyek (2022-es önkormányzati cenzus, egyedi egységfájl) az első N12 sorhoz --------------------------------------------
// Egy főre jutó általános bevétel, közvetlen általános kiadás és fennálló adósság dollárban; nevező: a 2022. július 1-jei
// népességbecslés (az egységfájl saját népességoszlopa vegyes évjáratú). Az összevont város–megye kormányzatoknál a nevező
// annak a megyének a népessége, amelyet a kormányzat megyeként is kiszolgál (a település sora ennek csak egy része);
// Milfordnál (CT) az összevont város teljes népessége.
// q: 0 = nincs adat (nincs sor, vagy hibás rekord), 1 = a tételek többsége jelentett, 2 = a tételek legalább fele a Census imputálása.
// A Census az egységfájlt a tagállami becslések bemeneteként adja közre, a rekordokat egyenként nem ellenőrzi („should not be viewed
// as an accurate time series for any individual unit”); néhány egység rekordja szemmel láthatóan hiányos. Hibásnak számít a rekord, ha
//   – az általános bevétele vagy a közvetlen általános kiadása nulla (csak az egyik oldal tételei vannak meg), vagy
//   – az általános bevétele (a más helyi önkormányzattól kapott pénzzel együtt) és az összes általános kiadása (közvetlen + más
//     kormányzatnak átadott) több mint háromszorosan eltér.
// Az ilyen sor egésze hiányzó adat: a csonka számokat a játék nem mutathatja tényként.
const brokenRec = (f) => {
  const rev = f.revFull, dge = num(f.direct_gen_exp), tot = f.totFull;
  // (a forrásban elvétve negatív tétel is van, ezért itt csak az összegek előjelét ellenőrizzük)
  must(Number.isInteger(rev) && Number.isInteger(tot) && rev >= 0 && dge >= 0 && tot >= 0, 'pénzügyi rekord: ' + f.id);
  return rev === 0 || dge === 0 ? 'zero' : Math.max(rev, tot) > 3 * Math.min(rev, tot) ? 'ratio' : '';
};
const fin = new Map(); const finRows = csv(S('census-governments/unit_finance_2022.csv'));
// Az előkészített `gen_rev` és `ig_exp` a helyi szektor összesítő sorai: nincs bennük a más helyi önkormányzattól kapott (D kódú),
// illetve a más helyi önkormányzatnak átadott (M kódú) pénz. Megyei összegnél ez a helyes (nincs kettős számbavétel), egyetlen
// önkormányzat általános bevételéhez viszont a D tételek is hozzátartoznak (pl. New York államban a megyék által megosztott
// forgalmi adó). Ezeket a nyers egységfájlból vesszük: 1–12. karakter az egység azonosítója, 13–15. a tételkód, 16–27. az összeg.
{
  const rawFin = path.join(RAW, 'census-governments/finance/x_2022_Individual_Unit_File/2022_Individual_Unit_files/2022FinEstDAT_07152026modp.txt');
  const d = new Map(), m = new Map();
  for (const l of fs.readFileSync(rawFin, 'latin1').split('\n')) {
    const c = l[12]; if ((c !== 'D' && c !== 'M') || !'123'.includes(l[2])) continue;
    const v = +l.slice(15, 27); must(Number.isInteger(v) && l.slice(27, 31) === '2022', 'nyers pénzügyi sor: ' + l.slice(0, 32));
    const t = c === 'D' ? d : m, id = l.slice(0, 12); t.set(id, (t.get(id) ?? 0) + v);
  }
  const tot = { 1: { rev: 0, dge: 0, debt: 0 }, 2: { rev: 0, dge: 0, debt: 0 }, 3: { rev: 0, dge: 0, debt: 0 } };
  for (const r of finRows) {
    must(/^[123]$/.test(r.type) && r.id.length === 12 && r.id === r.st_fips + r.type + r.co_fips + r.pid6, 'pénzügyi egység azonosítója: ' + r.id);
    r.revFull = num(r.gen_rev) + (d.get(r.id) ?? 0); r.totFull = num(r.direct_gen_exp) + num(r.ig_exp) + (m.get(r.id) ?? 0);
    const t = tot[r.type]; t.rev += r.revFull; t.dge += num(r.direct_gen_exp); t.debt += num(r.debt_outstanding);
  }
  // keresztellenőrzés: az egységek összege kormányzattípusonként a közzétett 2022-es országos értékhez illik (ezer $)
  const pub = (g) => csv(S('census-governments/sl_finance_wide_selected.csv')).find((r) => r.year === '2022' && r.st_fips === '00' && r.govtype === g);
  for (const [t, g, rev, dge, debt] of [[1, '005', 549811246, 493301481, 268091056], [2, '006', 641163338, 601838156, 755611794], [3, '007', 66185169, 61791917, 35185203]]) {
    const q = pub(g); must(q && +q.gen_rev === rev && +q.direct_gen_exp === dge && +q.debt_outstanding === debt, 'közzétett országos összegek kormányzattípusonként: ' + g);
    must(Math.abs(tot[t].rev / rev - 1) < 0.001 && Math.abs(tot[t].dge / dge - 1) < 0.003 && Math.abs(tot[t].debt / debt - 1) < 0.001,
      `az egységek összege a közzétett értékhez illik (${g}): bevétel ${(tot[t].rev / rev).toFixed(5)}, kiadás ${(tot[t].dge / dge).toFixed(5)}, adósság ${(tot[t].debt / debt).toFixed(5)}`);
  }
  finNote = `egységek összege / közzétett országos érték – megyék: bevétel ${(tot[1].rev / 549811246).toFixed(4)}, kiadás ${(tot[1].dge / 493301481).toFixed(4)}; települések: ${(tot[2].rev / 641163338).toFixed(4)}, ${(tot[2].dge / 601838156).toFixed(4)}; townshipek: ${(tot[3].rev / 66185169).toFixed(4)}, ${(tot[3].dge / 61791917).toFixed(4)}`;
}
for (const r of finRows) if (r.type === '2' || r.type === '3') { const k = r.type + r.st_fips + r.place_fips; must(!fin.has(k), 'a pénzügyi kulcs egyedi: ' + k); fin.set(k, r); }
/** a becslések és a pénzügyi fájl eltérő kódjai (összevont kormányzatok, Honolulu, Easthampton, South Orange Village) */
const FIN_FIX = { '2148006': '2148003', '4752006': '4752004', '1303440': '1303436', '3011397': '3011390', '1571550': '1517000', '2519365': '2519370', '3469274': '3469270' };
/** összevont város–megye kormányzatok: a település 7 jegyű kódja → a kiszolgált megye */
const DENOM_COUNTY = {
  '1303440': '13059', '1304204': '13245', '1836003': '18097', '2148006': '21111', '3011397': '30093', '4752006': '47037', '1571550': '15003',
  '2205000': '22033', '2240735': '22055', '2236255': '22109', '2036000': '20209', '1235000': '12031',
};
const DENOM_CONCIT = { '0947515': '0947500' };
/** a pénzügyi egység neve nem a település nevével kezdődik, de kézzel ellenőrizve ugyanaz az egység */
const FIN_NAME_OK = new Set(['2036000', '2236255', '4750780']);
const ctyPop = new Map(csv(S('census-people/popest_county_2020_2025.csv')).map((r) => [r.fips, +r.pop2022]));
must(ctyPop.size === 3144, 'megyei népességbecslés: 3144 sor');
const finCols = { rev: [], exp: [], debt: [], q: [] }; const noFin = [], partFin = [], negDebt = []; let nImp = 0, nameMismatch = 0;
const squeeze = (t) => t.toUpperCase().replace(/[^A-Z]/g, ''); const denNotes = [];
for (const r of rows.slice(0, N12)) {
  const g = FIN_FIX[r.g] ?? r.g, f = r.town ? fin.get('3' + g) ?? fin.get('2' + g) : fin.get('2' + g) ?? fin.get('3' + g);
  const partial = f && brokenRec(f) !== '';
  if (!f || partial) { (partial ? partFin : noFin).push(r.raw + ' (' + sp.st[stIdx.get(r.st)].usps + ')'); finCols.rev.push(-1); finCols.exp.push(-1); finCols.debt.push(-1); finCols.q.push(0); continue; }
  const fn = squeeze(f.name);
  if (!fn.startsWith(squeeze(r.name)) && !fn.startsWith(squeeze(r.raw).slice(0, 6)) && !FIN_NAME_OK.has(r.g)) { nameMismatch++; console.log('  névhiba: ' + r.raw + ' | ' + f.name); }
  const den = DENOM_COUNTY[r.g] ? ctyPop.get(DENOM_COUNTY[r.g]) : DENOM_CONCIT[r.g] ? +concit.get(DENOM_CONCIT[r.g]).pop2022 : r.p22;
  must(den >= r.p22 && den > 0 && den < 4 * r.p22, 'a nevező legalább a sor népessége: ' + r.raw);
  if (den !== r.p22) denNotes.push(`${r.name} ${r.p22} → ${den}`);
  const pc = (k) => { const v = num(f[k]); must(Number.isInteger(v) && v >= 0, 'pénzügyi érték: ' + r.raw + ' ' + k); return Math.round(v * 1000 / den); };
  const imp = num(f.imputed_share); must(imp >= 0 && imp <= 1, 'imputált arány: ' + r.raw);
  // a forrás néhány egységnél negatív adósságot közöl (értelmezhetetlen): ott az adósság hiányzó érték (−1), a többi oszlop marad
  const debtNeg = num(f.debt_outstanding) < 0; if (debtNeg) negDebt.push(r.raw + ' (' + sp.st[stIdx.get(r.st)].usps + ')');
  finCols.rev.push(Math.round(f.revFull * 1000 / den)); finCols.exp.push(pc('direct_gen_exp')); finCols.debt.push(debtNeg ? -1 : pc('debt_outstanding')); finCols.q.push(imp >= 0.5 ? 2 : 1); if (imp >= 0.5) nImp++;
}
must(nameMismatch === 0, 'a pénzügyi egység neve a településével kezdődik (eltérés: ' + nameMismatch + ')');
must(noFin.length === 10 && partFin.length === 39, `pénzügyi adat nélkül 10 sor, hibás rekord 39 sor; most ${noFin.length} / ${partFin.length}`);
for (let i = 0; i < N12; i++) must(finCols.q[i] === 0 ? finCols.rev[i] === -1 : finCols.rev[i] > 0 && finCols.exp[i] > 0, 'a jelző és az értékek összhangja: ' + rows[i].raw);

// ---- nagy iskolarendszerek (F-33, 2024-es pénzügyi év) ---------------------------------------------------------------------
// A forrás neve nagybetűs és rövidített (LOS ANGELES UNIF SCH DIST): az építő a rövidítéseket kibontja. A texasi nevek végén
// álló 9xx szám megyén belüli körzetszám, nem a név része. Három elírt vagy csonka nevet az NCES-jegyzék alapján javít.
const SD_ABBR = {
  SCH: 'School', SCHL: 'School', SCHS: 'Schools', DIST: 'District', DT: 'District', IND: 'Independent', INDEP: 'Independent', UNIF: 'Unified', UNI: 'Unified', ELEM: 'Elementary',
  CO: 'County', CNTY: 'County', CTY: 'City', COMM: 'Community', CONS: 'Consolidated', JT: 'Joint', TWP: 'Township', PUB: 'Public', MUN: 'Municipal', SEP: 'Separate', BD: 'Board',
  BR: 'Branch', FT: 'Fort', UHS: 'Union High School', UF: 'Union Free', COLO: 'Colorado', UNVRSL: 'Universal', ADMIN: 'Administrative', ISD: 'Independent School District',
  ST: 'St.', MT: 'Mt.', OF: 'of', AND: 'and', THE: 'the', DEKALB: 'DeKalb', DESOTO: 'DeSoto',
};
const SD_KEEP = new Set(['II', 'III', 'IV', 'ABC', 'RE', 'R', 'C', 'J', 'U', 'S']);
const SD_FIX = {
  'GRAPEVINE-COLLEYVLLE ISD IND SCHL DIST 906': 'Grapevine-Colleyville Independent School District',
  'ARLINGTON INDEPENDENT SCHOOL': 'Arlington Independent School District',
  'CRAVEN CO SCH/NEW BERN': 'Craven County Schools',
  'DAVENPORT COMMMUNITY SCHOOL DISTRICT': 'Davenport Community School District',
  'BERKLEY COUNTY SCHOOL DISTRICT': 'Berkeley County School District',
};
const capWord = (w) => (/^MC[A-Z]{2,}$/.test(w) ? 'Mc' + w[2] + w.slice(3).toLowerCase() : w === '' ? w : w[0] + w.slice(1).toLowerCase());
const sdWord = (p) => p.split("'").map((q, j) => (j === 0 ? (q.startsWith('(') ? '(' + capWord(q.slice(1)) : capWord(q)) : q.toLowerCase())).join("'");
function sdName(raw, fipst) {
  if (SD_FIX[raw]) return SD_FIX[raw];
  let t = raw.trim().split(/\s+/);
  if (fipst === '48' && /^9\d\d$/.test(t[t.length - 1])) t = t.slice(0, -1);
  return t.map((w, i) => {
    const last = i === t.length - 1;
    if (w === 'D' && last) return 'District';
    if (w === 'SCH' && last) return t[i - 1] === 'HIGH' ? 'School' : 'Schools';
    if (w === 'N' && !last) return 'North';
    if (w === 'VAL' && i > 0) return 'Valley';
    if (SD_ABBR[w] && !(w === 'CO' && i === 0)) return SD_ABBR[w];
    if (SD_KEEP.has(w) || /\d/.test(w) || w === '&') return w;
    return w.split('-').map((p, j) => (j > 0 || i > 0 ? SD_ABBR[p] : undefined) ?? sdWord(p)).join('-');
  }).join(' ');
}
const sdAll = csv(S('census-governments/school_district_finance_fy24.csv'));
must(sdAll.length === 14077, 'az F-33 fájl 14 077 iskolarendszert tartalmaz, most ' + sdAll.length);
const sd = sdAll.filter((r) => +r.enroll >= 10000).sort((a, b) => +b.enroll - +a.enroll || (a.fipst + a.pid6 < b.fipst + b.pid6 ? -1 : 1));
must(sd.length === 876 && sd.reduce((s, r) => s + +r.enroll, 0) === 25175628, '876 iskolarendszer legalább 10 000 tanulóval, együtt 25 175 628 tanuló');
const SD = { name: [], st: [], cty: [], enr: [], rev: [], cur: [], typ: [] };
for (const r of sd) {
  const nm = sdName(r.name, r.fipst); must(nm.length > 3 && !nm.includes('|') && !/[A-Z]{5,}/.test(nm), 'iskolarendszer neve: ' + r.name + ' → ' + nm);
  must(stIdx.has(r.fipst) && ctyIdx.has(r.conum) && r.conum.slice(0, 2) === r.fipst, 'iskolarendszer megyéje: ' + r.name + ' ' + r.conum);
  must(['0', '1', '2', '3', '5'].includes(r.unit_type) && +r.totalrev > 0 && +r.ppcstot > 0, 'iskolarendszer adatai: ' + r.name);
  SD.name.push(nm); SD.st.push(stIdx.get(r.fipst)); SD.cty.push(ctyIdx.get(r.conum)); SD.enr.push(+r.enroll);
  SD.rev.push(Math.round(+r.totalrev * 1000 / +r.enroll)); SD.cur.push(+r.ppcstot); SD.typ.push(+r.unit_type);
}
must(SD.name[0] === 'New York City School District' && SD.enr[0] === 845509 && SD.rev[0] === 46477 && SD.cur[0] === 35796, 'az első iskolarendszer New York: 845 509 tanuló, 46 477 $ bevétel és 35 796 $ folyó kiadás tanulónként');

// ---- megyei összesítők ------------------------------------------------------------------------------------------------------
// A Census „megyei területe” (county area) a megyével azonos, két kivétellel: New York City öt megyéje egy terület (a 36061
// kód alatt), Kalawao megyének (Hawaii) pedig nincs sora. New Yorknál a darabszámok a 36061 soron állnak, a másik négy megyén −1
// (a `nyc` mutatja a gazdasort); az egy főre jutó értékek mind az öt soron azonosak (az öt megye együttes népességére).
const NYC = ['36061', '36005', '36047', '36081', '36085'];
const areaPop = (f) => (f === '36061' ? NYC.reduce((s, x) => s + ctyPop.get(x), 0) : ctyPop.get(f));
const mk = (v) => new Array(NC).fill(v);
const CA = { co: mk(-1), mu: mk(-1), tw: mk(-1), sp: mk(-1), si: mk(-1), sdp: mk(-1), own: mk(-1), exp: mk(-1), emp: mk(-1), eoC: mk(-1), eoM: mk(-1), eoT: mk(-1), eoS: mk(-1), eoD: mk(-1) };
const counts = csv(S('census-governments/county_gov_counts_2026.csv'));
must(counts.length === 3139, 'megyei területek száma (2026): 3139, most ' + counts.length);
const cs = { county: 0, municipal: 0, township: 0, special: 0, school_ind: 0, school_dep: 0 };
for (const r of counts) {
  const i = ctyIdx.get(r.fips); must(i !== undefined, 'megyei terület a közös sorrendben: ' + r.fips);
  CA.co[i] = +r.county; CA.mu[i] = +r.municipal; CA.tw[i] = +r.township; CA.sp[i] = +r.special; CA.si[i] = +r.school_ind; CA.sdp[i] = +r.school_dep;
  for (const k in cs) { must(Number.isInteger(+r[k]) && +r[k] >= 0, 'darabszám: ' + r.fips + ' ' + k); cs[k] += +r[k]; }
}
must(cs.county === 3031 && cs.municipal === 19489 && cs.township === 16173 && cs.special === 40511 && cs.school_ind === 12525 && cs.school_dep === 1275,
  'helyi önkormányzatok 2026: 3031 megye, 19 489 település, 16 173 township, 40 511 különleges körzet, 12 525 önálló és 1275 függő iskolarendszer; most ' + JSON.stringify(cs));
const caf = csv(S('census-governments/county_area_finance_2022.csv')).filter((r) => r.govtype === 'all');
must(caf.length === 3139, 'megyei területek pénzügyi sorai (2022): 3139');
let ownSum = 0, expSum = 0, popSum = 0;
for (const r of caf) {
  const i = ctyIdx.get(r.fips), pop = areaPop(r.fips); must(i !== undefined && pop > 0, 'pénzügyi megyei terület: ' + r.fips);
  const own = +r.taxes + +r.current_charges + +r.misc_gen_rev, exp = +r.direct_gen_exp; must(Number.isInteger(own) && Number.isInteger(exp) && own >= 0 && exp >= 0, 'megyei pénzügyi érték: ' + r.fips);
  ownSum += own; expSum += exp; popSum += pop;
  for (const f of r.fips === '36061' ? NYC : [r.fips]) { CA.own[ctyIdx.get(f)] = Math.round(own * 1000 / pop); CA.exp[ctyIdx.get(f)] = Math.round(exp * 1000 / pop); }
}
// A megyei összeg az egységrekordok összege. A Census az egységfájlt a tagállami becslések bemeneteként adja közre, a rekordokat
// egyenként nem ellenőrzi, és néhány egységé hiányos (csak bevételi vagy csak kiadási tételek vannak benne). Ahol ez kimutatható
// és a megyei összeget érdemben torzítja, ott a terület saját bevétele és kiadása hiányzó adat (−1):
//   A) a megyei önkormányzat rekordja hibás (lásd `brokenRec`), vagy nincs rekordja, pedig a területen van megyei önkormányzat;
//   B) egyik oldalán nulla a rekordja egy olyan településnek (az erős township-rendszerű tizenkét tagállamban town/townshipnek
//      is), amely a terület népességének legalább tizedét adja;
//   C) a terület összesített általános bevétele és közvetlen általános kiadása több mint kétszeresen eltér egymástól.
// A többi sor jelzője (fq): 1 = az általános bevétel többsége jelentett rekordokból áll össze, 2 = legalább a fele olyan
// egységektől származik, amelyek tételeinek legalább fele a Census imputálása.
const STRONG_MCD = new Set(['09', '23', '25', '26', '27', '33', '34', '36', '42', '44', '50', '55']);
const areaQ = new Map(), aq = (k) => { let a = areaQ.get(k); if (!a) areaQ.set(k, a = { rev: 0, imp: 0, county: false, why: '' }); return a; };
for (const r of finRows) {
  const k = r.st_fips + r.co_fips, a = aq(k), rev = num(r.gen_rev), broken = brokenRec(r);
  a.rev += rev; if (+r.imputed_share >= 0.5) a.imp += rev;
  if (r.type === '1') { a.county = true; if (broken) a.why = 'A'; }
  else if (broken === 'zero' && a.why === '' && (r.type === '2' || STRONG_MCD.has(r.st_fips)) && ctyIdx.has(k) && +r.pop >= 0.1 * areaPop(k)) a.why = 'B';
}
for (const r of csv(S('census-governments/unit_finance_schools_special_2022.csv'))) { const a = aq(r.st_fips + r.co_fips), rev = +r.gen_rev || 0; a.rev += rev; if (+r.imputed_share >= 0.5) a.imp += rev; }
CA.fq = mk(0); const caBroken = { A: [], B: [], C: [] }; let caImp = 0;
for (const r of caf) {
  const a = areaQ.get(r.fips), i = ctyIdx.get(r.fips); must(a && a.rev === +r.gen_rev && a.rev > 0, 'a megyei összeg az egységrekordok összege: ' + r.fips);
  if (!a.county && CA.co[i] >= 1) a.why = 'A';
  if (!a.why && (+r.gen_rev > 2 * +r.direct_gen_exp || +r.direct_gen_exp > 2 * +r.gen_rev)) a.why = 'C';
  const q = a.why ? 0 : a.imp / a.rev >= 0.5 ? 2 : 1; if (a.why) caBroken[a.why].push(r.fips); else if (q === 2) caImp++;
  for (const f of r.fips === '36061' ? NYC : [r.fips]) { const j = ctyIdx.get(f); CA.fq[j] = q; if (q === 0) CA.own[j] = CA.exp[j] = -1; }
}
must(caBroken.A.length === 120 && caBroken.B.length === 48 && caBroken.C.length === 8 && caImp === 182, `megyei pénzügyek: 120 + 48 + 8 hibás terület, 182 többségében imputált; most ${caBroken.A.length} + ${caBroken.B.length} + ${caBroken.C.length}, ${caImp}`);
// keresztellenőrzés a közzétett országos összeggel (helyi önkormányzatok, 2022-es pénzügyi év): a megyei sorok összege 0,5 %-on belül
const pubFin = csv(S('census-governments/sl_finance_wide_selected.csv')).find((r) => r.year === '2022' && r.st_fips === '00' && r.govtype === '003');
must(pubFin && +pubFin.own_source_gen_rev === 1361918463 && +pubFin.direct_gen_exp === 2079737190, 'a közzétett országos helyi összegek: saját bevétel 1 361 918 463, közvetlen általános kiadás 2 079 737 190 ezer $');
must(Math.abs(ownSum / +pubFin.own_source_gen_rev - 1) < 0.005 && Math.abs(expSum / +pubFin.direct_gen_exp - 1) < 0.005,
  `a megyei összegek a közzétett országos értékhez illenek (saját bevétel ${(ownSum / +pubFin.own_source_gen_rev).toFixed(4)}, kiadás ${(expSum / +pubFin.direct_gen_exp).toFixed(4)})`);
// Létszám: az egységfájl (2022 COG-E Individual Unit File) tételsorai jelzőt hordoznak (Tech Doc 2.4): jelentett C K R T U V Z,
// imputált A B D G J P Q X (a nem válaszoló egység előző évi adata növekedési rátával, donoregység adata stb.); az üres jelző
// ismeretlen eredetű. A megyei terület jelzője (eq): 1 = a teljes munkaidős létszám többsége nem imputált tétel, 2 = legalább
// a fele imputált. A terület létszáma hiányzó adat (−1, eq = 0), ha kimutathatóan hiányos rekordra épülne:
//   A) a területen van megyei önkormányzat, de a rekordjában nincs teljes munkaidős alkalmazott;
//   B) üres (sem teljes, sem részmunkaidős alkalmazottat nem tartalmazó) a rekordja egy olyan településnek (az erős
//      township-rendszerű tizenkét tagállamban town/townshipnek is), amely a terület népességének legalább tizedét adja.
const EMP_IMP = new Set('ABDGJPQX'), EMP_REP = new Set('CKRTUVZ ');
const empFn = new Map(), empImpU = new Map();   // egységazonosító → a funkciósorok teljes munkaidős létszáma, ebből imputált
for (const l0 of fs.readFileSync(path.join(RAW, 'census-governments/apes/x_2022_COG-E_Individual_Unit_Files/22empst.txt'), 'latin1').split(/\r?\n/)) {
  if (l0.trim() === '') continue;
  const l = l0.padEnd(80), item = l.slice(17, 20), pid = l.slice(74, 80), ft = +l.slice(20, 30), fl = l[31];
  must(/^\d{3}$/.test(item) && /^\d{6}$/.test(pid) && Number.isInteger(ft) && ft >= 0, 'a létszámfájl sora: ' + l0);
  if (item === '000') continue;   // az egység összesítő sora (jelzője Z: összegzés)
  must(EMP_IMP.has(fl) || EMP_REP.has(fl), 'ismeretlen jelző a létszámfájlban: ' + JSON.stringify(fl));
  empFn.set(pid, (empFn.get(pid) ?? 0) + ft); if (EMP_IMP.has(fl)) empImpU.set(pid, (empImpU.get(pid) ?? 0) + ft);
}
const emp = new Map(); let empAll = 0, empNoCounty = 0, empImpAll = 0;
for (const r of csv(S('census-governments/unit_employment_2022.csv'))) {
  if (!'12345'.includes(r.type) || r.type === '') continue;
  const ft = +r.ft_total || 0; empAll += ft;
  must((empFn.get(r.pid6) ?? 0) === ft, 'a funkciósorok összege az egység teljes munkaidős létszáma: ' + r.pid6 + ' ' + r.name);
  empImpAll += empImpU.get(r.pid6) ?? 0;
  if (r.co_fips.trim() === '') { empNoCounty += ft; continue; }
  const k = r.st_fips + r.co_fips; must(ctyIdx.has(k), 'a foglalkoztatási egység megyéje a közös sorrendben van: ' + k);
  let a = emp.get(k); if (!a) emp.set(k, a = { ft: 0, imp: 0, coFt: 0, empty: false });
  a.ft += ft; a.imp += empImpU.get(r.pid6) ?? 0;
  if (r.type === '1') a.coFt += ft;
  else if ((r.type === '2' || (r.type === '3' && STRONG_MCD.has(r.st_fips))) && ft === 0 && (+r.pt_emp || 0) === 0 && +r.pop_enr_func >= 0.1 * areaPop(k)) a.empty = true;
}
must(empAll === 11094794, 'helyi önkormányzatok teljes munkaidős létszáma 2022: 11 094 794, most ' + empAll);
const pubEmp = csv(S('census-governments/public_employment_by_state.csv')).find((r) => r.year === '2022' && r.st_fips === '00' && r.govtype === '003' && r.func === 'EP0005');
must(pubEmp && +pubEmp.ft_emp === 11104202 && Math.abs(empAll / +pubEmp.ft_emp - 1) < 0.002, 'az egységfájl létszáma a közzétett országos értékhez (11 104 202) illik');
CA.eq = mk(0); const empBroken = { A: [], B: [] }; let empImpAreas = 0;
for (const [k, a] of emp) {
  const pop = areaPop(k), i = ctyIdx.get(k); must(pop > 0, 'foglalkoztatási terület népessége: ' + k);
  const why = CA.co[i] >= 1 && a.coFt === 0 ? 'A' : a.empty ? 'B' : '';
  const q = why ? 0 : a.ft > 0 && a.imp / a.ft >= 0.5 ? 2 : 1; if (why) empBroken[why].push(k); else if (q === 2) empImpAreas++;
  for (const f of k === '36061' ? NYC : [k]) { const j = ctyIdx.get(f); CA.eq[j] = q; CA.emp[j] = q === 0 ? -1 : Math.round(a.ft * 10000 / pop); }
}
empBroken.A.sort(); empBroken.B.sort();
must(empBroken.A.join() === '17071,38043,39079,50013,50019', 'létszám: öt területen nincs teljes munkaidős alkalmazott a megyei önkormányzat rekordjában; most ' + empBroken.A.join());
must(empBroken.B.join() === '19071,27063,27087,29207,38001,46069,46117,48149,53043', 'létszám: kilenc területen üres egy nagy település rekordja; most ' + empBroken.B.join());
must(empImpAreas === 502, 'létszám: 502 területen a teljes munkaidős létszám legalább fele imputált; most ' + empImpAreas);
const nycHost = ctyIdx.get('36061'), nycParts = NYC.slice(1).map((f) => ctyIdx.get(f));
for (const i of nycParts) must(CA.co[i] === -1 && CA.own[i] === CA.own[nycHost] && CA.emp[i] === CA.emp[nycHost] && CA.fq[i] === CA.fq[nycHost] && CA.fq[nycHost] === 1 && CA.eq[i] === CA.eq[nycHost] && CA.eq[nycHost] === 1, 'New York megyéinek sorai');
// 1992: választott tisztségviselők megyei területenként. Átkódolás a mai megyékre: Shannon → Oglala Lakota (SD), Wade Hampton →
// Kusilvak (AK); a megyébe azóta beolvadt virginiai városok (Bedford, Clifton Forge, South Boston) a megyéjükhöz adva.
// Nem vihető át: Connecticut nyolc régi megyéje (ma kilenc tervezési régió) és négy, azóta felosztott alaszkai terület.
const EO_RECODE = { '46113': '46102', '02270': '02158', '51515': '51019', '51560': '51005', '51780': '51083' };
const EO_DROP = new Set(['02201', '02232', '02261', '02280', '09001', '09003', '09005', '09007', '09009', '09011', '09013', '09015']);
const eoRows = csv(S('census-governments/elected_officials_county_area.csv')).filter((r) => r.year === '1992');
const eoCa = eoRows.filter((r) => r.level === '2'), eoStRows = eoRows.filter((r) => r.level === '1'), eoUs = eoRows.find((r) => r.level === '0');
must(eoCa.length === 3136 && eoStRows.length === 51 && eoUs, '1992: 3136 megyei terület, 51 tagállami sor és az országos sor');
const EO_K = [['eoC', 'eo_county'], ['eoM', 'eo_municipal'], ['eoT', 'eo_township'], ['eoS', 'eo_school'], ['eoD', 'eo_special']];
let eoShipped = 0, eoDropped = 0, eoAll = 0;
for (const r of eoCa) {
  const tot = +r.eo_total; must(tot === EO_K.reduce((s, [, k]) => s + +r[k], 0), '1992: az összeg a típusok összege: ' + r.fips); eoAll += tot;
  if (EO_DROP.has(r.fips)) { eoDropped += tot; continue; }
  const i = ctyIdx.get(EO_RECODE[r.fips] ?? r.fips); must(i !== undefined, '1992-es megyei terület a közös sorrendben: ' + r.fips);
  for (const [c, k] of EO_K) CA[c][i] = Math.max(CA[c][i], 0) + +r[k];
  eoShipped += tot;
}
must(eoAll === 493831 && eoShipped + eoDropped === eoAll && +eoUs.eo_total === 493830, '1992: a megyei sorok összege 493 831 (az országos sor 493 830), most ' + eoAll);
const eoHave = CA.eoC.filter((v) => v >= 0).length;
must(eoHave === 3121, '1992-es adat 3121 mai megyére van, most ' + eoHave);
const EOST = { c: new Array(56).fill(-1), m: new Array(56).fill(-1), t: new Array(56).fill(-1), s: new Array(56).fill(-1), d: new Array(56).fill(-1) };
let eoStSum = 0;
for (const r of eoStRows) { const i = stIdx.get(r.fips.slice(0, 2)); must(i !== undefined && r.fips.slice(2) === '000', '1992-es tagállami sor: ' + r.fips);
  EOST.c[i] = +r.eo_county; EOST.m[i] = +r.eo_municipal; EOST.t[i] = +r.eo_township; EOST.s[i] = +r.eo_school; EOST.d[i] = +r.eo_special; eoStSum += +r.eo_total; }
must(eoStSum === 493830, '1992: a tagállami sorok összege 493 830');
// lefedettség: a tagállamok és a fővárosi kerület megyéi közül kinek nincs sora
const inStates = sp.cty.map((g, i) => [g, i]).filter(([g]) => stIdx.get(g.slice(0, 2)) <= 50);
must(inStates.length === 3144, 'a tagállamok és a fővárosi kerület megyéinek száma 3144');
const noCount = inStates.filter(([, i]) => CA.co[i] === -1).map(([g]) => g), noFinCa = inStates.filter(([, i]) => CA.own[i] === -1).map(([g]) => g), noEmp = inStates.filter(([, i]) => CA.emp[i] === -1).map(([g]) => g);
must(noCount.join() === '15005,36005,36047,36081,36085', 'megyei lefedettség: csak Kalawao hiányzik (és New York négy megyéjén nincs külön darabszám)');
must(noEmp.join() === ['15005', ...empBroken.A, ...empBroken.B].sort().join(), 'megyei létszám-lefedettség: Kalawao és a hiányos rekordú területek maradnak adat nélkül');
for (let i = 0; i < NC; i++) must((CA.eq[i] === 0) === (CA.emp[i] === -1) && (CA.emp[i] === -1 || CA.emp[i] > 0), 'a létszám jelzője és értéke összhangban van: ' + sp.cty[i]);
must(noFinCa.join() === ['15005', ...caBroken.A, ...caBroken.B, ...caBroken.C].sort().join(), 'megyei pénzügyi lefedettség: Kalawao és a hibás rekordú területek maradnak adat nélkül');
for (const [g, i] of sp.cty.map((g, i) => [g, i])) if (stIdx.get(g.slice(0, 2)) > 50) must(CA.co[i] === -1 && CA.own[i] === -1 && CA.emp[i] === -1 && CA.eoC[i] === -1, 'a területek megyéin nincs adat: ' + g);

// ---- kimenet ----------------------------------------------------------------------------------------------------------------
const GOV = 'US government work, public domain (17 U.S.C. 105)', GOT = '2026-12-30', PS = 'https://www2.census.gov/programs-surveys/';
const col = (k) => rows.map((r) => r[k]);
const out = {
  meta: {
    v: 1, asOf: '2026-12-30',
    sources: [
      { id: 'pep25', pub: 'U.S. Census Bureau, Population Estimates Program', title: 'Vintage 2025 subcounty resident population estimates, April 1, 2020 to July 1, 2025 (SUB-EST2025: incorporated places, minor civil divisions, consolidated cities, place parts of minor civil divisions) and county estimates (CO-EST2025-ALLDATA, July 1, 2022 denominators)', url: PS + 'popest/datasets/2020-2025/cities/totals/sub-est2025.csv', got: GOT, lic: GOV, kind: 'official' },
      { id: 'gaz26', pub: 'U.S. Census Bureau, Geography Division', title: '2026 U.S. Gazetteer Files: places and county subdivisions (internal points)', url: 'https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/', got: GOT, lic: GOV, kind: 'official' },
      { id: 'acs5', pub: 'U.S. Census Bureau', title: 'American Community Survey 5-year estimates 2020–2024, summary file tables B01001, B03002, B15003, B19013, C17002 for places and county subdivisions', url: PS + 'acs/summary_file/2024/table-based-SF/data/5YRData/', got: GOT, lic: GOV, kind: 'official' },
      { id: 'cog22', pub: 'U.S. Census Bureau', title: '2022 Census of Governments: Finance, Individual Unit File (fiscal year 2022; general revenue, direct general expenditure, debt outstanding of municipal and township governments; all local governments by county area)', url: PS + 'gov-finances/tables/2022/2022_Individual_Unit_File.zip', got: GOT, lic: GOV, kind: 'official' },
      { id: 'cog22e', pub: 'U.S. Census Bureau', title: '2022 Census of Governments: Employment, Individual Unit Files (full-time employees, March 2022)', url: PS + 'apes/datasets/2022/2022%20COG-E%20Individual%20Unit%20Files.zip', got: GOT, lic: GOV, kind: 'official' },
      { id: 'gus26', pub: 'U.S. Census Bureau', title: 'Government Units Survey 2026: listing of local governments active in the fiscal year ending June 30, 2026 (Governments Master Address File, extracted 13 Aug 2026)', url: PS + 'gus/datasets/2026/gov_units_2026.zip', got: GOT, lic: GOV, kind: 'official' },
      { id: 'f33', pub: 'U.S. Census Bureau', title: 'Annual Survey of School System Finances (F-33), fiscal year 2024 (elsec24t: fall enrollment, total revenue, current spending per pupil)', url: PS + 'school-finances/tables/2024/secondary-education-finance/elsec24t.txt', got: GOT, lic: GOV, kind: 'official' },
      { id: 'eo92', pub: 'U.S. Census Bureau', title: '1992 Census of Governments, Popularly Elected Officials (GC92(1)-2), county-area table of the historical Government Organization data base (3_Govt_Org_Elected_Officials.xls, Table 26)', url: PS + 'gov-finances/datasets/historical/1-3_Govt_Org_Nat_CoArea_ElecOff.zip', got: GOT, lic: GOV, kind: 'official' },
    ],
    status: {
      'pl.name': 'doc', 'pl.kind': 'doc', 'pl.st': 'doc', 'pl.cty': 'doc', 'pl.code': 'doc', 'pl.p25': 'doc', 'pl.p20': 'doc', 'pl.gx': 'mixed', 'pl.gy': 'mixed', 'pl.snap': 'est', 'pl.own': 'doc',
      'pl.prof.wh': 'doc', 'pl.prof.bl': 'doc', 'pl.prof.hi': 'doc', 'pl.prof.as': 'doc', 'pl.prof.ba': 'doc', 'pl.prof.inc': 'doc', 'pl.prof.pov': 'doc', 'pl.prof.a65': 'doc',
      'pl.fin.rev': 'mixed', 'pl.fin.exp': 'mixed', 'pl.fin.debt': 'mixed', 'pl.fin.q': 'doc',
      'sd.name': 'doc', 'sd.st': 'doc', 'sd.cty': 'doc', 'sd.enr': 'doc', 'sd.rev': 'doc', 'sd.cur': 'doc', 'sd.typ': 'doc',
      'ca.co': 'doc', 'ca.mu': 'doc', 'ca.tw': 'doc', 'ca.sp': 'doc', 'ca.si': 'doc', 'ca.sdp': 'doc', 'ca.own': 'mixed', 'ca.exp': 'mixed', 'ca.fq': 'doc', 'ca.emp': 'mixed', 'ca.eq': 'doc',
      'ca.eoC': 'doc', 'ca.eoM': 'doc', 'ca.eoT': 'doc', 'ca.eoS': 'doc', 'ca.eoD': 'doc', 'ca.eoSt': 'doc',
    },
    src: {
      pl: ['pep25'], 'pl.gx': ['gaz26'], 'pl.gy': ['gaz26'], 'pl.snap': ['gaz26'], 'pl.prof': ['acs5'], 'pl.fin': ['cog22', 'pep25'], sd: ['f33'],
      ca: ['gus26'], 'ca.own': ['cog22', 'pep25'], 'ca.exp': ['cog22', 'pep25'], 'ca.fq': ['cog22'], 'ca.emp': ['cog22e', 'pep25'], 'ca.eq': ['cog22e'],
      'ca.eoC': ['eo92'], 'ca.eoM': ['eo92'], 'ca.eoT': ['eo92'], 'ca.eoS': ['eo92'], 'ca.eoD': ['eo92'], 'ca.eoSt': ['eo92'],
    },
    notes: [
      'src: oszlop → forrásazonosítók; egy oszlopra a leghosszabb illeszkedő előtag érvényes. Az oszlopok egysége és indexelése: src/usa/pack-places.ts.',
      'pl: a sorok a 2025-ös népesség (p25) csökkenő sorrendjében, holtversenynél a 7 jegyű kód szerint; T1 = az első n1 sor (legalább 100 000 fő), T2 = az n1..n12−1 sorok (25 000–99 999), T3 = a többi; az első 982 sor az 50 000 főnél népesebb egységek köre. A 7 jegyű kód = stFips[st] + az 5 jegyű code.',
      'pl.p20 = a 2020. április 1-jei becslési alap a 2025-ös határokkal (nem a közzétett népszámlálási szám); pl.own (csak a town/township sorokra, azok sorrendjében) = a 2025-ös népességből a bejegyzett településeken kívül élők.',
      'pl.gx, pl.gy = a térkép rácsának egységei (x km = x0 + gx·q, y km = y0 + gy·q) az összetett Albers-vásznon; a pont a Gazetteer belső pontja; a pl.snap 17 sorában a Gazetteer pontja vízre esik vagy a térkép partvonalán kívül van, ott számított (becsült) szárazföldi pont áll a fő megyében.',
      'pl.prof (az első n12 sorra): arányok 0,1 %-ban, inc dollárban (250001 = a forrás felső kódja: 250 000 dollár fölött); −1 = nincs dokumentált adat.',
      'pl.fin (az első n12 sorra): dollár/fő, 2022-es pénzügyi év, a 2022. július 1-jei becsléssel osztva (összevont város–megye kormányzatnál a megye népességével); rev = általános bevétel minden kormányzatközi bevétellel együtt, exp = közvetlen általános kiadás, debt = fennálló adósság; q: 0 = nincs dokumentált adat (az egységnek nincs sora a forrásban, vagy a rekordja hibás: nulla bevétel vagy kiadás, illetve a kettő több mint háromszoros eltérése; az értékek −1), 1 = a tételek többsége jelentett, 2 = a tételek legalább fele a Census imputálása; debt = −1 q ≠ 0 mellett: a forrás negatív adósságot közöl. Town/township sornál a township saját költségvetése.',
      'sd: a legalább 10 000 tanulós iskolarendszerek a tanulólétszám csökkenő sorrendjében; rev = összes bevétel tanulónként, cur = folyó kiadás tanulónként (dollár, 2024-es pénzügyi év); typ = a fenntartó kormányzat Census-típusa (0 tagállam, 1 megye, 2 település, 3 township, 5 önálló iskolakörzet). A Census a hiányzó tételeket az előző évi adat átvitelével pótolja; tételenkénti jelző a felhasznált fájlban nincs.',
      'ca: a közös megyesorrendben; −1 = nincs dokumentált adat. New York City egyetlen megyei terület: a darabszámok New York megye során állnak (nyc.host), a másik négy megye (nyc.parts) darabszáma −1, az egy főre jutó értékek mind az öt soron azonosak.',
      'ca.own, ca.exp = a területen működő összes helyi önkormányzat saját bevétele (adók, díjak, egyéb) és közvetlen általános kiadása, dollár/fő, 2022-es pénzügyi év; az egységrekordok összege. fq: 0 = nincs dokumentált adat (nincs sor; a megyei önkormányzat rekordja hibás vagy hiányzik; egy a népesség legalább tizedét adó település rekordja hiányos; vagy a terület bevétele és kiadása több mint kétszeresen eltér; az értékek −1), 1 = az általános bevétel többsége jelentett rekordokból, 2 = legalább a fele többségében imputált egységektől.',
      'ca.emp = a területen működő helyi önkormányzatok teljes munkaidős alkalmazottai 10 000 lakosra (2022. március); az egységrekordok összege. eq: 0 = nincs dokumentált adat (nincs sor; a megyei önkormányzat rekordjában nincs teljes munkaidős alkalmazott; vagy üres egy a népesség legalább tizedét adó település rekordja; az érték −1), 1 = a létszám többsége nem imputált tétel, 2 = legalább a fele a Census imputálása. A több megyére kiterjedő körzetek a Census szerinti (székhely) megyéjükben számítanak.',
      'Figyelmeztetés (pl.fin, ca.own, ca.exp, ca.emp): a Census az egységszintű pénzügyi és létszámrekordokat a tagállami becslések bemeneteként adja közre, egyenként nem ellenőrzi őket, és nagy lehet bennük a nem mintavételi hiba; az egyedi értékek tájékoztató jellegűek, az összegzés az építőé, nem a Census közlése.',
      'ca.eo* = választott tisztségviselők száma 1992-ben a kormányzat típusa szerint (megye, település, township, iskolakörzet, különleges körzet); eoSt = ugyanez tagállamonként, a közös tagállamsorrendben.',
    ],
  },
  stFips: sp.st.map((x) => x.fips),
  pl: {
    n: N, n1: N1, n12: N12, nTown: rows.filter((r) => r.town).length, tr: { q: Q, x0: X0, y0: Y0 },
    name: encStrs(col('name')), kind: col('kind').join(''), st: encInts(rows.map((r) => stIdx.get(r.st))), cty: encInts(rows.map((r) => ctyIdx.get(r.cty))),
    code: encInts(rows.map((r) => +r.g.slice(2))), p25: encInts(col('p25'), { delta: true }), p20: encInts(col('p20')), gx: encInts(col('gx')), gy: encInts(col('gy')), snap: SNAP,
    own: encInts(rows.filter((r) => r.town).map((r) => r.own)),
    prof: { src: 'acs5', wh: encInts(prof.wh), bl: encInts(prof.bl), hi: encInts(prof.hi), as: encInts(prof.as), ba: encInts(prof.ba), inc: encInts(prof.inc), pov: encInts(prof.pov), a65: encInts(prof.a65) },
    fin: { fy: 2022, rev: encInts(finCols.rev), exp: encInts(finCols.exp), debt: encInts(finCols.debt), q: finCols.q.join('') },
  },
  sd: { n: sd.length, fy: 2024, name: encStrs(SD.name), st: encInts(SD.st), cty: encInts(SD.cty), enr: encInts(SD.enr, { delta: true }), rev: encInts(SD.rev), cur: encInts(SD.cur), typ: SD.typ.join('') },
  ca: {
    n: NC, yCount: 2026, yFin: 2022, yEo: 1992, nyc: { host: nycHost, parts: nycParts },
    co: encInts(CA.co), mu: encInts(CA.mu), tw: encInts(CA.tw), sp: encInts(CA.sp), si: encInts(CA.si), sdp: encInts(CA.sdp),
    own: encInts(CA.own), exp: encInts(CA.exp), fq: CA.fq.join(''), emp: encInts(CA.emp), eq: CA.eq.join(''),
    eoC: encInts(CA.eoC), eoM: encInts(CA.eoM), eoT: encInts(CA.eoT), eoS: encInts(CA.eoS), eoD: encInts(CA.eoD), eoSt: EOST,
  },
};
must(out.pl.kind.length === N && out.pl.fin.q.length === N12 && out.sd.typ.length === sd.length && out.ca.fq.length === NC, 'a jelzőoszlopok hossza');
for (let i = 0; i < NC; i++) must((CA.fq[i] === 0) === (CA.own[i] === -1) && (CA.own[i] === -1) === (CA.exp[i] === -1), 'megyei jelző és értékek összhangja: ' + sp.cty[i]);
const bytes = write('places.json', out, MAX);

// ---- jelentés ---------------------------------------------------------------------------------------------------------------
const sec = (o) => Buffer.byteLength(JSON.stringify(o));
const kinds = {}; for (const r of rows) kinds[r.kind] = (kinds[r.kind] ?? 0) + 1;
console.log(`települések: ${N} sor (${P.length} bejegyzett + ${M.length} town/township); T1 ${N1} (ebből bejegyzett ${cnt(P, 100000)}), T2 ${N12 - N1}, T3 ${N - N12}`);
console.log(`  fajták: ${Object.entries(kinds).sort().map(([k, v]) => k + ' ' + v).join(', ')}`);
console.log(`  New York: ${ny.p25} (2025), alap ${ny.p20}; polgármester-tábla: ${mayorsNote}`);
console.log(`  pontok: legnagyobb távolság a fő megye belső pontjától ${maxCtyDist.toFixed(1)} km (${maxCtyRow}); ${projNotes.join('; ')}`);
console.log(`  town/township: ${nParts} területén van bejegyzett település, ${nInside} teljesen azokban fekszik`);
console.log(`  társadalmi kép: ${N12 - noProf.length} / ${N12}; hiányzik: ${noProf.join(', ')}`);
console.log(`  pénzügyek: ${N12 - noFin.length - partFin.length} / ${N12}, ebből ${nImp} sor legalább felerészt imputált; nincs sora a forrásban (${noFin.length}): ${noFin.join(', ')}`);
console.log(`  hibás rekord a forrásban (egyik oldala nulla, vagy bevétele és kiadása több mint háromszorosan eltér), adat nélkül marad (${partFin.length}): ${partFin.join(', ')}`);
console.log(`  ${finNote}`);
console.log(`  negatív adósság a forrásban (adósság = −1): ${negDebt.join(', ') || 'nincs'}`);
console.log(`  megyei (összevont) nevező: ${denNotes.join('; ')}`);
console.log(`iskolarendszerek: ${sd.length}, ${sd.reduce((s, r) => s + +r.enroll, 0)} tanuló; típus: ${['0', '1', '2', '3', '5'].map((t) => t + ' ' + SD.typ.filter((x) => x === +t).length).join(', ')}`);
console.log(`megyei területek: ${counts.length} (2026): ${JSON.stringify(cs)}`);
console.log(`  2022: saját bevétel ${ownSum} ezer $ (közzétett országos: ${pubFin.own_source_gen_rev}), közvetlen általános kiadás ${expSum} ezer $ (közzétett: ${pubFin.direct_gen_exp}), népesség ${popSum}; teljes munkaidős létszám ${empAll} (közzétett: ${pubEmp.ft_emp}), ebből megye nélküli egység ${empNoCounty}`);
console.log(`  létszám: az imputált tételek aránya országosan ${(empImpAll / empAll * 100).toFixed(1)} %; adat nélkül marad ${empBroken.A.length + empBroken.B.length} terület: a megyei önkormányzat rekordjában nincs teljes munkaidős alkalmazott (${empBroken.A.join(' ')}); üres egy nagy település rekordja (${empBroken.B.join(' ')}); többségében imputált (eq = 2): ${empImpAreas}`);
console.log(`  pénzügyi összeg nélkül marad ${caBroken.A.length + caBroken.B.length + caBroken.C.length} terület: a megyei önkormányzat rekordja hibás vagy nincs (${caBroken.A.length}); nagy település rekordja hiányos (${caBroken.B.length}); a terület bevétele és kiadása több mint kétszeresen eltér (${caBroken.C.length}): ${caBroken.C.join(' ')}; többségében imputált (fq = 2): ${caImp}`);
console.log(`  1992: ${eoAll} választott tisztségviselő a megyei sorokban, ebből átvéve ${eoShipped} (${eoHave} megye), kimaradt ${eoDropped} (Connecticut régi megyéi és négy felosztott alaszkai terület)`);
console.log(`bájt: meta ${sec(out.meta)}, pl ${sec(out.pl)} (név ${sec(out.pl.name)}, pont ${sec(out.pl.gx) + sec(out.pl.gy)}, kép ${sec(out.pl.prof)}, pénzügy ${sec(out.pl.fin)}), sd ${sec(out.sd)}, ca ${sec(out.ca)}; összesen ${bytes} / ${MAX}`);
console.log('ellenőrzések rendben');
