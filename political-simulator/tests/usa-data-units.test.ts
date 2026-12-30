import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CD_VOTING, PROFILE_KEYS, UNIT_LEVELS, cdDelegateRow, cdIsDelegate, cdLabels, cdNumbers, centroidLat, centroidLon, countyCbsa, countyGrowth, countyKind, countyKindIndex,
  countyKinds, countyMigration, countyNatural, countyPop2025, countyShortNames, landKm2, pop2020, profileColumn, profileFlags, profileOf, profileSource, profileStatus,
  redrawnShare, sldCodes, stateBase2020, stateComponent, stateComponentYears, stateEstimate, stateEstimateYears, stateIndex, stateUnits, unitCount, unitGeoids, unitNames, unitRange,
  unitRow, unitStates, unitsMeta, urbanShare,
} from '../src/usa/pack-units.ts';
import type { ProfileKey, UnitLevel } from '../src/usa/pack-units.ts';

const sum = (a: ArrayLike<number>, keep: (i: number) => boolean = () => true): number => { let s = 0; for (let i = 0; i < a.length; i++) if (keep(i)) s += a[i]; return s; };
const S = stateUnits(), by = (usps: string): number => stateIndex(usps);
const row = (lv: UnitLevel, geoid: string): number => { const i = unitRow(lv, geoid); assert.ok(i >= 0, `nincs ilyen egység: ${lv} ${geoid}`); return i; };
const pick = (lv: UnitLevel, geoid: string, keys: ProfileKey[]): number[] => { const p = profileOf(lv, row(lv, geoid)); return keys.map((k) => p[k]); };
const ALL: ProfileKey[] = PROFILE_KEYS.filter((k) => k !== 'dens');

test('amerikai területi egységek: méret, fejléc, státuszok', () => {
  const bytes = readFileSync(new URL('../data/usa/units.json', import.meta.url)).length;
  assert.ok(bytes <= 780000, `units.json ${bytes} bájt, a keret 780 000`);
  const m = unitsMeta();
  assert.equal(m.v, 1); assert.equal(m.asOf, '2026-12-30');
  assert.equal(m.sources.length, 12);
  assert.deepEqual(m.sources.filter((s) => s.kind !== 'official').map((s) => [s.id, s.kind]), [['wp-terr', 'tertiary']]);
  assert.ok(m.sources.filter((s) => s.kind === 'official').every((s) => s.pub === 'U.S. Census Bureau' && s.url.startsWith('https://www2.census.gov/')));
  assert.ok(m.sources.every((s) => s.got >= '2026-12-01' && s.got <= m.asOf && s.lic.length > 5));
  assert.ok(Object.values(m.status).every((s) => s === 'doc' || s === 'mixed' || s === 'edit'));
  assert.deepEqual(Object.entries(m.status).filter(([, s]) => s === 'edit').map(([k]) => k), ['st.hu'], 'a magyar névalak szerkesztői, nem forrásadat');
  assert.deepEqual(Object.entries(m.status).filter(([, s]) => s === 'mixed').map(([k]) => k), ['st.cap', 'cd.p', 'sldu.p', 'sldl.p']);
});

test('amerikai területi egységek: sorok száma, azonosítók, tagállami hozzárendelés', () => {
  assert.deepEqual(UNIT_LEVELS.map((lv) => unitCount(lv)), [56, 3235, 441, 1958, 4873]);
  assert.equal(CD_VOTING, 435);
  for (const lv of UNIT_LEVELS) {
    const g = unitGeoids(lv), n = unitNames(lv), st = unitStates(lv);
    assert.equal(g.length, unitCount(lv)); assert.equal(n.length, g.length); assert.equal(st.length, g.length); assert.equal(pop2020(lv).length, g.length);
    assert.equal(new Set(g).size, g.length, `${lv}: ismétlődő GEOID`);
    for (let i = 0; i < g.length; i += 97) { assert.equal(unitRow(lv, g[i]), i); assert.equal(g[i].slice(0, 2), S[st[i]].fips); assert.ok(n[i].length > 2); }
    assert.equal(unitRow(lv, 'nincs'), -1);
  }
  assert.equal(unitGeoids('st').join(' ').slice(0, 20), '01 02 04 05 06 08 09');
  // a megyék, a szavazati jogú körzetek és a tagállami körzetek tagállamonként összefüggő tartományok
  assert.deepEqual(unitRange('cty', by('CT')), [309, 318]); assert.deepEqual(unitRange('cd', by('CA')), [21, 73]); assert.deepEqual(unitRange('st', 5), [5, 6]);
  const count = (lv: UnitLevel, u: string): number => { const [a, b] = unitRange(lv, by(u)); return b - a; };
  assert.deepEqual(['AL', 'CT', 'GA', 'TX', 'VA', 'LA', 'AK', 'PR', 'AS', 'GU', 'MP', 'VI', 'DC'].map((u) => count('cty', u)), [67, 9, 159, 254, 133, 64, 30, 78, 5, 1, 4, 3, 1]);
  assert.deepEqual(['CA', 'TX', 'FL', 'NY', 'WY', 'DC', 'PR'].map((u) => count('cd', u)), [52, 38, 28, 26, 1, 0, 0]);
  assert.deepEqual(['NE', 'DC', 'MN', 'NH', 'PR', 'VT', 'GU'].map((u) => count('sldu', u)), [49, 8, 67, 24, 8, 16, 0]);
  assert.deepEqual(['NE', 'DC', 'MN', 'NH', 'PR', 'VT', 'PA'].map((u) => count('sldl', u)), [0, 0, 134, 164, 40, 109, 203]);
});

