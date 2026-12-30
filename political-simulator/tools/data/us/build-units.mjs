// Az amerikai adatcsomag területi egységei: data/usa/units.json
//   node tools/data/us/build-units.mjs            (a szakaszolt táblákból; források, parancsok, állapotok: tools/data/us/README-units.md)
// Tartalom: 56 tagállam és terület, 3 235 megye és megfelelője, 435 + 6 kongresszusi körzet (120. Kongresszus),
// 1 958 tagállami felsőházi és 4 873 alsóházi körzet (2026-os beosztás); mindegyikhez népesség, terület, belső pont és profilvektor.
// A profil az ACS 2020–2024 ötéves felmérés közölt számlálóiból számolt arány (dokumentált). Ahol a körzetet az ACS vonatkozási
// ideje után rajzolták át, a profil a térképi lapokra bontott és ott újraösszegzett modellbecslés (est), soronként megjelölve.
import fs from 'node:fs';
import path from 'node:path';
import { encInts, encStrs, csv, spine, write, must, STAGE, RAW } from './codec.mjs';

const P = (f) => path.join(STAGE, 'census-people', f), G = (f) => path.join(STAGE, 'census-geo', f);
const BUDGET = 780_000;
/** A hiány jele az egész oszlopokban (a tömbökben `null`, kódoláskor ez az érték). */
const NA = -(2 ** 31);
const num = (s) => { const v = Number(s); must(s !== '' && s != null && Number.isFinite(v), 'nem szám: ' + JSON.stringify(s)); return v; };
const by = (rows, key) => { const m = new Map(); for (const r of rows) { must(!m.has(r[key]), 'ismétlődő kulcs: ' + r[key]); m.set(r[key], r); } return m; };
const sum = (a) => { let s = 0; for (const x of a) s += x; return s; };
const push = (m, k, v) => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); };
/** Latin-1 kódolású, idézőjel nélküli nyers CSV (a népességbecslések eredeti fájljai). */
function csvLatin1(file) {
  const lines = fs.readFileSync(file, 'latin1').split(/\r?\n/).filter((l) => l !== ''), h = lines.shift().split(',');
  return lines.map((l) => { must(!l.includes('"'), 'idézőjeles mező a nyers fájlban: ' + file); const c = l.split(','); return Object.fromEntries(h.map((k, i) => [k, c[i] ?? ''])); });
}

const sp = spine();
const NST = sp.st.length, stIdx = new Map(sp.st.map((s, i) => [s.fips, i]));
must(NST === 56 && sp.cty.length === 3235 && sp.cd120.length === 435 && sp.del.length === 6 && sp.sldu.length === 1958 && sp.sldl.length === 4873, 'a közös sorrendek mérete');
const ISLANDS = new Set(['60', '66', '69', '78']);

// ------------------------------------------------------------------ profil: meghatározások
/** A tárolt profiloszlopok sorrendje (a 21. elem, a népsűrűség, a népességből és a területből számolt, nem tárolt). */
const PK = ['u18', 'a65', 'age', 'nhw', 'blk', 'his', 'asn', 'ain', 'ba', 'inc', 'pov', 'une', 'fb', 'vet', 'uni', 'own', 'mfg', 'agm', 'gov', 'cvap'];
const n0 = (r, k) => (r[k] === '' || r[k] == null ? 0 : num(r[k]));
/** Aránycsoportok: a számlálók (részek) és a közös nevező (teljes sokaság) az ACS szakaszolt oszlopaiból. */
const GROUPS = [
  { tot: (r) => n0(r, 'pop'), parts: { u18: (r) => n0(r, 'age_0_4') + n0(r, 'age_5_17'), a65: (r) => n0(r, 'age_65_74') + n0(r, 'age_75p') } },
  { tot: (r) => n0(r, 'pop'), parts: { nhw: (r) => n0(r, 'nh_white'), blk: (r) => n0(r, 'nh_black'), his: (r) => n0(r, 'hispanic'), asn: (r) => n0(r, 'nh_asian'), ain: (r) => n0(r, 'nh_aian') } },
  { tot: (r) => n0(r, 'edu_pop25'), parts: { ba: (r) => n0(r, 'edu_ba') + n0(r, 'edu_grad') } },
  { tot: (r) => n0(r, 'pov_universe'), parts: { pov: (r) => n0(r, 'pov_below') } },
  { tot: (r) => n0(r, 'civ_labor_force'), parts: { une: (r) => n0(r, 'unemployed') } },
  { tot: (r) => n0(r, 'nativity_universe'), parts: { fb: (r) => n0(r, 'foreign_born') } },
  { tot: (r) => n0(r, 'civ_pop18'), parts: { vet: (r) => n0(r, 'veterans') } },
  { tot: (r) => n0(r, 'hi_universe'), parts: { uni: (r) => n0(r, 'uninsured') } },
  { tot: (r) => n0(r, 'occupied_units'), parts: { own: (r) => n0(r, 'owner_occ') } },
  { tot: (r) => n0(r, 'emp_total'), parts: { mfg: (r) => n0(r, 'ind_manufacturing'), agm: (r) => n0(r, 'ind_agri_mining') } },
  { tot: (r) => n0(r, 'cow_total'), parts: { gov: (r) => n0(r, 'cow_local_gov') + n0(r, 'cow_state_gov') + n0(r, 'cow_federal_gov') } },
  // a szavazókorú állampolgárokon kívüli népesség két része: a nem állampolgár felnőttek (nc) és a 18 év alattiak (a maradék)
  { tot: (r) => n0(r, 'pop'), parts: { cvap: (r) => n0(r, 'cvap'), nc: (r) => n0(r, 'pop') - n0(r, 'cvap') - n0(r, 'age_0_4') - n0(r, 'age_5_17') } },
];
const share = (a, b) => (b > 0 ? Math.round((1000 * a) / b) : null);
/** Dokumentált profil egy ACS-sorból: arányok 0,1 %-ban, medián életkor ×10, medián háztartási jövedelem dollárban; hiány: null. */
function acsProfile(r) {
  const o = {};
  for (const g of GROUPS) {
    const t = g.tot(r); let used = 0;
    for (const [k, f] of Object.entries(g.parts)) { const v = f(r); must(v >= 0, `negatív számláló: ${r.geo_id} ${k}`); used += v; o[k] = share(v, t); }
    must(used <= t, 'a részek összege nagyobb a sokaságnál: ' + r.geo_id);
  }
  o.age = r.median_age === '' ? null : Math.round(10 * num(r.median_age));
  o.inc = r.med_hh_income === '' ? null : num(r.med_hh_income);
  must((o.age == null || (o.age > 100 && o.age < 950)) && (o.inc == null || (o.inc > 2000 && o.inc <= 250001)), 'medián a várt tartományon kívül: ' + r.geo_id);
  return PK.map((k) => o[k]);
}
/** Dokumentált profil a 2020-as szigetterületi népszámlálás demográfiai profiljából (eltérő meghatározások: README-units.md). */
function islandProfile(r) {
  const v = (k) => (/^\d+(\.\d+)?$/.test(r[k]) ? Number(r[k]) : null), sh = (a, b) => (a == null || b == null ? null : share(a, b));
  const pop = v('pop'), o = {
    u18: pop == null || v('pop18') == null ? null : share(pop - v('pop18'), pop), a65: sh(v('pop65'), pop), age: v('median_age') == null || !pop ? null : Math.round(10 * v('median_age')),
    nhw: sh(v('nh_white_alone') ?? v('white_alone'), pop), blk: sh(v('nh_black_alone') ?? v('black_alone'), pop), his: sh(v('hispanic'), pop), asn: sh(v('asian_alone'), pop), ain: sh(v('aian_alone'), pop),
    ba: v('edu_ba') == null || v('edu_grad') == null ? null : sh(v('edu_ba') + v('edu_grad'), v('edu_pop25')), inc: v('med_hh_income_2019') == null || !pop ? null : v('med_hh_income_2019'),
    pov: sh(v('pov_below'), v('pov_universe')), une: sh(v('unemployed'), v('civ_labor_force')), fb: sh(v('born_elsewhere'), v('nativity_universe')), vet: sh(v('veterans'), v('vet_universe')),
    uni: sh(v('uninsured'), v('hi_universe')), own: sh(v('owner_occ'), v('occupied_units')), mfg: sh(v('ind_manufacturing'), v('emp_total')), agm: sh(v('ind_agri_mining'), v('emp_total')),
    gov: sh(v('cow_gov'), v('cow_total')), cvap: null,
  };
  return PK.map((k) => o[k]);
}

