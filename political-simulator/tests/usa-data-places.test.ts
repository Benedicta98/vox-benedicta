import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  PLACE_KIND_HU, SCHOOL_TYPE_HU, countyAreaCol, countyAreaEmploymentQuality, countyAreaFinanceQuality, countyAreaHost, countyAreaYears, countyElected92, placeCol, placeCount, placeFinance, placeFinanceQuality,
  placeFinanceYear, placeGeoid, placeIndexByGeoid, placeIsOverlay, placeIsTown, placeKind, placeNames, placeOwnPop, placePointEstimated, placeProfile, placeProfiledCount, placeTier, placeTierCount,
  placeXY, placesMeta, placesSourcesOf, schoolCol, schoolCount, schoolNames, schoolType, schoolYear, stateElected92,
} from '../src/usa/pack-places.ts';
import { pieceAt, pieceUnits, unproject } from '../src/usa/pack-geo.ts';
import type { CountyAreaKey, PlaceProfileKey } from '../src/usa/pack-places.ts';

// A közös sorrend indexei (stage/spine.json): tagállamok és néhány megye.
const NY = 32, CA = 4, TX = 43, IL = 13, NJ = 30, AK = 1, HI = 11, VA = 46, CT = 6, AL = 0, PR = 54;
const C_AUTAUGA = 0, C_LA = 205, C_COOK = 612, C_NEWYORK = 1860, C_BRONX = 1832, C_KINGS = 1853, C_QUEENS = 1870, C_RICHMOND = 1872, C_NASSAU = 1859;
const C_KALAWAO = 550, C_DC = 321, C_HARRIS = 2625, C_FAIRFAX = 2850, C_PR_FIRST = 3154, C_CT_FIRST = 309, C_MAHONING = 2094, C_JACKSON_OH = 2084;
const sum = (a: ArrayLike<number>): number => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; };
const PROFILE: PlaceProfileKey[] = ['wh', 'bl', 'hi', 'as', 'ba', 'inc', 'pov', 'a65'];

test('amerikai települések: méret, fejléc, források, státuszok', () => {
  const bytes = readFileSync(new URL('../data/usa/places.json', import.meta.url)).length;
  assert.ok(bytes <= 360000, `places.json ${bytes} bájt, a keret 360 000`);
  const m = placesMeta();
  assert.equal(m.v, 1); assert.equal(m.asOf, '2026-12-30');
  assert.ok(m.sources.length === 8 && m.sources.every((s) => s.kind === 'official' && s.url.startsWith('https://www2.census.gov/') && s.lic.includes('public domain')));
  const ids = new Set(m.sources.map((s) => s.id));
  for (const [k, v] of Object.entries(m.status)) {
    assert.equal(v, k === 'pl.snap' ? 'est' : ['pl.gx', 'pl.gy', 'pl.fin.rev', 'pl.fin.exp', 'pl.fin.debt', 'ca.own', 'ca.exp', 'ca.emp'].includes(k) ? 'mixed' : 'doc', `státusz: ${k}`);
    const src = placesSourcesOf(k);
    assert.ok(src.length > 0 && src.every((s) => ids.has(s)), `forrás nélküli oszlop: ${k}`);
  }
  assert.deepEqual(placesSourcesOf('pl.p25'), ['pep25']); assert.deepEqual(placesSourcesOf('pl.gx'), ['gaz26']);
  assert.deepEqual(placesSourcesOf('pl.prof.inc'), ['acs5']); assert.deepEqual(placesSourcesOf('ca.eoM'), ['eo92']); assert.deepEqual(placesSourcesOf('sd.enr'), ['f33']);
});

