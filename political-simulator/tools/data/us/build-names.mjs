// names.json építője: a kitalált amerikai szereplők névgenerátorának forrástáblái.
//  - vezetéknevek: U.S. Census Bureau, „Frequently Occurring Surnames from the 2010 Census” (Names_2010Census.csv):
//    a leggyakoribb SUR_N név darabszámmal és a hat csoport arányával (0,1 %; a forrás „(S)” elnyomott cellája −1);
//  - keresztnevek: U.S. Census Bureau, 1990-es népszámlálási névgyakoriságok (dist.female.first, dist.male.first):
//    nemenként a leggyakoribb GIV_N név a forrás gyakoriságával (0,001 %).
// A forrás csupa nagybetűs, írásjel nélküli alakot közöl (MCDONALD, OBRIEN, DELACRUZ): a kis- és nagybetűs írást az építő
// állítja elő; amelyik név írásmódja nem dönthető el megbízhatóan, azt kihagyja és a jelentésben felsorolja.
// Futtatás: node tools/data/us/build-names.mjs   (bemenet: $US_RAW/names/, lásd README-places.md)
import fs from 'node:fs';
import path from 'node:path';
import { RAW, encInts, encStrs, csv, write, must } from './codec.mjs';

const SUR_N = 2000, GIV_N = 600, MAX = 60000;
const D = path.join(RAW, 'names');
const GROUPS = [['w', 'pctwhite'], ['b', 'pctblack'], ['a', 'pctapi'], ['i', 'pctaian'], ['m', 'pct2prace'], ['h', 'pcthispanic']];

// ---- írásmód --------------------------------------------------------------------------------------------------------
/** Kézzel rögzített alakok (a forrásban egybeírt, írásjel nélküli nevek bevett amerikai írásmódja). */
const EXC = {
  MACDONALD: 'MacDonald', OBRIEN: "O'Brien", OCONNOR: "O'Connor", ONEILL: "O'Neill", ONEAL: "O'Neal", ODONNELL: "O'Donnell",
  OCONNELL: "O'Connell", ONEIL: "O'Neil", OLEARY: "O'Leary", OHARA: "O'Hara", OMALLEY: "O'Malley", OKEEFE: "O'Keefe", OROURKE: "O'Rourke",
  DELEON: 'De Leon', DELACRUZ: 'De La Cruz', DEJESUS: 'De Jesus', DELAROSA: 'De La Rosa', DELATORRE: 'De La Torre',
  DELOSSANTOS: 'De Los Santos', DEWITT: 'DeWitt', DELONG: 'DeLong', DELUCA: 'DeLuca', DASILVA: 'Da Silva', LEBLANC: 'LeBlanc', VANDYKE: 'Van Dyke',
};
/** Gyanús előtagú, de egyszerű nagy kezdőbetűvel helyesen írt nevek (kézzel átnézve); ami gyanús és itt sincs, kimarad. */
const PLAIN = new Set(('DAVIS LEE SANCHEZ LEWIS DIAZ ORTIZ SANDERS OWENS OLSON DIXON DANIELS DUNN SANTOS DUNCAN LANE DELGADO LAWRENCE SANDOVAL ORTEGA LARSON ' +
  'SANTIAGO LAWSON OLIVER DEAN LE DAY DAVIDSON LAMBERT LEONARD DURAN LEON DAWSON LARA DANIEL OCHOA DENNIS FITZGERALD MACK OSBORNE OROZCO MACIAS OWEN LANG ' +
  'SANTANA LAMB OLSEN DECKER LARSEN DAVENPORT LAM DALTON DICKERSON DILLON VANG VANCE LESTER LEACH ORR DAVILA DAVID DURHAM DUARTE FITZPATRICK LANDRY DUNLAP ' +
  'DUFFY LEVY SANFORD LEAL DUDLEY DICKSON DUKE ODOM DAUGHERTY DAVIES LEVINE DELANEY DAILEY OSBORN LANCASTER LEHMAN LAW LAKE ODELL DALY DILLARD LANGE MACKEY ' +
  'DANG LAU DALE OSORIO DENTON OLVERA LANGLEY LEMUS DEMPSEY ORELLANA DICKINSON DUNBAR LEYVA OTT OCAMPO LESLIE DALEY DUONG SANDERSON OLIVARES DEVINE LARKIN ' +
  'DUBOIS DICKEY MACHADO LACY ORNELAS OTTO DUNHAM DAVISON DUKES OJEDA DAHL DIAMOND DUGAN LATHAM LAND LANIER OTERO DICK LEUNG DEAL LEDESMA OLIVAS DUVALL ' +
  'LANGSTON OLIVA LAYTON LEDBETTER LANGFORD LAI LEVIN LANDERS OLIVEIRA DARLING OGDEN LANDIS OVERTON DIEHL DARBY DIETZ LAIRD LACEY DESAI SANDS LEDFORD ' +
  'ORDONEZ LAY OH DILL DICKENS LACKEY').split(' '));
