// hist-geo.json építője: a 107., 111., 115. és 117. Kongresszus körzethatárai a csomag 14 441 lapján, a 2020-as népesség lakosra pontos részeivel.
// Bemenet: $US_STAGE/hist/cd-lines/ (cd<NNN>_{faces,parts,districts}.csv, water_parts.csv, labels.csv, lines_changed.csv; előállításuk: stage/hist/cd-lines/),
// ellenőrzéshez a kész geo, units, elections és people-fed fájl. Futtatás: node tools/data/us/build-hist-geo.mjs   (leírás: README-hist-geo.md)
import path from 'node:path';
import { STAGE, encInts, decInts, csv, write, must } from './codec.mjs';
import { faceLandKm2, facePop20, faceUnits } from '../../../src/usa/pack-geo.ts';
import { cdDelegateRow, pop2020, stateUnits } from '../../../src/usa/pack-units.ts';
import { seatsByCensus } from '../../../src/usa/pack-elections.ts';
import { fedAllTerms, fedSeatsOn } from '../../../src/usa/pack-people-fed.ts';
import { dayOf } from '../../../src/core/calendar.ts';

const MAX = 240000, D = path.join(STAGE, 'hist/cd-lines'), file = (n) => csv(path.join(D, n)), sum = (a) => a.reduce((x, y) => x + y, 0);
/** A területarány egysége a lakatlan lapokon: egy tízezred. */
const Q = 10000;
/** Kongresszus → a hatályos helykiosztás népszámlálása, a kezdőév, az üres helyek a kezdőnapon (a csomag névsorából adódik, itt rögzített várt érték). */
const PLANS = [
  { c: 107, cen: 1990, y: 2001, vac: ['CA-32'], src: 'sf1geo2000' }, { c: 111, cen: 2000, y: 2009, vac: ['IL-05'], src: 'tl2010_cd111' },
  { c: 115, cen: 2010, y: 2017, vac: [], src: 'tl2016_cd115' }, { c: 117, cen: 2010, y: 2021, vac: ['LA-02', 'LA-05', 'NY-22'], src: 'tl2020_cd116' },
];
const S = stateUnits(), NS = 56, pop = facePop20(), land = faceLandKm2(), fst = faceUnits('st'), NF = pop.length, stPop = pop2020('st');
must(S.length === NS && NF === 14441, '56 egység és 14 441 lap kell');
const label = (st, n, no) => `${S[st].usps}-${n === 1 ? 'AL' : String(no).padStart(2, '0')}`;
const ISL = [...Array(NS).keys()].filter((s) => cdDelegateRow(s) >= 0 && !fst.includes(s));
must(ISL.map((s) => S[s].usps).join() === 'AS,GU,MP,VI', 'lap nélküli küldötti egység: a négy szigetterület');

// ---- a körzethatárok változásai ------------------------------------------------------------------------------------------
const lc = file('lines_changed.csv').map((r) => ({ f: +r.from_congress, t: +r.to_congress, st: +r.st, usps: r.usps, m: r.changed === 'minor' ? 1 : 0, ch: r.changed, a: +r.districts_from, b: +r.districts_to, s: Math.round(+r.pop20_share_reassigned_pct * 1000), g: r.grade }));
must(lc.length === 147 && lc.every((r) => r.t === r.f + 1 && r.f >= 107 && r.t <= 119 && S[r.st].usps === r.usps && r.g === 'd' && (r.ch === 'y' || r.ch === 'minor')), 'lines_changed.csv: 147 ép sor');
must(new Set(lc.map((r) => r.f + ':' + r.st)).size === 147 && lc.every((r) => r.s > 0 && r.s <= 100000 && (r.m === 0 || r.s < 50)), 'lines_changed.csv: egyedi sorok, 0–100 %, a csekély változás 0,05 % alatt');
lc.sort((x, y) => x.f - y.f || x.st - y.st);