test('amerikai települések: a Vintage 2025 becslés hivatalos számai', () => {
  const n = placeCount(), names = placeNames(), p25 = placeCol('p25'), p20 = placeCol('p20'), st = placeCol('st');
  assert.equal(n, 4477); assert.equal(names.length, n); assert.equal(p25.length, n); assert.equal(p20.length, n);
  assert.equal(placeTierCount(1), 387); assert.equal(placeTierCount(2), 1706); assert.equal(placeTierCount(3), 2384); assert.equal(placeProfiledCount(), 2093);
  let inc100 = 0, inc50 = 0, town50 = 0, places = 0, sumInc25 = 0, sumInc20 = 0; const geo = new Set<string>();
  for (let i = 0; i < n; i++) {
    if (i > 0) assert.ok(p25[i] <= p25[i - 1], `csökkenő sorrend sérül a(z) ${i}. sorban`);
    assert.equal(placeTier(i), p25[i] >= 100000 ? 1 : p25[i] >= 25000 ? 2 : 3);
    assert.ok(p25[i] >= 10000 && st[i] >= 0 && st[i] <= 50, 'legalább 10 000 fő, tagállamban vagy a fővárosi kerületben');
    assert.ok(placeKind(i) in PLACE_KIND_HU); assert.ok(names[i].length > 1 && !/ (city|town|village|borough|township|\(balance\))$/.test(names[i]), `utótag maradt: ${names[i]}`);
    const g = placeGeoid(i); assert.ok(/^\d{7}$/.test(g)); geo.add(g); assert.equal(placeIndexByGeoid(g), i);
    if (placeIsTown(i)) { if (p25[i] >= 50000) town50++; } else { places++; sumInc25 += p25[i]; sumInc20 += p20[i]; if (p25[i] >= 100000) inc100++; if (p25[i] >= 50000) inc50++; }
  }
  assert.equal(geo.size, n, 'a 7 jegyű kód egyedi');
  // kézzel a nyers sub-est2025.csv-ből számolva (SUMLEV 162, legalább 10 000 fő 2025-ben)
  assert.equal(places, 3224); assert.equal(inc100, 343); assert.equal(inc50, 824); assert.equal(town50, 158);
  assert.equal(sumInc25, 187460906); assert.equal(sumInc20, 182162929);
  assert.ok(p25[981] >= 50000 && p25[982] < 50000, 'az első 982 sor az 50 000 főnél népesebb egységek köre');
  // New York (162,36,…,51000): alap 8 805 594, 2025: 8 584 629; Los Angeles: 3 899 342 → 3 869 089; Frisco (TX): 200 531 → 236 955
  assert.equal(names[0], 'New York'); assert.equal(placeGeoid(0), '3651000'); assert.equal(p25[0], 8584629); assert.equal(p20[0], 8805594);
  assert.equal(st[0], NY); assert.equal(placeCol('cty')[0], C_KINGS); assert.equal(placeKind(0), 'c'); assert.equal(placeCol('code')[0], 51000);
  assert.equal(names[1], 'Los Angeles'); assert.equal(p25[1], 3869089); assert.equal(p20[1], 3899342); assert.equal(st[1], CA); assert.equal(placeCol('cty')[1], C_LA);
  const frisco = placeIndexByGeoid('4827684'); assert.equal(names[frisco], 'Frisco'); assert.equal(st[frisco], TX); assert.equal(p25[frisco], 236955); assert.equal(p20[frisco], 200531);
  // Hempstead town (061,36,059,…,34000): 795 734 fő, ebből a falvakon kívül 516 177; a legnépesebb town/township
  const hemp = placeIndexByGeoid('3634000'); assert.equal(names[hemp], 'Hempstead'); assert.equal(placeKind(hemp), 'N'); assert.ok(placeIsTown(hemp));
  assert.equal(p25[hemp], 795734); assert.equal(p20[hemp], 793316); assert.equal(placeCol('cty')[hemp], C_NASSAU); assert.equal(placeOwnPop()[hemp], 516177);
  // Niles township (IL): 109 978 fő, teljes egészében bejegyzett településeken; Lakewood township (NJ): nincs benne bejegyzett település
  const niles = placeIndexByGeoid('1753013'); assert.equal(st[niles], IL); assert.equal(placeKind(niles), 'T'); assert.equal(p25[niles], 109978); assert.equal(placeOwnPop()[niles], 0);
  const lakewood = placeIndexByGeoid('3438550'); assert.equal(st[lakewood], NJ); assert.equal(p25[lakewood], 143765); assert.equal(placeOwnPop()[lakewood], 143765);
  const own = placeOwnPop();
  for (let i = 0; i < n; i++) assert.ok(placeIsTown(i) ? own[i] >= 0 && own[i] <= p25[i] : own[i] === p25[i]);
  assert.equal(placeIndexByGeoid('0000000'), -1);
  // más sorokat ismétlő town/township egységek: 327 sor saját népessége a teljes felénél kisebb
  let ovl = 0; for (let i = 0; i < n; i++) if (placeIsOverlay(i)) { ovl++; assert.ok(placeIsTown(i) && own[i] < p25[i] / 2); } assert.equal(ovl, 327);
  assert.ok(placeIsOverlay(niles) && !placeIsOverlay(hemp) && !placeIsOverlay(lakewood) && !placeIsOverlay(0));
  // átnevezett sorok
  for (const [g, nm, k] of [['1571550', 'Honolulu', 'd'], ['2148006', 'Louisville', 'u'], ['4752006', 'Nashville', 'u'], ['1836003', 'Indianapolis', 'u'], ['0203000', 'Anchorage', 'u'], ['0236400', 'Juneau', 'u'], ['1608830', 'Boise', 'c'], ['3413045', 'Orange', 'T']] as const) {
    const i = placeIndexByGeoid(g); assert.ok(i >= 0, `hiányzik: ${nm}`); assert.equal(names[i], nm); assert.equal(placeKind(i), k);
  }
});

