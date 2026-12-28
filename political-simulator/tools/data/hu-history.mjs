/**
 * Történelmi magyar kezdőpontok (1990, 1994, 1998, 2002, 2006, 2010, 2014) adatainak előállítása.
 *
 * Források (mindegyik a kimenetben is szerepel, a lekérdezés napjával):
 *   - NVI: „Választási eredmények 1990–2024” letölthető csomag (https://static.valasztas.hu/dyn/letoltesek/valasztasi_eredmenyek_1990-2024.zip),
 *     ebből az országgyűlési választások jegyzőkönyvi adatai (egyéni és területi listás eredmények, szavazóköri bontás).
 *   - NVI: a választások hivatalos mandátumösszesítő oldalai (lásd OFFICIAL).
 *   - 1989. évi XXXIV. törvény, az NVI által közzétett, 2002-ben hatályos szöveg (https://static.valasztas.hu/parval2002/esz/esz_hu/jog/tvk/1989.htm).
 *   - Wikidata (CC0): képviselők, frakciók, körzetek, tisztségviselők, pártelnökök, szervezeti tagságok.
 *   - Világbank nyílt adatok: makromutatók.
 *
 * Futtatás (a csomagot előbb ki kell csomagolni; a letöltött fájl nem megbízható forrás, ezért saját, üres mappába kerüljön):
 *   GPS_HIST_SRC=<mappa, benne p1990 … p2014 almappákkal> GPS_CACHE=<gyorsítótár> NODE_USE_ENV_PROXY=1 node tools/data/hu-history.mjs
 * A p<év> mappa a csomag „<év>_parlamenti” könyvtárát tartalmazza (pl. p1990/1990_parlamenti/evkfej.txt).
 * Kimenet: data/hu/history/<év>.json, people.json, world.json.
 * Csak dokumentált adatot ír ki; ami modellfeltevés vagy becslés, az a kimenetben annak van jelölve, ami hiányzik, az a „missing” listában áll.
 */
import fs from 'node:fs'; import path from 'node:path';
import { sparql, chunks, cached } from './wikidata.mjs';
import { hungarian89 } from '../../src/institutions/electoral.ts';

const SRC = process.env.GPS_HIST_SRC ?? '', OUT = 'data/hu/history', today = new Date().toISOString().slice(0, 10);
if (!SRC || !fs.existsSync(path.join(SRC, 'p1990'))) throw new Error('GPS_HIST_SRC: a kicsomagolt NVI-csomag mappája hiányzik');
const UA = 'GPS-data-builder/2.0 (open-source political simulation; data tool)';
const NVI_ZIP = 'https://static.valasztas.hu/dyn/letoltesek/valasztasi_eredmenyek_1990-2024.zip', LAW_URL = 'https://static.valasztas.hu/parval2002/esz/esz_hu/jog/tvk/1989.htm';
const dec = new TextDecoder('windows-1250'), N = (s) => +String(s).replace(/[^\d-]/g, '') || 0;
const rows = (f) => dec.decode(fs.readFileSync(f)).split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split('|').map((x) => x.trim()));
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0), add = (o, k, v = 1) => { o[k] = (o[k] ?? 0) + v; };
const sortObj = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)));

// ---------- 1. az NVI-csomag olvasása ----------
/** a vármegyék sorrendje az NVI megyekódja szerint (01 Budapest … 20 Zala) és a területi listán megszerezhető mandátumok (1989. évi XXXIV. tv. 2. számú melléklet) */
export const MAZ = ['BU', 'BA', 'BK', 'BE', 'BZ', 'CS', 'FE', 'GS', 'HB', 'HE', 'JN', 'KE', 'NO', 'PE', 'SO', 'SZ', 'TO', 'VA', 'VE', 'ZA'];
const COUNTY_NAME = ['Budapest', 'Baranya', 'Bács-Kiskun', 'Békés', 'Borsod-Abaúj-Zemplén', 'Csongrád', 'Fejér', 'Győr-Moson-Sopron', 'Hajdú-Bihar', 'Heves', 'Jász-Nagykun-Szolnok', 'Komárom-Esztergom', 'Nógrád', 'Pest', 'Somogy', 'Szabolcs-Szatmár-Bereg', 'Tolna', 'Vas', 'Veszprém', 'Zala'];
const LAW_SMC = [32, 7, 10, 7, 13, 7, 7, 7, 9, 6, 8, 5, 4, 16, 6, 10, 5, 5, 7, 5], LAW_REG = [28, 6, 8, 6, 11, 6, 6, 6, 8, 5, 6, 5, 4, 14, 5, 9, 4, 4, 6, 5];
const oid = (maz, evk) => MAZ[+maz - 1].toLowerCase() + String(+evk).padStart(2, '0');
const mk = () => ({ oevk: new Map(), county: new Map() });
const O = (d, maz, evk) => { const id = oid(maz, evk); let o = d.oevk.get(id); if (!o) { o = { id, region: 'HU-' + MAZ[+maz - 1], no: +evk, r: {}, list: {} }; d.oevk.set(id, o); } return o; };
const C = (d, maz) => { const id = 'HU-' + MAZ[+maz - 1]; let c = d.county.get(id); if (!c) { c = { id, r: {} }; d.county.set(id, c); } return c; };
const head = (el, voted, valid, extra = {}) => ({ electors: N(el), voted: N(voted), valid: N(valid), cands: [], ...extra });
/** 1990, 1998: evkfej/evktet/terfej/tertet; 1994: oevk_jkv_*, megye_jkv_*; a listás szavazatok körzetenként a szavazóköri fájlokból */
function parseOld(dir, y) {
  const d = mk(), F0 = (n) => path.join(dir, n), is94 = y === 1994;
  // az 1990-es állományban a megyekódok sorrendje eltér a későbbitől (11 Komárom-Esztergom, 12 Nógrád, 13 Pest, 14 Somogy, 15 Szabolcs-Szatmár-Bereg, 16 Jász-Nagykun-Szolnok): a megyenevek alapján a későbbi kódokra váltjuk
  const M90 = { 11: '12', 12: '13', 13: '14', 14: '15', 15: '16', 16: '11' }, fix = (r, i) => { if (y === 1990 && M90[+r[i]]) r[i] = M90[+r[i]]; return r; }, F = (n, i = 1) => rows(F0(n)).map((r) => fix(r, i));
  for (const r of F(is94 ? 'oevk_jkv_fej.txt' : 'evkfej.txt')) { const o = O(d, r[1], r[3]); o.r[r[0]] = is94 ? head(r[9], r[10], r[14]) : head(r[7], r[8], r[12]); }
  for (const r of F(is94 ? 'oevk_jkv_tetel.txt' : 'evktet.txt')) { const o = O(d, r[1], r[3]); o.r[r[0]].cands.push(y === 1990 ? { name: (r[4] + ' ' + r[5]).trim(), votes: N(r[6]), by: r[7] } : is94 ? { name: (r[5] + ' ' + r[6]).trim(), votes: N(r[7]), by: r[8] } : { name: r[5].trim(), votes: N(r[6]), by: r[7] }); }
  for (const r of F(is94 ? 'megye_jkv_fej.txt' : 'terfej.txt')) { const c = C(d, r[1]); c.r[r[0]] = is94 ? { electors: N(r[8]), voted: N(r[9]), valid: N(r[13]), lists: {} } : { electors: N(r[6]), voted: N(r[7]), valid: N(r[11]), lists: {} }; }
  for (const r of F(is94 ? 'megye_jkv_tetel.txt' : 'tertet.txt')) { const c = C(d, r[1]); if (y === 1990) c.r[r[0]].lists[r[3]] = N(r[4]); else c.r[r[0]].lists[r[4]] = N(r[5]); }
  const sk = new Map(); for (const r of F('szkf.txt', 2)) if (r[0].startsWith('Lis')) sk.set(r[1] + r[2] + r[3] + r[4], oid(r[2], r[7]));
  for (const r of F('lis_szkt.txt')) { const id = sk.get(r[0] + r[1] + r[2] + r[3]); if (!id) continue; const o = d.oevk.get(id), name = y === 1990 ? r[4] : r[5], v = N(y === 1990 ? r[5] : r[6]); add((o.list[r[0]] ??= {}), name, v); }
  return d;
}
/** 2002, 2006, 2010: fordulónként külön mappa (egy_erf/egy_ert, lis_erf/lis_ert, lis_szkf/lis_szkt) */
function parseNew(dir1, dir2, y) {
  const d = mk();
  for (const [k, dir] of [['1', dir1], ['2', dir2]]) {
    const F = (n) => path.join(dir, n);
    for (const r of rows(F('egy_erf.txt'))) { const o = O(d, r[0], r[1]); if (k === '1') o.seat = r[3].replace(/\s+/g, ' '); o.r[k] = y === 2002 ? head(r[7], r[9], r[13]) : y === 2006 ? head(r[8], r[12], r[16]) : head(r[8], r[11], r[14]); }
    for (const r of rows(F('egy_ert.txt'))) { const o = O(d, r[0], r[1]); if (!o.r[k]) continue; if (y === 2002) { if (r[5] === '') continue; o.r[k].cands.push({ name: (r[3] + ' ' + r[4]).trim(), votes: N(r[5]), by: r.slice(7, 7 + N(r[6])).join(',') }); } else o.r[k].cands.push({ name: (r[3] + ' ' + r[4] + ' ' + r[5]).trim(), votes: N(r[6]), by: r[8] }); }
    if (k === '2') continue;
    for (const r of rows(F('lis_erf.txt'))) { const c = C(d, r[0]); c.r[k] = y === 2002 ? { electors: N(r[6]), voted: N(r[8]), valid: N(r[12]), lists: {} } : y === 2006 ? { electors: N(r[7]), voted: N(r[11]), valid: N(r[15]), lists: {} } : { electors: N(r[7]), voted: N(r[10]), valid: N(r[13]), lists: {} }; }
    for (const r of rows(F('lis_ert.txt'))) { const c = C(d, r[0]); c.r[k].lists[y === 2002 ? r[2] : r[5] || r[2]] = N(r[3]); }
    const sk = new Map(); for (const r of rows(F('lis_szkf.txt'))) sk.set(r[0] + r[1] + r[2], oid(r[0], r[5]));
    for (const r of rows(F('lis_szkt.txt'))) { const id = sk.get(r[0] + r[1] + r[2]); if (!id) continue; const o = d.oevk.get(id), name = y === 2002 ? r[4] : r[7] || r[4]; add((o.list[k] ??= {}), name, N(r[5])); }
  }
  return d;
}
/** 2014: egyfordulós rendszer, szavazóköri jegyzőkönyvek CSV-ben (fejsor: …F, tételsor: …T) */
function parse2014(dir) {
  const f = fs.readdirSync(dir, { encoding: 'buffer' }), l1 = (x) => x.toString('latin1'), file = (re) => Buffer.concat([Buffer.from(dir + path.sep), f.find((x) => re.test(l1(x)) && l1(x).endsWith('.csv'))]), csv = (p) => dec.decode(fs.readFileSync(p)).split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.slice(1, -1).split('","'));
  const d = { oevk: new Map(), lists: {}, postal: {}, electors: 0, voted: 0, valid: 0 }; let cur = null;
  for (const r of csv(file(/^Egy/))) { if (r[2] === 'Egyéni') { const id = MAZ[+r[3] - 1] + r[5]; cur = d.oevk.get(id) ?? { id, region: 'HU-' + MAZ[+r[3] - 1], seat: r[6], electors: 0, voted: 0, valid: 0, cands: {}, by: {}, list: {} }; d.oevk.set(id, cur); cur.electors += N(r[11]); cur.voted += N(r[12]); cur.valid += N(r[16]); } else { add(cur.cands, r[17], N(r[19])); cur.by[r[17]] = r[18]; } }
  for (const r of csv(file(/^List/))) { if (r[2] === 'Listás') { cur = d.oevk.get(MAZ[+r[3] - 1] + r[5]); d.electors += N(r[11]); d.voted += N(r[12]); d.valid += N(r[16]); } else { add(cur.list, r[17], N(r[18])); add(d.lists, r[17], N(r[18])); } }
  for (const r of csv(file(/^Lev/))) { if (r[1] === 'Levélben') { d.postalElectors = N(r[2]); d.postalValid = N(r[7]); } else add(d.postal, r[8], N(r[9])); }
  return d;
}