// ---- a lakatlan lapok fajtája (mind a négy táblában azonos) -----------------------------------------------------------------
const labels = file('labels.csv'), WP = file('water_parts.csv'), out = {}, stat = []; let zeroKey = null, zero = null;
for (const { c, cen, y, vac, src } of PLANS) {
  const F = file(`cd${c}_faces.csv`), P = file(`cd${c}_parts.csv`), DR = file(`cd${c}_districts.csv`), T = (ok, m) => must(ok, `${c}. Kongresszus: ${m}`);
  T(F.length === NF && F.every((r, i) => +r.face === i && +r.st === fst[i] && +r.pop20 === pop[i] && r.usps === S[fst[i]].usps), 'a laptábla sorrendje, tagállama és népessége a csomagé');
  const z = [...Array(NF).keys()].filter((i) => pop[i] === 0), kind = z.map((i) => (F[i].flag.startsWith('zero_pop_water') ? 1 : 0)), key = JSON.stringify([z, kind]);
  T(F.every((r, i) => /^(zero_pop_(land|water)(;no_direct_match)?)?$/.test(r.flag) && (r.flag !== '') === (pop[i] === 0)), 'jel pontosan a lakatlan lapokon van');
  T(z.every((i, k) => kind[k] === 0 || land[i] === 0), 'vízterületi lapnak nincs szárazföldje');
  if (zeroKey === null) { zeroKey = key; zero = { i: encInts(z, { delta: true }), w: encInts(kind) }; } else T(zeroKey === key, 'a lakatlan lapok fajtája minden Kongresszusnál azonos');

  // körzetszám tagállamonként: a tábla 0-ja (egyetlen körzet, küldött) a csomagban 1
  const n = new Array(NS).fill(0), dist = Array.from({ length: NS }, () => []);
  for (const r of DR) { T(S[+r.st].usps === r.usps, 'körzettábla tagállama: ' + r.usps); dist[+r.st].push(r); n[+r.st]++; }
  dist.forEach((l, s) => l.forEach((r, k) => T(+r.number === (l.length === 1 ? 0 : k + 1), `folytonos számozás: ${S[s].usps}`)));
  const app = seatsByCensus(cen);
  for (let s = 0; s < 51; s++) T(S[s].usps === 'DC' ? n[s] === 1 && app[s] === 0 : n[s] === app[s], `a körzetek száma a ${cen}-es helykiosztásé: ${S[s].usps}`);
  T(sum(n.slice(0, 51)) === 436, '435 körzet és a főváros');
  const LB = labels.filter((r) => +r.congress === c); T(LB.length === DR.length, 'címketábla mérete');
  LB.forEach((r) => T(r.label === label(+r.st, n[+r.st], +r.number) && r.geoid === S[+r.st].fips + (cdDelegateRow(+r.st) >= 0 ? '98' : r.number.padStart(2, '0')), 'címke és azonosító képzése: ' + r.label));

  // a csomag képviselői: minden tag körzete létezik; az üres helyekkel együtt a teljes helylista áll elő a Kongresszus összes ciklusából
  const day = dayOf(y, 1, 21), no = (t) => t.n || 1, seat = (t) => t.st * 100 + no(t), all = dist.flatMap((l, s) => l.map((_, k) => s * 100 + k + 1));
  const on = fedSeatsOn(day).filter((t) => t.ch === 'H'), occ = new Set(on.map(seat)); T(occ.size === on.length, 'egy helyen egy tag');
  T(on.every((t) => no(t) <= n[t.st] && (t.n === 0) === (n[t.st] === 1)), 'minden tag körzete szerepel a beosztásban');
  T(all.filter((k) => !occ.has(k)).map((k) => label(Math.floor(k / 100), n[Math.floor(k / 100)], k % 100)).join() === vac.join(), 'az üres helyek a kezdőnapon');
  const term = new Set(fedAllTerms().filter((t) => t.ch === 'H' && t.start < dayOf(y + 2, 1, 3) && t.end > dayOf(y, 1, 3)).map(seat));
  T(term.size === all.length && all.every((k) => term.has(k)), 'a Kongresszus alatt betöltött helyek listája a beosztás körzetlistája');

  // részek: lakott lapon fő, lakatlan lapon a terület tízezrede; a legnagyobb rész nem tárolt, mert a többiből adódik
  const by = new Map(); for (const r of P) { const f = +r.face, l = by.get(f); T(S[+r.st].usps === r.usps && +r.st === fst[f], 'résztábla tagállama'); if (l) l.push(r); else by.set(f, [r]); }
  const d1 = [], si = [], sd = [], sv = [], xi = [], xd = [], xv = [], ei = [], ed = [], near = []; let most = 1, spPop = 0, x3Pop = 0, water = 0;
  const wet = new Map(WP.filter((r) => +r.congress === c).map((r) => [r.face + ':' + r.number, r]));
  for (let f = 0; f < NF; f++) {
    const r = F[f], q = by.get(f), at1 = +r.d1 || 1; d1.push(at1); T(at1 >= 1 && at1 <= n[fst[f]] && (r.d1 !== '0' || n[fst[f]] === 1), 'd1 a tartományban: ' + f);
    if (r.flag.includes('no_direct_match')) near.push(f);
    if (!q) { T(r.d2 === '' && r.rest === '0', 'egy körzetben fekvő lap: ' + f); continue; }
    T(q.length > 1 && new Set(q.map((x) => x.number)).size === q.length && q.every((x) => +x.number >= 1 && +x.number <= n[fst[f]]) && sum(q.map((x) => +x.pop20)) === pop[f], 'ép részek: ' + f);
    let parts;
    if (pop[f] > 0) parts = q.map((x) => ({ d: +x.number, v: +x.pop20 }));
    else {
      const A = sum(q.map((x) => +x.land_m2));
      if (A > 0) parts = q.map((x) => ({ d: +x.number, v: Math.round(+x.land_m2 / A * Q) }));
      else { // vízterület: a részek pontos vízfelülete külön táblában áll
        water++; const w = q.map((x) => { const y = wet.get(f + ':' + x.number); T(y && y.usps === x.usps && y.blocks === x.blocks && +y.water_m2 > 0, `vízfelület: ${f}, ${x.number}`); wet.delete(f + ':' + x.number); return +y.water_m2; }), W = sum(w);
        parts = q.map((x, k) => ({ d: +x.number, v: Math.round(w[k] / W * Q) })); }
    }
    parts.sort((a, b) => b.v - a.v || a.d - b.d); T(parts[0].d === at1, 'a legnagyobb rész a tábla első körzete: ' + f);
    const live = parts.filter((x) => x.v > 0), tot = pop[f] || Q; most = Math.max(most, live.length);
    for (const x of parts) if (x.v === 0) { ei.push(f); ed.push(x.d); }
    if (r.d2 !== '') T(live.length > 1 && live[1].d === +r.d2 && Math.abs(live[1].v / tot - +r.f2) <= 1.0001 / Q, 'a második rész a tábláé: ' + f);
    else T(live.length === 1 || live[1].v / tot < 0.00005, 'a tábla kerekítéssel elhagyott második része: ' + f);
    if (live.length > 1) { si.push(f); sd.push(live[1].d); sv.push(live[1].v); spPop += pop[f]; }
    for (const x of live.slice(2)) { xi.push(f); xd.push(x.d); xv.push(x.v); if (pop[f]) x3Pop += x.v; }
  }
  T(wet.size === 0, 'a vízfelületek táblájában nincs felesleges sor');
  // körzetszámok futáshosszal: hány lap után változik (g) és mennyivel (v)
  const g = [], v = []; { let p = 0, at = 0; d1.forEach((x, i) => { if (x !== p) { g.push(i - at); v.push(x - p); at = i; p = x; } }); }
  const pops = DR.map((r) => +r.pop20), I = (a, delta = false) => encInts(a, { delta });
  // jelek: a tagállam legutóbbi dokumentált határváltozása csekély; Észak-Karolina két külön esete; küldötti és lap nélküli egység
  const fl = {}, gr = [];
  for (let s = 0; s < NS; s++) {
    const l = dist[s], cd = lc.filter((r) => r.st === s && r.t <= c).at(-1); if (!l.length) { gr.push('-'); continue; }
    const g1 = new Set(l.map((r) => r.grade)), s1 = new Set(l.map((r) => r.source)), f1 = new Set(l.map((r) => r.flag)); T(g1.size === 1 && s1.size === 1 && f1.size === 1, 'tagállamonként egy minőség, forrás és jel');
    const [fg] = f1, nc = S[s].usps === 'NC'; gr.push(l[0].grade);
    const want = ISL.includes(s) ? ['d', 'pack_seat_list', 'delegate;island_pieces_no_faces'] : nc && c === 117 ? ['c', 'lewis_nc117', 'redrawn_for_2020'] : ['o', src, nc && c === 107 ? 'header_field_cd106_equals_107_lines' : cdDelegateRow(s) >= 0 ? 'delegate' : ''];
    T([l[0].grade, l[0].source, fg].join() === want.join(), 'várt minőség, forrás és jel: ' + S[s].usps);
    if (ISL.includes(s)) { fl[s] = 'no_faces'; T(+l[0].pop20 === stPop[s], 'szigetterület népessége: ' + S[s].usps); } else if (nc && c === 107) fl[s] = 'nc107_plan1997'; else if (nc && c === 117) fl[s] = 'nc117_one_source'; else if (cdDelegateRow(s) >= 0) fl[s] = 'delegate'; else if (cd?.m) fl[s] = 'minor';
  }
  const o = { src, n, gr: gr.join(''), fl, g: I(g), v: I(v), si: I(si, true), sd: I(sd), sv: I(sv), xi: I(xi, true), xd: I(xd), xv: I(xv), ei: I(ei, true), ed: I(ed), near: I(near, true), pop: I(pops, true) };

  // a kódolt oszlopokból visszafejtve: körzetnépesség lakosra pontosan, részarányok összege
  { const at = [0]; n.forEach((k) => at.push(at.at(-1) + k)); const got = new Array(at[NS]).fill(0), second = new Map(), add = (f, d, w) => { got[at[fst[f]] + d - 1] += w; };
    const X = [decInts(o.g), decInts(o.v), decInts(o.si), decInts(o.sd), decInts(o.sv), decInts(o.xi), decInts(o.xd), decInts(o.xv)];
    X[2].forEach((f, k) => second.set(f, X[4][k])); X[5].forEach((f, k) => second.set(f, second.get(f) + X[7][k]));
    let f = 0, d = 0; X[0].forEach((gap, k) => { for (let e = f + gap; f < e; f++) add(f, d, pop[f] ? pop[f] - (second.get(f) ?? 0) : 0); d += X[1][k]; }); for (; f < NF; f++) add(f, d, pop[f] ? pop[f] - (second.get(f) ?? 0) : 0);
    X[2].forEach((i, k) => { if (pop[i]) add(i, X[3][k], X[4][k]); }); X[5].forEach((i, k) => { if (pop[i]) add(i, X[6][k], X[7][k]); });
    for (const [i, w] of second) T(w > 0 && w < (pop[i] || Q), 'a további részek a lap egészénél kisebbek: ' + i);
    DR.forEach((r, k) => T(ISL.includes(+r.st) || got[k] === +r.pop20, `körzet népessége ${r.usps}-${r.number}: ${got[k]} ≠ ${r.pop20}`)); T(sum(got) === 334735155, 'össznépesség'); }
  out[c] = o; stat.push({ c, districts: DR.length, parts: P.length, 'osztott lap': si.length, 'ebből lakott': si.filter((f) => pop[f]).length, 'osztott lapok népe': spPop, '%': +(spPop / 3347351.55).toFixed(2), 'további rész': xi.length, 'további részek népe': x3Pop, '% ': +(x3Pop / 3347351.55).toFixed(3), 'legtöbb rész': most, 'lakatlan rész': ei.length, legközelebbi: near.length, 'vízlap osztva': water });
}