/** Előtagok, amelyeknél a forrás egybeírt alakjából nem következik az írásmód (Mac-, O'-, De-, Da-/Di-/Du-, La-/Le-, Van-, San-, St-). */
const SUSPECT = /^(MAC|O[^AEIOU]|DE|D[AIU]|L[AE]|VAN|VON|SAN|ST[^AEIOUR]|FITZ)/;
const cap = (s) => s[0] + s.slice(1).toLowerCase();
/** A forrás nagybetűs nevének játékbeli írásmódja; `null`, ha nem dönthető el megbízhatóan. */
function surname(n) {
  if (!/^[A-Z]+$/.test(n)) return null;
  if (EXC[n]) return EXC[n];
  if (/^MC[A-Z]{2,}$/.test(n)) return 'Mc' + cap(n.slice(2));           // MCDONALD → McDonald (minden MC- kezdetű név ilyen)
  if (SUSPECT.test(n) && !PLAIN.has(n)) return null;
  return cap(n);
}

// ---- vezetéknevek (2010) ---------------------------------------------------------------------------------------------
const rows = csv(path.join(D, 'x_names', 'Names_2010Census.csv'));
must(rows.length === 162254, 'a 2010-es vezetéknévfájl sorainak száma 162 254 (162 253 név + „ALL OTHER NAMES”), most ' + rows.length);
const other = rows[rows.length - 1];
must(other.name === 'ALL OTHER NAMES' && +other.count === 29312001, 'az utolsó sor az „ALL OTHER NAMES” 29 312 001 fővel');
const named = rows.slice(0, -1);
must(named[0].name === 'SMITH' && +named[0].count === 2442977 && +named[0].rank === 1, 'az első név SMITH, 2 442 977 fő');
for (let i = 1; i < named.length; i++) must(+named[i].count <= +named[i - 1].count, 'a darabszám nem növekvő sorrendű: ' + named[i].name);
const total = rows.reduce((s, r) => s + +r.count, 0);
must(total === 294979229, 'a fájlban összesített népesség 294 979 229 fő, most ' + total);
// a forrás saját arányszáma (prop100k) a darabszámból és ebből az összegből adódik: ellenőrzés az első 2000 soron
for (const r of named.slice(0, SUR_N)) must(Math.abs(+r.count / total * 1e5 - +r.prop100k) < 0.006, 'prop100k eltér: ' + r.name);

const sur = [], dropped = [];
for (const r of named) {
  if (sur.length === SUR_N) break;
  const nm = surname(r.name);
  if (nm === null) { dropped.push(`${r.name} (${r.rank}.)`); continue; }
  sur.push({ nm, raw: r.name, cnt: +r.count, sh: GROUPS.map(([, k]) => (r[k] === '(S)' ? -1 : Math.round(+r[k] * 10))) });
}
must(sur.length === SUR_N, `${SUR_N} vezetéknév kell`);
must(new Set(sur.map((s) => s.nm)).size === SUR_N, 'ismétlődő vezetéknév');
let supp = 0;
for (const s of sur) {
  for (const v of s.sh) { if (v < 0) supp++; else must(Number.isInteger(v) && v <= 1000, 'arány a 0–100 % tartományon kívül: ' + s.raw); }
  // ahol nincs elnyomott cella, a hat csoport a teljes népességet adja (kerekítési hibával)
  if (s.sh.every((v) => v >= 0)) { const t = s.sh.reduce((a, b) => a + b, 0); must(Math.abs(t - 1000) <= 3, `a csoportarányok összege ${t / 10} %: ${s.raw}`); }
}
const cover = sur.reduce((a, s) => a + s.cnt, 0) / total;
must(cover > 0.45 && cover < 0.55, 'a kiválasztott nevek a népesség 45–55 %-át fedik');