test('amerikai tagállamok: népesség 2020, becslések 2020–2026, népmozgalom', () => {
  const p = pop2020('st'), is51 = (i: number): boolean => S[i].kind !== 'terr';
  assert.equal(sum(p, is51), 331449281, 'az 50 tagállam és a főváros 2020-as népessége');
  assert.equal(sum(p, (i) => is51(i) || S[i].usps === 'PR'), 334735155, 'Puerto Ricóval');
  assert.equal(sum(p), 334735155 + 338021, 'a négy szigetterülettel');
  // kézzel a forrásokból: 2020-as népszámlálás (PL 94-171) és a szigetterületi népszámlálás
  assert.deepEqual(['CA', 'TX', 'WY', 'DC', 'PR', 'GU', 'VI', 'AS', 'MP'].map((u) => p[by(u)]), [39538223, 29145505, 576851, 689545, 3285874, 153836, 87146, 49710, 47329]);
  assert.deepEqual(stateEstimateYears(), [2020, 2021, 2022, 2023, 2024, 2025, 2026]);
  assert.equal(sum(stateEstimate(2026), is51), 342294771, 'Vintage 2026: az Egyesült Államok 2026. július 1-jei népessége');
  // kézzel a nyers fájlból (NST-EST2026-ALLDATA.csv, California és Puerto Rico sora)
  const ca = by('CA'), pr = by('PR');
  assert.equal(stateBase2020()[ca], 39555659);
  assert.deepEqual(stateEstimateYears().map((y) => stateEstimate(y)[ca]), [39528320, 39148234, 39118823, 39158585, 39323281, 39319010, 39190157]);
  assert.deepEqual(stateEstimateYears().map((y) => stateEstimate(y)[pr]), [3281591, 3262731, 3220148, 3203794, 3202475, 3183692, 3175130]);
  assert.deepEqual(stateComponentYears(), [2021, 2022, 2023, 2024, 2025, 2026]);
  assert.deepEqual(stateComponentYears().map((y) => stateComponent('births', y)[ca]), [412527, 424076, 410391, 401003, 399540, 388439]);
  assert.deepEqual(stateComponentYears().map((y) => stateComponent('deaths', y)[ca]), [344778, 318089, 303123, 289811, 289598, 279404]);
  assert.deepEqual(stateComponentYears().map((y) => stateComponent('intl', y)[ca]), [46001, 205894, 277463, 296272, 111938, -59737]);
  assert.deepEqual(stateComponentYears().map((y) => stateComponent('dom', y)[ca]), [-477708, -337814, -345724, -242818, -226903, -178820]);
  assert.equal(stateComponent('intl', 2026)[pr], 5249); assert.ok(Number.isNaN(stateComponent('dom', 2026)[pr]), 'Puerto Rico belföldi vándorlását a forrás nem közli');
  // a szigetterületeknek csak 2020-as népszámlálási adatuk van
  for (const u of ['AS', 'GU', 'MP', 'VI']) { assert.ok(Number.isNaN(stateEstimate(2026)[by(u)])); assert.ok(Number.isNaN(stateBase2020()[by(u)])); assert.ok(Number.isNaN(stateComponent('births', 2021)[by(u)])); }
  assert.throws(() => stateEstimate(2019)); assert.throws(() => stateComponent('births', 2020));
  // az évek közötti változás az összetevők összege (a forrás maradéktagja nélkül legfeljebb néhány ezer fő az eltérés)
  for (let i = 0; i < 51; i++) if (is51(i)) for (const y of stateComponentYears()) {
    const d = stateEstimate(y)[i] - stateEstimate(y - 1)[i], c = stateComponent('births', y)[i] - stateComponent('deaths', y)[i] + stateComponent('intl', y)[i] + stateComponent('dom', y)[i];
    assert.ok(Math.abs(d - c) <= 20000, `${S[i].usps} ${y}: változás ${d}, összetevők ${c}`);
  }
});