test('amerikai települések: vetített pontok a térkép rácsán', () => {
  const { x, y } = placeXY(), n = placeCount(), st = placeCol('st');
  assert.equal(x.length, n); assert.equal(y.length, n);
  // kézzel: a Gazetteer 2026 belső pontja az összetett Albers-vetülettel (független számolás), km
  const near = (i: number, ex: number, ey: number): void => { assert.ok(Math.abs(x[i] - ex) <= 0.026 && Math.abs(y[i] - ey) <= 0.026, `${placeNames()[i]}: ${x[i]}, ${y[i]} (várt ${ex}, ${ey})`); };
  near(0, 1828.371, -568.171);                               // New York: 40,662712 É, 73,938677 Ny
  near(placeIndexByGeoid('3634000'), 1855.934, -571.422);    // Hempstead town: 40,633959 É, 73,6091 Ny
  near(placeIndexByGeoid('0203000'), -1661.916, 1042.41);    // Anchorage: az alaszkai betétkeretben (0,35-szörös)
  near(placeIndexByGeoid('1571550'), -986.263, 1258.856);    // Honolulu: a hawaii betétkeretben
  let ak = 0, hi = 0;
  for (let i = 0; i < n; i++) {
    if (st[i] === AK) { ak++; assert.ok(x[i] < -1200 && y[i] > 600, 'alaszkai pont a bal alsó betétkeretben'); }
    else if (st[i] === HI) { hi++; assert.ok(x[i] > -1250 && x[i] < -600 && y[i] > 1100, 'hawaii pont a betétkeretben'); }
    else assert.ok(x[i] > -2400 && x[i] < 2300 && y[i] > -1560 && y[i] < 1400, `szárazföldi pont a vásznon: ${placeNames()[i]}`);
  }
  assert.equal(ak, 4, 'Anchorage, Juneau, Fairbanks, Wasilla'); assert.equal(hi, 1, 'Honolulu');
  // ha a térképcsomag is megvan: ugyanaz a rács, és a betétkeretes tagállamok pontjai a saját keretükben vannak
  const geoUrl = new URL('../data/usa/geo.json', import.meta.url);
  if (existsSync(geoUrl)) {
    const geo = JSON.parse(readFileSync(geoUrl, 'utf8')) as { transform: { scale: number[]; translate: number[] }; insets: { fips: string[]; poly: number[][] }[] };
    const inPoly = (px: number, py: number, poly: number[][]): boolean => {
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) c = !c; }
      return c;
    };
    for (let i = 0; i < n; i++) {
      const gx = (x[i] - geo.transform.translate[0]) / geo.transform.scale[0], gy = (y[i] - geo.transform.translate[1]) / geo.transform.scale[1];
      assert.ok(Math.abs(gx - Math.round(gx)) < 1e-6 && Math.abs(gy - Math.round(gy)) < 1e-6, 'a pont a térkép rácsán van');
      const fips = placeGeoid(i).slice(0, 2), own = geo.insets.find((f) => f.fips.includes(fips));
      if (own) assert.ok(inPoly(x[i], y[i], own.poly), `${placeNames()[i]} a saját betétkeretében`);
      else assert.ok(!geo.insets.some((f) => inPoly(x[i], y[i], f.poly)), `${placeNames()[i]} nem esik betétkeretbe`);
    }
  }
  // minden település pontja a térkép egy alakzatára esik; a 17 vízre eső Gazetteer-pont számított helyen áll, a fő megyében
  const cty = placeCol('cty'), cu = pieceUnits('cty'), est: string[] = [];
  for (let i = 0; i < n; i++) {
    const p = pieceAt(x[i], y[i]); assert.ok(p >= 0, `${placeNames()[i]} pontja szárazföldön van`);
    if (placePointEstimated(i)) { est.push(placeNames()[i]); assert.equal(cu[p], cty[i], `${placeNames()[i]} a fő megyéjében`); }
  }
  assert.equal(est.length, 17); for (const s of ['San Francisco', 'Boston', 'Corpus Christi', 'Santa Monica', 'Hull']) assert.ok(est.includes(s), s);
  const [flon, flat] = unproject(x[placeIndexByGeoid('0667000')], y[placeIndexByGeoid('0667000')]); assert.ok(flon > -122.52 && flon < -122.36 && flat > 37.7 && flat < 37.82, 'San Francisco a félszigeten');
  // Los Angeles New Yorktól nyugatra és délre, Chicago a kettő között, Seattle mindtől északra
  const la = 1, chi = placeIndexByGeoid('1714000'), sea = placeIndexByGeoid('5363000');
  assert.ok(x[la] < x[chi] && x[chi] < x[0] && y[la] > y[0] && y[sea] < y[la] && y[sea] < y[chi]);
});