// ---- keresztnevek (1990) --------------------------------------------------------------------------------------------
function given(file, first, expect) {
  const out = [];
  for (const line of fs.readFileSync(path.join(D, file), 'latin1').split('\n')) {
    const p = line.trim().split(/\s+/); if (p.length !== 4) continue;
    out.push({ raw: p[0], f: Math.round(+p[1] * 1000), cum: +p[2], rank: +p[3] });
  }
  must(out.length === expect, `${file}: ${expect} sor kell, most ${out.length}`);
  must(out[0].raw === first[0] && out[0].f === first[1], `${file}: az első név ${first[0]} ${first[1] / 1000} %`);
  for (let i = 0; i < out.length; i++) must(out[i].rank === i + 1 && (i === 0 || out[i].f <= out[i - 1].f), `${file}: sorrendhiba a(z) ${i + 1}. sorban`);
  const top = out.slice(0, GIV_N);
  for (const g of top) must(/^[A-Z]+$/.test(g.raw) && g.f > 0, `${file}: váratlan név vagy nulla gyakoriság: ${g.raw}`);
  must(new Set(top.map((g) => g.raw)).size === GIV_N, `${file}: ismétlődő név`);
  return { all: out, top };
}
const F = given('dist.female.first', ['MARY', 2629], 4275), M = given('dist.male.first', ['JAMES', 3318], 1219);
const sumF = F.top.reduce((a, g) => a + g.f, 0), sumM = M.top.reduce((a, g) => a + g.f, 0);
// a forrás halmozott gyakorisága a 600. sorban: nők 76,756 %, férfiak 86,007 % (a soronkénti értékek kerekítettek, ezért ±0,4 %-pont)
must(Math.abs(sumF / 1000 - F.top[GIV_N - 1].cum) < 0.4 && Math.abs(sumM / 1000 - M.top[GIV_N - 1].cum) < 0.4, 'a keresztnevek összgyakorisága nem egyezik a forrás halmozott oszlopával');

// ---- 1990-es vezetéknévlista: csak keresztellenőrzésre (nem kerül a csomagba) -----------------------------------------
const last90 = fs.readFileSync(path.join(D, 'dist.all.last'), 'latin1').split('\n').map((l) => l.trim().split(/\s+/)).filter((p) => p.length === 4).map((p) => p[0]);
must(last90.length === 88799 && last90[0] === 'SMITH', 'dist.all.last: 88 799 sor, az első SMITH');
const set10 = new Set(named.slice(0, SUR_N).map((r) => r.name));
const common = last90.slice(0, 1000).filter((n) => set10.has(n)).length;
must(common >= 900, `az 1990-es első 1000 vezetéknévből legalább 900 szerepel a 2010-es első ${SUR_N}-ben (most ${common})`);