test('amerikai tagállamok: nevek, jogállás, belépés, főváros, körzet', () => {
  assert.equal(S.length, 56);
  assert.deepEqual([S.filter((s) => s.kind === 'state').length, S.filter((s) => s.kind === 'dc').length, S.filter((s) => s.kind === 'terr').length], [50, 1, 5]);
  assert.equal(S.map((s) => s.usps).join(''), 'ALAKAZARCACOCTDEDCFLGAHIIDILINIAKSKYLAMEMDMAMIMNMSMOMTNENVNHNJNMNYNCNDOHOKORPARISCSDTNTXUTVTVAWAWVWIWYASGUMPPRVI');
  // magyar név csak ott tér el az angoltól, ahol bevett magyar alak van
  assert.deepEqual(S.filter((s) => s.hu !== s.name).map((s) => `${s.usps}:${s.hu}`), ['AK:Alaszka', 'CA:Kalifornia', 'DC:Columbia kerület', 'NM:Új-Mexikó', 'NC:Észak-Karolina', 'ND:Észak-Dakota',
    'SC:Dél-Karolina', 'SD:Dél-Dakota', 'WV:Nyugat-Virginia', 'AS:Amerikai Szamoa', 'MP:Északi-Mariana-szigetek', 'VI:Amerikai Virgin-szigetek']);
  assert.equal(S[by('PA')].hu, 'Pennsylvania'); assert.equal(S[by('06')].name, 'California'); assert.equal(stateIndex('ZZ'), -1);
  // belépési napok (Census Bureau, Guide to State and Local Census Geography): 50 tagállam, a többi null
  const adm = S.filter((s) => s.admitted).sort((a, b) => (a.admitted! < b.admitted! ? -1 : 1));
  assert.equal(adm.length, 50); assert.ok(adm.every((s) => s.kind === 'state' && /^\d{4}-\d\d-\d\d$/.test(s.admitted!)));
  assert.deepEqual([adm[0].usps, adm[0].admitted, adm[49].usps, adm[49].admitted], ['DE', '1787-12-07', 'HI', '1959-08-21']);
  assert.deepEqual(['PA', 'NY', 'OH', 'TX', 'CA', 'WV', 'ND', 'SD', 'AK'].map((u) => S[by(u)].admitted), ['1787-12-12', '1788-07-26', '1803-03-01', '1845-12-29', '1850-09-09', '1863-06-20', '1889-11-02', '1889-11-02', '1959-01-03']);
  // fővárosok: 50 tagállam és Puerto Rico hivatalos forrásból, a négy szigetterület harmadlagos forrásból, Columbia kerületnél nincs adat
  assert.deepEqual(['CA', 'NY', 'FL', 'TX', 'LA', 'MN', 'SD', 'PR'].map((u) => S[by(u)].capital), ['Sacramento', 'Albany', 'Tallahassee', 'Austin', 'Baton Rouge', 'St. Paul', 'Pierre', 'San Juan']);
  assert.deepEqual(['AS', 'GU', 'MP', 'VI'].map((u) => S[by(u)].capital), ['Pago Pago', 'Hagåtña', 'Saipan', 'Charlotte Amalie']);
  assert.deepEqual([S.filter((s) => s.capitalSrc === 'doc').length, S.filter((s) => s.capitalSrc === 'tertiary').length, S.filter((s) => s.capitalSrc === null).map((s) => s.usps).join()], [51, 4, 'DC']);
  assert.equal(S[by('DC')].capital, null);
  // népszámlálási körzetek és régiók
  const div = new Array<number>(10).fill(0); for (const s of S) div[s.division]++;
  assert.deepEqual(div, [5, 6, 3, 5, 7, 9, 4, 4, 8, 5]);
  assert.deepEqual(['ME', 'NY', 'OH', 'IA', 'DC', 'AL', 'TX', 'UT', 'HI', 'PR'].map((u) => [S[by(u)].division, S[by(u)].region]), [[1, 1], [2, 1], [3, 2], [4, 2], [5, 3], [6, 3], [7, 3], [8, 4], [9, 4], [0, 0]]);
  // szárazföldi terület (TIGER 2026, km²): Alaszka 1 479 893,38; Columbia kerület 158,32; Rhode Island 2 677,77
  const a = landKm2('st'); assert.deepEqual([a[by('AK')], a[by('DC')], a[by('RI')]], [1479893.38, 158.32, 2677.77]);
  assert.ok(Math.abs(centroidLon('st')[by('CA')] + 119.571) < 1e-9 && Math.abs(centroidLat('st')[by('CA')] - 37.163) < 1e-9);
  assert.ok(centroidLon('st')[by('GU')] > 144 && centroidLat('st')[by('AS')] < 0);
  // városi népesség aránya (2020): Kalifornia 94,2 %, Vermont 35,1 %, Maine 38,6 %
  assert.deepEqual(['CA', 'VT', 'ME'].map((u) => urbanShare('st')[by(u)]), [942, 351, 386]);
});