test('amerikai települések: társadalmi kép (ACS 2020–2024) és pénzügyek (2022)', () => {
  const n12 = placeProfiledCount(), names = placeNames();
  for (const k of PROFILE) assert.equal(placeProfile(k).length, n12);
  // New York, kézzel a nyers ACS-táblákból: B03002 (8 483 844 fő; 2 627 063 fehér, 1 730 658 fekete, 2 420 122 spanyol ajkú,
  // 1 240 270 ázsiai), B15003 (6 084 747 fő 25+; 1 457 538 + 1 076 023 diplomás), B19013 (80 483 $), C17002 (1 494 379 / 8 345 104), B01001 (1 404 296 fő 65+)
  assert.deepEqual(PROFILE.map((k) => placeProfile(k)[0]), [310, 204, 285, 146, 416, 80483, 179, 166]);
  assert.equal(placeProfile('inc')[placeIndexByGeoid('3634000')], 141243);                    // Hempstead town, B19013
  assert.equal(placeProfile('inc')[placeIndexByGeoid('0643280')], 250001);                    // Los Altos: a forrás felső kódja
  let missing = 0;
  for (let i = 0; i < n12; i++) {
    const v = PROFILE.map((k) => placeProfile(k)[i]);
    if (v[0] === -1) { missing++; assert.ok(v.every((x) => x === -1)); assert.ok(['St. George', 'Mulberry'].includes(names[i])); continue; }
    for (const [j, x] of v.entries()) assert.ok(j === 5 ? x >= 20000 && x <= 250001 : x >= 0 && x <= 1000, `${names[i]} ${PROFILE[j]} = ${x}`);
    assert.ok(v[0] + v[1] + v[2] + v[3] <= 1001, `${names[i]}: a négy csoport együtt legfeljebb 100 %`);
  }
  assert.equal(missing, 2, 'két új városnak (St. George LA, Mulberry GA) még nincs ACS-képe');
  // pénzügyek: New York adóssága 127 158 571 ezer $ (nyers egységfájl, 49U tétel) / 8 362 665 fő = 15 206 $; Los Angeles 37 323 309 / 3 833 523 = 9736 $
  assert.equal(placeFinanceYear(), 2022);
  const rev = placeFinance('rev'), exp = placeFinance('exp'), debt = placeFinance('debt');
  assert.equal(debt[0], 15206); assert.equal(debt[1], 9736); assert.equal(placeFinanceQuality(0), 1);
  // New York általános bevétele: 119 636 608 + a más helyi önkormányzattól kapott 1 295 169 (D89 tétel) ezer $ → 14 461 $/fő; közvetlen általános kiadása 119 810 350 ezer $ → 14 327 $/fő
  assert.equal(rev[0], 14461); assert.equal(exp[0], 14327);
  // Hempstead town: (500 191 + 90 399) ezer $ / 789 661 fő = 748 $; kiadás 702 018 ezer $ → 889 $
  assert.equal(rev[placeIndexByGeoid('3634000')], 748); assert.equal(exp[placeIndexByGeoid('3634000')], 889);
  const q = [0, 0, 0];
  for (let i = 0; i < n12; i++) {
    const k = placeFinanceQuality(i); q[k]++;
    if (k === 0) assert.ok(rev[i] === -1 && exp[i] === -1 && debt[i] === -1); else assert.ok(rev[i] > 0 && exp[i] > 0 && debt[i] >= -1 && rev[i] < 30000 && exp[i] < 30000 && debt[i] < 30000, `${names[i]}: ${rev[i]}`);
  }
  // adat nélkül: 10 egységnek nincs sora a forrásban (új városok, indianai townshipek), 39-nek hibás a rekordja: egyik oldala nulla
  // (pl. New Rochelle: csak adósságtételek), vagy a bevétele és a kiadása több mint háromszorosan eltér (pl. Old Bridge, NJ)
  assert.deepEqual(q, [49, 1782, 262]);
  assert.equal(placeFinanceQuality(placeIndexByGeoid('3650617')), 0); assert.equal(placeFinanceQuality(placeIndexByGeoid('3454705')), 0);
  assert.equal(placeFinanceQuality(placeCount() - 1), 0, 'a T3 soroknak nincs pénzügyi adata');
  // Niles township (IL): a forrás negatív adósságot közöl → hiányzó érték, a többi oszlop megvan
  const niles = placeIndexByGeoid('1753013'); assert.equal(debt[niles], -1); assert.equal(placeFinanceQuality(niles), 1); assert.equal(rev[niles], 34);
  // Houma (LA): a Terrebonne egyházmegyei összevont kormányzat bevétele (521 804 + 11 102 ezer $) az egyházmegye népességére (104 798) vetítve
  assert.equal(rev[placeIndexByGeoid('2236255')], 5085); assert.equal(exp[placeIndexByGeoid('2236255')], 5847);
});