// ---------- 2. jelölő szervezetek és listák egységes kulcsai ----------
/** [minta, kulcs]: a hivatalos fájlokban szereplő nevek és rövidítések; a közös jelöltek és listák kulcsa a tagok kulcsa „+” jellel */
const ALIAS = [
  [/^(MAGYAR DEMOKRATA FÓRUM|MDF)$/i, 'MDF'], [/^(SZABAD DEMOKRATÁK SZÖVETSÉGE|SZDSZ|SZDSZ-A MAGYAR LIBERÁLIS PÁRT)$/i, 'SZDSZ'], [/^(FÜGG\. ?KISGAZDA FÖLDM\. POLG\. P\.|FÜGGETLEN KISGAZDAPÁRT)$/i, 'FKGP'],
  [/^(MAGYAR +SZOCIALISTA PÁRT|MSZP)$/i, 'MSZP'], [/^(FIATAL DEMOKRATÁK SZÖVETSÉGE|FIDESZ)$/i, 'FIDESZ'], [/^(KERESZTÉNYDEMOKRATA NÉPPÁRT|KDNP)$/i, 'KDNP'], [/^(MAGYAR IGAZSÁG ÉS ÉLET PÁR?T?JA|MIÉP)$/i, 'MIEP'],
  [/^MUNKÁSPÁRT$/i, 'MP'], [/^(MO\.-I SZOCIÁLDEMOKRATA PÁRT|MSZDP)$/i, 'MSZDP'], [/^AGRÁRSZÖVETSÉG$/i, 'ASZ'], [/^KÖZTÁRSASÁG PÁRT$/i, 'KP'], [/^CENTRUM$/i, 'CENTRUM'], [/^JOBBIK$/i, 'JOBBIK'], [/^(LEHET MÁS A POLITIKA|LMP)$/i, 'LMP'],
  [/^(VÁLLALKOZÓK PÁRTJA|LPSZ VÁLLALKOZÓK PÁRTJA)$/i, 'VP'], [/^HAZAFIAS VÁLASZTÁSI KOALÍCIÓ$/i, 'HVK'], [/^(FÜGGETLEN JELÖLT|)$/i, 'FUGG'],
  [/^(FIDESZ[- ,]MDF|MDF-FIDESZ)$/i, 'FIDESZ+MDF'], [/^(FIDESZ[,-]KDNP|FIDESZ-Magyar Polgári Szövetség Kereszténydemokrata Néppárt)$/i, 'FIDESZ+KDNP'], [/^FIDESZ,KDNP,Vállalkozók Pártja$/i, 'FIDESZ+KDNP+VP'], [/^MDF,FIDESZ,KDNP$/i, 'MDF+FIDESZ+KDNP'],
  [/^MIÉP-Jobbik( a Harmadik Út)?$/i, 'MIEP+JOBBIK'], [/^(MSZP,SZDSZ(-A MAGYAR LIBERÁLIS PÁRT)?|SZDSZ(-A MAGYAR LIBERÁLIS PÁRT)?,MSZP)$/i, 'MSZP+SZDSZ'], [/^MSZP-EGYÜTT-DK-PM-MLP$/i, 'MSZP+EGYUTT+DK+PM+MLP'],
  [/^FIDESZ-SZDSZ$/i, 'FIDESZ+SZDSZ'], [/^FIDESZ-KDNP-SZDSZ$/i, 'FIDESZ+KDNP+SZDSZ'], [/^FIDESZ-LPSZ-AGRÁRSZÖV\.-SZDSZ$/i, 'FIDESZ+VP+ASZ+SZDSZ'], [/^AGRÁRSZÖVETSÉG-SZDSZ$/i, 'ASZ+SZDSZ'], [/^KÖZTÁRSASÁG PÁRT-SZDSZ$/i, 'KP+SZDSZ'], [/^FIDESZ-LPSZ$/i, 'FIDESZ+VP'],
  [/^AGRÁRSZÖV\.-HAZAFIAS VÁL\.KOAL\.$/i, 'ASZ+HVK'], [/^AGRÁRSZÖVETSÉG-SZÖV\.FALU\.VIDÉK$/i, 'ASZ+x'], [/^HAZAFIAS VÁL\.KOAL\.-MSZP$/i, 'HVK+MSZP'], [/^AGRÁRSZÖVETSÉG-MSZP$/i, 'ASZ+MSZP'], [/^MSZP,MSZDP$/i, 'MSZP+MSZDP'], [/^MDF,SZDSZ$/i, 'MDF+SZDSZ'],
];
const keyCache = new Map();
/** A hivatalos név kulcsa; az itt nem szereplő (mandátumot nem szerzett, kis) szervezetek kulcsa „x:” előtaggal a saját nevük. */
function keyOf(name, y) {
  const n = String(name ?? '').replace(/\s+/g, ' ').trim(), k = y + '|' + n; if (keyCache.has(k)) return keyCache.get(k);
  let out = (y === 1990 && /^MAGYAR SZOCIALISTA MUNKÁSPÁRT$/i.test(n)) ? 'MP' : ALIAS.find(([re]) => re.test(n))?.[1] ?? 'x:' + n.toUpperCase();
  keyCache.set(k, out); return out;
}
const members = (key) => (key.startsWith('x:') ? 1 : key.split('+').length);
/** a közös jelölt jelölő szervezetei közül az elsőként megnevezett */
const FIRST = [[/^MDF/i, 'MDF'], [/^FIDESZ/i, 'FIDESZ'], [/^MSZP/i, 'MSZP'], [/^SZDSZ/i, 'SZDSZ'], [/^AGRÁR/i, 'ASZ'], [/^HAZAFIAS/i, 'HVK'], [/^KÖZTÁRSASÁG/i, 'KP']];
const firstOf = (by, m) => FIRST.find(([re, k]) => re.test(by.trim()) && m.includes(k))?.[1] ?? m[0];
/** a közös egyéni jelölt töredékszavazatai: 'first' = az elsőként megnevezett jelölő szervezet országos listájára; 'equal' = egyenlő arányban */
const JOINT = process.env.GPS_HIST_JOINT ?? 'first';