test('amerikai megyék: nevek, típusok, megyei kormányzat', () => {
  const n = unitNames('cty'), name = (g: string): string => n[row('cty', g)];
  assert.deepEqual(['01001', '06037', '09110', '72127', '24510', '02020', '22071', '11001', '66010', '78030', '32510', '02063', '69110', '60010'].map(name), ['Autauga County', 'Los Angeles County',
    'Capitol Planning Region', 'San Juan Municipio', 'Baltimore city', 'Anchorage Municipality', 'Orleans Parish', 'District of Columbia', 'Guam', 'St. Thomas Island', 'Carson City', 'Chugach Census Area',
    'Saipan Municipality', 'Eastern District']);
  assert.equal(countyShortNames()[row('cty', '35013')], 'Doña Ana');
  // Connecticut: a 9 tervezési régió, a régi megyék nélkül; Alaszka: a 2019-ben kettévált Valdez–Cordova helyett Chugach és Copper River
  assert.deepEqual(unitGeoids('cty').filter((g) => g.startsWith('09')), ['09110', '09120', '09130', '09140', '09150', '09160', '09170', '09180', '09190']);
  assert.equal(unitRow('cty', '09001'), -1); assert.equal(unitRow('cty', '02261'), -1); assert.ok(unitRow('cty', '02066') > 0);
  // megyei kormányzat: a 2026-os kormányzati egységfelmérés 3 031 megyei kormányzata; 113 egységnek nincs; 91 egységre (Puerto Rico, szigetterületek) a felmérés nem terjed ki
  const kinds = countyKinds(), k = countyKindIndex(); let yes = 0, no = 0, unknown = 0;
  for (const x of k) { const g = kinds[x].gov; if (g === true) yes++; else if (g === false) no++; else unknown++; }
  assert.deepEqual([yes, no, unknown], [3031, 113, 91]);
  const gov = (g: string): boolean | null => countyKind(row('cty', g)).gov;
  assert.deepEqual(['01001', '13101', '25001', '02020', '24510', '36061', '36047', '15005', '15003', '44001', '09110', '11001', '22071', '72127', '66010'].map(gov),
    [true, true, true, false, false, false, false, false, false, false, false, false, false, null, null]);
  assert.deepEqual([countyKind(row('cty', '24510')).lsad, countyKind(row('cty', '24510')).classfp, countyKind(row('cty', '24510')).hu], ['25', 'C7', 'megyétől független város']);
  assert.deepEqual([countyKind(row('cty', '02063')).funcstat, countyKind(row('cty', '09110')).lsad, countyKind(row('cty', '72127')).funcstat], ['S', 'PL', 'A']);
  const byLsad = new Map<string, number>(); for (const x of k) byLsad.set(kinds[x].lsad, (byLsad.get(kinds[x].lsad) ?? 0) + 1);
  assert.deepEqual([...byLsad].sort(), [['00', 5], ['03', 4], ['04', 13], ['05', 11], ['06', 2999], ['07', 3], ['10', 3], ['12', 6], ['13', 78], ['15', 64], ['25', 40], ['PL', 9]]);
});

test('amerikai megyék: népesség, becslés, változás, városi arány, térség', () => {
  const p = pop2020('cty'), st = unitStates('cty'), sp = pop2020('st');
  // a megyék 2020-as népessége tagállamonként kiadja a tagállamét
  const tot = new Float64Array(56); for (let i = 0; i < p.length; i++) tot[st[i]] += p[i];
  for (let i = 0; i < 56; i++) assert.equal(tot[i], sp[i], `${S[i].usps}: megyék összege`);
  // kézzel: 2020-as népszámlálás
  assert.deepEqual(['06037', '17031', '48201', '48301', '15005', '01001', '66010', '60030'].map((g) => p[row('cty', g)]), [10014009, 5275541, 4731145, 64, 82, 58805, 153836, 0]);
  const p25 = countyPop2025(), is51 = (i: number): boolean => S[st[i]].kind !== 'terr';
  assert.equal(sum(p25, is51), 341784857, 'Vintage 2025: az 50 tagállam és a főváros megyéinek összege');
  assert.equal(sum(p25, (i) => S[st[i]].usps === 'PR'), 3184835, 'Puerto Rico községei 2025-ben');
  let missing = 0; for (let i = 0; i < p25.length; i++) if (Number.isNaN(p25[i])) { missing++; assert.ok(['AS', 'GU', 'MP', 'VI'].includes(S[st[i]].usps)); }
  assert.equal(missing, 13, 'a 13 szigetterületi egységnek nincs becslése');
  // kézzel a nyers fájlból (co-est2025-alldata.csv, Autauga megye): bázis 58 805, 2025: 61 920, születés 3 781, halálozás 3 360, vándorlás 359 + 2 285
  const a = row('cty', '01001');
  assert.deepEqual([p25[a], countyGrowth()[a], countyNatural()[a], countyMigration()[a], urbanShare('cty')[a], countyCbsa()[a]], [61920, 53, 7, 45, 593, 33860]);
  const sj = row('cty', '72127'); assert.equal(p25[sj], 329737); assert.equal(countyGrowth()[sj], -37); assert.ok(Number.isNaN(countyNatural()[sj]) && Number.isNaN(countyMigration()[sj]));
  const gu = row('cty', '66010'); assert.ok(Number.isNaN(countyGrowth()[gu]) && Number.isNaN(p25[gu])); assert.equal(urbanShare('cty')[gu], 890);   // 136 876 / 153 836
  let nat = 0, cbsa = 0; const cb = countyCbsa(); for (let i = 0; i < p.length; i++) { if (Number.isNaN(countyNatural()[i])) nat++; if (cb[i] > 0) cbsa++; assert.ok(cb[i] === 0 || (cb[i] >= 10000 && cb[i] < 50000)); }
  assert.deepEqual([nat, cbsa], [91, 1915]);
  // a városi arány csak a két lakatlan szigeten hiányzik (nulla népesség)
  for (let i = 0; i < p.length; i++) { const u = urbanShare('cty')[i]; assert.ok(p[i] === 0 ? Number.isNaN(u) : u >= 0 && u <= 1000, unitGeoids('cty')[i]); const g = countyGrowth()[i]; assert.ok(Number.isNaN(g) || (g > -300 && g < 500)); }
  // terület, sűrűség, belső pont
  const km = landKm2('cty'); assert.deepEqual([km[row('cty', '06071')], km[row('cty', '36061')]], [51977.01, 58.68]);   // San Bernardino, New York megye (TIGER 2026)
  assert.ok(Math.abs(profileColumn('cty', 'dens')[row('cty', '36061')] - 1694251 / km[row('cty', '36061')]) < 1e-6);
  assert.ok(Math.abs(centroidLon('cty')[a] + 86.646) < 1e-9 && Math.abs(centroidLat('cty')[a] - 32.532) < 1e-9);
  for (let i = 0; i < p.length; i += 13) { assert.ok(centroidLat('cty')[i] > -15 && centroidLat('cty')[i] < 72); assert.ok(km[i] >= 0); }
});