test('amerikai iskolarendszerek: F-33, 2024-es pénzügyi év', () => {
  const n = schoolCount(), names = schoolNames(), enr = schoolCol('enr'), rev = schoolCol('rev'), cur = schoolCol('cur'), st = schoolCol('st'), cty = schoolCol('cty');
  assert.equal(n, 876); assert.equal(names.length, n); assert.equal(schoolYear(), 2024);
  assert.equal(sum(enr), 25175628); assert.equal(enr[n - 1], 10005);
  // kézzel a nyers elsec24t.txt-ből: tanulólétszám, összes bevétel (ezer $) / tanulólétszám, PPCSTOT
  assert.equal(names[0], 'New York City School District'); assert.equal(enr[0], 845509); assert.equal(rev[0], 46477); assert.equal(cur[0], 35796);
  assert.equal(st[0], NY); assert.equal(cty[0], C_NEWYORK); assert.equal(schoolType(0), 2);
  assert.equal(names[1], 'Los Angeles Unified School District'); assert.equal(enr[1], 419929); assert.equal(rev[1], 33925); assert.equal(cur[1], 25643); assert.equal(schoolType(1), 5);
  const hou = names.indexOf('Houston Independent School District'); assert.equal(enr[hou], 184109); assert.equal(rev[hou], 17100); assert.equal(cur[hou], 13950); assert.equal(cty[hou], C_HARRIS);
  const ffx = names.indexOf('Fairfax County Schools'); assert.equal(enr[ffx], 180714); assert.equal(rev[ffx], 21590); assert.equal(cur[ffx], 20064); assert.equal(st[ffx], VA); assert.equal(cty[ffx], C_FAIRFAX); assert.equal(schoolType(ffx), 1);
  const types: Record<number, number> = {};
  for (let i = 0; i < n; i++) {
    if (i > 0) assert.ok(enr[i] <= enr[i - 1]);
    assert.ok(enr[i] >= 10000 && rev[i] > 5000 && rev[i] < 80000 && cur[i] > 5000 && cur[i] < 60000, `${names[i]}: ${rev[i]} / ${cur[i]}`);
    assert.ok(!/[A-Z]{5,}/.test(names[i]) && !names[i].includes('|') && !/ (SCH|DIST|CO|IND|UNIF)( |$)/i.test(names[i].replace(/ Co-/, ' ')), `kibontatlan név: ${names[i]}`);
    const t = schoolType(i); assert.ok(t in SCHOOL_TYPE_HU); types[t] = (types[t] ?? 0) + 1;
  }
  assert.deepEqual(types, { 0: 3, 1: 86, 2: 40, 3: 1, 5: 746 });
});