// ---------- 3. hivatalos mandátumösszesítők (az NVI oldalairól átvett táblák: egyéni, területi listás, országos listás, összesen) ----------
const OFFICIAL = {
  1990: { url: 'https://static.valasztas.hu/v98stat/1990pmand.htm', rows: [['MDF', 114, 40, 10], ['SZDSZ', 35, 34, 23], ['FKGP', 11, 16, 17], ['MSZP', 1, 14, 18], ['FIDESZ', 1, 8, 12], ['KDNP', 3, 8, 10], ['ASZ', 1, 0, 0], ['FUGG', 6, 0, 0], ['közös jelöltek', 4, 0, 0]], total: [176, 120, 90, 386] },
  1994: { url: 'https://static.valasztas.hu/v98stat/1994pmand.htm', rows: [['MSZP', 149, 53, 7], ['SZDSZ', 17, 28, 25], ['MDF', 4, 18, 15], ['FKGP', 1, 14, 11], ['KDNP', 3, 5, 14], ['FIDESZ', 0, 7, 13], ['ASZ', 1, 0, 0], ['közös jelöltek', 1, 0, 0]], total: [176, 125, 85, 386], stated: { SZDSZ: 69, MDF: 38 }, note: 'A hivatalos oldalon az SZDSZ sorában 69, az MDF sorában 38 az összesen oszlop értéke, miközben a részadatok összege 70, illetve 37; az oszlopösszegek (176, 125, 85, 386) a részadatokkal egyeznek.' },
  1998: { url: 'https://static.valasztas.hu/v98din2/l50.htm', rows: [['FIDESZ+MDF', 50, 0, 0], ['FIDESZ', 55, 48, 10], ['FKGP', 12, 22, 14], ['MIEP', 0, 3, 11], ['MSZP', 54, 50, 30], ['MDF', 2, 0, 0], ['SZDSZ', 2, 5, 17], ['FUGG', 1, 0, 0]], total: [176, 128, 82, 386] },
  2002: { url: 'https://static.valasztas.hu/parval2002/so02/v02din2/l50.htm', rows: [['FIDESZ+MDF', 95, 67, 26], ['MSZP+SZDSZ', 1, 0, 0], ['MSZP', 78, 69, 31], ['SZDSZ', 2, 4, 13]], total: [176, 140, 70, 386] },
  2006: { url: 'https://static.valasztas.hu/parval2006/outroot/vdin2/hu/l50.htm', rows: [['FIDESZ+KDNP', 68, 69, 27], ['MDF', 0, 2, 9], ['MSZP+SZDSZ', 6, 0, 0], ['MSZP', 98, 71, 17], ['x:SOMOGYÉRT', 1, 0, 0], ['SZDSZ', 3, 4, 11]], total: [176, 146, 64, 386] },
  2010: { url: 'https://static.valasztas.hu/dyn/pv10/outroot/vdin2/hu/l50.htm', rows: [['FIDESZ+KDNP+VP', 1, 0, 0], ['FIDESZ+KDNP', 172, 87, 3], ['JOBBIK', 0, 26, 21], ['LMP', 0, 5, 11], ['MSZP', 2, 28, 29], ['FUGG', 1, 0, 0]], total: [176, 146, 64, 386] },
  2014: { url: 'https://static.valasztas.hu/dyn/pv14/szavossz/hu/l50.html', rows: [['FIDESZ+KDNP', 96, 37, 0], ['MSZP+EGYUTT+DK+PM+MLP', 10, 28, 0], ['JOBBIK', 0, 23, 0], ['LMP', 0, 5, 0]], total: [106, 93, 0, 199], note: '2014-ben egyfordulós rendszer: 106 egyéni és 93 országos listás mandátum; a második számoszlop az országos lista.' },
};
/** a választás napjai és a forrásuk */
const DATES = {
  1990: { r1: '1990-03-25', r2: null, src: 'Wikidata Q636414 (P585)', url: 'https://www.wikidata.org/wiki/Q636414' },
  1994: { r1: '1994-05-08', r2: '1994-05-29', src: 'Wikidata Q2306364 (P585)', url: 'https://www.wikidata.org/wiki/Q2306364' },
  1998: { r1: '1998-05-10', r2: '1998-05-24', src: 'NVI: az 1998. évi választás 1. és 2. fordulójának oldala', url: 'https://static.valasztas.hu/v98din1/l50.htm' },
  2002: { r1: '2002-04-07', r2: '2002-04-21', src: 'NVI: a 2002. évi választás eredményoldala', url: 'https://static.valasztas.hu/parval2002/so02/v02din2/eredind.htm' },
  2006: { r1: '2006-04-09', r2: '2006-04-23', src: 'NVI: a 2006. évi választás eredményoldala', url: 'https://static.valasztas.hu/parval2006/outroot/vdin2/hu/eredind.htm' },
  2010: { r1: '2010-04-11', r2: '2010-04-25', src: 'NVI: a 2010. évi választás 1. és 2. fordulójának oldala', url: 'https://static.valasztas.hu/dyn/pv10/outroot/vdin1/hu/l50.htm' },
  2014: { r1: '2014-04-06', r2: null, src: 'Wikidata Q4275093 (P585)', url: 'https://www.wikidata.org/wiki/Q4275093' },
};

// ---------- 4. egy régi rendszerű választás feldolgozása és a mandátumszámítás ellenőrzése ----------
const P = (y) => path.join(SRC, 'p' + y, y + '_parlamenti');
const RAW = { 1990: () => parseOld(P(1990), 1990), 1994: () => parseOld(P(1994), 1994), 1998: () => parseOld(P(1998), 1998), 2002: () => parseNew(P(2002) + '/1_ford', P(2002) + '/2_ford', 2002), 2006: () => parseNew(P(2006) + '/txt_1ford', P(2006) + '/txt_2ford', 2006), 2010: () => parseNew(P(2010) + '/txt_1ford', P(2010) + '/txt_2ford', 2010) };
const top = (r) => [...r.cands].sort((a, b) => b.votes - a.votes)[0];
/**
 * A hivatalos jegyzőkönyvi adatokból: körzetenként a győztes, az érvényes első forduló szavazatai és a töredékszavazatok; megyénként a listás szavazatok;
 * ezekből a törvény szerinti mandátumszámítás, és összevetés a hivatalos összesítővel.
 * A közös egyéni jelöltek töredékszavazatainak megosztása (a pártok előzetes nyilatkozata, 9. § (3) bekezdés) nem szerepel a forrásban: ha a közös jelölt mögött
 * azonos összetételű országos lista áll, oda kerül; különben az elsőként megnevezett jelölő szervezet listájára (modellfeltevés). Ezzel a feltevéssel a területi és
 * az országos listás kiosztás mind a hat választáson pártonként pontosan a hivatalos eredményt adja; egyenlő megosztással 1998-ban egy mandátum eltérne.
 */
function election(y) {
  const d = RAW[y](), lists = {}, names = {}, counties = [], oevk = [], smcWin = {}, frag = {}, kinds = { first: 0, second: 0, invalidFirst: 0, vacant: 0 }; let electors = 0, voted = 0, valid = 0, e2 = 0, v2 = 0;
  const listKeys = new Set(), inferred = []; let gaps = 0;
  for (const [i, code] of MAZ.entries()) {
    const c = d.county.get('HU-' + code), r1 = c.r['1'], second = r1.voted * 2 <= r1.electors && !!c.r['2'], r = second ? c.r['2'] : r1, votes = {}; electors += r1.electors; voted += r1.voted; valid += r1.valid;
    if (second && r.voted * 4 <= r.electors) throw new Error(`${y} ${code}: a területi lista második fordulója is érvénytelen – ezt az esetet a feldolgozás nem kezeli`);
    for (const [n, v] of Object.entries(r.lists)) { const k = keyOf(n, y); add(votes, k, v); add(lists, k, v); (names[k] ??= new Set()).add(n.replace(/\s+/g, ' ')); listKeys.add(k); }
    counties.push({ id: c.id, name: COUNTY_NAME[i], seats: LAW_REG[i], smc: LAW_SMC[i], electors: r1.electors, voted: r1.voted, valid: r1.valid, votes: sortObj(votes), ...(second ? { round: 2, first: { voted: r1.voted, valid: r1.valid }, electors2: r.electors, voted2: r.voted } : {}) });
  }
  const credit = (key, v, by) => { if (key === 'FUGG' || key.startsWith('x:')) return; if (!key.includes('+') || listKeys.has(key)) { add(frag, key, v); return; } const m = key.split('+'); if (JOINT === 'first') add(frag, firstOf(by, m), v); else for (const p of m) add(frag, p, v / m.length); };
  for (const o of [...d.oevk.values()].sort((a, b) => MAZ.indexOf(a.region.slice(3)) - MAZ.indexOf(b.region.slice(3)) || a.no - b.no)) {
    const a = o.r['1'], b = o.r['2'], valid1 = a.voted * 2 > a.electors; let w = null, round = 0;
    if (b && b.cands.length) { e2 += b.electors; v2 += b.voted; if (!valid1) kinds.invalidFirst++; if (b.voted * 4 > b.electors) { w = top(b); round = 2; kinds.second++; } else kinds.vacant++; }
    else if (valid1 && top(a).votes * 2 > a.valid) { w = top(a); round = 1; kinds.first++; } else kinds.vacant++;
    // 1998: az állomány nem tartalmazza a független jelöltek sorait; ha a döntő fordulóban a jelöltsorokból hiányzó szavazat több, mint a legtöbb szavazatot kapott ismert jelölté, a győztes a hiányzó jelölt (következtetés)
    if (w) { const dc = round === 2 ? b : a, gap = dc.valid - sum(dc.cands.map((c) => c.votes)); if (gap > w.votes) { w = { name: null, by: 'FÜGGETLEN JELÖLT', votes: gap, inferred: true }; inferred.push(o.id); } }
    const base = valid1 ? a : b, smc1 = {}; for (const c of a.cands) add(smc1, keyOf(c.by, y), c.votes);
    // töredékszavazat: az első érvényes forduló szavazatai azokra a pártjelöltekre, akik egyik fordulóban sem szereztek mandátumot
    if (base) for (const c of base.cands) if (!w || c.name !== w.name) credit(keyOf(c.by, y), c.votes, c.by);
    const wk = w ? keyOf(w.by, y) : null; if (wk) add(smcWin, wk);
    const lv = {}; for (const [n, v] of Object.entries(o.list['1'] ?? {})) add(lv, keyOf(n, y), v);
    if (a.valid !== sum(a.cands.map((c) => c.votes))) gaps++;
    oevk.push({ id: o.id, region: o.region, no: o.no, seat: o.seat ?? null, electors: a.electors, voted: a.voted, valid: a.valid, round, win: wk, by: w ? w.by.replace(/\s+/g, ' ') : null, name: w ? w.name : null, ...(w?.inferred ? { inferred: true } : {}), smc: sortObj(smc1), list: sortObj(lv) });
  }
  const mem = Object.fromEntries(Object.keys(lists).map((k) => [k, members(k)]));
  const run = (threshold) => hungarian89({ counties: counties.map((c) => ({ id: c.id, seats: c.seats, votes: c.votes })), smcFragments: frag, threshold, members: mem, nationalSeats: 58 });
  const h = run(0.05), off = OFFICIAL[y], total = sum(lists);
  // összevetés a hivatalos táblával: a táblában a közös jelöltek és a függetlenek összevontan szerepelnek
  const offSmc = {}, offReg = {}, offNat = {}; for (const [k, a, b, c] of off.rows) { if (a) offSmc[k] = a; if (b) offReg[k] = b; if (c) offNat[k] = c; }
  const diff = [], cmp = (what, mine, theirs) => { for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) if ((mine[k] ?? 0) !== (theirs[k] ?? 0)) diff.push(`${what}: ${k} számított ${mine[k] ?? 0}, hivatalos ${theirs[k] ?? 0}`); };
  cmp('területi lista', h.regional, offReg); cmp('országos lista', h.national, offNat);
  const joint = (o) => { const out = {}; for (const [k, v] of Object.entries(o)) add(out, off.rows.some((r) => r[0] === k) ? k : k.includes('+') ? 'közös jelöltek' : k, v); return out; };
  cmp('egyéni', joint(smcWin), offSmc);
  // a küszöb: a forrásként használt törvényszöveg (2002-es állapot) 5 százalékot ír elő; az adatokból megállapítható, mely értékek adnák ugyanezt az eredményt
  const sh = Object.entries(lists).filter(([k]) => members(k) === 1).map(([, v]) => v / total).sort((a, b) => b - a), inP = sh.filter((s) => off.rows.some(() => true) && s > 0), seated = new Set(Object.keys({ ...offReg, ...offNat }));
  const lowIn = Math.min(...Object.entries(lists).filter(([k]) => seated.has(k)).map(([, v]) => v / total)), highOut = Math.max(0, ...Object.entries(lists).filter(([k]) => !seated.has(k)).map(([, v]) => v / total)); void inP;
  return {
    national: { electors, voted, valid, turnout: voted / electors, listValid: total, secondRound: { held: kinds.second + kinds.vacant, electors: e2, voted: v2, turnout: e2 ? v2 / e2 : 0 }, smcRounds: kinds,
      lists: Object.entries(lists).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ key: k, name: [...names[k]].join(' / '), votes: v, share: v / total, members: mem[k] })) },
    counties, oevk, computed: { ...(gaps ? { missingRows: gaps, inferredWinners: inferred } : {}), smc: sortObj(smcWin), regional: sortObj(h.regional), national: sortObj(h.national), moved: h.moved, nationalSeats: h.nationalSeats, fragments: sortObj(h.fragments), smcFragments: sortObj(Object.fromEntries(Object.entries(frag).map(([k, v]) => [k, Math.round(v)]))), qualified: h.qualified, diff, thresholdBounds: { smallestSeated: lowIn, largestUnseated: highOut } },
  };
}

