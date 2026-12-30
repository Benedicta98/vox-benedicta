import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ECON_SECTORS, TAX_BIT, TAX_GROUPS, acsEmpShare, economyMeta, economySourcesOf, empShare, fedAt, fedBalance, fedCol, fedIsEstimate, fedYears, finYear, gdpShare, projAnchors, projAsdr, projAsfr, projBase, projCol,
  projYears, sectorYears, seriesYears, stFinLocal, stFinState, stNow, stSeries, stSeriesAt, stTax, taxLevied, taxRates, taxYears, usFin, usNow, usSeries, usShare, usTax,
} from '../src/usa/pack-economy.ts';
import type { FedKey, SeriesKey } from '../src/usa/pack-economy.ts';

// a közös gerinc sorszámai (FIPS-sorrend): AL 0, AK 1, CA 4, DC 8, DE 7, IN 14, MI 22, MT 26, NH 29, NJ 30, NY 32, NC 33, ND 34, OR 37, TX 43, VT 45, WA 47, WY 50, PR 54
const AL = 0, AK = 1, CA = 4, DE = 7, DC = 8, IN = 14, MI = 22, NH = 29, NJ = 30, NY = 32, NC = 33, ND = 34, OR = 37, TX = 43, VT = 45, WA = 47, WY = 50, PR = 54, NST = 56;
const STATES51 = Array.from({ length: 51 }, (_, i) => i), TERR = [51, 52, 53, 54, 55];
const sum = (a: ArrayLike<number>): number => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; };

test('amerikai gazdasági csomag: méret, fejléc, státuszok', () => {
  const bytes = readFileSync(new URL('../data/usa/economy.json', import.meta.url)).length;
  assert.ok(bytes <= 130000, `economy.json ${bytes} bájt, a keret 130 000`);
  const m = economyMeta();
  assert.equal(m.v, 1); assert.equal(m.asOf, '2026-12-30');
  for (const s of m.sources) assert.ok(['official', 'academic', 'tertiary'].includes(s.kind) && s.id && s.url.startsWith('https://'), `forrás: ${s.id}`);
  assert.deepEqual(m.sources.filter((s) => s.kind === 'tertiary').map((s) => s.id).sort(), ['bos21', 'tf26']);
  for (const [k, v] of Object.entries(m.status)) assert.ok(v === 'doc' || v === 'mixed', `státusz ${k}: ${v}`);
  assert.equal(Object.values(m.status).filter((v) => v === 'est').length, 0, 'becsült oszlop nincs a csomagban');
  assert.equal(m.status['fed.ot'], 'mixed'); assert.equal(m.status['ser.gdp'], 'doc');
  // minden oszlophoz tartozik ismert forrás; harmadlagos forrás csak az adókulcsok (rate.*) mögött áll
  const kind = new Map(m.sources.map((s) => [s.id, s.kind]));
  for (const k of Object.keys(m.status)) {
    const src = economySourcesOf(k);
    assert.ok(src.length > 0 && src.every((id) => kind.has(id)), `forrás nélküli oszlop: ${k}`);
    assert.equal(src.some((id) => kind.get(id) === 'tertiary'), k.startsWith('rate.'), `harmadlagos forrás: ${k}`);
  }
  assert.deepEqual(economySourcesOf('ser.gdp'), ['bea']); assert.deepEqual(economySourcesOf('ser.tax'), ['stc']); assert.deepEqual(economySourcesOf('now.mhi'), ['acs1']);
  assert.deepEqual(economySourcesOf('now.spov'), ['saipe']); assert.deepEqual(economySourcesOf('now.gq'), ['bea']); assert.deepEqual(economySourcesOf('sec.e'), ['beaemp']);
  assert.deepEqual(economySourcesOf('fin.s.rev'), ['slf']); assert.deepEqual(economySourcesOf('rate.il'), ['bos21']); assert.deepEqual(economySourcesOf('rate.r26'), ['tf26']);
  assert.deepEqual(economySourcesOf('fed.ot'), ['omb']); assert.deepEqual(economySourcesOf('proj.pop'), ['np2023']); assert.deepEqual(economySourcesOf('nincs.ilyen'), []);
});