// ---- kimenet ---------------------------------------------------------------------------------------------------------
const col = (j) => encInts(sur.map((s) => s.sh[j]));
const out = {
  meta: {
    v: 1, asOf: '2026-12-30',
    sources: [
      { id: 'sur2010', pub: 'U.S. Census Bureau', title: 'Frequently Occurring Surnames from the 2010 Census (Names_2010Census.csv, 2016)', url: 'https://www2.census.gov/topics/genealogy/2010surnames/names.zip', got: '2026-12-30', lic: 'US government work, public domain (17 U.S.C. 105)', kind: 'official' },
      { id: 'giv1990', pub: 'U.S. Census Bureau', title: 'Frequently Occurring Names from the 1990 Census (dist.female.first, dist.male.first)', url: 'https://www2.census.gov/topics/genealogy/1990surnames/', got: '2026-12-30', lic: 'US government work, public domain (17 U.S.C. 105)', kind: 'official' },
    ],
    status: { 'sur.name': 'doc', 'sur.cnt': 'doc', 'sur.w': 'doc', 'sur.b': 'doc', 'sur.a': 'doc', 'sur.i': 'doc', 'sur.m': 'doc', 'sur.h': 'doc', 'f.name': 'doc', 'f.fq': 'doc', 'm.name': 'doc', 'm.fq': 'doc' },
    // oszlop → forrásazonosítók (a leghosszabb illeszkedő előtag érvényes)
    src: { sur: ['sur2010'], f: ['giv1990'], m: ['giv1990'] },
    notes: [
      'sur: a 2010-es népszámlálás leggyakoribb vezetéknevei csökkenő darabszám szerint; cnt = fő; w/b/a/i/m/h = a név viselőinek megoszlása 0,1 %-ban (nem spanyol ajkú fehér, fekete, ázsiai és csendes-óceáni, amerikai indián és alaszkai őslakos, két vagy több rassz, spanyol ajkú); −1 = a forrás adatvédelmi okból elnyomott „(S)” cellája (nincs dokumentált adat)',
      'sur.tot = a forrásfájl összes sora által lefedett népesség (az „ALL OTHER NAMES” sorral együtt); sur.oth = az „ALL OTHER NAMES” sor darabszáma és megoszlása',
      'f, m: az 1990-es népszámlálási minta leggyakoribb női és férfi keresztnevei; fq = a név gyakorisága az adott nem körében 0,001 %-ban (a forrás három tizedesre kerekített százaléka)',
      'írásmód: a forrás csupa nagybetűs, írásjel nélküli alakjaiból az építő állítja elő (Mc-szabály, kézi kivétellista: O\'-, De-, Da-, Le-, Van-, Mac- nevek); a megbízhatóan nem írható nevek kimaradnak (sur.drop a kihagyottak száma)',
    ],
  },
  sur: {
    n: SUR_N, tot: total, drop: dropped.length,
    oth: [+other.count, ...GROUPS.map(([, k]) => Math.round(+other[k] * 10))],
    name: encStrs(sur.map((s) => s.nm)), cnt: encInts(sur.map((s) => s.cnt), { delta: true }),
    w: col(0), b: col(1), a: col(2), i: col(3), m: col(4), h: col(5),
  },
  f: { n: GIV_N, name: encStrs(F.top.map((g) => cap(g.raw))), fq: encInts(F.top.map((g) => g.f), { delta: true }) },
  m: { n: GIV_N, name: encStrs(M.top.map((g) => cap(g.raw))), fq: encInts(M.top.map((g) => g.f), { delta: true }) },
};
const bytes = write('names.json', out, MAX);
console.log(`vezetéknevek: ${SUR_N} (a forrás 1–${sur[SUR_N - 1] && named.findIndex((r) => r.name === sur[SUR_N - 1].raw) + 1}. sorából), lefedettség ${(cover * 100).toFixed(2)} %, elnyomott cella: ${supp}`);
console.log(`kihagyott (nem megbízhatóan írható) nevek: ${dropped.length}${dropped.length ? ' – ' + dropped.join(', ') : ''}`);
console.log(`kézi írásmód: ${sur.filter((s) => EXC[s.raw]).length} név, Mc-szabály: ${sur.filter((s) => /^MC/.test(s.raw)).length} név`);
console.log(`keresztnevek: nő ${GIV_N} (összesen ${(sumF / 1000).toFixed(3)} %), férfi ${GIV_N} (${(sumM / 1000).toFixed(3)} %)`);
console.log(`1990-es vezetéknevek keresztellenőrzése: az első 1000-ből ${common} a 2010-es első ${SUR_N}-ben`);
console.log(`ellenőrzések rendben; names.json ${bytes} bájt (keret ${MAX})`);