// ---------- 5. Wikidata: képviselők, tisztségviselők, pártelnökök ----------
const V = (l) => l.map((x) => 'wd:' + x).join(' '), LABEL = 'SERVICE wikibase:label { bd:serviceParam wikibase:language "hu,en". }', LAB2 = 'SERVICE wikibase:label { bd:serviceParam wikibase:language "hu,mul,en". }';
const TERMS = { Q50356952: '1990', Q50357182: '1994', Q50357197: '1998', Q50357286: '2002', Q50357311: '2006', Q50357328: '2010' };
/** a Wikidata frakcióelemei → kód */
const GRP = { Q766275: 'MDF', Q200599: 'SZDSZ', Q327591: 'FUGG', Q277879: 'KDNP', Q1051742: 'MIEP', Q387006: 'FIDESZ', Q23306166: 'EKGP', Q1006287: 'FKGP', Q753223: 'MSZP', Q1161861: 'MDNP', Q50583624: 'FIDESZ', Q633442: 'JOBBIK', Q54801: 'LMP' };
const PARTYQ = { Q766275: 'MDF', Q200599: 'SZDSZ', Q277879: 'KDNP', Q1051742: 'MIEP', Q387006: 'FIDESZ', Q1006287: 'FKGP', Q753223: 'MSZP', Q633442: 'JOBBIK', Q54801: 'LMP' };
const COUNTY = { Budapesti: 'bu', Baranya: 'ba', 'Bács-Kiskun': 'bk', Békés: 'be', 'Borsod-Abaúj-Zemplén': 'bz', Csongrád: 'cs', Fejér: 'fe', 'Győr-Moson-Sopron': 'gs', 'Hajdú-Bihar': 'hb', Heves: 'he', 'Jász-Nagykun-Szolnok': 'jn', 'Komárom-Esztergom': 'ke', Nógrád: 'no', Pest: 'pe', Somogy: 'so', 'Szabolcs-Szatmár-Bereg': 'sz', Tolna: 'to', Vas: 'va', Veszprém: 've', Zala: 'za' };
const district = (l) => { const m = /^(.+?)(?: megyei)? (\d+)\. sz\./.exec(l ?? ''); const c = m && COUNTY[m[1]]; return c ? c + String(m[2]).padStart(2, '0') : null; };
const date = (s) => (/^\d{4}-\d\d-\d\d$/.test(s ?? '') ? s : null);
const mpRows = await sparql(`SELECT ?p ?term ?s ?e ?dist ?distLabel ?grp ?grpLabel ?partyLabel WHERE { VALUES ?term { ${V(Object.keys(TERMS))} } ?p p:P39 ?st . ?st ps:P39 wd:Q17590876 ; pq:P2937 ?term . OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e } OPTIONAL { ?st pq:P768 ?dist } OPTIONAL { ?st pq:P4100 ?grp } OPTIONAL { ?st pq:P102 ?party } ${LABEL} }`);
const jur = await sparql(`SELECT ?p ?pLabel ?pos ?posLabel ?s ?e WHERE { ?p p:P39 ?st . ?st ps:P39 ?pos . ?pos wdt:P1001|wdt:P17 wd:Q28 . FILTER(?pos NOT IN (wd:Q17590876, wd:Q2922332, wd:Q115492874)) OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e } FILTER(BOUND(?s) && ?s >= "1988-01-01T00:00:00Z"^^xsd:dateTime && ?s < "2015-01-01T00:00:00Z"^^xsd:dateTime) ${LABEL} }`);
const kindOf = (q, l) => (q === 'Q3315094' ? 'pm' : q === 'Q520765' ? 'pres' : q === 'Q468879' ? 'spk' : /Nemzeti Bank elnöke/.test(l) ? 'cb' : /legfőbb ügyész/.test(l) ? 'pg' : /Alkotmánybíróságának elnöke/.test(l) ? 'cc' : /Kúria elnöke|Legfelsőbb Bíróságának elnöke/.test(l) ? 'sc' : /Számvevőszék.*elnök/.test(l) ? 'sao' : /miniszterelnök-helyettes/.test(l) ? 'dpm' : /miniszter(e)?$/.test(l) && !/helyettes|biztos/.test(l) ? 'min' : null);
const title = (l) => l.replace(/^Magyarország /, '').replace(/minisztere$/, 'miniszter').replace(/^(.)/, (c) => c.toLowerCase()).replace(/^miniszterelnöki Hivatalt/, 'Miniszterelnöki Hivatalt').replace(/^miniszterelnökséget/, 'Miniszterelnökséget');
const chairRows = await sparql(`SELECT ?party ?partyLabel ?p ?pLabel ?s ?e ?inc WHERE { VALUES ?party { ${V(['Q766275', 'Q200599', 'Q277879', 'Q1051742', 'Q387006', 'Q23306166', 'Q1006287', 'Q753223', 'Q1161861', 'Q50583624', 'Q633442', 'Q54801'])} wd:Q847504 wd:Q15177537 } OPTIONAL { ?party p:P488 ?st . ?st ps:P488 ?p . OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e } } OPTIONAL { ?party wdt:P571 ?inc } ${LABEL} } ORDER BY ?party ?s`);
const leaderRows = await sparql(`SELECT ?party ?partyLabel ?p ?pLabel ?s ?e WHERE { VALUES ?party { ${V(['Q766275', 'Q200599', 'Q277879', 'Q1051742', 'Q387006', 'Q23306166', 'Q1006287', 'Q753223', 'Q1161861', 'Q633442', 'Q54801', 'Q847504', 'Q15177537'])} } ?p p:P39 ?st . ?st ps:P39 wd:Q1553195 ; ?q ?party . OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e } ${LABEL} } ORDER BY ?party ?s`);
const founded = {}; for (const x of chairRows) if (PARTYQ[x.party] && date(x.inc)) founded[PARTYQ[x.party]] = Math.min(founded[PARTYQ[x.party]] ?? 9999, +x.inc.slice(0, 4));
const LIMIT = ['1988-01-01', '2014-12-31'];
const want = new Set([...mpRows.map((x) => x.p), ...jur.filter((x) => kindOf(x.pos, x.posLabel)).map((x) => x.p), ...chairRows.filter((x) => PARTYQ[x.party] && x.p).map((x) => x.p), ...leaderRows.filter((x) => PARTYQ[x.party]).map((x) => x.p)].filter((q) => /^Q\d+$/.test(q)));
const det = []; for (const c of chunks([...want], 150)) det.push(...await sparql(`SELECT ?p ?pLabel ?born ?sex ?wiki WHERE { VALUES ?p { ${V(c)} } ?p wdt:P31 wd:Q5 . OPTIONAL { ?p wdt:P569 ?born } OPTIONAL { ?p wdt:P21 ?sex } OPTIONAL { ?wiki schema:about ?p ; schema:isPartOf <https://hu.wikipedia.org/> } ${LAB2} }`));
const PEOPLE = new Map();
for (const d of det) { if (/^Q\d+$/.test(d.pLabel)) continue; const o = PEOPLE.get(d.p) ?? { q: d.p, n: d.pLabel, o: [] }; if (date(d.born) && (!o.b || d.born < o.b)) o.b = d.born; if (d.sex) o.x = d.sex === 'Q6581072' ? 1 : 0; if (d.wiki) o.wiki = decodeURIComponent(d.wiki.split('/wiki/')[1]); PEOPLE.set(d.p, o); }
const jkey = (a) => JSON.stringify(a), put = (q, rec) => { const o = PEOPLE.get(q); if (o && !o.o.some((x) => jkey(x) === jkey(rec))) o.o.push(rec); };
for (const x of mpRows) if (date(x.s) && date(x.e)) put(x.p, ['mp', x.s, x.e, TERMS[x.term], GRP[x.grp] ?? null, district(x.distLabel)]);
for (const x of jur) { const k = kindOf(x.pos, x.posLabel); if (k && date(x.s) && x.s <= LIMIT[1]) put(x.p, k === 'min' || k === 'dpm' ? [k, x.s, date(x.e), title(x.posLabel)] : [k, x.s, date(x.e)]); }
// pártelnökök: a párt elemének P488 állítása; az általános „pártelnök” tisztségből csak a lezárt (záródátummal ellátott) bejegyzés, mert a lezáratlan gyakran elavult
const yearOnly = (s, e) => s.slice(5) === '01-01' && (!e || e.slice(5) === '01-01');
for (const x of chairRows) if (PARTYQ[x.party] && x.p && date(x.s)) put(x.p, yearOnly(x.s, date(x.e)) ? ['lead', x.s, date(x.e), PARTYQ[x.party], { y: true }] : ['lead', x.s, date(x.e), PARTYQ[x.party]]);
for (const x of leaderRows) { if (!PARTYQ[x.party] || !date(x.s) || !date(x.e)) continue; const o = PEOPLE.get(x.p), same = o?.o.find((r) => r[0] === 'lead' && r[3] === PARTYQ[x.party] && Math.abs(Date.parse(r[1]) - Date.parse(x.s)) < 400 * 864e5); if (same) { if (!yearOnly(x.s, x.e)) { same[1] = x.s; same[2] = x.e; same.length = 4; } } else put(x.p, yearOnly(x.s, x.e) ? ['lead', x.s, x.e, PARTYQ[x.party], { y: true }] : ['lead', x.s, x.e, PARTYQ[x.party]]); }
// a csak évre pontos pártelnöki bejegyzés a kezdőnapra nem igazolja a tisztséget: kimarad
for (const o of PEOPLE.values()) o.o = o.o.filter((r) => !(r[0] === 'lead' && r[4]?.y));
for (const o of PEOPLE.values()) o.o.sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[0] < b[0] ? -1 : 1));
const people = [...PEOPLE.values()].filter((p) => p.o.some((r) => r[1] <= LIMIT[1] && (!r[2] || r[2] >= LIMIT[0]))).sort((a, b) => a.n.localeCompare(b.n, 'hu') || (a.q < b.q ? -1 : 1));
const on = (r, d) => r[1] <= d && (!r[2] || r[2] > d), holders = (kind, d, list = people) => list.flatMap((p) => p.o.filter((r) => r[0] === kind && on(r, d)).map((r) => ({ p, r })));
const seatOf = (p, d) => { const l = p.o.filter((r) => r[0] === 'mp' && on(r, d)); return l.find((r) => r[4] !== 'FUGG' && r[4]) ?? l[0]; };
const HU14 = JSON.parse(fs.readFileSync('data/people/hu.json', 'utf8'));