test('tagállami éves sorok 1998–2025: országos összegek és kézzel ellenőrzött BEA-értékek', () => {
  const { y0, n } = seriesYears(); assert.equal(y0, 1998); assert.equal(n, 28);
  for (const k of ['gdp', 'rgdp', 'pci', 'pop', 'jobs', 'tax'] as SeriesKey[]) {
    const v = stSeries(k); assert.equal(v.length, NST * n); assert.equal(usSeries(k).length, n);
    for (const i of TERR) for (let t = 0; t < n; t++) assert.equal(v[i * n + t], -1, `${k}: a területekre nincs adat`);
  }
  for (let t = 0; t < n; t++) {
    const tot = (k: SeriesKey): number => STATES51.reduce((a, i) => a + stSeries(k)[i * n + t], 0);
    assert.equal(tot('pop'), usSeries('pop')[t], `népesség ${y0 + t}`); assert.equal(tot('jobs'), usSeries('jobs')[t], `állások ${y0 + t}`);
    const gap = (usSeries('gdp')[t] - tot('gdp')) / usSeries('gdp')[t];
    assert.ok(gap > 0 && gap < 0.01, `GDP ${y0 + t}: a tagállamok összege ${(gap * 100).toFixed(2)} %-kal kisebb az országosnál`);
    // adó: 50 tagállam összege (DC nélkül) = országos sor, kerekítésen belül
    const taxSum: number = STATES51.filter((i) => i !== DC).reduce((a: number, i: number): number => a + stSeries('tax')[i * n + t], 0);
    assert.ok(Math.abs(taxSum - usSeries('tax')[t]) <= 25, `adóbevétel ${y0 + t}`);
  }
  // kézzel a nyers BEA-táblákból (SAGDP1 3. és 1. sor, SAINC1 2. és 3. sor, SAINC4 7010. sor)
  assert.equal(stSeriesAt('gdp', TX, 2008), 1253142); assert.equal(stSeriesAt('rgdp', TX, 2008), 1287192);
  assert.equal(stSeriesAt('gdp', NY, 2019), 1787401); assert.equal(stSeriesAt('gdp', VT, 1998), 16198); assert.equal(usSeries('gdp')[2010 - 1998], 15048971);
  assert.equal(stSeriesAt('gdp', CA, 2025), 4297450); assert.equal(usSeries('gdp')[27], 30861292);
  assert.equal(stSeriesAt('pci', NY, 2010), 48580); assert.equal(stSeriesAt('pop', NY, 2010), 19420354);
  assert.equal(stSeriesAt('pop', WY, 2025), 588753); assert.equal(stSeriesAt('pci', WY, 2025), 91109); assert.equal(stSeriesAt('jobs', TX, 2015), 16419195);
  // STC: 2025-ös pénzügyi év, országos 1 535 843 715 ezer USD, Kalifornia 275 041 333 ezer USD
  assert.equal(usSeries('tax')[27], 1535844); assert.equal(stSeriesAt('tax', CA, 2025), 275041);
  assert.equal(stSeriesAt('tax', DC, 2025), 11261); assert.equal(stSeriesAt('tax', DC, 2024), -1);
  assert.equal(stSeriesAt('gdp', PR, 2025), -1); assert.equal(stSeriesAt('gdp', CA, 1997), -1); assert.equal(stSeriesAt('gdp', CA, 2026), -1);
});