test('amerikai megyei összesítők: önkormányzatok száma, pénzügyei, létszáma', () => {
  const K: CountyAreaKey[] = ['co', 'mu', 'tw', 'sp', 'si', 'sdp'];
  const c = Object.fromEntries(K.map((k) => [k, countyAreaCol(k)])) as Record<CountyAreaKey, Float64Array>;
  for (const k of K) assert.equal(c[k].length, 3235);
  assert.deepEqual(countyAreaYears(), { count: 2026, fin: 2022, eo: 1992 });
  // országos összegek (a Census 2026-os egységjegyzéke): 3031 megye, 19 489 település, 16 173 township, 40 511 különleges körzet, 12 525 + 1275 iskolarendszer
  const pos = (a: Float64Array): number => { let s = 0; for (const v of a) if (v > 0) s += v; return s; };
  assert.deepEqual(K.map((k) => pos(c[k])), [3031, 19489, 16173, 40511, 12525, 1275]);
  // kézzel a nyers jegyzékből (Govt_Units_2026_Final.xlsx): Los Angeles megye 1 megye + 88 város, 175 különleges körzet, 93 + 1 iskolarendszer
  assert.deepEqual(K.map((k) => c[k][C_LA]), [1, 88, 0, 175, 93, 1]);
  assert.deepEqual(K.map((k) => c[k][C_COOK]), [1, 121, 28, 232, 152, 0]);
  assert.deepEqual(K.map((k) => c[k][C_AUTAUGA]), [1, 4, 0, 12, 1, 0]);
  // New York City egy megyei terület: a darabszámok New York megye során, a másik négy megyén −1, az egy főre jutó értékek azonosak
  assert.deepEqual(K.map((k) => c[k][C_NEWYORK]), [0, 1, 0, 2, 0, 4]);
  const own = countyAreaCol('own'), exp = countyAreaCol('exp'), emp = countyAreaCol('emp');
  for (const i of [C_BRONX, C_KINGS, C_QUEENS, C_RICHMOND]) {
    assert.deepEqual(K.map((k) => c[k][i]), [-1, -1, -1, -1, -1, -1]); assert.equal(countyAreaHost(i), C_NEWYORK);
    assert.equal(own[i], own[C_NEWYORK]); assert.equal(exp[i], exp[C_NEWYORK]); assert.equal(emp[i], emp[C_NEWYORK]);
  }
  assert.equal(countyAreaHost(C_NEWYORK), C_NEWYORK); assert.equal(countyAreaHost(C_LA), C_LA); assert.equal(countyAreaHost(C_KALAWAO), -1); assert.equal(countyAreaHost(C_PR_FIRST), -1);
  // Autauga megye (AL), kézzel a nyers egységfájlból: adók 66 936 + díjak 13 627 + egyéb 6051 ezer $ = 86 614 ezer $; 59 755 fő (2022) → 1449 $/fő
  assert.equal(own[C_AUTAUGA], 1449);
  const q = [0, 0, 0], e = [0, 0, 0]; let noArea = 0;
  for (let i = 0; i < 3235; i++) {
    const k = countyAreaFinanceQuality(i), ke = countyAreaEmploymentQuality(i); q[k]++; e[ke]++;
    assert.equal(k === 0, own[i] === -1); assert.equal(own[i] === -1, exp[i] === -1); assert.equal(ke === 0, emp[i] === -1);
    if (countyAreaHost(i) === -1) { noArea++; assert.ok(own[i] === -1 && emp[i] === -1 && c.co[i] === -1); }
    if (ke !== 0) assert.ok(emp[i] >= 5 && emp[i] < 5000, `megye ${i}: ${emp[i]}`);
    if (k !== 0) assert.ok(own[i] >= 100 && own[i] < 80000 && exp[i] >= 300 && exp[i] < 80000, `megye ${i}: ${own[i]} / ${exp[i]}`);
  }
  assert.equal(noArea, 92, 'Kalawao megye, Puerto Rico 78 községe és a szigetterületek 13 egysége');
  // létszám nélkül: a fenti 92 sor és 14 terület (5: a megyei önkormányzat rekordjában nincs teljes munkaidős alkalmazott;
  // 9: üres egy a népesség legalább tizedét adó település rekordja); 502 területen a létszám legalább fele a Census imputálása
  assert.deepEqual(e, [92 + 14, 3235 - 92 - 14 - 502, 502]);
  // Autauga megye, kézzel a nyers létszámfájlból (22empst.txt, 14 egység): megye 171 + Prattville 361 + Autaugaville 14 + iskolakörzet 1082
  // + kilenc különleges körzet 52 = 1680 teljes munkaidős alkalmazott / 59 755 fő → 281; ebből G jelzővel imputált 171 + 1082 + 5 + 19 = 1277 → becslés
  assert.equal(emp[C_AUTAUGA], 281); assert.equal(countyAreaEmploymentQuality(C_AUTAUGA), 2);
  assert.equal(emp[C_LA], 350); assert.equal(countyAreaEmploymentQuality(C_LA), 1); assert.equal(emp[C_NEWYORK], 510); assert.equal(countyAreaEmploymentQuality(C_KINGS), 1);
  // Jackson megye (OH, 39079): a megyei önkormányzat rekordjában 0 teljes munkaidős (és 7 részmunkaidős) alkalmazott áll → nincs dokumentált létszám
  assert.equal(emp[C_JACKSON_OH], -1); assert.equal(countyAreaEmploymentQuality(C_JACKSON_OH), 0); assert.ok(c.co[C_JACKSON_OH] === 1);
  // pénzügyi összeg nélkül: a fenti 92 sor és 176 terület, ahol a megyei önkormányzat rekordja hibás vagy hiányzik (120), egy nagy
  // település rekordja hiányos (48), vagy a terület bevétele és kiadása több mint kétszeresen eltér (8);
  // 182 terület bevételének többsége többségében imputált egységektől származik
  assert.deepEqual(q, [92 + 176, 3235 - 92 - 176 - 182, 182]);
  assert.equal(own[C_KALAWAO], -1); assert.equal(own[C_PR_FIRST], -1); assert.ok(own[C_DC] > 10000, 'a fővárosi kerület tagállami feladatokat is ellát');
  assert.equal(countyAreaFinanceQuality(C_AUTAUGA), 1); assert.equal(countyAreaFinanceQuality(C_NEWYORK), 1); assert.equal(countyAreaFinanceQuality(C_KINGS), 1);
  // Mahoning megye (OH, 39099): a megyei önkormányzat rekordjában csak (imputált) bevételi tételek vannak → nincs dokumentált összeg, a létszám megvan
  assert.equal(countyAreaFinanceQuality(C_MAHONING), 0); assert.equal(own[C_MAHONING], -1); assert.ok(emp[C_MAHONING] > 100);
});