test('profilvektor: dokumentált ACS-értékek kézi ellenőrzéssel', () => {
  // Alabama, az ACS 2020–2024 tagállami sorából kézzel: népesség 5 086 768; 0–17 éves 1 130 725; 65+ 904 259; nem spanyol ajkú fehér 3 224 860;
  // fekete 1 302 911; spanyol ajkú 284 135; ázsiai 73 353; őslakos 13 274; 25+ 3 473 706, ebből felsőfokú 985 483; medián életkor 39,3; medián jövedelem 63 999
  assert.deepEqual(pick('st', '01', ['u18', 'a65', 'age', 'nhw', 'blk', 'his', 'asn', 'ain', 'ba', 'inc']), [222, 178, 393, 634, 256, 56, 14, 3, 284, 63999]);
  // mediánok a nyers táblákból (B19013, B01002): Kalifornia, Autauga megye, Los Angeles megye, CA-12, Wyoming egyetlen körzete, Vermont Addison-1
  assert.deepEqual(pick('st', '06', ['inc', 'age']), [99122, 379]);
  assert.deepEqual(pick('cty', '01001', ['inc', 'age']), [72481, 390]);
  assert.deepEqual(pick('cty', '06037', ['inc', 'age']), [90112, 382]);
  assert.deepEqual(pick('cd', '0612', ['inc', 'age']), [108648, 380]);
  assert.deepEqual(pick('cd', '5600', ['inc', 'age']), [76176, 391]);
  assert.deepEqual(pick('sldl', '50A-1', ['inc', 'age']), [92027, 291]);
  // az egyetlen körzetű tagállam körzetének profilja a tagállaméval azonos; Puerto Rico és a főváros küldötti körzete szintén
  for (const u of ['WY', 'VT', 'AK', 'DE', 'ND', 'SD']) { const [r] = unitRange('cd', by(u)); assert.deepEqual(ALL.map((k) => profileOf('cd', r)[k]), ALL.map((k) => profileOf('st', by(u))[k]), u); }
  for (const u of ['DC', 'PR']) assert.deepEqual(ALL.map((k) => profileOf('cd', cdDelegateRow(by(u)))[k]), ALL.map((k) => profileOf('st', by(u))[k]), u);
  // egy megyényi tagállam: Columbia kerület megyéje = a tagállam
  assert.deepEqual(ALL.map((k) => profileOf('cty', row('cty', '11001'))[k]), ALL.map((k) => profileOf('st', by('DC'))[k]));
  // hiány: De Baca megye (Új-Mexikó) medián jövedelmét az ACS nem közli
  assert.ok(Number.isNaN(profileOf('cty', row('cty', '35011')).inc)); assert.equal(profileOf('cty', row('cty', '35011')).age, 353);
  // a jövedelem felső kódja 250 001 dollár („250 000 vagy több”)
  let top = 0; for (const lv of UNIT_LEVELS) for (const v of profileColumn(lv, 'inc')) { assert.ok(Number.isNaN(v) || (v >= 13000 && v <= 250001)); if (v === 250001) top++; }
  assert.ok(top >= 1 && top < 10);
});

test('profilvektor: szigetterületek a 2020-as szigetterületi népszámlálásból', () => {
  // Guam, a demográfiai profil celláiból kézzel: népesség 153 836; 18+ 112 349; 65+ 17 190; medián életkor 33,7; fehér 10 491; fekete 1 340; spanyol ajkú 4 522; ázsiai 54 586;
  // őslakos 214; felsőfokú 25,3 %; medián jövedelem (2019) 58 289; szegény 29 408 / 145 543; munkanélküli 6 570 / 64 648; máshol született 50 374 / 145 932;
  // veterán 7 464 / 103 244; biztosítatlan 27 163 / 143 241; tulajdonos 22 545 / 43 381; feldolgozóipar 1 262, mezőgazdaság 151 / 58 078; közszféra 14 624 / 58 078
  const want = [270, 112, 337, 68, 9, 29, 355, 1, 253, 58289, 202, 102, 345, 72, 190, 520, 22, 3, 252, NaN];
  for (const [lv, g] of [['st', '66'], ['cty', '66010'], ['cd', '6698']] as const) {
    assert.deepEqual(pick(lv, g, ALL), want, `${lv} ${g}`);
    assert.equal(profileStatus(lv, row(lv, g)), 'doc'); assert.equal(profileSource(lv, row(lv, g)), 'ia20');
  }
  // Amerikai Virgin-szigetek: nem spanyol ajkú fehér 11 036, nem spanyol ajkú fekete 55 936, spanyol ajkú 16 075 / 87 146; medián életkor 45,9; medián jövedelem 40 408
  assert.deepEqual(pick('st', '78', ['nhw', 'blk', 'his', 'age', 'inc']), [127, 642, 184, 459, 40408]);
  assert.deepEqual(pick('st', '60', ['age', 'inc']), [277, 28352]); assert.deepEqual(pick('st', '69', ['age', 'inc']), [344, 31362]);
  // lakatlan egységek: nincs dokumentált adat
  for (const g of ['60030', '60040']) { const r = row('cty', g); assert.equal(pop2020('cty')[r], 0); assert.equal(profileStatus('cty', r), 'none'); assert.equal(profileSource('cty', r), null); assert.ok(ALL.every((k) => Number.isNaN(profileOf('cty', r)[k]))); }
  assert.deepEqual([...profileFlags('cty')].filter((f) => f === 'i').length, 11);
  assert.deepEqual(['60010', '60020', '60050', '69085', '69100', '69110', '69120', '78010', '78020', '78030'].map((g) => pop2020('cty')[row('cty', g)]), [17059, 832, 31819, 7, 1893, 43385, 2044, 41004, 3881, 42261]);
});