test('ágazati szerkezet: a GDP és a foglalkoztatás megoszlása', () => {
  assert.equal(ECON_SECTORS.length, 9); assert.deepEqual(sectorYears('g'), { y0: 1998, n: 28 }); assert.deepEqual(sectorYears('e'), { y0: 2001, n: 22 });
  let supp = 0;
  for (const i of STATES51) {
    for (let y = 1998; y <= 2025; y++) { const s = ECON_SECTORS.map((_, k) => gdpShare(i, k, y)); assert.ok(s.every((x) => x >= 0) && Math.abs(sum(s) - 1000) <= 4, `GDP-arányok ${i} ${y}`); }
    for (let y = 2001; y <= 2022; y++) { const s = ECON_SECTORS.map((_, k) => empShare(i, k, y)); supp += s.filter((x) => x === -1).length; if (s.every((x) => x >= 0)) assert.ok(Math.abs(sum(s) - 1000) <= 4, `foglalkoztatási arányok ${i} ${y}`); }
  }
  assert.equal(supp, 141, 'a BEA által titkosított tagállami cellák száma');
  for (let y = 1998; y <= 2025; y++) assert.ok(Math.abs(sum(ECON_SECTORS.map((_, k) => usShare('g', k, y))) - 1000) <= 4);
  // kézzel a nyers SAGDP2 táblából: ND 2012 bányászat 8 119,2 + közművek 978,9 / 52 079,1; MI 2005 feldolgozóipar 80 485,3 / 402 828,8; DC 2025 kormányzat 58 126,6 / 192 975,4
  assert.equal(gdpShare(ND, 1, 2012), 175); assert.equal(gdpShare(MI, 3, 2005), 200); assert.equal(gdpShare(DC, 8, 2025), 301);
  // kézzel a nyers CAEMP25N táblából: Kalifornia 2022, kormányzat 2 779 431 / 25 300 974; országos 24 198 000 / 212 442 000
  assert.equal(empShare(CA, 8, 2022), 110); assert.equal(usShare('e', 8, 2022), 114);
  assert.equal(empShare(AL, 0, 2001), -1, 'Alabama 2001: az erdészet (D) cella, a mezőgazdasági csoport hiányzik');
  assert.equal(empShare(CA, 8, 2023), -1); assert.equal(gdpShare(PR, 0, 2025), -1);
  // ACS 2025: Kalifornia 1,65 / 0,89 / 6,15 / 8,47 / 16,85 / 22,59 / 23,79 / 14,58 / 5,02 %
  assert.deepEqual(ECON_SECTORS.map((_, k) => acsEmpShare(CA, k)), [17, 9, 62, 85, 169, 226, 238, 146, 50]);
  assert.ok(acsEmpShare(PR, 8) > 0 && acsEmpShare(51, 0) === -1);
});

test('friss helyzetkép: BEA, ACS és SAIPE értékek', () => {
  assert.equal(stNow('gq')[CA], 4594547); assert.equal(stNow('rq')[CA], 3549391); assert.equal(stNow('rpp')[CA], 1113); assert.equal(stNow('mcaid')[CA], 169775); assert.equal(usNow('rpp'), 1000);
  // ACS 2025 (B19013): Kalifornia 102 159 USD, Puerto Rico 29 272 USD
  assert.equal(stNow('mhi')[CA], 102159); assert.equal(stNow('mhi')[PR], 29272); assert.equal(stNow('une')[PR], 85); assert.equal(stNow('pov')[PR], 353);
  // SAIPE 2025 (est25all.txt): Alabama 749 672 fő, 14,8 %, gyermekek 20,2 %, mediánjövedelem 67 867 USD; ország 39 264 183 fő, 11,8 %, 84 780 USD
  assert.equal(stNow('spovn')[AL], 749672); assert.equal(stNow('spov')[AL], 148); assert.equal(stNow('spovc')[AL], 202); assert.equal(stNow('smhi')[AL], 67867);
  assert.equal(usNow('spovn'), 39264183); assert.equal(usNow('spov'), 118); assert.equal(usNow('smhi'), 84780);
  assert.ok(Math.abs(STATES51.reduce((a, i) => a + stNow('spovn')[i], 0) - 39264183) <= 100);
  for (const k of ['gq', 'tr', 'spov', 'pbe'] as const) { for (const i of STATES51) assert.ok(stNow(k)[i] > 0, `${k} ${i}`); for (const i of TERR) assert.equal(stNow(k)[i], -1); }
  assert.deepEqual([DE, DC, 41, WY].map((i) => stNow('pst')[i]), [-1, -1, -1, -1], 'a tagállami bértömeg négy területen (DE, DC, SD, WY) nincs megbontva');
  assert.equal(STATES51.filter((i) => stNow('pst')[i] > 0).length, 47);
  assert.ok(stNow('pas')[CA] / stNow('pbe')[CA] > 0.75 && stNow('pas')[CA] / stNow('pbe')[CA] < 0.76, 'Kalifornia nyugdíjalapjainak fedezettsége 75,4 %');
  assert.ok(stNow('pas')[49] > stNow('pbe')[49], 'Wisconsin nyugdíjalapja túlfedezett');
});