// ------------------------------------------------------------------ bemenetek
const tStates = by(csv(G('states.csv')), 'statefp'), tCounties = by(csv(G('counties.csv')), 'geoid');
const tCd = by(csv(G('cd120.csv')), 'geoid'), tSldu = by(csv(G('sldu.csv')), 'geoid'), tSldl = by(csv(G('sldl.csv')), 'geoid');
const acs = { st: by(csv(P('acs5_2024_state.csv')), 'geoid'), cty: by(csv(P('acs5_2024_county.csv')), 'geoid'), cd: by(csv(P('acs5_2024_cd.csv')), 'geoid'), sldu: by(csv(P('acs5_2024_sldu.csv')), 'geoid'), sldl: by(csv(P('acs5_2024_sldl.csv')), 'geoid') };
const acsUs = csv(P('acs5_2024_us.csv'))[0];
const isl = by(csv(P('island_areas_2020_units.csv')), 'geoid');
// térképi lapok: a (megye, 120. körzet, felsőház, alsóház, 119. körzet) szerinti legfinomabb közös felosztás, 2020-as tömbnépességgel
const faces = csv(path.join(STAGE, 'faces_blocks.csv')).map((f, ix) => ({ ix, st: f.county.slice(0, 2), cty: f.county, cd120: f.county.slice(0, 2) + f.cd120, cd119: f.county.slice(0, 2) + f.cd119, sldu: f.county.slice(0, 2) + f.sldu, sldl: f.sldl === '' ? '' : f.county.slice(0, 2) + f.sldl, pop: num(f.pop2020), key: [f.county, f.cd120, f.sldu, f.sldl, f.cd119].join() }));
must(faces.length === 14441 && sum(faces.map((f) => f.pop)) === 334735155, 'a térképi lapok száma és népessége (14 441; 334 735 155)');
// a lapok 2020-as népszámlálási számlálói (stage/census-people/faces_pl2020.py): ezek a becslés kiinduló súlyai
{
  const pl = csv(P('faces_pl2020.csv')); must(pl.length === faces.length, 'a lapok népszámlálási táblája más méretű');
  pl.forEach((r, i) => {
    const f = faces[i]; must([r.county, r.cd120, r.sldu, r.sldl, r.cd119].join() === f.key && num(r.pop2020) === f.pop, 'a lapok népszámlálási táblája nem a közös laptábla sorrendjét követi: ' + i);
    f.vap = num(r.vap); f.occ = num(r.occupied_units); f.nhw = num(r.nh_white); f.blk = num(r.nh_black); f.his = num(r.hispanic); f.asn = num(r.nh_asian); f.ain = num(r.nh_aian);
    must(f.vap <= f.pop && f.nhw + f.blk + f.his + f.asn + f.ain <= f.pop, 'ellentmondó népszámlálási számlálók a lapon: ' + f.key);
  });
  must(sum(faces.map((f) => f.vap)) === 261068184 && sum(faces.map((f) => f.his)) === 65329087 && sum(faces.map((f) => f.occ)) === 128003243, 'a lapok népszámlálási összegei (felnőttek, spanyol ajkúak, lakott lakások)');
}
// A becslés lapjai tagállamonként. Ahol a tagállami beosztás 2024 és 2026 között változott (Michigan, Minnesota, Mississippi), a lapok a 2024-es
// felső- és alsóházi körzet szerint tovább bontottak (stage/census-people/faces_sld24.py), hogy a régi körzetek közölt ACS-számlálói peremként
// használhatók legyenek; máshol a 2024-es körzet a 2026-ossal azonos.
const facesBySt = new Map(); faces.forEach((f) => { f.sldu24 = f.sldu; f.sldl24 = f.sldl; push(facesBySt, f.st, f); });
{
  const CNT = ['pop', 'vap', 'occ', 'nhw', 'blk', 'his', 'asn', 'ain'], sub = new Map(), acc = new Map();
  for (const r of csv(P('faces_sld24.csv'))) {
    const f = faces[num(r.face)]; must(f && [r.county, r.cd120, r.sldu, r.sldl, r.cd119].join() === f.key, 'részlap ismeretlen lapon: ' + r.face);
    const code = (c) => (c === '' ? '' : f.st + c);
    const s = { ...f, sldu24: code(r.sldu24), sldl24: code(r.sldl24), pop: num(r.pop2020), vap: num(r.vap), occ: num(r.occupied_units), nhw: num(r.nh_white), blk: num(r.nh_black), his: num(r.hispanic), asn: num(r.nh_asian), ain: num(r.nh_aian) };
    push(sub, f.st, s); const a = acc.get(f.ix) ?? acc.set(f.ix, CNT.map(() => 0)).get(f.ix); CNT.forEach((k, j) => { a[j] += s[k]; });
  }
  must([...sub.keys()].join() === '26,27,28', 'a 2024 óta átrajzolt tagállami beosztások: Michigan, Minnesota, Mississippi; talált: ' + [...sub.keys()].join());
  for (const [stFips, list] of sub) {
    for (const f of facesBySt.get(stFips)) must(acc.has(f.ix) && acc.get(f.ix).join() === CNT.map((k) => f[k]).join(), 'a részlapok összege nem adja ki a lapot: ' + f.key);
    facesBySt.set(stFips, list);
  }
}

// ------------------------------------------------------------------ tagállamok
const HU = { AK: 'Alaszka', CA: 'Kalifornia', NC: 'Észak-Karolina', SC: 'Dél-Karolina', ND: 'Észak-Dakota', SD: 'Dél-Dakota', NM: 'Új-Mexikó', WV: 'Nyugat-Virginia', DC: 'Columbia kerület', AS: 'Amerikai Szamoa', MP: 'Északi-Mariana-szigetek', VI: 'Amerikai Virgin-szigetek' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Főváros és a tagállammá válás napja: a Népszámlálási Hivatal „Guide to State and Local Census Geography” kiadványának alapadat-blokkjai (FIPS-kód szerint). */
function guide() {
  const lines = fs.readFileSync(path.join(RAW, 'census-people/gslcg/All_GSLCG.txt'), 'utf8').split('\n'), out = new Map(); let cur = null;
  for (const l of lines) {
    if (/^BASIC INFORMATION\s*$/.test(l)) { cur = {}; continue; }
    if (!cur) continue;
    let m;
    if ((m = /^Capital:\s+(\S.*?)\s*$/.exec(l))) cur.cap = m[1];
    else if ((m = /^Became a State:\s+([A-Z][a-z]+) (\d{1,2}), (\d{4})\b/.exec(l))) { const mo = MONTHS.indexOf(m[1]); must(mo >= 0, 'hónapnév: ' + l); cur.adm = `${m[3]}-${String(mo + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`; }
    else if ((m = /^ANSI\/FIPS Code:\s+(\d\d)\s*$/.exec(l))) { must(!out.has(m[1]), 'ismétlődő blokk: ' + m[1]); out.set(m[1], cur); cur = null; }
  }
  return out;
}
/** A négy szigetterület székhelye: az angol Wikipedia „Territories of the United States” szócikkének egy mondata (harmadlagos forrás). */
function territoryCapitals() {
  const d = JSON.parse(fs.readFileSync(path.join(RAW, 'state-rules-government/wikipedia/Territories_of_the_United_States.json'), 'utf8'));
  const m = /The territorial capitals are (.{20,400}?\(U\.S\. Virgin Islands\))\./.exec(d.wikitext); must(m, 'a területi székhelyek mondata nem található a szócikkben');
  const out = {}, key = { 'American Samoa': 'AS', Guam: 'GU', 'Northern Mariana Islands': 'MP', 'Puerto Rico': 'PR', 'U.S. Virgin Islands': 'VI' };
  for (const x of m[1].matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\] \(([^)]+)\)/g)) { must(key[x[3]], 'ismeretlen terület: ' + x[3]); out[key[x[3]]] = x[2] ?? x[1]; }
  must(Object.keys(out).length === 5, 'öt területi székhely'); return { cap: out, revid: d.revid, fetched: d.fetched.slice(0, 10) };
}
const gd = guide(), terr = territoryCapitals();
must(gd.size === 52 && [...gd.values()].filter((g) => g.adm).length === 50 && [...gd.values()].filter((g) => g.cap).length === 51, 'a földrajzi útmutató 52 blokkja: 50 belépési nap, 51 főváros');
must(gd.get('72').cap === terr.cap.PR, 'Puerto Rico székhelye a két forrásban azonos');

const nstAll = csvLatin1(path.join(RAW, 'census-people/popest/2020-2026/state/totals/NST-EST2026-ALLDATA.csv'));
const nst = by(nstAll.filter((r) => r.SUMLEV === '040'), 'STATE'), nstUs = nstAll.find((r) => r.SUMLEV === '010');
const urbSt = by(csv(P('urban_rural_state_2020_2010.csv')), 'state_fips');
const plSt = by(csv(P('dec2020_pl_state.csv')), 'geoid');
const EY = [2020, 2021, 2022, 2023, 2024, 2025, 2026], CY = [2021, 2022, 2023, 2024, 2025, 2026];
const ha = (m2) => Math.round(num(m2) / 1e4);           // hektár (0,01 km²)
const deg = (s) => Math.round(num(s) * 1000);           // ezredfok