test('kongresszusi körzetek: 435 + 6, népesség, jelek, dokumentált és becsült profilok', () => {
  const p = pop2020('cd'), no = cdNumbers(), lab = cdLabels(), n = unitNames('cd'), st = unitStates('cd');
  assert.equal(sum(p, (i) => i < CD_VOTING), 331449281 - 689545, 'a 435 körzet népessége = az 50 tagállam népessége');
  let mn = Infinity, mx = 0; for (let i = 0; i < CD_VOTING; i++) { mn = Math.min(mn, p[i]); mx = Math.max(mx, p[i]); assert.ok(!cdIsDelegate(i)); }
  assert.deepEqual([mn, mx], [542112, 989948]);   // Montana 1. körzete … Delaware egyetlen körzete
  assert.equal(p[row('cd', '1000')], 989948); assert.equal(p[row('cd', '5600')], 576851);
  // a tagállamon belül a körzetek népessége a tagállamét adja
  const tot = new Float64Array(56); for (let i = 0; i < CD_VOTING; i++) tot[st[i]] += p[i];
  for (const s of S) if (s.kind === 'state') assert.equal(tot[s.i], pop2020('st')[s.i], s.usps);
  assert.deepEqual([lab[0], lab[row('cd', '0612')], lab[row('cd', '5600')], lab[434], lab[435], lab[440]], ['AL-01', 'CA-12', 'WY-AL', 'WY-AL', 'DC-AL', 'VI-AL']);
  assert.deepEqual([no[row('cd', '0612')], no[row('cd', '5600')], no[row('cd', '4838')], no[439]], [12, 0, 38, 0]);
  assert.deepEqual([n[row('cd', '0612')], n[row('cd', '5600')], n[row('cd', '1198')], n[row('cd', '7298')]], ['Congressional District 12', 'Congressional District (at Large)', 'Delegate District (at Large)', 'Resident Commissioner District (at Large)']);
  // küldöttek: DC, AS, GU, MP, PR, VI – népességük a területé
  assert.deepEqual(unitGeoids('cd').slice(CD_VOTING), ['1198', '6098', '6698', '6998', '7298', '7898']);
  assert.deepEqual(['DC', 'AS', 'GU', 'MP', 'PR', 'VI', 'CA'].map((u) => cdDelegateRow(by(u))), [435, 436, 437, 438, 439, 440, -1]);
  for (let i = CD_VOTING; i < 441; i++) { assert.ok(cdIsDelegate(i)); assert.equal(p[i], pop2020('st')[st[i]]); }
  // profilállapot: 139 átrajzolt körzet becsült (9 tagállam), a többi dokumentált
  const f = profileFlags('cd'), est: Record<string, number> = {};
  for (let i = 0; i < 441; i++) if (f[i] === 'e') { est[S[st[i]].usps] = (est[S[st[i]].usps] ?? 0) + 1; assert.equal(profileStatus('cd', i), 'est'); assert.equal(profileSource('cd', i), 'acs5'); }
  assert.deepEqual(est, { AL: 4, CA: 44, FL: 21, LA: 6, NC: 2, OH: 13, TN: 8, TX: 37, UT: 4 });
  assert.deepEqual([[...f].filter((x) => x === 'a').length, [...f].filter((x) => x === 'e').length, [...f].filter((x) => x === 'i').length], [298, 139, 4]);
  // a csak lakatlan területtel módosult kaliforniai és floridai körzetek dokumentáltak maradnak
  for (const g of ['0611', '0612', '0615', '0619', '1203', '1206']) assert.equal(profileStatus('cd', row('cd', g)), 'doc', g);
  assert.equal(profileStatus('cd', row('cd', '4818')), 'est'); assert.equal(profileStatus('cd', row('cd', '3601')), 'doc');
  // a becsült sorok teljesek, és a tagállami átlaguk a tagállam dokumentált arányát adja (népességgel súlyozva, 1 százalékponton belül)
  for (const u of Object.keys(est)) {
    const [a, b] = unitRange('cd', by(u));
    for (const k of ['nhw', 'blk', 'his', 'asn', 'u18', 'a65', 'cvap'] as const) {
      const v = profileColumn('cd', k); let x = 0, w = 0; for (let i = a; i < b; i++) { assert.ok(!Number.isNaN(v[i])); x += v[i] * p[i]; w += p[i]; }
      assert.ok(Math.abs(x / w - profileColumn('st', k)[by(u)]) < 10, `${u} ${k}: körzetek átlaga ${(x / w).toFixed(1)}, tagállam ${profileColumn('st', k)[by(u)]}`);
    }
  }
});