test('közpénzügyek 2024 és adónemek: Census-összegek', () => {
  assert.equal(finYear(), 2024);
  // GS00LOCALFIN: Kalifornia tagállami általános bevétel 477 707 356, szociális kiadás 156 706 211, adósság 166 390 802 ezer USD
  assert.equal(stFinState('rev')[CA], 477707); assert.equal(stFinState('wel')[CA], 156706); assert.equal(stFinState('debt')[CA], 166391);
  assert.equal(stFinState('rev')[DC], -1); assert.equal(stFinLocal('rev')[DC], 21580); assert.equal(stFinLocal('rev')[PR], -1);
  const us = usFin();
  assert.equal(us.s.tax, 1472039); assert.equal(us.s.rev, 3136541); assert.equal(us.l.ptx, 700612); assert.equal(us.l.sta, 743567);
  for (const k of ['rev', 'tax', 'dgx', 'wel', 'debt'] as const) assert.ok(Math.abs(STATES51.filter((i) => i !== DC).reduce((a, i) => a + stFinState(k)[i], 0) - us.s[k]) <= 30, `tagállami ${k}`);
  for (const k of ['rev', 'tax', 'dgx', 'edu', 'debt'] as const) assert.ok(Math.abs(STATES51.reduce((a, i) => a + stFinLocal(k)[i], 0) - us.l[k]) <= 30, `helyi ${k}`);
  // adónemek: FY2025-Flat-File.txt – Kalifornia T40 128 687 029, Texas T53 8 001 451, DC T01 2 978 199 ezer USD
  assert.deepEqual(taxYears(), [2000, 2008, 2016, 2020, 2024, 2025]); assert.equal(TAX_GROUPS.length, 10);
  assert.equal(stTax(CA, 6, 2025), 128687); assert.equal(stTax(TX, 8, 2025), 8001); assert.equal(stTax(TX, 6, 2025), 0); assert.equal(stTax(DC, 0, 2025), 2978); assert.equal(stTax(DC, 0, 2024), -1); assert.equal(stTax(CA, 6, 2023), -1);
  for (const fy of taxYears()) {
    const t = fy - 1998, tot = sum(TAX_GROUPS.map((_, g) => usTax(g, fy)));
    assert.ok(Math.abs(tot - usSeries('tax')[t]) <= 6, `adónemek országos összege ${fy}`);
    assert.ok(Math.abs(sum(TAX_GROUPS.map((_, g) => stTax(CA, g, fy))) - stSeriesAt('tax', CA, fy)) <= 6, `Kalifornia adónemei ${fy}`);
  }
  assert.equal(usTax(6, 2025), 517448); assert.equal(us.s.tax, usSeries('tax')[2024 - 1998], 'a pénzügyi felmérés és az STC 2024-es adóösszege azonos');
  // az adónem megléte a 2025-ös táblában (X = nem vetik ki)
  assert.equal(taxLevied(TX), TAX_BIT.sales | TAX_BIT.severance); assert.equal(taxLevied(AK) & TAX_BIT.income, 0); assert.equal(taxLevied(NH) & TAX_BIT.sales, 0);
  assert.ok((taxLevied(WA) & TAX_BIT.income) !== 0, 'Washington: a Census a tőkenyereség-adót személyi jövedelemadónak sorolja');
  assert.equal(taxLevied(DC), 15); assert.equal(taxLevied(PR), -1);
  assert.equal(STATES51.filter((i) => (taxLevied(i) & TAX_BIT.income) === 0).length, 6); assert.equal(STATES51.filter((i) => (taxLevied(i) & TAX_BIT.sales) === 0).length, 4);
});