const st = { fips: [], usps: [], name: [], hu: [], kind: '', adm: [], cap: [], capSrc: '', div: [], area: [], lon: [], lat: [], pop20: [], base20: [], est: EY.map(() => []), births: [], deaths: [], intl: [], dom: [], urb: [], prof: [], ps: [] };
for (const s of sp.st) {
  const t = tStates.get(s.fips), g = gd.get(s.fips), e = nst.get(s.fips), island = ISLANDS.has(s.fips); must(t && t.usps === s.usps && t.name === s.name, 'tagállam: ' + s.fips);
  must(island === !e, 'a Vintage 2026 becslés az 50 tagállamra, a fővárosra és Puerto Ricóra terjed ki: ' + s.usps);
  st.fips.push(s.fips); st.usps.push(s.usps); st.name.push(t.name); st.hu.push(HU[s.usps] ?? t.name);
  st.kind += s.fips === '11' ? 'd' : Number(s.fips) > 56 ? 't' : 's';
  st.adm.push(g?.adm ?? null);
  st.cap.push(island ? terr.cap[s.usps] : g?.cap ?? ''); st.capSrc += island ? 'w' : g?.cap ? 'g' : '-';
  st.div.push(e && /^\d$/.test(e.DIVISION) ? Number(e.DIVISION) : 0);
  st.area.push(ha(t.aland_m2));
  const ia = island ? isl.get(s.fips) : null;
  st.lon.push(deg(island ? ia.intptlon : t.intptlon)); st.lat.push(deg(island ? ia.intptlat : t.intptlat));
  const pop = island ? num(ia.pop100) : num(t.pop2020_blocks);
  if (!island) must(num(plSt.get(s.fips).pop) === pop, 'a tagállam 2020-as népessége a PL 94-171 fájlban és a tömbösszegben eltér: ' + s.usps);
  must(num(urbSt.get(s.fips).pop2020) === pop, 'a tagállam 2020-as népessége a városi–vidéki táblában eltér: ' + s.usps);
  st.pop20.push(pop); st.urb.push(share(num(urbSt.get(s.fips).urban2020), pop));
  st.base20.push(e ? num(e.ESTIMATESBASE2020) : null);
  EY.forEach((y, i) => st.est[i].push(e ? num(e['POPESTIMATE' + y]) : null));
  // Puerto Ricónál a forrás a teljes vándorlási egyenleget a nemzetközi oszlopban közli, belföldi bontás nélkül
  const pr = s.fips === '72'; if (pr) must(CY.every((y) => e['DOMESTICMIG' + y] === '0' && e['INTERNATIONALMIG' + y] === e['NETMIG' + y]), 'Puerto Rico vándorlási oszlopai');
  for (const y of CY) { st.births.push(e ? num(e['BIRTHS' + y]) : null); st.deaths.push(e ? num(e['DEATHS' + y]) : null); st.intl.push(e ? num(e['INTERNATIONALMIG' + y]) : null); st.dom.push(e && !pr ? num(e['DOMESTICMIG' + y]) : null); }
  st.prof.push(island ? islandProfile(ia) : acsProfile(acs.st.get(s.fips))); st.ps.push(island ? 'i' : 'a');
}
const stSum = (a, f) => sum(a.filter((_, i) => f(sp.st[i].fips)));
const is51 = (f) => Number(f) <= 56;
must(stSum(st.pop20, is51) === 331449281, 'az 50 tagállam és a főváros 2020-as népessége: 331 449 281');
must(stSum(st.pop20, (f) => is51(f) || f === '72') === 334735155, 'Puerto Ricóval: 334 735 155');
must(stSum(st.pop20, (f) => ISLANDS.has(f)) === 153836 + 87146 + 49710 + 47329, 'a négy szigetterület 2020-as népessége');
const us26 = stSum(st.est[6], is51);
must(us26 === num(nstUs.POPESTIMATE2026) && us26 === 342294771, 'a 2026-os becslések összege (50 tagállam és a főváros): 342 294 771, talált: ' + us26);
must(st.kind.split('s').length - 1 === 50 && st.adm.filter((x) => x).length === 50 && st.div.filter((d) => d > 0).length === 51, 'tagállamok jogállása, belépési napja, körzete');
must(st.name.every((n) => !/[|"]/.test(n)) && st.hu.every((n) => n.length > 2), 'tagállamnevek');

// ------------------------------------------------------------------ megyék
const LSAD = { '06': ' County', '15': ' Parish', '04': ' Borough', '05': ' Census Area', '03': ' City and Borough', '12': ' Municipality', '25': ' city', PL: ' Planning Region', '13': ' Municipio', '07': ' District', '10': ' Island', '00': '' };
const cog = by(csv(path.join(STAGE, 'census-governments/county_gov_counts_2026.csv')), 'fips'); must(cog.size === 3139, 'megyei területek a 2026-os kormányzati egységfelmérésben: 3 139');
const NYC = new Set(['36005', '36047', '36061', '36081', '36085']);
// New York öt megyéje a felmérésben egyetlen megyei terület (36061, megyei kormányzat nélkül); Kalawao megyét az ISD 2012 szerint a tagállam részeként tartják nyilván
must(cog.get('36061').county_area === 'NEW YORK CITY' && cog.get('36061').county === '0' && [...NYC].every((g) => g === '36061' || !cog.has(g)) && !cog.has('15005'), 'New York és Kalawao a kormányzati egységfelmérésben');
must(/Kalawao\s+County\s+is\s+the\s+county\s+sheriff\.\s+It\s+is\s+classified,\s+in\s+Census\s+Bureau\s+statistics\s+on\s+governments,\s+as\s+an\s+adjunct\s+of\s+the\s+state\s+government\s+and\s+is\s+not\s+counted\s+as\s+a\s+separate\s+county\s+government/.test(fs.readFileSync(path.join(STAGE, 'census-governments/isd2012/HI.txt'), 'utf8')), 'Kalawao megye besorolása az ISD 2012 hawaii leírásában');
const pep = by(csv(P('popest_county_2020_2025.csv')), 'fips');
const prEst = new Map(); // Puerto Rico községei: a kor–nem szerinti fájl YEAR 1 = 2020. április 1-jei bázis, YEAR 7 = 2025. július 1.
for (const r of csvLatin1(path.join(RAW, 'census-people/popest/2020-2025/counties/asrh/cc-est2025-agesex-72.csv'))) { const k = '72' + r.MUNICIPIO; if (!prEst.has(k)) prEst.set(k, {}); prEst.get(k)[r.YEAR] = num(r.POPESTIMATE); }
const urbCty = new Map(); for (const r of csv(P('urban_rural_county_2020.csv'))) if (r.fips.slice(0, 2) !== '09' || r.vintage.startsWith('CT planning')) { must(!urbCty.has(r.fips), 'ismétlődő megye a városi táblában'); urbCty.set(r.fips, r); }

const cty = { sn: new Array(NST).fill(0), id: [], name: [], k: [], kinds: [], cbsa: [], area: [], lon: [], lat: [], pop20: [], pop25: [], gr: [], nat: [], mig: [], urb: [], prof: [], ps: [] };
const kindIdx = new Map(), urbDiff = [];
for (const id of sp.cty) {
  const t = tCounties.get(id), si = stIdx.get(id.slice(0, 2)), island = ISLANDS.has(id.slice(0, 2)); must(t && si != null, 'megye: ' + id);
  must(t.namelsad === t.name + LSAD[t.lsad], 'a megye teljes neve nem a név és a típus összege: ' + t.namelsad);
  cty.sn[si]++; cty.id.push(Number(id)); cty.name.push(t.name);
  // megyei kormányzat: 1 van, 0 nincs (a kormányzati egységfelmérés megyei területe megyei kormányzat nélkül; New York öt megyéje egy terület; Kalawao: ISD 2012), 2 a felmérés nem terjed ki rá
  const c = cog.get(NYC.has(id) ? '36061' : id), gov = c ? Number(c.county) : id === '15005' ? 0 : 2;
  must(gov === 0 || gov === 1 || (gov === 2 && (island || id.startsWith('72'))), 'megyei kormányzat: ' + id);
  const key = [t.lsad, t.classfp, t.funcstat, gov].join('|'); if (!kindIdx.has(key)) { kindIdx.set(key, cty.kinds.length); cty.kinds.push([t.lsad, t.classfp, t.funcstat, gov]); } cty.k.push(kindIdx.get(key));
  cty.cbsa.push(t.cbsafp === '' ? 0 : num(t.cbsafp)); cty.area.push(ha(t.aland_m2)); cty.lon.push(deg(t.intptlon)); cty.lat.push(deg(t.intptlat));
  const u = urbCty.get(id), ia = island ? isl.get(id) : null; must(u, 'városi–vidéki sor: ' + id);
  // a városi arány a városi–vidéki tábla saját népességével számolt; a tábla 2022-es connecticuti régióhatárai két régióban 363 fővel eltérnek a 2026-os tömbbesorolástól
  const pop = island ? num(ia.pop100) : num(t.pop2020_blocks); if (num(u.pop2020) !== pop) { must(id.startsWith('09'), 'a megye 2020-as népessége a városi–vidéki táblában eltér: ' + id); urbDiff.push([id, num(u.pop2020) - pop]); }
  cty.pop20.push(pop); cty.urb.push(share(num(u.urban_pop), num(u.pop2020)));
  const e = pep.get(id), p = prEst.get(id), pm = (a, b) => Math.round((1000 * a) / b);
  if (e) { const b = num(e.base2020), p25 = num(e.pop2025); cty.pop25.push(p25); cty.gr.push(pm(p25 - b, b)); cty.nat.push(pm(num(e.births_2020_2025) - num(e.deaths_2020_2025), b)); cty.mig.push(pm(num(e.internationalmig_2020_2025) + num(e.domesticmig_2020_2025), b)); }
  else if (p) { must(p['1'] > 0 && p['7'] > 0, 'Puerto Rico-i becslés: ' + id); cty.pop25.push(p['7']); cty.gr.push(pm(p['7'] - p['1'], p['1'])); cty.nat.push(null); cty.mig.push(null); }
  else { must(island, 'hiányzó népességbecslés: ' + id); cty.pop25.push(null); cty.gr.push(null); cty.nat.push(null); cty.mig.push(null); }
  cty.prof.push(island ? islandProfile(ia) : acsProfile(acs.cty.get(id))); cty.ps.push(island ? (pop > 0 ? 'i' : 'n') : 'a');
}
for (let i = 0; i < NST; i++) { const f = sp.st[i].fips, s = sum(sp.cty.map((id, j) => (id.startsWith(f) ? cty.pop20[j] : 0))); must(s === st.pop20[i], 'a megyék 2020-as népessége nem adja ki a tagállamét: ' + f); }
must(sum(cty.pop25.filter((_, i) => is51(sp.cty[i].slice(0, 2)))) === 341784857, 'a megyék 2025-ös becslésének összege (50 tagállam és a főváros): 341 784 857');
must(sum(cty.pop25.filter((_, i) => sp.cty[i].startsWith('72'))) === 3184835 && sum([...prEst.values()].map((p) => p['1'])) === 3285874, 'Puerto Rico községeinek becslése (2025: 3 184 835; bázis: 3 285 874)');
must(cty.pop25.filter((x) => x == null).length === 13 && cty.nat.filter((x) => x == null).length === 91 && cty.kinds.length <= 40, 'megyék: 13 hiányzó becslés, 91 hiányzó népmozgalmi arány, a típuskódok száma');
must(urbDiff.map((d) => d.join(':')).join() === '09140:363,09170:-363', 'a városi–vidéki tábla és a tömbösszeg eltérése Connecticutban: ' + JSON.stringify(urbDiff));

// ------------------------------------------------------------------ körzetek: változott-e az ACS vonatkozási ideje óta
// Kongresszusi körzet: a 120. Kongresszus körzete akkor azonos a 119.-ével, ha a lakott 2020-as tömbjeik halmaza azonos (a lapokból látszik).
const n2o = new Map(), o2n = new Map(), landOnly = new Set();
for (const f of faces) {
  if (!f.pop) { if (f.cd120 !== f.cd119) { landOnly.add(f.cd120); landOnly.add(f.cd119); } continue; }
  (n2o.get(f.cd120) ?? n2o.set(f.cd120, new Set()).get(f.cd120)).add(f.cd119); (o2n.get(f.cd119) ?? o2n.set(f.cd119, new Set()).get(f.cd119)).add(f.cd120);
}
const cdSame = (g) => { const o = n2o.get(g); return !!o && o.size === 1 && o2n.get([...o][0]).size === 1 && [...o][0] === g; };
// Tagállami körzet: a 2026-os beosztás körzete akkor azonos a 2024-esével, ha a lakott 2020-as tömbjeik halmaza azonos (a részlapokból látszik).
const link = (m, a, b) => { (m.get(a) ?? m.set(a, new Set()).get(a)).add(b); };
const sldPlan = { sldu: { n2o: new Map(), o2n: new Map(), land: new Set() }, sldl: { n2o: new Map(), o2n: new Map(), land: new Set() } };
for (const F of facesBySt.values()) for (const f of F) for (const k of ['sldu', 'sldl']) {
  const a = f[k], b = f[k + '24'], m = sldPlan[k];
  if (!f.pop) { if (a !== b) { m.land.add(a); m.land.add(b); } continue; }
  link(m.n2o, a, b); link(m.o2n, b, a);
}
const sldSame = (kind, g) => { const m = sldPlan[kind], o = m.n2o.get(g); return !!o && o.size === 1 && [...o][0] === g && m.o2n.get(g).size === 1; };
// ellenőrzés: a 2024-es beosztás körzeteinek tömbnépessége (a lapokból) a hivatalos 2024-es táblával azonos – a részlapok tehát az ACS körzeteit írják le
function sld2024(file, col) { const m = new Map(); for (const r of csv(path.join(RAW, 'census-geo/rel2020', file))) m.set(Object.values(r)[0], num(r[col])); return m; }
const old = { sldu: sld2024('SLDU2024_UR_POPAREA.txt', 'BLK_POP_SLDU'), sldl: sld2024('SLDL2024_UR_POPAREA.txt', 'BLK_POP_SLDL') };
for (const kind of ['sldu', 'sldl']) {
  const tot = new Map(); for (const F of facesBySt.values()) for (const f of F) { const g = f[kind + '24']; if (g !== '' && !g.endsWith('ZZZ')) tot.set(g, (tot.get(g) ?? 0) + f.pop); }
  for (const [g, p] of tot) must(old[kind].get(g) === p && acs[kind].has(g), `a 2024-es körzet tömbnépessége eltér a hivatalos táblától, vagy nincs ACS-sora: ${g} (${p}, hivatalos: ${old[kind].get(g)})`);
  // a hivatalos alsóházi tábla két pótsora az alsóház nélküli Columbia kerület (11999) és Nebraska (31999) teljes népessége
  const extra = [...old[kind].keys()].filter((g) => !tot.has(g));
  must(extra.join() === (kind === 'sldl' ? '11999,31999' : '') && (kind !== 'sldl' || (old.sldl.get('11999') === 689545 && old.sldl.get('31999') === 1961504)), 'a 2024-es körzetek a hivatalos táblában és a lapokon: ' + kind + ' ' + extra.join());
}

// ------------------------------------------------------------------ becslés a lapokon: arányos illesztés (IPF) a dokumentált peremekhez
const SERIES = []; // [csoport, kulcs | null (maradék)]
GROUPS.forEach((g, gi) => { for (const k of Object.keys(g.parts)) SERIES.push([gi, k]); SERIES.push([gi, null]); });
const seriesOf = (r) => SERIES.map(([gi, k]) => { const g = GROUPS[gi]; if (k) return g.parts[k](r); let rest = g.tot(r); for (const f of Object.values(g.parts)) rest -= f(r); return rest; });
/**
 * Kiinduló súly sorozatonként (a csoportok sorrendje a GROUPS tömbé).
 *  - Életkor és rassz/eredet: a lap megfelelő 2020-as népszámlálási számlálója (18 év alattiak = népesség − felnőttek; 65 évesek és idősebbek: felnőttek).
 *  - Minden más (REG): a lap népszámlálási számlálóinak (REGRESSORS) súlyozott összege; a súlyokat tagállamonként a dokumentált egységeken
 *    illesztjük nemnegatív legkisebb négyzetekkel (az egység ACS-számlálója a népszámlálási számlálóinak függvényében).
 */
const REG = null, minors = (f) => f.pop - f.vap, adult = (f) => f.vap;
const SEEDS = [
  { u18: minors, a65: adult, '': adult },
  { nhw: (f) => f.nhw, blk: (f) => f.blk, his: (f) => f.his, asn: (f) => f.asn, ain: (f) => f.ain, '': (f) => f.pop - f.nhw - f.blk - f.his - f.asn - f.ain },
  { ba: REG, '': REG }, { pov: REG, '': REG }, { une: REG, '': REG }, { fb: REG, '': REG }, { vet: REG, '': REG }, { uni: REG, '': REG },
  { own: REG, '': REG }, { mfg: REG, agm: REG, '': REG }, { gov: REG, '': REG }, { cvap: REG, nc: REG, '': minors },
];
must(SEEDS.length === GROUPS.length && SERIES.every(([gi, k]) => (k ?? '') in SEEDS[gi]), 'minden sorozatnak van kiinduló súlya');
/** A regresszió magyarázó számlálói laponként: öt rassz- és eredetcsoport, a többiek, a 18 év alattiak és a lakott lakások. */
const REGRESSORS = (f) => [f.nhw, f.blk, f.his, f.asn, f.ain, f.pop - f.nhw - f.blk - f.his - f.asn - f.ain, f.pop - f.vap, f.occ];
/** A dokumentált (ACS) egység a perem szintjén: megye, a 119. Kongresszus körzete, a 2024-es beosztás felső- és alsóházi körzete. */
const docUnit = {
  cty: (g) => acs.cty.get(g), cd119: (g) => (g.endsWith('ZZ') ? undefined : acs.cd.get(g)),
  sldu24: (g) => (g === '' || g.endsWith('ZZZ') ? undefined : acs.sldu.get(g)),
  sldl24: (g) => (g === '' || g.endsWith('ZZZ') ? undefined : acs.sldl.get(g)),
};
const LEVELS = ['cty', 'cd119', 'sldu24', 'sldl24'];
/**
 * Egy tagállam lapjaira bontja az ACS-számlálókat: sorozatonként a kiinduló súlyból indul, majd felváltva a megadott szintek
 * (megye, 119. kongresszusi körzet, 2024-es felső- és alsóházi körzet) dokumentált összegeihez igazít (400 kör).
 * Visszaadja a lapok számlálóit, a medián életkor és jövedelem lapbecslését, valamint az illesztés maradék hibáját.
 */
function rakeState(fips, levels) {
  const F = facesBySt.get(fips), nF = F.length;
  const L = levels.map((lv) => { const ids = new Map(), rows = [], idx = new Int32Array(nF).fill(-1); F.forEach((f, i) => { const r = docUnit[lv](f[lv]); if (!r) return; if (!ids.has(f[lv])) { ids.set(f[lv], rows.length); rows.push(r); } idx[i] = ids.get(f[lv]); }); return { lv, idx, rows, tg: rows.map(seriesOf) }; });
  // a regresszió megfigyelései: a szintek dokumentált egységei; súly: 1 / népesség (arányokra illesztünk)
  const reg = F.map(REGRESSORS), nR = reg[0].length, X = [], Y = [], W = [];
  for (const l of L) {
    const xs = l.rows.map(() => new Float64Array(nR)), pop = new Float64Array(l.rows.length);
    F.forEach((f, i) => { const u = l.idx[i]; if (u < 0) return; pop[u] += f.pop; for (let r = 0; r < nR; r++) xs[u][r] += reg[i][r]; });
    l.rows.forEach((_, u) => { if (pop[u] > 0) { X.push(xs[u]); Y.push(l.tg[u]); W.push(1 / pop[u]); } });
  }
  const xx = Array.from({ length: nR }, (_, r) => { let a = 0; for (let u = 0; u < X.length; u++) a += W[u] * X[u][r] * X[u][r]; return a; });
  const fit = (s) => { // nemnegatív legkisebb négyzetek koordinátánkénti lépésekkel (300 kör)
    const b = new Float64Array(nR), res = Float64Array.from(Y, (y) => y[s]);
    for (let it = 0; it < 300; it++) for (let r = 0; r < nR; r++) {
      if (xx[r] <= 0) continue;
      let g = 0; for (let u = 0; u < X.length; u++) g += W[u] * X[u][r] * res[u];
      const nb = Math.max(0, b[r] + g / xx[r]), d = nb - b[r]; if (d !== 0) { for (let u = 0; u < X.length; u++) res[u] -= d * X[u][r]; b[r] = nb; }
    }
    return b;
  };
  const x = SERIES.map(() => new Float64Array(nF)); let worst = 0, stuck = 0;
  SERIES.forEach(([gi, k], s) => {
    const v = x[s], direct = SEEDS[gi][k ?? ''], b = direct ? null : fit(s);
    // a lakott lapokon a súly legalább egytized fő, hogy a 2020-ban üres csoportba is kerülhessen ACS-létszám
    F.forEach((f, i) => { let w = 0; if (direct) w = direct(f); else for (let r = 0; r < nR; r++) w += b[r] * reg[i][r]; v[i] = f.pop > 0 ? w + 0.1 : 0; });
    let err = 1;
    for (let it = 0; it < 400 && err > 1e-10; it++) {
      err = 0;
      for (const l of L) {
        const sm = new Float64Array(l.rows.length); for (let i = 0; i < nF; i++) if (l.idx[i] >= 0) sm[l.idx[i]] += v[i];
        const fac = new Float64Array(l.rows.length);
        for (let u = 0; u < fac.length; u++) { const t = l.tg[u][s]; if (sm[u] > 0) { fac[u] = t / sm[u]; err = Math.max(err, Math.abs(t - sm[u]) / Math.max(t, 50)); } else { fac[u] = 1; if (t > 0 && it === 0) stuck++; } }
        for (let i = 0; i < nF; i++) if (l.idx[i] >= 0) v[i] *= fac[l.idx[i]];
      }
    }
    worst = Math.max(worst, err);
  });
  // mediánok: a lap kiinduló értéke a legkisebb népességű dokumentált egységé, amelybe esik; ezután a súlyozott átlagokat a dokumentált egységek mediánjához igazítjuk
  const wPop = new Float64Array(nF), wHh = new Float64Array(nF);
  SERIES.forEach(([gi], s) => { if (gi === 0) for (let i = 0; i < nF; i++) wPop[i] += x[s][i]; if (gi === 8) for (let i = 0; i < nF; i++) wHh[i] += x[s][i]; });
  const med = (col, w) => {
    const m = new Float64Array(nF);
    for (let i = 0; i < nF; i++) { let best = Infinity; for (const l of L) { const u = l.idx[i]; if (u < 0 || l.rows[u][col] === '') continue; const p = num(l.rows[u].pop); if (p < best) { best = p; m[i] = num(l.rows[u][col]); } } }
    for (let it = 0; it < 60; it++) for (const l of L) {
      const a = new Float64Array(l.rows.length), b = new Float64Array(l.rows.length); for (let i = 0; i < nF; i++) if (l.idx[i] >= 0 && m[i] > 0) { a[l.idx[i]] += w[i] * m[i]; b[l.idx[i]] += w[i]; }
      for (let i = 0; i < nF; i++) { const u = l.idx[i]; if (u >= 0 && m[i] > 0 && a[u] > 0 && l.rows[u][col] !== '') m[i] *= (num(l.rows[u][col]) * b[u]) / a[u]; }
    }
    return m;
  };
  return { F, x, wPop, wHh, age: med('median_age', wPop), inc: med('med_hh_income', wHh), worst, stuck };
}
/**
 * Egy körzet becsült profilja a lapjainak összegéből (a `rk` illesztés lapsorszámai szerint).
 * A két medián a lapbecslések súlyozott átlaga (életkor: személyekkel, jövedelem: háztartásokkal súlyozva). Ha van előd (`anchor`: a régi beosztás
 * legnagyobb átfedésű körzete a közölt mediánjaival), a becslés az előd közölt mediánja szorozva az új és a régi körzet lapátlagának hányadosával:
 * így a változatlan rész a dokumentált értéket adja vissza, és csak az átrajzolt rész hatása modellezett.
 */
function estProfile(rk, members, anchor) {
  const o = {}; let s = 0;
  GROUPS.forEach((g) => { const keys = Object.keys(g.parts), tot = new Array(keys.length + 1).fill(0); for (let j = 0; j <= keys.length; j++) for (const i of members) tot[j] += rk.x[s + j][i]; const all = sum(tot); keys.forEach((k, j) => { o[k] = all > 0 ? Math.round((1000 * tot[j]) / all) : null; }); s += keys.length + 1; });
  const wm = (m, w, mem) => { let a = 0, b = 0; for (const i of mem) if (m[i] > 0) { a += w[i] * m[i]; b += w[i]; } return b > 0 ? a / b : NaN; };
  const med = (m, w, doc) => { const a = wm(m, w, members), b = anchor && doc != null ? wm(m, w, anchor.members) : NaN; return b > 0 ? (doc * a) / b : a; };
  // a becsült jövedelem három értékes jegyre kerekített (a dokumentált értékek a közölt pontos dollárösszegek)
  const sig3 = (v) => { const m = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 2); return Math.round(v / m) * m; };
  const age = med(rk.age, rk.wPop, anchor?.age), inc = med(rk.inc, rk.wHh, anchor?.inc);
  o.age = Number.isFinite(age) ? Math.round(10 * age) : null; o.inc = Number.isFinite(inc) && inc > 0 ? sig3(inc) : null;
  return PK.map((k) => o[k]);
}
const rakeCache = new Map(); let rakeWorst = 0, rakeStuck = 0;
function raked(fips) { if (!rakeCache.has(fips)) { const r = rakeState(fips, LEVELS); rakeWorst = Math.max(rakeWorst, r.worst); rakeStuck += r.stuck; rakeCache.set(fips, r); } return rakeCache.get(fips); }
/**
 * Egy átrajzolt körzet becsült profilja. Az előd a régi beosztás (119. Kongresszus, illetve 2024-es tagállami beosztás) legnagyobb népességátfedésű
 * körzete; `moved` a körzet 2020-as népességének az elődön kívül élő része (0,1 %).
 */
function estFor(level, oldLevel, geoid) {
  const rk = raked(geoid.slice(0, 2)), by = new Map(), members = []; let pop = 0;
  rk.F.forEach((f, i) => { if (f[level] === geoid) { members.push(i); pop += f.pop; by.set(f[oldLevel], (by.get(f[oldLevel]) ?? 0) + f.pop); } });
  must(members.length > 0 && pop > 0, 'a körzetnek nincs lakott lapja: ' + geoid);
  let pred = null, pp = -1; for (const [g, p] of by) if (p > pp || (p === pp && g < pred)) { pred = g; pp = p; }
  const doc = docUnit[oldLevel](pred), pm = []; rk.F.forEach((f, i) => { if (f[oldLevel] === pred) pm.push(i); });
  const val = (v) => (v === '' ? null : num(v));
  return { prof: estProfile(rk, members, doc ? { members: pm, age: val(doc.median_age), inc: val(doc.med_hh_income) } : null), moved: Math.round(1000 * (1 - pp / pop)) };
}

// ------------------------------------------------------------------ kongresszusi körzetek (435 + 6 küldött)
const facePop = { cd120: new Map(), sldu: new Map(), sldl: new Map() };
for (const f of faces) for (const k of ['cd120', 'sldu', 'sldl']) facePop[k].set(f[k], (facePop[k].get(f[k]) ?? 0) + f.pop);
const cd = { sn: new Array(NST).fill(0), area: [], lon: [], lat: [], pop20: [], prof: [], ps: [], pe: [] }, cdLandOnly = [];
for (const id of sp.cd120) {
  const t = tCd.get(id), si = stIdx.get(id.slice(0, 2)); must(t && si != null, 'kongresszusi körzet: ' + id); cd.sn[si]++;
  const pop = num(t.pop2020_blocks); must(facePop.cd120.get(id) === pop, 'a körzet népessége nem a lapjainak összege: ' + id);
  cd.pop20.push(pop); cd.area.push(ha(t.aland_m2)); cd.lon.push(deg(t.intptlon)); cd.lat.push(deg(t.intptlat));
  if (cdSame(id)) { cd.prof.push(acsProfile(acs.cd.get(id))); cd.ps.push('a'); if (landOnly.has(id)) cdLandOnly.push(id); } else { const e = estFor('cd120', 'cd119', id); cd.prof.push(e.prof); cd.ps.push('e'); cd.pe.push(e.moved); }
}
sp.st.forEach((s, i) => { const n = cd.sn[i], ids = sp.cd120.filter((g) => g.startsWith(s.fips)); must(ids.join() === (n === 1 ? [s.fips + '00'] : Array.from({ length: n }, (_, k) => s.fips + String(k + 1).padStart(2, '0'))).join(), 'a körzetszámozás nem folytonos: ' + s.usps); });
for (const f of sp.del) {
  const si = stIdx.get(f), island = ISLANDS.has(f), t = island ? null : tCd.get(f + '98'); must(island || t, 'küldötti körzet: ' + f);
  cd.pop20.push(st.pop20[si]); if (t) must(num(t.pop2020_blocks) === st.pop20[si], 'a küldötti körzet népessége: ' + f);
  cd.area.push(t ? ha(t.aland_m2) : st.area[si]); cd.lon.push(t ? deg(t.intptlon) : st.lon[si]); cd.lat.push(t ? deg(t.intptlat) : st.lat[si]);
  cd.prof.push(island ? st.prof[si] : acsProfile(acs.cd.get(f + '98'))); cd.ps.push(island ? 'i' : 'a');
}
must(sum(cd.pop20.slice(0, 435)) === 331449281 - 689545 && Math.min(...cd.pop20.slice(0, 435)) === 542112 && Math.max(...cd.pop20.slice(0, 435)) === 989948, 'a 435 körzet 2020-as népessége (összeg, legkisebb, legnagyobb)');
must(sum(cd.sn) === 435 && cd.pop20.length === 441, '435 szavazati jogú körzet és 6 küldött');

// ------------------------------------------------------------------ tagállami törvényhozási körzetek
function sldTable(kind, tab, ids) {
  const o = { sn: new Array(NST).fill(0), code: {}, pat: {}, lab: {}, area: [], lon: [], lat: [], pop20: [], prof: [], ps: [], pe: [], landOnly: [] }, names = new Map();
  for (const id of ids) {
    const t = tab.get(id), si = stIdx.get(id.slice(0, 2)); must(t && si != null && t.code === id.slice(2), 'tagállami körzet: ' + id); o.sn[si]++;
    const pop = num(t.pop2020_blocks); must(facePop[kind].get(id) === pop, 'a körzet népessége nem a lapjainak összege: ' + id);
    o.pop20.push(pop); o.area.push(ha(t.aland_m2)); o.lon.push(deg(t.intptlon)); o.lat.push(deg(t.intptlat));
    if (sldSame(kind, id)) { must(old[kind].get(id) === pop, 'változatlan körzet, de a 2024-es hivatalos tömbnépessége más: ' + id); o.prof.push(acsProfile(acs[kind].get(id))); o.ps.push('a'); if (sldPlan[kind].land.has(id)) o.landOnly.push(id); }
    else { const e = estFor(kind, kind + '24', id); o.prof.push(e.prof); o.ps.push('e'); o.pe.push(e.moved); }
    push(names, si, [t.code, t.name]);
  }
  // kódok és nevek: a kód csak ott tárolt, ahol nem 001…n; a név = előtag + címke + utótag, a címke csak ott tárolt, ahol nem a kód vezető nullák nélkül
  for (const [si, list] of names) {
    const codes = list.map((x) => x[0]), nm = list.map((x) => x[1]);
    must(codes.every((c) => /^[0-9A-Z-]{3}$/.test(c)), 'körzetkód: ' + codes.find((c) => !/^[0-9A-Z-]{3}$/.test(c)));
    if (codes.join() !== codes.map((_, i) => String(i + 1).padStart(3, '0')).join()) o.code[si] = codes.join(' ');
    let pre = nm[0], suf = nm[0]; for (const s of nm) { while (!s.startsWith(pre)) pre = pre.slice(0, -1); while (!s.endsWith(suf)) suf = suf.slice(1); }
    pre = pre.slice(0, pre.lastIndexOf(' ') + 1); suf = suf.includes(' ') ? suf.slice(suf.indexOf(' ')) : '';
    if (nm.some((s) => s.length < pre.length + suf.length)) suf = '';
    const labs = nm.map((s) => s.slice(pre.length, s.length - suf.length)); must(labs.every((l) => l !== '' && !l.includes('|')), 'körzetnév: ' + nm[0]);
    o.pat[si] = [pre, suf]; if (labs.join('|') !== codes.map((c) => c.replace(/^0+(?=.)/, '')).join('|')) o.lab[si] = labs.join('|');
    nm.forEach((s, i) => must(pre + labs[i] + suf === s, 'a körzetnév nem állítható vissza: ' + s));
  }
  return o;
}
const sldu = sldTable('sldu', tSldu, sp.sldu), sldl = sldTable('sldl', tSldl, sp.sldl);
must(sum(sldu.pop20) === 334735155 && sum(sldl.pop20) === 334735155 - 689545 - 1961504, 'a felső- és alsóházi körzetek 2020-as népessége (az alsóházi Nebraska és a főváros nélkül)');
const nOf = (t, c) => t.ps.filter((x) => x === c).length;
must(nOf(cd, 'e') === 139 && nOf(sldu, 'e') === 37 && nOf(sldl, 'e') === 26, `becsült profilú körzetek: ${nOf(cd, 'e')} / ${nOf(sldu, 'e')} / ${nOf(sldl, 'e')} (várt: 139 / 37 / 26)`);
// az illesztés a 400. körben a peremektől legfeljebb ennyivel tér el (az egység célértékéhez, de legalább 50 főhöz mérve); a lassú beállás oka a nulla körüli kis számlálók
must(rakeWorst < 0.02 && rakeStuck === 0, `az arányos illesztés nem állt be: ${rakeWorst}, illeszthetetlen perem: ${rakeStuck}`);
for (const t of [cd, sldu, sldl]) t.prof.forEach((p, i) => { if (t.ps[i] === 'e') must(p.every((v, j) => v != null && v >= 0 && (PK[j] === 'inc' ? v > 10000 && v <= 250001 : PK[j] === 'age' ? v > 150 && v < 900 : v <= 1000)), 'a becsült profil hiányos vagy tartományon kívüli'); });
must(cd.pe.length === nOf(cd, 'e') && sldu.pe.length === nOf(sldu, 'e') && sldl.pe.length === nOf(sldl, 'e'), 'az átrajzolt rész aránya minden becsült sorhoz megvan');

// ------------------------------------------------------------------ a becslő eljárás mérése: a 119. Kongresszus körzetei a saját peremük nélkül
// Minden többkörzetes tagállamban a megyei és a tagállami körzeti peremekből becsüljük a 119. Kongresszus körzeteit, és a közölt ACS-értékekhez mérjük.
// Ez felső becslés a tényleges hibára: az átrajzolt körzetek becslésében a régi körzetek pereme is részt vesz, a mediánok pedig az előd közölt
// értékéhez horgonyzottak, ezért a tényleges hiba a körzet népességének átrajzolt részével arányos (lásd `pe`).
function holdout() {
  const errs = PK.map(() => []);
  for (const s of sp.st) {
    if (ISLANDS.has(s.fips)) continue;
    const groups = new Map(); facesBySt.get(s.fips).forEach((f, i) => { if (!f.cd119.endsWith('ZZ')) push(groups, f.cd119, i); });
    if (groups.size < 2) continue; // egyetlen körzet: a megyék összege maga a tagállam
    const rk = rakeState(s.fips, LEVELS.filter((l) => l !== 'cd119'));
    for (const [g, members] of groups) { const e = estProfile(rk, members, null), d = acsProfile(acs.cd.get(g)); PK.forEach((k, j) => { if (e[j] != null && d[j] != null) errs[j].push(k === 'inc' ? (100 * (e[j] - d[j])) / d[j] : e[j] - d[j]); }); }
  }
  return PK.map((k, j) => { const a = errs[j].map(Math.abs).sort((p, q) => p - q); return { k, n: a.length, mae: sum(a) / a.length, p90: a[Math.floor(0.9 * a.length)], max: a[a.length - 1] }; });
}
const ho = holdout(), hoOf = (k) => ho.find((h) => h.k === k).mae;
must(ho.every((h) => h.n === 429), 'a visszatartásos mérés 429 körzetre fut');
must(hoOf('nhw') < 3 && hoOf('blk') < 3 && hoOf('his') < 3 && hoOf('u18') < 2 && hoOf('ba') < 9 && hoOf('own') < 10 && hoOf('cvap') < 4 && hoOf('inc') < 5 && hoOf('age') < 6, 'a becslő eljárás hibája a visszatartott körzeteken a vártnál nagyobb');

// ------------------------------------------------------------------ országos ellenőrzés: a megyék összege az ACS országos sorát adja
{
  const tot = seriesOf(acsUs), agg = new Array(SERIES.length).fill(0); for (const [g, r] of acs.cty) if (!g.startsWith('72')) seriesOf(r).forEach((v, i) => { agg[i] += v; });
  must(agg.every((v, i) => v === tot[i]), 'a megyei ACS-számlálók összege nem az országos sor');
  const usP = acsProfile(acsUs), want = { ba: 357, pov: 125, une: 52, fb: 141, vet: 62, uni: 84, own: 652, his: 193, nhw: 574 };
  for (const [k, v] of Object.entries(want)) must(usP[PK.indexOf(k)] === v, `országos ACS-arány (${k}): ${usP[PK.indexOf(k)]}, a katalógus szerint ${v}`);
  must(num(acsUs.pop) === 334922499 && num(acsUs.med_hh_income) === 80734 && num(acsUs.cvap) === 240833681, 'az ACS országos sora');
}

// ------------------------------------------------------------------ kódolás
const fill = (a) => a.map((v) => (v == null ? NA : v));
/** Egész oszlop a leggyakoribb értéksáv köré tolva (`o`), hogy a legtöbb érték egy bájtba férjen; a hiány (null) az NA értéket kapja. */
function packCol(values, opt = {}) {
  const hist = new Map(); for (const v of values) { if (v == null) continue; must(Number.isInteger(v) && v !== NA, 'nem egész az oszlopban: ' + v); hist.set(v, (hist.get(v) ?? 0) + 1); }
  let best = 0;
  if (!opt.delta) { const keys = [...hist.keys()].sort((a, b) => a - b); let bestN = -1; for (const k of keys) { let c = 0; for (const q of keys) { if (q >= k + 128) break; if (q >= k) c += hist.get(q); } if (c > bestN) { bestN = c; best = k + 64; } } }
  const c = encInts(fill(values).map((v) => (v === NA ? NA - best : v - best)), opt); if (best) c.o = best; return c;
}
const profCols = (rows) => PK.map((_, j) => packCol(rows.map((r) => r[j])));
const runs = (a) => { const out = []; for (const x of a) { if (out.length && out[out.length - 2] === x) out[out.length - 1]++; else out.push(x, 1); } return out; };

const meta = {
  v: 1, asOf: '2026-12-30',
  sources: [
    { id: 'acs5', pub: 'U.S. Census Bureau', title: 'American Community Survey 5-year estimates 2020-2024, table-based summary file (24 detailed tables)', url: 'https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/', got: '2026-12-30', lic: 'US federal work, public domain (17 U.S.C. 105)', kind: 'official' },
    { id: 'pep26', pub: 'U.S. Census Bureau', title: 'Population Estimates, Vintage 2026, states (NST-EST2026-ALLDATA)', url: 'https://www2.census.gov/programs-surveys/popest/datasets/2020-2026/state/totals/NST-EST2026-ALLDATA.csv', got: '2026-12-30', lic: 'US federal work, public domain (17 U.S.C. 105)', kind: 'official' },
    { id: 'pep25', pub: 'U.S. Census Bureau', title: 'Population Estimates, Vintage 2025, counties (CO-EST2025-ALLDATA) and Puerto Rico municipios (CC-EST2025-AGESEX-72)', url: 'https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/counties/', got: '2026-12-30', lic: 'US federal work, public domain (17 U.S.C. 105)', kind: 'official' },
    { id: 'c2020', pub: 'U.S. Census Bureau', title: '2020 Census P.L. 94-171 Redistricting Data, block records (population, race and Hispanic origin, population 18 and over, occupied housing units)', url: 'https://www2.census.gov/programs-surveys/decennial/2020/data/01-Redistricting_File--PL_94-171/', got: '2026-12-30', lic: 'US federal work, public domain (17 U.S.C. 105)', kind: 'official' },
    { id: 'tiger26', pub: 'U.S. Census Bureau', title: 'TIGER/Line 2026 and Gazetteer 2026 (names, legal/statistical area codes, functional status, CBSA, land area, internal points)', url: 'https://www2.census.gov/geo/tiger/TIGER2026/', got: '2026-12-30', lic: 'not copyrighted; credit: U.S. Census Bureau', kind: 'official' },
    { id: 'ua20', pub: 'U.S. Census Bureau', title: '2020 Census urban and rural population by state and county (State_Urban_Rural_Pop_2020_2010, 2020_UA_COUNTY)', url: 'https://www2.census.gov/geo/docs/reference/ua/', got: '2026-12-30', lic: 'US federal work, public domain (17 U.S.C. 105)', kind: 'official' },
    { id: 'ia20', pub: 'U.S. Census Bureau', title: '2020 Island Areas Censuses, Demographic Profile summary files (American Samoa, Guam, Commonwealth of the Northern Mariana Islands, U.S. Virgin Islands)', url: 'https://www2.census.gov/programs-surveys/decennial/2020/data/island-areas/', got: '2026-12-30', lic: 'US federal work, public domain (17 U.S.C. 105)', kind: 'official' },
    { id: 'cog26', pub: 'U.S. Census Bureau', title: 'Government Units Survey 2026 (county governments by county area); Individual State Descriptions: 2012 (Kalawao County, Hawaii)', url: 'https://www2.census.gov/programs-surveys/gus/datasets/2026/gov_units_2026.zip', got: '2026-12-30', lic: 'US federal work, public domain (17 U.S.C. 105)', kind: 'official' },
    { id: 'gslcg', pub: 'U.S. Census Bureau', title: 'Guide to State and Local Census Geography (2010 Census edition): capital, date of statehood', url: 'https://www2.census.gov/geo/pdfs/reference/guidestloc/All_GSLCG.pdf', got: '2026-12-30', lic: 'US federal work, public domain (17 U.S.C. 105)', kind: 'official' },
    { id: 'bef', pub: 'U.S. Census Bureau', title: 'Block equivalency files: 119th and 120th Congressional Districts, 2024 and 2026 state legislative districts (which 2020 blocks each district holds, old and new plan)', url: 'https://www2.census.gov/programs-surveys/decennial/rdo/mapping-files/', got: '2026-12-30', lic: 'US federal work, public domain (17 U.S.C. 105)', kind: 'official' },
    { id: 'rel24', pub: 'U.S. Census Bureau', title: '2020 block population of the 2024 state legislative districts (SLDU2024_UR_POPAREA, SLDL2024_UR_POPAREA), cross-check of the 2024 plan', url: 'https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/', got: '2026-12-30', lic: 'US federal work, public domain (17 U.S.C. 105)', kind: 'official' },
    { id: 'wp-terr', pub: 'Wikipedia (English)', title: `Territories of the United States, revision ${terr.revid} (capitals of the four island areas)`, url: `https://en.wikipedia.org/w/index.php?oldid=${terr.revid}`, got: terr.fetched, lic: 'CC BY-SA 4.0 (four place names only, no text copied)', kind: 'tertiary' },
  ],
  status: {
    'st.fips': 'doc', 'st.usps': 'doc', 'st.name': 'doc', 'st.hu': 'edit', 'st.kind': 'doc', 'st.adm': 'doc', 'st.cap': 'mixed', 'st.div': 'doc', 'st.area': 'doc', 'st.lon': 'doc', 'st.lat': 'doc',
    'st.pop20': 'doc', 'st.base20': 'doc', 'st.est': 'doc', 'st.births': 'doc', 'st.deaths': 'doc', 'st.intl': 'doc', 'st.dom': 'doc', 'st.urb': 'doc', 'st.p': 'doc',
    'cty.id': 'doc', 'cty.name': 'doc', 'cty.k': 'doc', 'cty.cbsa': 'doc', 'cty.area': 'doc', 'cty.lon': 'doc', 'cty.lat': 'doc', 'cty.pop20': 'doc', 'cty.pop25': 'doc', 'cty.gr': 'doc', 'cty.nat': 'doc', 'cty.mig': 'doc', 'cty.urb': 'doc', 'cty.p': 'doc',
    'cd.pop20': 'doc', 'cd.area': 'doc', 'cd.lon': 'doc', 'cd.lat': 'doc', 'cd.p': 'mixed', 'cd.pe': 'doc',
    'sldu.code': 'doc', 'sldu.name': 'doc', 'sldu.pop20': 'doc', 'sldu.area': 'doc', 'sldu.lon': 'doc', 'sldu.lat': 'doc', 'sldu.p': 'mixed', 'sldu.pe': 'doc',
    'sldl.code': 'doc', 'sldl.name': 'doc', 'sldl.pop20': 'doc', 'sldl.area': 'doc', 'sldl.lon': 'doc', 'sldl.lat': 'doc', 'sldl.p': 'mixed', 'sldl.pe': 'doc',
  },
  notes: [
    'ps: a profil sorállapota futáshossz-kódolva: a = dokumentált (acs5), e = modellbecslés (az acs5 számlálói a térképi lapokra bontva és újraösszegezve), i = dokumentált (ia20; eltérő meghatározások, 2020-as vonatkozás), n = nincs dokumentált adat (lakatlan egység).',
    'st.capSrc: a főváros forrása soronként: g = gslcg (hivatalos), w = wp-terr (harmadlagos), - = nincs dokumentált adat (Columbia kerület).',
    'st.hu: szerkesztői magyar névalak (bevett magyar név vagy az angol név), nem forrásadat.',
    'Hiány: az egyszerű tömbökben null, a kódolt egész oszlopokban a csomag na értéke.',
    'st.intl Puerto Ricónál a teljes vándorlási egyenleg (a forrás nem bontja nemzetközire és belföldire); st.dom ott hiány.',
    'pe: a becsült profilú (e) sorok sorrendjében az átrajzolt körzet 2020-as népességének az a része (0,1 %), amely a legnagyobb átfedésű régi körzetén kívül él (kongresszusi körzet: a 119. Kongresszus körzete; tagállami körzet: a 2024-es beosztás körzete).',
    'A lakott tömbjeiben változatlan, csak lakatlan területtel módosult körzetek profilja dokumentált (acs5): kongresszusi ' + cdLandOnly.join(', ') + '; felsőházi ' + sldu.landOnly.join(', ') + '; alsóházi ' + sldl.landOnly.join(', ') + '.',
    'A becslő eljárás mérése (a 119. Kongresszus 429 körzete a saját pereme nélkül becsülve, átlagos abszolút eltérés a közölt értéktől; arányok 0,1 százalékpontban, jövedelem százalékban, életkor tizedévben): ' + ho.map((h) => `${h.k} ${h.mae.toFixed(1)}`).join(', ') + '.',
  ],
};

const table = (t, extra) => ({ ...extra, area: packCol(t.area), lon: packCol(t.lon, { delta: true }), lat: packCol(t.lat, { delta: true }), pop20: packCol(t.pop20, { delta: true }), p: profCols(t.prof), ps: runs(t.ps), pe: t.pe });
const out = {
  meta, na: NA, pk: PK,
  st: {
    n: NST, fips: st.fips, usps: st.usps, name: st.name, hu: st.hu, kind: st.kind, adm: st.adm, cap: st.cap, capSrc: st.capSrc, div: st.div, area: st.area, lon: st.lon, lat: st.lat,
    pop20: st.pop20, base20: st.base20, ey: EY, est: st.est, cy: CY, births: packCol(st.births), deaths: packCol(st.deaths), intl: packCol(st.intl), dom: packCol(st.dom),
    urb: st.urb, p: PK.map((_, j) => st.prof.map((r) => r[j])), ps: runs(st.ps),
  },
  cty: {
    n: sp.cty.length, sn: cty.sn, id: packCol(cty.id, { delta: true }), name: encStrs(cty.name), k: packCol(cty.k), kinds: cty.kinds, cbsa: packCol(cty.cbsa),
    area: packCol(cty.area), lon: packCol(cty.lon, { delta: true }), lat: packCol(cty.lat, { delta: true }), pop20: packCol(cty.pop20), pop25: packCol(cty.pop25),
    gr: packCol(cty.gr), nat: packCol(cty.nat), mig: packCol(cty.mig), urb: packCol(cty.urb), p: profCols(cty.prof), ps: runs(cty.ps),
  },
  cd: table(cd, { n: cd.pop20.length, sn: cd.sn, del: sp.del.map((f) => stIdx.get(f)) }),
  sldu: table(sldu, { n: sp.sldu.length, sn: sldu.sn, code: sldu.code, pat: sldu.pat, lab: sldu.lab }),
  sldl: table(sldl, { n: sp.sldl.length, sn: sldl.sn, code: sldl.code, pat: sldl.pat, lab: sldl.lab }),
};
must(out.cd.del.join() === [8, 51, 52, 53, 54, 55].join(), 'a küldöttek tagállamindexe (DC, AS, GU, MP, PR, VI)');
const bytes = write('units.json', out, BUDGET);

// ------------------------------------------------------------------ jelentés
const sz = (o) => Buffer.byteLength(JSON.stringify(o)), four = (t) => ['a', 'e', 'i', 'n'].map((c) => nOf(t, c)).join(' / ');
console.log(`sorok: tagállam ${NST}, megye ${sp.cty.length}, kongresszusi körzet 435 + 6, felsőházi körzet ${sp.sldu.length}, alsóházi körzet ${sp.sldl.length}`);
console.log(`méret: meta ${sz(out.meta)}, st ${sz(out.st)}, cty ${sz(out.cty)} (ebből profil ${sz(out.cty.p)}, nevek ${sz(out.cty.name)}), cd ${sz(out.cd)}, sldu ${sz(out.sldu)}, sldl ${sz(out.sldl)}; összesen ${bytes} / ${BUDGET}`);
console.log(`népesség 2020: 50 tagállam + főváros ${stSum(st.pop20, is51)}, Puerto Ricóval ${stSum(st.pop20, (f) => is51(f) || f === '72')}, szigetterületek ${stSum(st.pop20, (f) => ISLANDS.has(f))}; 2026-os becslés (Vintage 2026, 50 tagállam + főváros): ${us26}`);
console.log(`profil – dokumentált (ACS) / becsült / szigetterületi népszámlálás / nincs adat: tagállam ${four(st)}, megye ${four(cty)}, cd ${four(cd)}, sldu ${four(sldu)}, sldl ${four(sldl)}`);
console.log(`arányos illesztés: legnagyobb maradék relatív eltérés ${rakeWorst.toExponential(2)}, illeszthetetlen perem ${rakeStuck}`);
console.log(`csak lakatlan területtel módosult, dokumentáltnak vett körzetek: kongresszusi ${cdLandOnly.join(', ')}; felsőházi ${sldu.landOnly.join(', ')}; alsóházi ${sldl.landOnly.join(', ')}`);
const bands = (t) => { const b = [0, 0, 0, 0]; for (const v of t.pe) b[v < 10 ? 0 : v < 100 ? 1 : v < 300 ? 2 : 3]++; return b.join(' / '); };
console.log(`a becsült körzetek népességének az elődön kívüli része (1 % alatt / 1–10 % / 10–30 % / 30 % felett): cd ${bands(cd)}, sldu ${bands(sldu)}, sldl ${bands(sldl)}`);
console.log('a becslő eljárás eltérése a visszatartott 119. kongresszusi körzeteken (átlagos abszolút / 90. percentilis / legnagyobb):');
for (const h of ho) console.log(`  ${h.k.padEnd(5)} n=${h.n}  ${h.mae.toFixed(2)} / ${h.p90.toFixed(1)} / ${h.max.toFixed(1)}${h.k === 'inc' ? ' %' : h.k === 'age' ? ' (×0,1 év)' : ' (×0,1 százalékpont)'}`);
console.log('minden ellenőrzés teljesült');