test('tagállami törvényhozási körzetek: kódok, nevek, népesség, becsült sorok', () => {
  assert.equal(sum(pop2020('sldu')), 334735155, 'a felsőházi körzetek lefedik az 50 tagállamot, a fővárost és Puerto Ricót');
  assert.equal(sum(pop2020('sldl')), 334735155 - 689545 - 1961504, 'az alsóházi körzetek Nebraska és a főváros nélkül');
  const name = (lv: 'sldu' | 'sldl', g: string): string => unitNames(lv)[row(lv, g)];
  assert.deepEqual([name('sldu', '01001'), name('sldu', '0200A'), name('sldu', '25D01'), name('sldu', '50ADD'), name('sldu', '53049'), name('sldu', '11008'), name('sldu', '31049')],
    ['State Senate District 1', 'State Senate District A', 'Berkshire-Hampden-Franklin-Hampshire District', 'Addison Senatorial District', 'Legislative (Senate) District 49', 'Ward 8', 'State Senate District 49']);
  assert.deepEqual([name('sldl', '06080'), name('sldl', '34001'), name('sldl', '54100'), name('sldl', '10041'), name('sldl', '2401A'), name('sldl', '2701A'), name('sldl', '33001'), name('sldl', '50A-1')],
    ['Assembly District 80', 'Assembly District 01', 'Delegate District 100', 'State Representative District 41', 'State Legislative Subdistrict 1A', 'State House District 1A', 'State House District Belknap 01', 'Addison-1 State House District']);
  for (const lv of ['sldu', 'sldl'] as const) { const c = sldCodes(lv), g = unitGeoids(lv); assert.equal(c.length, unitCount(lv)); for (let i = 0; i < c.length; i += 41) { assert.ok(/^[0-9A-Z-]{3}$/.test(c[i])); assert.equal(g[i].slice(2), c[i]); } }
  // a 2024-es beosztás óta átrajzolt körzetek profilja becsült
  const est = (lv: 'sldu' | 'sldl'): Record<string, number> => { const f = profileFlags(lv), st = unitStates(lv), m: Record<string, number> = {}; for (let i = 0; i < f.length; i++) if (f[i] === 'e') m[S[st[i]].usps] = (m[S[st[i]].usps] ?? 0) + 1; else assert.equal(f[i], 'a'); return m; };
  assert.deepEqual(est('sldu'), { MI: 14, MN: 14, MS: 9 }); assert.deepEqual(est('sldl'), { MN: 21, MS: 5 });
  assert.equal(profileStatus('sldu', row('sldu', '26001')), 'est'); assert.equal(profileStatus('sldl', row('sldl', '26001')), 'doc');
  // kézzel a nyers táblákból: Alabama 1. felsőházi körzete (2020-as tömbnépesség 145 951)
  assert.equal(pop2020('sldu')[row('sldu', '01001')], 145951);
  // az alsóházi körzetek népessége tagállamonként a tagállamét adja (ahol van alsóház)
  const p = pop2020('sldl'), st = unitStates('sldl'), tot = new Float64Array(56); for (let i = 0; i < p.length; i++) tot[st[i]] += p[i];
  for (const s of S) if (tot[s.i] > 0) assert.equal(tot[s.i], pop2020('st')[s.i], s.usps);
});