test('amerikai megyei összesítők: választott tisztségviselők 1992-ben', () => {
  const E: CountyAreaKey[] = ['eoC', 'eoM', 'eoT', 'eoS', 'eoD'];
  const row = (i: number): number[] => E.map((k) => countyAreaCol(k)[i]);
  // kézzel a nyers munkafüzetből (3_Govt_Org_Elected_Officials.xls, 26. tábla, 1992)
  assert.deepEqual(row(C_AUTAUGA), [10, 20, 0, 6, 0]); assert.equal(countyElected92(C_AUTAUGA), 36);
  assert.deepEqual(row(C_LA), [435, 530, 0, 488, 311]); assert.equal(countyElected92(C_LA), 1764);
  assert.deepEqual(row(C_COOK), [28, 1388, 261, 5199, 922]); assert.equal(countyElected92(C_COOK), 7798);
  assert.deepEqual(row(C_HARRIS), [57, 193, 0, 175, 2162]);
  assert.deepEqual(row(C_DC), [0, 348, 0, 0, 0]); assert.deepEqual(row(C_NEWYORK), [0, 336, 0, 0, 0]);
  let have = 0, total = 0;
  for (let i = 0; i < 3235; i++) { const t = countyElected92(i); if (t >= 0) { have++; total += t; } else assert.deepEqual(row(i), [-1, -1, -1, -1, -1]); }
  assert.equal(have, 3121); assert.equal(total, 484774);
  // Connecticut régi megyéi nem vihetők át a mai tervezési régiókra: megyei sor nincs, a tagállami összeg megvan
  assert.equal(countyElected92(C_CT_FIRST), -1); assert.equal(countyElected92(C_KINGS), -1);
  const stKeys = ['c', 'm', 't', 's', 'd'] as const;
  assert.deepEqual(stKeys.map((k) => stateElected92(k)[AL]), [768, 2694, 0, 422, 65]);
  assert.deepEqual(stKeys.map((k) => stateElected92(k)[CT]), [0, 707, 5971, 152, 1984]);
  assert.equal(stateElected92('c')[PR], -1); assert.equal(stateElected92('m')[HI], 11);
  // országos összeg a forrás szerint: 493 830 (megye 58 818, település 135 531, township 126 958, iskolakörzet 88 434, különleges körzet 84 089)
  assert.deepEqual(stKeys.map((k) => stateElected92(k).reduce((a, b) => a + Math.max(b, 0), 0)), [58818, 135531, 126958, 88434, 84089]);
});