// ---------- 6. Világbank: Magyarország makromutatói ----------
const WB = { growth: 'NY.GDP.MKTP.KD.ZG', infl: 'FP.CPI.TOTL.ZG', unemp: 'SL.UEM.TOTL.NE.ZS', gdp: 'NY.GDP.MKTP.CD', fx: 'PA.NUS.FCRF', pop: 'SP.POP.TOTL', old: 'SP.POP.65UP.TO.ZS', young: 'SP.POP.0014.TO.ZS', debt: 'GC.DOD.TOTL.GD.ZS', rev: 'GC.REV.XGRT.GD.ZS', bal: 'GC.NLD.TOTL.GD.ZS', deposit: 'FR.INR.DPST' };
const wb = {}; let wbUpdated = '';
for (const [k, ind] of Object.entries(WB)) { const j = await cached('wb:HUN:' + ind, async () => { const r = await fetch(`https://api.worldbank.org/v2/country/HUN/indicator/${ind}?format=json&date=1988:2015&per_page=100`, { headers: { 'User-Agent': UA } }); if (!r.ok) throw new Error('Világbank HTTP ' + r.status + ' ' + ind); return r.json(); }); wbUpdated = j[0]?.lastupdated ?? wbUpdated; wb[k] = Object.fromEntries((j[1] ?? []).filter((x) => x.value !== null).map((x) => [+x.date, x.value])); }
/** Az érték a megadott évre; ha arra nincs adat, a legközelebbi év (a visszaadott év jelzi) – ezt a kimenet becslésként jelöli. */
const wbAt = (k, y) => { for (const d of [0, 1, -1, 2, -2, 3]) if (wb[k][y + d] !== undefined) return [wb[k][y + d], y + d]; return [null, null]; };
function macro(y) {
  const base = y - 1, out = { year: base, source: 'Világbank nyílt adatok (World Development Indicators)', url: 'https://data.worldbank.org/country/hungary', updated: wbUpdated, values: {}, notes: [] };
  for (const k of Object.keys(WB)) { const [v, yy] = wbAt(k, base); out.values[k] = v === null ? null : { v, year: yy, ind: WB[k] }; if (v !== null && yy !== base) out.notes.push(`${WB[k]}: ${base}-re nincs adat, a(z) ${yy}. évi érték szerepel (becslés)`); }
  out.notes.push('A jegybanki alapkamat nem szerepel a forrásban: a betéti kamatláb (FR.INR.DPST) helyettesíti (modellfeltevés).', 'Az államadósság a központi kormányzat adóssága (GC.DOD.TOTL.GD.ZS), a bevétel a központi kormányzat támogatások nélküli bevétele (GC.REV.XGRT.GD.ZS), az egyenleg a nettó hitelfelvétel (GC.NLD.TOTL.GD.ZS): ezek a fogalmak eltérnek a később használt kormányzati szektor szerinti mutatóktól.');
  return out;
}

// ---------- 7. szervezeti tagságok és alapítási dátumok ----------
const orgRows = await sparql(`SELECT ?org ?c ?cLabel ?iso ?s ?e WHERE { VALUES ?org { wd:Q458 wd:Q7184 wd:Q8268 } ?c p:P463 ?st . ?st ps:P463 ?org . ?c wdt:P298 ?iso . OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e } ${LABEL} } ORDER BY ?org ?s`);
const orgRows2 = await sparql(`SELECT ?org ?c ?cLabel ?iso ?s ?e WHERE { VALUES ?org { wd:Q458 wd:Q7184 } VALUES ?c { wd:Q55 wd:Q29999 wd:Q35 wd:Q756617 } ?c p:P463 ?st . ?st ps:P463 ?org . OPTIONAL { ?c wdt:P298 ?iso } OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e } ${LABEL} }`);
const euroRows = await sparql(`SELECT ?c ?cLabel ?iso ?s ?e WHERE { ?c p:P38 ?st . ?st ps:P38 wd:Q4916 . ?c wdt:P298 ?iso . OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e } ${LABEL} } ORDER BY ?s`);
const huOrg = await sparql(`SELECT ?org ?orgLabel ?s ?e ?inc WHERE { wd:Q28 p:P463 ?st . ?st ps:P463 ?org . OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e } OPTIONAL { ?org wdt:P571 ?inc } ${LABEL} } ORDER BY ?s`);
const ORGQ = { EU: 'Q458', NATO: 'Q7184', EMU: 'Q8268', WTO: 'Q7825', CIS: 'Q7779', Mercosur: 'Q4264', AU: 'Q7159', 'G-20': 'Q19771', BRICS: 'Q243630', CSTO: 'Q318693', SCO: 'Q485207', 'Schengen Convention': 'Q1969730', CE: 'Q8908', UN: 'Q1065', SAARC: 'Q145700', ECOWAS: 'Q193272', PIF: 'Q757276', C: 'Q7785', AL: 'Q7172', ASEAN: 'Q7768', 'G-7': 'Q1764511', OPEC: 'Q7795', EAEU: 'Q4173083', OECD: 'Q41550' };
const incRows = await sparql(`SELECT ?org ?inc WHERE { VALUES ?org { ${V(Object.values(ORGQ))} } ?org wdt:P571 ?inc . }`);
const ISO_FIX = { Q55: 'NLD', Q35: 'DNK', Q756617: 'DNK' }, memb = [];
for (const [org, q] of [['EU', 'Q458'], ['NATO', 'Q7184']]) { const seen = new Set(); for (const x of [...orgRows, ...orgRows2]) { const iso = x.iso ?? ISO_FIX[x.c]; if (x.org !== q || !iso || !date(x.s) || seen.has(iso)) continue; seen.add(iso); memb.push([org, iso, x.s, date(x.e)]); } }
for (const x of euroRows) if (date(x.s) && /^[A-Z]{3}$/.test(x.iso)) memb.push(['EMU', x.iso, x.s, date(x.e)]);
const inception = {}; for (const [k, q] of Object.entries(ORGQ)) { const l = incRows.filter((x) => x.org === q && date(x.inc)).map((x) => x.inc).sort(); if (l.length) inception[k] = l[l.length - 1]; }
// az EU-nál a tagság kezdete az elődszervezetekre is vonatkozik (a forrásban 1957-től), ezért az alapítás napja itt nem korlát
delete inception.EU; inception.EMU = '1999-01-01';
const HUORG = { Q458: 'EU', Q7184: 'NATO', Q8908: 'CE', Q7825: 'WTO', Q41550: 'OECD', Q1969730: 'Schengen Convention', Q1065: 'UN' };
const hun = Object.fromEntries(huOrg.filter((x) => HUORG[x.org] && date(x.s)).map((x) => [HUORG[x.org], x.s]));