test('átrajzolt körzetek: az elődön kívüli népességrész és a becslés horgonyzása a régi körzet közölt értékeihez', () => {
  // csak a becsült sorokon van érték; tagállamra és megyére nincs becsült sor
  for (const lv of UNIT_LEVELS) {
    const v = redrawnShare(lv), f = profileFlags(lv); assert.equal(v.length, unitCount(lv));
    for (let i = 0; i < v.length; i++) assert.equal(Number.isNaN(v[i]), f[i] !== 'e', `${lv} ${i}`);
  }
  const bands = (lv: UnitLevel): number[] => { const b = [0, 0, 0, 0]; for (const v of redrawnShare(lv)) if (!Number.isNaN(v)) { assert.ok(Number.isInteger(v) && v >= 0 && v < 1000); b[v < 10 ? 0 : v < 100 ? 1 : v < 300 ? 2 : 3]++; } return b; };
  // 1 % alatt / 1–10 % / 10–30 % / 30 % felett
  assert.deepEqual([bands('st'), bands('cty'), bands('cd'), bands('sldu'), bands('sldl')], [[0, 0, 0, 0], [0, 0, 0, 0], [2, 22, 51, 64], [14, 3, 5, 15], [20, 1, 4, 1]]);
  // Minnesota: 2024 óta csak néhány tömb került át (a népesség legfeljebb 1,1 %-a); Michigan felsőháza és Mississippi mindkét háza érdemben változott
  const mx = (lv: 'sldu' | 'sldl', u: string): number => { const [a, b] = unitRange(lv, by(u)); let m = -1; for (let i = a; i < b; i++) if (profileFlags(lv)[i] === 'e') m = Math.max(m, redrawnShare(lv)[i]); return m; };
  assert.deepEqual([mx('sldu', 'MN'), mx('sldl', 'MN'), mx('sldu', 'MI'), mx('sldu', 'MS'), mx('sldl', 'MS'), mx('sldl', 'MI')], [1, 11, 517, 584, 374, -1]);
  assert.deepEqual([redrawnShare('cd')[row('cd', '4702')], redrawnShare('cd')[row('cd', '4818')], redrawnShare('cd')[row('cd', '0624')]], [0, 355, 5]);
  // kézzel a nyers táblákból (B19013, B01002): a régi körzet közölt mediánjai – a néhány fővel módosult körzet becslése ezeknél marad
  //   Tennessee 2. körzete (119. Kongresszus) 72 572 USD; Minnesota 49A alsóházi körzete 119 106 USD és 42,4 év; 49. felsőházi 125 194 USD; 41. felsőházi 120 804 USD
  assert.deepEqual(pick('cd', '4702', ['inc']), [72600]);
  assert.deepEqual(pick('sldl', '2749A', ['inc', 'age']), [119000, 424]);
  assert.deepEqual([pick('sldu', '27049', ['inc']), pick('sldu', '27041', ['inc'])], [[125000], [121000]]);
  // a becsült jövedelem három értékes jegyre kerekített
  for (const lv of ['cd', 'sldu', 'sldl'] as const) { const inc = profileColumn(lv, 'inc'), f = profileFlags(lv); for (let i = 0; i < inc.length; i++) if (f[i] === 'e') assert.equal(inc[i] % (inc[i] >= 100000 ? 1000 : 100), 0, `${lv} ${i}: ${inc[i]}`); }
  // a csak lakatlan tömbökben módosult körzetek dokumentáltak maradnak
  for (const [lv, g] of [['sldu', '27029'], ['sldu', '28007'], ['sldl', '2713A'], ['sldl', '28030']] as const) assert.equal(profileStatus(lv, row(lv, g)), 'doc', g);
});

test('profilvektor: tartományok és belső összhang minden szinten', () => {
  const shares = ALL.filter((k) => k !== 'age' && k !== 'inc');
  for (const lv of UNIT_LEVELS) {
    const n = unitCount(lv), flags = profileFlags(lv), cols = Object.fromEntries(PROFILE_KEYS.map((k) => [k, profileColumn(lv, k)])) as Record<ProfileKey, Float64Array>;
    assert.equal(flags.length, n);
    for (const k of PROFILE_KEYS) assert.equal(cols[k].length, n);
    for (let i = 0; i < n; i++) {
      for (const k of shares) { const v = cols[k][i]; assert.ok(Number.isNaN(v) || (Number.isInteger(v) && v >= 0 && v <= 1000), `${lv} ${i} ${k} = ${v}`); }
      const age = cols.age[i]; assert.ok(Number.isNaN(age) || (age >= 150 && age <= 900), `${lv} ${i} medián életkor ${age}`);
      if (flags[i] === 'a' || flags[i] === 'e') {
        // a rassz- és eredetcsoportok nem fedik át egymást; a 18 év alattiak és a szavazókorú állampolgárok együtt legfeljebb a teljes népesség
        assert.ok(cols.nhw[i] + cols.blk[i] + cols.his[i] + cols.asn[i] + cols.ain[i] <= 1003, `${lv} ${i}: rasszarányok összege`);
        assert.ok(cols.u18[i] + cols.cvap[i] <= 1002 && cols.u18[i] + cols.a65[i] <= 1001, `${lv} ${i}: korcsoportok`);
        assert.ok(cols.mfg[i] + cols.agm[i] <= 1001);
      }
      if (flags[i] === 'e') assert.ok(ALL.every((k) => !Number.isNaN(cols[k][i])), `${lv} ${i}: a becsült sor hiányos`);
      if (flags[i] === 'n') assert.ok(ALL.every((k) => Number.isNaN(cols[k][i])));
      const d = cols.dens[i]; assert.ok(d >= 0 && d < 60000, `${lv} ${i}: népsűrűség ${d}`);
    }
  }
  // országos összhang: a megyék (50 tagállam + főváros) 2020-as népességgel súlyozott arányai az ACS országos arányai közelében (spanyol ajkú 19,3 %, felsőfokú 35,7 %, szegény 12,5 %)
  const p = pop2020('cty'), st = unitStates('cty'), avg = (k: ProfileKey): number => { const v = profileColumn('cty', k); let x = 0, w = 0; for (let i = 0; i < p.length; i++) if (S[st[i]].kind !== 'terr' && !Number.isNaN(v[i])) { x += v[i] * p[i]; w += p[i]; } return x / w; };
  assert.ok(Math.abs(avg('his') - 193) < 5 && Math.abs(avg('ba') - 357) < 8 && Math.abs(avg('pov') - 125) < 4 && Math.abs(avg('nhw') - 574) < 8, `${avg('his')} ${avg('ba')} ${avg('pov')} ${avg('nhw')}`);
});