// ---- kimenet ---------------------------------------------------------------------------------------------------------------
const PD = 'US government work, public domain (17 U.S.C. 105)', CB = (id, title, url, use) => ({ id, pub: 'U.S. Census Bureau', title, url, got: '2026-12-30', lic: PD, kind: 'official', use });
const DOC = (id, title, url, use) => ({ id, pub: 'Supreme Court of the United States', title, url, got: '2026-12-30', lic: PD, kind: 'official', use });
const meta = {
  v: 1, asOf: '2026-12-30',
  sources: [
    CB('sf1geo2000', 'Census 2000 Summary File 1, geographic header (block records, field CD106)', 'https://www2.census.gov/census_2000/datasets/Summary_File_1/', '107: a 2000-es tömbök körzetkódja'),
    CB('rel0010', '2000–2010 Census Block Relationship Files', 'https://www2.census.gov/geo/docs/maps-data/data/rel/t00t10/', '107: tömbök átvezetése 2000-ről 2010-re'),
    CB('rel1020', '2010–2020 Census Block Relationship Files', 'https://www2.census.gov/geo/docs/maps-data/data/rel2020/t10t20/', '107: tömbök átvezetése 2010-ről 2020-ra'),
    CB('prevgenz107', 'Cartographic boundary files, 107th Congressional Districts', 'https://www2.census.gov/geo/tiger/PREVGENZ/cd/cd107shp/', '107: 146 tömb pótlása, ellenőrzés'),
    CB('tl2010_cd111', 'TIGER/Line Shapefiles 2010: 111th Congressional Districts', 'https://www2.census.gov/geo/tiger/TIGER2010/CD/111/', '111'),
    CB('tl2016_cd115', 'TIGER/Line Shapefiles 2016: 115th Congressional Districts', 'https://www2.census.gov/geo/tiger/TIGER2016/CD/', '115'),
    CB('tl2020_cd116', 'TIGER/Line Shapefiles 2020: 116th Congressional Districts', 'https://www2.census.gov/geo/tiger/TIGER2020/CD/', '117, Észak-Karolina nélkül'),
    { id: 'lewis_nc117', pub: 'Jeffrey B. Lewis, Brandon DeVine, Lincoln Pitcher, Kenneth C. Martis', title: 'Digital Boundary Definitions of U.S. Congressional Districts, 1789-2012 (file: North Carolina, 117th Congress)', url: 'https://github.com/JeffreyBLewis/congressional-district-boundaries', got: '2026-12-30', lic: 'MIT, Copyright (c) 2013-2018 Jeffrey B. Lewis (notice: README-hist-geo.md); citation: meta.cite.lewis', kind: 'academic', use: '117: Észak-Karolina' },
    CB('bef119', 'Block Equivalency Files: 119th Congressional Districts', 'https://www2.census.gov/programs-surveys/decennial/rdo/mapping-files/2025/119-congressional-district-befs/', '119 (a geo.json oszlopából)'),
    CB('pl2020', '2020 Census Redistricting Data (P.L. 94-171), block records', 'https://www2.census.gov/programs-surveys/decennial/2020/data/01-Redistricting_File--PL_94-171/', 'a tömbök népessége, területe és belső pontja'),
    CB('ia20', '2020 Island Areas Censuses, Demographic Profile', 'https://www2.census.gov/programs-surveys/decennial/2020/data/island-areas/', 'a négy szigetterület népessége'),
    { id: 'leg', pub: 'unitedstates/congress-legislators', title: 'legislators-current, legislators-historical (YAML)', url: 'https://github.com/unitedstates/congress-legislators', got: '2026-12-30', lic: 'CC0-1.0', kind: 'academic', use: 'a négy szigetterület küldötti helye; a körzetek listájának ellenőrzése' },
    CB('prevgenz', 'Cartographic boundary files, 106th and 108th–110th Congressional Districts', 'https://www2.census.gov/geo/tiger/PREVGENZ/cd/', 'a határváltozások listája'),
    CB('tl_other', 'TIGER/Line Shapefiles: 108th, 112th–114th and 118th–119th Congressional Districts (2010, 2012–2014, 2023, 2025)', 'https://www2.census.gov/geo/tiger/', 'a határváltozások listája'),
    CB('cb2023', 'Cartographic boundary file 1:500,000, 118th Congressional Districts (Minnesota)', 'https://www2.census.gov/geo/tiger/GENZ2023/shp/', 'a határváltozások listája'),
    CB('bef', 'Block Equivalency Files: 115th and 116th Congressional Districts', 'https://www2.census.gov/programs-surveys/decennial/rdo/mapping-files/', 'a csekély változások köre, ellenőrzés'),
    CB('tgr2002_doc', 'TIGER/Line Files 2002, technical documentation (p. 4-24 f.)', 'https://www2.census.gov/geo/tiger/TIGER2002/techdoc/tgr2002.pdf', '107: Észak-Karolina kódolt terve'),
    DOC('us529', '529 U.S. 1014 (order of 2000-03-16)', 'https://www.supremecourt.gov/opinions/boundvolumes/529bv.pdf', '107: Észak-Karolina hatályos terve'),
    DOC('us526', '526 U.S. 541, 545 n. 1', 'https://www.supremecourt.gov/opinions/boundvolumes/526bv.pdf', '107: Észak-Karolina 1998-as terve'),
    DOC('us532', '532 U.S. 234', 'https://www.supremecourt.gov/opinions/boundvolumes/532bv.pdf', '107: Észak-Karolina 1998-as terve'),
  ],
  cite: { lewis: 'Jeffrey B. Lewis, Brandon DeVine, Lincoln Pitcher, and Kenneth C. Martis. (2013) Digital Boundary Definitions of U.S. Congressional Districts, 1789-2012. [Data file and code book]. Retrieved from http://cdmaps.polisci.ucla.edu (GeoJSON files: https://github.com/JeffreyBLewis/congressional-district-boundaries) on 2026-12-30.' },
  status: { 'p.n': 'doc', 'p.d1': 'mixed', 'p.d2': 'mixed', 'p.f2': 'mixed', 'p.x': 'mixed', 'p.touch': 'mixed', 'p.pop': 'mixed', 'lc.share': 'est', 'lc.minor': 'est', 'lc.n': 'doc' },
  // oszlop → forrásazonosítók (a leghosszabb illeszkedő előtag érvényes); a tagállamonkénti forrást a histPlanSources adja
  src: { p: ['sf1geo2000', 'rel0010', 'rel1020', 'prevgenz107', 'tl2010_cd111', 'tl2016_cd115', 'tl2020_cd116', 'lewis_nc117', 'pl2020'], 'p.pop': ['pl2020', 'sf1geo2000', 'rel0010', 'rel1020', 'tl2010_cd111', 'tl2016_cd115', 'tl2020_cd116', 'lewis_nc117', 'ia20'], lc: ['prevgenz', 'sf1geo2000', 'tl2010_cd111', 'tl2016_cd115', 'tl2020_cd116', 'lewis_nc117', 'tl_other', 'cb2023', 'bef', 'pl2020'] },
  notes: [
    'P[kongresszus]: n = körzetek száma tagállamonként; gr = a határok minősége tagállamonként (- = nincs hely); fl = jelek; g, v = a lap első körzete futáshosszal (hány lap után, mennyivel változik); si, sd, sv = az osztott lapok második része; xi, xd, xv = harmadik és további részek; ei, ed = a lapot érintő, de lakatlan (arány nélküli) részek; near = lapok közvetlen egyezés nélkül; pop = körzetnépesség',
    'sv, xv: lakott lapon a rész népessége (fő, 2020-as népszámlálás), lakatlan lapon a terület tízezredrésze; az első rész a maradék',
    'z: a lakatlan lapok indexe és fajtája (w: 0 = szárazföldi, 1 = csak vízterület)',
    'minden népesség a 2020-as népszámlálásé, a régi körzeteknél is: nem a körzet korabeli népessége',
    'lc.s: az átsorolt népesség aránya 0,001 %-ban; minden tömböt számol, amelynek körzetszáma változott, tehát az átszámozást is',
  ],
};
const L = (k, delta = false) => encInts(lc.map((r) => r[k]), { delta });
write('hist-geo.json', { meta, z: zero, P: out, lc: { f: L('f', true), st: L('st'), s: L('s'), m: L('m'), a: L('a'), b: L('b') } }, MAX);
console.table(stat);