test('adókulcsok: 2021-es állapot és a 2026-os dokumentált értékek', () => {
  const r = taxRates(); assert.equal(r.yr, 2021);
  for (const k of ['il', 'ih', 'sl', 'cl', 'ch'] as const) { assert.equal(r[k].length, NST); for (const i of TERR) assert.equal(r[k][i], -1); for (const i of STATES51) assert.ok(r[k][i] >= -2 && r[k][i] <= 13000); }
  assert.deepEqual([r.il[CA], r.ih[CA], r.sl[CA], r.cl[CA], r.ch[CA]], [1000, 12300, 7250, 8840, 8840]);
  assert.deepEqual([r.il[TX], r.ih[TX], r.sl[TX], r.ch[TX]], [-2, -2, 6250, -1]); assert.equal(r.sl[OR], -2); assert.equal(r.ih[NH], -1); assert.equal(r.il[DC], 4000);
  assert.equal(STATES51.filter((i) => r.ih[i] === -2).length, 8, 'a 2021-es forrás szerint nyolc tagállamban nincs személyi jövedelemadó');
  assert.equal(STATES51.filter((i) => r.sl[i] === -2).length, 5, 'öt tagállamban nincs általános forgalmi adó');
  assert.deepEqual(r.r26, [{ s: IN, t: 'i', lo: 2950, hi: 2950 }, { s: 26, t: 'i', lo: -1, hi: 5650 }, { s: NH, t: 'i', lo: -2, hi: -2 }, { s: NJ, t: 'c', lo: -1, hi: 11500 }, { s: NC, t: 'c', lo: 2000, hi: 2000 }, { s: NC, t: 'i', lo: 3990, hi: 3990 }]);
});

test('szövetségi költségvetés 1977–2027: OMB-összegek, becslési évek', () => {
  assert.deepEqual(fedYears(), { y0: 1977, n: 51 });
  // OMB Historical Tables 1.1: 2024 bevétel 4 919 884, kiadás 6 735 261, hiány 1 815 377; 2025: 5 236 421 / 7 011 105 / 1 774 684 millió USD
  assert.equal(fedAt('ot', 2024), 6735261); assert.equal(fedAt('rc', 2024), 4919884); assert.equal(fedBalance(2024), -1815377);
  assert.equal(fedAt('ot', 2025), 7011105); assert.equal(fedAt('rc', 2025), 5236421); assert.equal(fedBalance(2025), -1774684);
  assert.equal(fedAt('rc', 1977), 355559); assert.equal(fedAt('ot', 1977), 409218); assert.equal(fedBalance(1977), -53659);
  assert.equal(fedAt('dp', 2025), 30167224); assert.equal(fedAt('dg', 2025), 37374964); assert.equal(fedAt('gdp', 2025), 30322847);
  // 3.1. tábla: védelem 2024: 873 523, 2025: 916 140, becslés 2026: 966 396, 2027: 1 205 028
  assert.deepEqual([2024, 2025, 2026, 2027].map((y) => fedAt('def', y)), [873523, 916140, 966396, 1205028]);
  for (let y = 1977; y <= 2027; y++) {
    assert.equal(fedIsEstimate(y), y >= 2026, `becslési jelző ${y}`);
    const fn: FedKey[] = ['def', 'intl', 'sci', 'ener', 'natr', 'agr', 'comm', 'tran', 'cdev', 'educ', 'hlth', 'mcar', 'insec', 'socs', 'vet', 'just', 'ggov', 'nint', 'uor', 'alw'];
    assert.equal(sum(fn.map((k) => fedAt(k, y))), fedAt('ot', y), `a funkciók összege ${y}`);
    assert.ok(Math.abs(sum((['rin', 'rco', 'rsi', 'rex', 'rot'] as FedKey[]).map((k) => fedAt(k, y))) - fedAt('rc', y)) <= 1, `bevételi források ${y}`);
    assert.ok(Math.abs(fedAt('dd', y) + fedAt('dn', y) + fedAt('mn', y) + fedAt('nint', y) - fedAt('ot', y)) <= 300, `diszkrecionális + kötelező + kamat ${y}`);
    assert.equal(fedAt('dp', y) === -1, y >= 2026, `adósságadat ${y}`); assert.equal(fedAt('fte', y) === -1, y < 1981);
  }
  assert.equal(fedAt('ot', 2026), 7540434); assert.equal(fedAt('ot', 2027), 8092860); assert.equal(fedAt('rc', 2026), 5475705);
  assert.equal(fedAt('mc', 2025), 668100); assert.equal(fedAt('grants', 2024), 1141919); assert.equal(fedAt('defl', 2017), 10000);
  assert.ok(Number.isNaN(fedAt('ot', 1976)) && Number.isNaN(fedAt('ot', 2028))); assert.equal(fedCol('ot').length, 51);
});