// ---------- 8. a kezdőpontok összeállítása ----------
/** megjelenítési adatok: név, rövid név, szín (a szín a játék jelölése, nem tényadat) */
const PARTY = {
  MDF: ['Magyar Demokrata Fórum', 'MDF', '#3f8f5a'], SZDSZ: ['Szabad Demokraták Szövetsége', 'SZDSZ', '#3f78c9'], FKGP: ['Független Kisgazda-, Földmunkás- és Polgári Párt', 'FKGP', '#8c6a4f'], MSZP: ['Magyar Szocialista Párt', 'MSZP', '#d1495b'],
  FIDESZ: ['Fidesz', 'Fidesz', '#f28c28'], KDNP: ['Kereszténydemokrata Néppárt', 'KDNP', '#6f9140'], MIEP: ['Magyar Igazság és Élet Pártja', 'MIÉP', '#5f6b76'], JOBBIK: ['Jobbik Magyarországért Mozgalom', 'Jobbik', '#b0a14a'], LMP: ['Lehet Más a Politika', 'LMP', '#3fae7a'],
  MP: ['Munkáspárt', 'Munkáspárt', '#a3324a'], MSZDP: ['Magyarországi Szociáldemokrata Párt', 'MSZDP', '#c8527a'], ASZ: ['Agrárszövetség', 'Agrárszöv.', '#c9a227'], KP: ['Köztársaság Párt', 'Közt. Párt', '#7a63c7'], CENTRUM: ['Centrum Párt', 'Centrum', '#2f9fb0'],
  EGYEB: ['Egyéb pártok és független képviselők', 'Egyéb', '#8d8f96'],
};
const NAME_AT = { 'FIDESZ:1990': 'Fiatal Demokraták Szövetsége', 'FIDESZ:1994': 'Fiatal Demokraták Szövetsége', 'MP:1990': 'Magyar Szocialista Munkáspárt' };
const CFG = {
  1990: { id: 'hu-1990-05', gov: '1990-05-23' }, 1994: { id: 'hu-1994-07', gov: '1994-07-15' }, 1998: { id: 'hu-1998-07', gov: '1998-07-08' }, 2002: { id: 'hu-2002-05', gov: '2002-05-27' },
  2006: { id: 'hu-2006-06', gov: '2006-06-09' }, 2010: { id: 'hu-2010-05', gov: '2010-05-29' }, 2014: { id: 'hu-2014-06', gov: '2014-06-06' },
};
const nextDay = (d) => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10);
const LOCAL = JSON.parse(fs.readFileSync('data/hu/local-2024.json', 'utf8')), GEO = JSON.parse(fs.readFileSync('data/hu/telep-geo.json', 'utf8'));
const norm = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const townIx = new Map(); LOCAL.rows.forEach((r, i) => { const k = r.m + '|' + norm(r.n); if (!townIx.has(k)) townIx.set(k, i); });
/** a körzet székhelyének középpontja a településhatár-adatokból (a mai településállomány szerint); a budapesti körzeteknél a székhely kerülete */
function seatPoint(maz, seat) { if (!seat) return null; const m = /^BUDAPEST (\d+)$/.exec(seat.toUpperCase().replace(/\s+/g, ' ')); const i = townIx.get(maz + '|' + norm(m ? `Budapest ${m[1].padStart(2, '0')}. kerület` : seat)); if (i === undefined) return null; const g = GEO.rows[i]; return [g[0] / GEO.scale, g[1] / GEO.scale]; }
const lr = (weights, total) => { const s = sum(weights) || 1, out = {}, rem = []; let used = 0; for (const [k, w] of Object.entries(weights)) { const x = (total * w) / s; out[k] = Math.floor(x); used += out[k]; rem.push([x - out[k], k]); } rem.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1)); for (let i = 0; used < total; i++, used++) out[rem[i % rem.length][1]]++; return out; };
const SEAT02 = new Map(election(2002).oevk.map((o) => [o.id, o.seat]));