test('országos népesség-előreszámítás 2023–2100: ráták és forgatókönyvek', () => {
  assert.deepEqual(projYears(), { y0: 2023, n: 78 }); assert.equal(projBase(), 333287557);
  const pop = projCol('pop'), b = projCol('b'), d = projCol('d'), nim = projCol('nim');
  // np2023_a5 / a3 / d-fájlok: TFR 2023 = 1,6356; várható élettartam 79,8 (férfi 77,3, nő 82,2); születés 3 627 038, halálozás 2 861 510, vándorlás 853 220
  assert.equal(projCol('tfr')[0], 16356); assert.equal(projCol('tfr')[77], 15471); assert.deepEqual([projCol('e0')[0], projCol('e0m')[0], projCol('e0f')[0]], [798, 773, 822]); assert.equal(projCol('e0')[77], 878);
  assert.equal(b[0], 3627038); assert.equal(d[0], 2861510); assert.equal(nim[0], 853220); assert.equal(pop[0], 334906305); assert.equal(pop[2026 - 2023], 339513045);
  for (let t = 0; t < 78; t++) {
    assert.ok(Math.abs(pop[t] - ((t ? pop[t - 1] : projBase()) + b[t] - d[t] + nim[t])) <= 2, `népességmérleg ${2023 + t}`);
    assert.equal(projCol('a0')[t] + projCol('a1')[t] + projCol('a2')[t], pop[t], `korcsoportok ${2023 + t}`); assert.ok(projCol('a3')[t] < projCol('a2')[t]);
    assert.ok(projCol('popHi')[t] > pop[t] && pop[t] > projCol('popLo')[t] && projCol('popLo')[t] > projCol('popZero')[t], `változatok sorrendje ${2023 + t}`);
  }
  assert.equal(Math.round(pop[2030 - 2023] / 1e5), 3451); assert.equal(Math.round(pop[77] / 1e5), 3656); assert.equal(Math.round(projCol('popHi')[77] / 1e5), 4353); assert.equal(Math.round(projCol('popZero')[77] / 1e5), 2260);
  assert.equal(2023 + Array.from(d).findIndex((x, t) => x > b[t]), 2038, 'a halálozások száma 2038-tól haladja meg a születésekét');
  assert.deepEqual(projAnchors(), [2023, 2030, 2040, 2050, 2060, 2080, 2100]);
  projAnchors().forEach((y, a) => {
    const f = projAsfr(a); assert.equal(f.length, 41); assert.ok(Math.abs(sum(f) - projCol('tfr')[y - 2023]) <= 25, `a korspecifikus termékenység összege ≈ TFR (${y})`);
    for (const sex of [0, 1, 2] as const) { const m = projAsdr(sex, a); assert.equal(m.length, 101); assert.ok(m[0] > m[10] && m[100] > m[60] && m[100] <= 10000, `halandósági görbe ${sex} ${y}`); }
    assert.ok(projAsdr(1, a)[70] > projAsdr(2, a)[70], 'a férfiak halandósága 70 évesen nagyobb');
  });
  // np2023_a1 / a2, 2023: 30 éves nők termékenysége 0,1009; csecsemőhalandóság együtt 0,0055
  assert.equal(projAsfr(0)[30 - 14], 1009); assert.equal(projAsdr(0, 0)[0], 55);
});