function scenario(y) {
  const cfg = CFG[y], start = nextDay(cfg.gov), off = OFFICIAL[y], missing = [], notes = [], is14 = y === 2014;
  const src = is14 ? HU14.people : people, seat = (p) => (is14 ? (() => { const l = p.o.filter((r) => r[0] === 'mp' && on(r, start)); return l.find((r) => r[4] !== 'FUGG') ?? l[0]; })() : seatOf(p, start));
  const e = is14 ? null : election(y), raw14 = is14 ? parse2014(P(2014)) : null;
  // listás szavazatok kulcsonként (2014: belföldi és levélszavazat együtt)
  const lists = {}; if (e) for (const l of e.national.lists) lists[l.key] = l.votes; else { for (const [n, v] of Object.entries(raw14.lists)) add(lists, keyOf(n, y), v); for (const [n, v] of Object.entries(raw14.postal)) add(lists, keyOf(n, y), v); }
  const total = sum(lists), share = (k) => (lists[k] ?? 0) / total;
  // a kezdőpont pártjai: mandátumot szerzett listák tagjai, továbbá a legalább 2 százalékot elért önálló listák
  const seatKeys = new Set(off.rows.map((r) => r[0]));
  const ally = (k) => (k === 'FIDESZ+KDNP' || k === 'FIDESZ+KDNP+VP' ? ['FIDESZ'] : k === 'MIEP+JOBBIK' ? ['MIEP'] : k === 'MSZP+EGYUTT+DK+PM+MLP' ? ['MSZP', 'EGYEB'] : k.split('+'));
  const ids = []; const use = (k) => { for (const p of ally(k)) if (PARTY[p] && p !== 'EGYEB' && !ids.includes(p)) ids.push(p); };
  for (const [k, v] of Object.entries(lists).sort((a, b) => b[1] - a[1])) if (!k.startsWith('x:') && k !== 'FUGG' && (v / total >= 0.02 || seatKeys.has(k))) use(k);
  for (const k of seatKeys) if (!k.startsWith('x:') && k !== 'FUGG' && k !== 'közös jelöltek') use(k);
  const fid = Object.keys(lists).some((k) => k.startsWith('FIDESZ+KDNP'));
  const G = {}; for (const g of [...new Set(Object.values(GRP)), 'DK', 'EGYUTT', 'PM', 'LIB', 'MOM', 'MH', 'TISZA', 'MKKP']) G[g] = ids.includes(g) && !(g === 'KDNP' && fid) ? g : g === 'KDNP' && fid ? 'FIDESZ' : 'EGYEB';
  // dokumentált frakciók a kezdőnapon
  const mem = src.map((p) => ({ p, r: seat(p) })).filter((x) => x.r), fac = {}; for (const m of mem) add(fac, G[m.r[4] ?? 'FUGG'] ?? 'EGYEB');
  const byDistrict = new Map(mem.filter((m) => m.r[5]).map((m) => [m.r[5], G[m.r[4] ?? 'FUGG'] ?? 'EGYEB']));
  // egyéni mandátumok pártonként
  const smc = {}, winners = {}, smcNote = [];
  const one = (k) => (k && ids.includes(k) ? k : k && ally(k).length === 1 && ids.includes(ally(k)[0]) ? ally(k)[0] : null);
  if (e) for (const o of e.oevk) {
    let p = one(o.win), how = '';
    if (!p) { const d = byDistrict.get(o.id), nom = (o.win ?? '').split('+').filter((x) => ids.includes(x)), indep = !nom.length;
      if (d) { p = d; how = 'frakció'; } else if (indep) { p = 'EGYEB'; how = 'független'; } else { p = FIRST.find(([re, k]) => re.test(o.by.trim()) && nom.includes(k))?.[1] ?? nom[0]; how = 'első'; }
      smcNote.push({ id: o.id, by: o.by, party: p, how }); }
    winners[o.id] = p; add(smc, p);
  } else {
    const won = {}; for (const o of raw14.oevk.values()) { const w = Object.entries(o.cands).sort((a, b) => b[1] - a[1])[0][0]; add(won, keyOf(o.by[w], y)); }
    for (const [k, v] of Object.entries(won)) { const a = ally(k); if (a.length === 1) add(smc, a[0], v); else { const w = {}; for (const m of mem.filter((x) => x.r[5])) { const q = G[m.r[4] ?? 'FUGG']; if (a.includes(q)) add(w, q); } const sp = lr(w, v); for (const [q, n] of Object.entries(sp)) add(smc, q, n); notes.push(`A közös jelöltek ${v} egyéni mandátuma a körzeti képviselők dokumentált frakciói arányában: ${Object.entries(sp).map(([q, n]) => q + ' ' + n).join(', ')}.`); } }
  }
  // listás mandátumok: önálló listák közvetlenül; a közös listák a dokumentált frakcióméretek alapján (becslés)
  const listSeats = {}, est = new Set();
  for (const [k, , b, c] of off.rows) { const n = b + c; if (!n) continue; const a = ally(k); if (a.length === 1) add(listSeats, a[0], n); else { const need = Object.fromEntries(a.map((q) => [q, Math.max(0, (fac[q] ?? 0) - (smc[q] ?? 0) - (listSeats[q] ?? 0))])); const sp = lr(sum(need) ? need : Object.fromEntries(a.map((q) => [q, 1])), n); for (const [q, v] of Object.entries(sp)) { add(listSeats, q, v); est.add(q); } notes.push(`A(z) ${k} közös lista ${n} mandátuma a kezdőnapi dokumentált frakcióméretek alapján oszlik meg: ${Object.entries(sp).map(([q, v]) => q + ' ' + v).join(', ')} (becslés).`); } }
  const seats = {}; for (const p of [...ids, 'EGYEB']) seats[p] = (smc[p] ?? 0) + (listSeats[p] ?? 0);
  if (sum(seats) !== off.total[3]) throw new Error(`${y}: a mandátumok összege ${sum(seats)}, a hivatalos ${off.total[3]}`);
  // listás arányok: a közös lista aránya a tagok mandátumai szerint (becslés)
  const pct = {}; for (const [k, v] of Object.entries(lists)) { const a = k.startsWith('x:') || k === 'FUGG' ? ['EGYEB'] : ally(k).filter((q) => ids.includes(q) || q === 'EGYEB'); if (!a.length) { add(pct, 'EGYEB', v); continue; } if (a.length === 1) { add(pct, a[0], v); continue; } const w = Object.fromEntries(a.map((q) => [q, seats[q] ?? 0])), t = sum(w) || 1; for (const q of a) { add(pct, q, (v * w[q]) / t); est.add(q); } }
  // a listák megosztása a kezdőpont pártjai között (közös listánál a tagok mandátumai szerint: becslés)
  const split = {}; for (const k of Object.keys(lists)) { if (k.startsWith('x:') || k === 'FUGG') continue; const a = ally(k).filter((q) => ids.includes(q) || q === 'EGYEB'); if (!a.length) continue; const w = Object.fromEntries(a.map((q) => [q, a.length === 1 ? 1 : seats[q] ?? 0])), t = sum(w) || 1; split[k] = Object.fromEntries(a.map((q) => [q, Math.round((1e4 * w[q]) / t) / 1e4])); }
  // város–vidék mutató: a párt listás aránya a budapesti és a több körzetű székhelyű (nagyvárosi) körzetekben a többihez képest (számított modellparaméter)
  const urban = {};
  if (e) { const big = new Set(); const cnt = {}; for (const o of e.oevk) add(cnt, o.region + '|' + (SEAT02.get(o.id) ?? '')); for (const o of e.oevk) if (o.region === 'HU-BU' || cnt[o.region + '|' + (SEAT02.get(o.id) ?? '')] > 1) big.add(o.id);
    const U = {}, R = {}; let ut = 0, rt = 0; for (const o of e.oevk) for (const [k, v] of Object.entries(o.list)) { if (big.has(o.id)) { add(U, k, v); ut += v; } else { add(R, k, v); rt += v; } }
    for (const [k] of Object.entries(lists)) for (const q of (k.startsWith('x:') ? [] : ally(k))) if (ids.includes(q) && urban[q] === undefined && U[k] && R[k]) urban[q] = Math.max(-1.2, Math.min(1.2, Math.round(200 * Math.log((U[k] / ut) / (R[k] / rt))) / 100));
  }
  if (!e) { const cnt = {}, U = {}, R = {}; let ut = 0, rt = 0; for (const o of raw14.oevk.values()) add(cnt, o.region + '|' + o.seat); for (const o of raw14.oevk.values()) { const big = o.region === 'HU-BU' || cnt[o.region + '|' + o.seat] > 1; for (const [n, v] of Object.entries(o.list)) { const k = keyOf(n, y); if (big) { add(U, k, v); ut += v; } else { add(R, k, v); rt += v; } } }
    for (const k of Object.keys(lists)) { const q = k.startsWith('x:') ? null : ally(k)[0]; if (q && ids.includes(q) && urban[q] === undefined && U[k] && R[k]) urban[q] = Math.max(-1.2, Math.min(1.2, Math.round(200 * Math.log((U[k] / ut) / (R[k] / rt))) / 100)); } }
  const parties = [...ids, 'EGYEB'].map((id) => { const two = Object.keys(lists).find((k) => ally(k).length === 1 && ally(k)[0] === id && members(k) > 1), P0 = PARTY[id];
    return { id, name: two && id === 'FIDESZ' ? 'Fidesz–KDNP' : two && id === 'MIEP' ? 'MIÉP–Jobbik a Harmadik Út' : NAME_AT[id + ':' + y] ?? P0[0], short: two && id === 'FIDESZ' ? 'Fidesz–KDNP' : two && id === 'MIEP' ? 'MIÉP–Jobbik' : P0[1], color: P0[2], list: Math.round((1e4 * (pct[id] ?? 0)) / total) / 100, seats: seats[id] ?? 0, ...(smc[id] ? { smc: smc[id] } : {}), urban: urban[id] ?? 0, old: 0, ...(two ? { threshold: 0.1 } : {}), founded: founded[id] ?? y, ...(founded[id] ? {} : { foundedUnknown: true }), ...(est.has(id) || id === 'EGYEB' ? { est: true } : {}) }; });
  for (const p of parties) if (p.foundedUnknown && p.id !== 'EGYEB') missing.push(`${p.name}: az alapítás éve nincs a forrásban (a mezőben a választás éve áll, a játék nem jeleníti meg)`);
  // kormány: a miniszterelnök és a miniszterek dokumentált tisztsége; a kormánypártok a kormánytagok kezdőnapi frakciói
  const pm = holders('pm', start, src)[0], mins = holders('min', start, src), pres = holders('pres', start, src)[0], spk = holders('spk', start, src)[0];
  if (!pm || !pres) throw new Error(`${y}: nincs miniszterelnök vagy államfő a kezdőnapon`);
  const partyOf = (p) => { const r = seat(p); return r ? G[r[4] ?? 'FUGG'] ?? null : null; }, gp = {}; for (const m of [pm, ...mins]) { const q = partyOf(m.p); if (q && q !== 'EGYEB') add(gp, q); }
  // akinek a kezdőnapon nincs frakciója a forrásban, de ugyanebben a ciklusban később lett egy frakció tagja, annak a pártja kormánypártként számít (következtetés, a notes mezőben jelölve)
  for (const m of mins) if (!partyOf(m.p)) { const r = m.p.o.filter((x) => x[0] === 'mp' && x[3] === String(y) && x[1] > start && x[4] && x[4] !== 'FUGG').sort((a, b) => (a[1] < b[1] ? -1 : 1))[0], q = r ? G[r[4]] : null; if (q && q !== 'EGYEB' && ids.includes(q) && !gp[q]) { add(gp, q); notes.push(`${PARTY[q][0]}: kormánypártként szerepel, mert ${m.p.n} miniszter a forrás szerint ${r[1]}-tól a párt frakciójának tagja ugyanebben a ciklusban (következtetés; a kezdőnapon frakciótagsága nincs a forrásban).`); } }
  const lead = partyOf(pm.p) && partyOf(pm.p) !== 'EGYEB' ? partyOf(pm.p) : Object.entries(gp).sort((a, b) => b[1] - a[1])[0]?.[0];
  const gov = [lead, ...Object.keys(gp).filter((q) => q !== lead).sort((a, b) => (seats[b] ?? 0) - (seats[a] ?? 0))];
  const chairs = holders('lead', start, src).filter((x) => ids.includes(x.r[3]) && G[x.r[3]] === x.r[3]), sure = chairs.filter((x) => !(x.r[4]?.y && (x.r[1].slice(0, 4) === start.slice(0, 4) || (x.r[2] ?? '').slice(0, 4) === start.slice(0, 4))));
  for (const id of ids) if (seats[id] && !sure.some((x) => x.r[3] === id)) missing.push(`${PARTY[id][0]}: a kezdőnapi pártelnök nincs napra pontosan dokumentálva a forrásban – a párt élén kitalált szereplő áll`);
  if (!spk) missing.push('az Országgyűlés elnöke a kezdőnapon nincs a forrásban');
  for (const [k, hu] of [['cb', 'a Magyar Nemzeti Bank elnöke'], ['pg', 'a legfőbb ügyész'], ['cc', 'az Alkotmánybíróság elnöke'], ['sao', 'az Állami Számvevőszék elnöke']]) if (!holders(k, start, src).length) missing.push(`${hu} a kezdőnapon nincs a forrásban – a tisztséget kitalált szereplő tölti be`);
  const docN = mem.length, tot = off.total[3]; if (docN !== tot) missing.push(`a ${tot} képviselőből ${Math.min(docN, tot)} szerepel a forrásban a kezdőnapon${docN > tot ? ` (a forrásban ${docN} átfedő bejegyzés van)` : ''}; a hiányzó helyeken „nincs adat” áll`);
  // makro
  const M = macro(y), v = (k) => M.values[k]?.v ?? null, estM = Object.values(M.values).some((x) => x && x.year !== M.year);
  const mac = { growth: v('growth') / 100, infl: v('infl') / 100, rate: v('deposit') / 100, unemp: v('unemp') / 100, debt: v('debt') / 100, deficit: -v('bal') / 100, rev: v('rev') / 100, gdpUsd: Math.round(v('gdp') / 1e8) / 10, fx: Math.round(v('fx') * 100) / 100, pop: v('pop'), old: v('old') / 100, young: v('young') / 100, status: 'estimate', src: 'wbh', exactYear: !estM };
  const out = {
    status: 'Előkészítve, hiányos. Hivatalos választási eredmény (NVI) és dokumentált tisztségviselők (Wikidata); a becslések és a modellfeltevések külön jelölve, a hiányok a missing mezőben.', year: y, retrieved: today,
    sources: [
      { id: 'nvi', title: `NVI: Választási eredmények 1990–2024 – ${y}. évi országgyűlési választás, jegyzőkönyvi adatok`, url: NVI_ZIP },
      { id: 'seats', title: `NVI: a ${y}. évi országgyűlési választás mandátumösszesítője`, url: off.url },
      { id: 'dates', title: DATES[y].src, url: DATES[y].url },
      ...(is14 ? [{ id: 'law', title: '2011. évi CCIII. törvény: a 106 egyéni és a 93 listás mandátumot az NVI 2014. évi összesítője igazolja; a kiosztás a játék meglévő szabálykészlete (a törvényszöveg ebben az adatépítésben nem volt megnyitható)', url: off.url }] : [{ id: 'law', title: '1989. évi XXXIV. törvény az országgyűlési képviselők választásáról (az NVI által közzétett, 2002-ben hatályos szöveg)', url: LAW_URL }]),
      { id: 'wd', title: 'Wikidata (CC0): képviselők, frakciók, tisztségviselők, pártelnökök', url: 'https://www.wikidata.org/' },
      { id: 'wbh', title: `Világbank nyílt adatok: Magyarország, ${M.year}. évi mutatók`, url: M.url },
    ],
    election: {
      round1: DATES[y].r1, round2: DATES[y].r2, ...(DATES[y].r2 === null && !is14 ? { round2Note: 'A második forduló napja nem szerepel a megnyitott forrásokban.' } : {}),
      ...(e ? { ...e.national } : { electors: raw14.electors, voted: raw14.voted, valid: raw14.valid, turnout: raw14.voted / raw14.electors, listValid: total, postalValid: sum(raw14.postal), lists: Object.entries(lists).sort((a, b) => b[1] - a[1]).map(([k, vv]) => ({ key: k, votes: vv, share: vv / total, members: members(k) })) }),
      official: { url: off.url, rows: off.rows.map(([k, a, b, c]) => ({ key: k, smc: a, regional: b, national: c, total: off.stated?.[k] ?? a + b + c })), total: off.total, ...(off.note ? { note: off.note } : {}) },
      ...(e ? { computed: e.computed } : {}),
    },
    rules: is14 ? { law: '2011. évi CCIII. törvény', seats: 199, smc: 106, national: 93, threshold: 0.05, kind: 'hu' }
      : { law: '1989. évi XXXIV. törvény', seats: 386, smc: 176, regional: 152, national: 58, threshold: 0.05, joint2: 0.1, joint3: 0.15, kind: 'hu89', thresholdNote: 'A megnyitott törvényszöveg (2002-es állapot) 5 százalékot ír elő; az ennél korábbi szövegállapot nem volt elérhető. ' + `A ${y}. évi hivatalos eredményben a legkisebb mandátumhoz jutott lista ${(100 * e.computed.thresholdBounds.smallestSeated).toFixed(2)}%, a legnagyobb mandátum nélküli ${(100 * e.computed.thresholdBounds.largestUnseated).toFixed(2)}%: e két érték közötti bármely küszöb ugyanezt a kiosztást adja.` },
    ...(e ? { counties: e.counties, oevk: e.oevk.map((o) => { const s = SEAT02.get(o.id) ?? null, pt = seatPoint(String(MAZ.indexOf(o.region.slice(3)) + 1).padStart(2, '0'), s); return { id: o.id, region: o.region, no: o.no, seat: s, ...(pt ? { lon: pt[0], lat: pt[1] } : {}), electors: o.electors, turnout: Math.round((1e4 * o.voted) / o.electors) / 1e4, round: o.round, by: o.by, name: o.name, win: winners[o.id], smc: o.smc, list: o.list }; }) }
      : { counties: (() => { const c = {}; for (const o of raw14.oevk.values()) { const x = (c[o.region] ??= { id: o.region, votes: {} }); for (const [n, vv] of Object.entries(o.list)) add(x.votes, keyOf(n, y), vv); } return Object.values(c); })() }),
    scenario: { id: cfg.id, start, govSince: cfg.gov, lastElection: DATES[y].r1, presidentUntil: pres.r[2], parties, gov, groups: G, split, valid: total, turnout: Math.round(1e4 * (e ? e.national.turnout : raw14.voted / raw14.electors)) / 1e4, macro: mac, postal: is14 ? Object.fromEntries(Object.entries(raw14.postal).map(([n, vv]) => [ally(keyOf(n, y))[0], vv]).filter(([q, vv]) => ids.includes(q) && vv > 1000)) : {}, cons: is14 ? 'oevk' : 'h89' },
    government: { pm: { q: pm.p.q, name: pm.p.n, since: pm.r[1] }, parties: gov, ministers: mins.map((m) => ({ q: m.p.q, name: m.p.n, title: m.r[3], since: m.r[1], party: partyOf(m.p) })), president: { q: pres.p.q, name: pres.p.n, since: pres.r[1], until: pres.r[2] }, speaker: spk ? { q: spk.p.q, name: spk.p.n, since: spk.r[1] } : null, chairs: sure.map((x) => ({ party: x.r[3], q: x.p.q, name: x.p.n, since: x.r[1] })), factions: sortObj(fac), documentedMps: docN },
    macro: M, ...(smcNote.length ? { jointSmc: smcNote } : {}), notes: [...notes, ...(smcNote.length ? [`A közös jelöltként vagy független jelöltként megválasztott ${smcNote.length} egyéni képviselő besorolása: ${smcNote.filter((x) => x.how === 'frakció').length} a körzet képviselőjének dokumentált kezdőnapi frakciója szerint, ${smcNote.filter((x) => x.how === 'első').length} az elsőként megnevezett jelölő szervezet szerint (a körzet képviselőjének frakciója nincs a forrásban), ${smcNote.filter((x) => x.how === 'független').length} független (az „Egyéb” csoportban). A körzetenkénti besorolás a jointSmc mezőben van.`] : []), ...(e?.computed.missingRows ? [`Az archívum ${y}. évi állománya nem tartalmazza a független jelöltek sorait: ${e.computed.missingRows} egyéni választókerületben az érvényes szavazatok száma nagyobb a jelöltsorok összegénél.${e.computed.inferredWinners.length ? ` Ebből következően ${e.computed.inferredWinners.join(', ')} körzetben a győztes az állományból hiányzó jelölt (következtetés; a hivatalos összesítő egy független egyéni mandátumot tartalmaz).` : ''}`] : []), ...(is14 ? ['Az archívum listás állománya a nemzetiségi listák szavazatait nem tartalmazza: az arányok a pártlistákra leadott (belföldi és levélben leadott) szavazatok arányai.', 'A DK, az Együtt, a PM és a Liberálisok képviselői a kezdőnapon a forrás szerint független képviselők: az „Egyéb” csoportban szerepelnek, önálló pártként a kezdőpont nem tartalmazza őket.'] : [])], missing,
  };
  return out;
}
fs.mkdirSync(OUT, { recursive: true });
for (const y of Object.keys(CFG).map(Number)) { const o = scenario(y); fs.writeFileSync(`${OUT}/${y}.json`, JSON.stringify(o)); const s = o.scenario; console.log(y, s.id, s.start, '| pártok', s.parties.map((p) => `${p.id} ${p.list}% ${p.seats}${p.smc ? '/' + p.smc : ''}${p.est ? '~' : ''} u${p.urban}`).join(', '), '| kormány', s.gov.join('+'), '| pm', o.government.pm.name, '| miniszter', o.government.ministers.length, '| elnök', o.government.president.name, s.presidentUntil, '| pártelnök', o.government.chairs.map((c) => c.party + ':' + c.name).join(', '), '| frakciók', JSON.stringify(o.government.factions), '| eltérés', o.election.computed?.diff.length ?? '-', '| hiány', o.missing.length, '| makro', JSON.stringify(s.macro)); }
// személyek: csak az 1990–2010-es kezdőpontokhoz kellő bejegyzések (a 2014-es kezdőpont a meglévő adatbázist használja)
fs.writeFileSync(`${OUT}/people.json`, JSON.stringify({ status: 'Dokumentált tisztségek és képviselői megbízatások; értékelést, tulajdonságot nem tartalmaz.', source: 'Wikidata (CC0)', url: 'https://www.wikidata.org/', retrieved: today, note: 'Képviselők az 1990–2010 között megválasztott hat Országgyűlésből (ciklus, frakció, egyéni választókerület), miniszterelnökök, miniszterek, köztársasági elnökök, házelnökök, főbb közjogi tisztségviselők és pártelnökök. A körzetkód kisbetűs (pl. bu01): a 2011 előtti, 176 körzetes beosztásra utal. A halálozási adatot a fájl szándékosan nem tartalmazza.', people }));
fs.writeFileSync(`${OUT}/world.json`, JSON.stringify({ status: 'Dokumentált csatlakozási és alapítási dátumok. A történelmi kezdőpontokon csak a táblában szereplő tagságok jelennek meg; a többi szervezet országonkénti tagsága nincs betöltve.', source: 'Wikidata (CC0): P463 (tagság) a kezdő dátummal, P38 (pénznem: euró) a kezdő dátummal, P571 (alapítás)', url: 'https://www.wikidata.org/', retrieved: today,
  note: 'Az EU-tagság kezdete az elődszervezetekre (Európai Közösségek) is vonatkozik. Az euró bevezetésénél a forrás egyes országoknál a számlapénz (1999), másoknál a készpénz (2002) bevezetésének napját adja meg. Az Eurázsiai Gazdasági Unió alapítási dátuma a forrásban 1994. A külföldi országoknál országonkénti csatlakozási dátum csak az EU-hoz, a NATO-hoz és az euróövezethez van; Magyarországnál a hungary mezőben felsorolt szervezetekhez. Az alapítási dátumok (inception) tájékoztató adatok.',
  membership: memb.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : a[1] < b[1] ? -1 : 1)), inception, hungary: hun }));
console.log('személyek', people.length, '| tagságok', memb.length);
