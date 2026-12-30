import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  LEAN_LAYERS, LEAN_STATUS_HU, LEAN_VOTE_YEARS, leanAggregate, leanCalibration, leanCoef, leanCoefSeries, leanCountyAlias, leanCountyCount, leanCountyFaceStart,
  leanCountyFlags, leanCountyLogit, leanCountyResidual, leanCountyResidualFor, leanCountyShare, leanCountyStates, leanCountyStatus, leanCountyTotal, leanCountyTurnout, leanCountyZ,
  leanCountyVotes, leanDelegates2026, leanDimScale, leanDims, leanDistrictLean, leanDistrictShare, leanEnv2026, leanFaceCount, leanFaceCounty, leanFaceLogit,
  leanFaceOffset, leanFaceShare, leanFaceVotes, leanFit, leanHouse2026, leanHouse2026National, leanHouse2026Source, leanIncomeEstimates, leanMeta, leanModelLogit, leanNationalShare,
  leanNationalTurnout, leanRawDims, leanSourceExceptions, leanStateCountyRange, leanStateDivisions, leanStateShare, leanStateVotes, leanTurnoutModel,
  leanTurnoutModelRate, leanWithinGradient, leanYearSource, leanYears, leanZ,
} from '../src/usa/pack-lean.ts';
import type { LeanVoteYear } from '../src/usa/pack-lean.ts';

// Sorok a közös sorrendben (stage/spine.json); a kézzel ellenőrzött értékek mellett a nyers forrás sora áll.
const CTY = { autauga: 0, losAngeles: 205, broomfield: 252, capitolCt: 309, bridgeportCt: 310, westernCt: 317, dc: 321, kalawao: 550, maui: 552, cook: 612, deBaca: 1803, kings: 1853, newYork: 1860, oglala: 2414, harris: 2625, loving: 2675, adjuntasPr: 3154 };
const CD = { al01: 0, ak: 7, ca40: 60, de: 86, fl10: 96, me02: 180, ne02: 234, ny14: 270, nd: 297, pa10: 333, sd: 350, tx15: 374, vt: 402, wy: 434 };
const ST = { ak: 1, ct: 6, de: 7, dc: 8, ma: 21, ne: 27, ny: 32, nd: 34, sd: 41, vt: 45, wy: 50, pr: 54 };

const sum = (a: ArrayLike<number>, keep: (i: number) => boolean = () => true): number => { let s = 0; for (let i = 0; i < a.length; i++) if (keep(i) && !Number.isNaN(a[i])) s += a[i]; return s; };
const nan = (a: ArrayLike<number>): number => { let n = 0; for (let i = 0; i < a.length; i++) if (Number.isNaN(a[i])) n++; return n; };
const near = (x: number, y: number, tol: number, what: string): void => assert.ok(Math.abs(x - y) <= tol, `${what}: ${x} helyett ${y} ± ${tol} kellene`);
function ranks(a: number[]): number[] {
  const ix = a.map((_, i) => i).sort((i, j) => a[i] - a[j] || i - j), r = new Array<number>(a.length);
  for (let i = 0; i < ix.length;) { let j = i; while (j + 1 < ix.length && a[ix[j + 1]] === a[ix[i]]) j++; for (let k = i; k <= j; k++) r[ix[k]] = (i + j) / 2; i = j + 1; }
  return r;
}
function pearson(a: number[], b: number[]): number {
  const n = a.length, ma = sum(a) / n, mb = sum(b) / n; let saa = 0, sbb = 0, sab = 0;
  for (let i = 0; i < n; i++) { saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; sab += (a[i] - ma) * (b[i] - mb); }
  return sab / Math.sqrt(saa * sbb);
}

test('pártmodell-csomag: méret, fejléc, státuszok', () => {
  const bytes = readFileSync(new URL('../data/usa/lean.json', import.meta.url)).length;
  assert.ok(bytes <= 300000, `lean.json ${bytes} bájt, a keret 300 000`);
  const m = leanMeta();
  assert.equal(m.v, 1); assert.equal(m.asOf, '2026-12-30');
  assert.deepEqual(m.sources.map((s) => [s.id, s.kind]), [['medsl-county', 'academic'], ['tonmcg', 'tertiary'], ['fec', 'official'], ['medsl-state', 'academic'], ['acs5', 'official'],
    ['blocks', 'official'], ['popest', 'official'], ['cps', 'official'], ['house-returns', 'academic'], ['wiki-house-2026', 'tertiary'], ['cook-pvi', 'tertiary']]);
  assert.ok(m.sources.every((s) => s.got === '2026-12-30' && s.url.startsWith('https://') && s.lic.length > 2 && s.pub.length > 3 && s.title.length > 10));
  assert.ok(Object.values(m.status).every((s) => s === 'doc' || s === 'est' || s === 'mixed'));
  // minden, ami a modellből jön, becslés; a szavazatoszlopok soronként vegyesek
  for (const k of ['cty.b', 'cty.b16', 'cty.b20', 'cty.t24', 'face.o', 'face.v', 'cd120.s24', 'cd119.s24', 'sldu.s24', 'sldl.d16', 'model.beta', 'model.g', 'model.imp', 'h26.env']) assert.equal(m.status[k], 'est', k);
  for (const k of ['cty.d16', 'cty.r20', 'cty.o24', 'cty.s00', 'cty.s12']) assert.equal(m.status[k], 'mixed', k);
  for (const k of ['cty.q', 'st.d', 'h26.w', 'h26.dp', 'tn.b', 'tn.vap']) assert.equal(m.status[k], 'doc', k);
  assert.deepEqual(leanYears(), [2000, 2004, 2008, 2012, 2016, 2020, 2024]);
  assert.deepEqual(leanYears().map(leanYearSource), ['medsl-county', 'medsl-county', 'medsl-county', 'medsl-county', 'medsl-county', 'tonmcg', 'tonmcg']);
  assert.equal(leanHouse2026Source(), 'wiki-house-2026');
  assert.throws(() => leanYearSource(2022));
  assert.equal(LEAN_STATUS_HU.none, 'nincs dokumentált adat'); assert.equal(LEAN_STATUS_HU.est, 'modellbecslés');
});

test('megyei sorok: állapotjelek és hiányok', () => {
  const q = leanCountyFlags(), n = (c: string): number => [...q].filter((x) => x === c).length;
  assert.equal(leanCountyCount(), 3235); assert.equal(q.length, 3235);
  assert.deepEqual(['d', 'n', 'b', 'c', 'a', 'k', 'x'].map(n), [3041, 62, 1, 9, 30, 1, 91]);
  assert.deepEqual(leanCountyAlias(), [CTY.kalawao, CTY.maui]);
  assert.equal(q[CTY.kalawao], 'k'); assert.equal(q[CTY.broomfield], 'b'); assert.equal(q[CTY.capitolCt], 'c'); assert.equal(q[CTY.kings], 'n'); assert.equal(q[CTY.adjuntasPr], 'x');
  // adatállapot évenként
  assert.equal(leanCountyStatus(CTY.autauga, 2000), 'doc'); assert.equal(leanCountyStatus(CTY.losAngeles, 2024), 'doc');
  assert.equal(leanCountyStatus(CTY.broomfield, 2000), 'none'); assert.equal(leanCountyStatus(CTY.broomfield, 2004), 'doc');
  assert.equal(leanCountyStatus(CTY.capitolCt, 2020), 'est'); assert.equal(leanCountyStatus(CTY.capitolCt, 2024), 'doc');
  assert.equal(leanCountyStatus(CTY.kings, 2012), 'est'); assert.equal(leanCountyStatus(CTY.kings, 2008), 'doc');
  assert.equal(leanCountyStatus(69, 2024), 'est', 'Anchorage: Alaszkában nincs megyei eredmény');
  assert.equal(leanCountyStatus(CTY.kalawao, 2024), 'none'); assert.equal(leanCountyStatus(CTY.adjuntasPr, 2016), 'none');
  // ahol nincs adat, ott NaN áll (nem nulla)
  for (const y of LEAN_VOTE_YEARS) {
    const v = leanCountyVotes(y);
    assert.equal(nan(v.d), 92); assert.equal(nan(v.r), 92); assert.equal(nan(v.o), 92); assert.equal(nan(leanCountyTotal(y)), 92);
    assert.equal(nan(leanCountyResidual(y)), 92); assert.equal(nan(leanCountyTurnout(y)), 92);
    assert.ok(Number.isNaN(v.d[CTY.kalawao]) && Number.isNaN(v.d[CTY.adjuntasPr]));
    for (let i = 0; i < 3235; i++) if (!Number.isNaN(v.d[i])) assert.ok(v.d[i] > 0 && v.r[i] > 0 && v.o[i] >= 0, `megye ${i}, ${y}`);
  }
  assert.deepEqual(leanYears().map((y) => nan(leanCountyShare(y))), [93, 92, 92, 92, 92, 92, 92]);
  assert.ok(Number.isNaN(leanCountyShare(2000)[CTY.broomfield]));
});

test('megyei eredmények: országos és tagállami összegek', () => {
  // országos összeg a megyei sorokból (Alaszka a hivatalos tagállami összeggel): [D, R, összes]
  const NAT: Record<LeanVoteYear, [number, number, number]> = { 2016: [65840587, 62978330, 136491043], 2020: [81265367, 74208255, 158401741], 2024: [75007075, 77294850, 154877819] };
  // a hivatalos országos összeg (FEC): legfeljebb 0,3 % az eltérés
  const FEC: Record<LeanVoteYear, [number, number, number]> = { 2016: [65853514, 62984828, 136669276], 2020: [81283501, 74223975, 158429631], 2024: [75017613, 77302580, 155238302] };
  const st = leanCountyStates(), div = leanStateDivisions();
  assert.equal(div.length, 56); assert.equal(div.filter((d) => d > 0).length, 51); assert.equal(div[ST.pr], 0); assert.equal(div[ST.ak], 9); assert.equal(div[ST.ct], 1); assert.equal(div[ST.dc], 5);
  assert.deepEqual(leanStateCountyRange(0), [0, 67]); assert.deepEqual(leanStateCountyRange(ST.dc), [CTY.dc, CTY.dc + 1]); assert.deepEqual(leanStateCountyRange(55), [3232, 3235]);
  for (const y of LEAN_VOTE_YEARS) {
    const v = leanCountyVotes(y), t = leanCountyTotal(y), s = leanStateVotes(y);
    assert.deepEqual([sum(v.d), sum(v.r), sum(t)], NAT[y], `országos összeg ${y}`);
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(NAT[y][k] / FEC[y][k] - 1) < 0.003, `eltérés a hivatalos országos összegtől ${y}`);
    // megyék összege = tagállami összeg, minden tagállamban pontosan
    for (let u = 0; u < 56; u++) {
      if (div[u] === 0) { assert.ok(Number.isNaN(s.d[u]) && Number.isNaN(leanStateShare(y)[u])); continue; }
      const [a, b] = leanStateCountyRange(u), inSt = (i: number): boolean => i >= a && i < b;
      assert.equal(sum(v.d, inSt), s.d[u], `D ${y} tagállam ${u}`); assert.equal(sum(v.r, inSt), s.r[u], `R ${y} tagállam ${u}`); assert.equal(sum(t, inSt), s.d[u] + s.r[u] + s.o[u], `összes ${y} tagállam ${u}`);
      for (let i = a; i < b; i++) assert.equal(st[i], u);
    }
  }
  // országos kétpárti demokrata arány: 2024-ben 49,25 % (hivatalos összegből 49,25 %), 2020-ban 52,27 %, 2016-ban 51,11 %
  near(leanNationalShare(2024), 0.49249, 0.00001, 'országos kétpárti arány 2024');
  near(leanNationalShare(2024), 75017613 / (75017613 + 77302580), 0.0001, 'országos kétpárti arány 2024 a hivatalos összeghez képest');
  near(leanNationalShare(2020), 0.5227, 0.0001, 'országos kétpárti arány 2020'); near(leanNationalShare(2016), 0.51111, 0.0001, 'országos kétpárti arány 2016');
  // 2024-ben 19 tagállam és a főváros demokrata többségű
  assert.equal(Array.from(leanStateShare(2024)).filter((x) => x > 0.5).length, 20);
  // Alaszka: a becsült borough-sorok összege a hivatalos tagállami eredmény (FEC): 2016, 2020, 2024
  const AK: Record<LeanVoteYear, [number, number, number]> = { 2016: [116454, 163387, 318608], 2020: [153778, 189951, 359530], 2024: [140026, 184458, 338177] };
  // Connecticut: a becsült régiósorok összege a nyolc régi megye dokumentált összege (2016: MEDSL, 2020: tonmcg); 2024 dokumentált
  const CT: Record<LeanVoteYear, [number, number, number]> = { 2016: [897572, 673215, 1644920], 2020: [1080680, 715291, 1824280], 2024: [992053, 736918, 1758429] };
  for (const y of LEAN_VOTE_YEARS) {
    const s = leanStateVotes(y);
    assert.deepEqual([s.d[ST.ak], s.r[ST.ak], s.d[ST.ak] + s.r[ST.ak] + s.o[ST.ak]], AK[y], `Alaszka ${y}`);
    assert.deepEqual([s.d[ST.ct], s.r[ST.ct], s.d[ST.ct] + s.r[ST.ct] + s.o[ST.ct]], CT[y], `Connecticut ${y}`);
  }
  // az ismert forráseltérések listája
  const ex = leanSourceExceptions();
  assert.equal(ex.length, 36);
  assert.deepEqual(ex.find((e) => e.year === 2004 && e.st === ST.ak), { year: 2004, st: ST.ak, d: 0.625, r: 0.531, total: 0.563 });
  assert.ok(ex.every((e) => Math.max(Math.abs(e.d), Math.abs(e.r), Math.abs(e.total)) >= 0.004 && leanStateDivisions()[e.st] > 0));
  assert.deepEqual([2000, 2004, 2008, 2012, 2016, 2020, 2024].map((y) => ex.filter((e) => e.year === y).length), [3, 4, 6, 3, 5, 3, 12]);
  // 2000: a tagállami összeg az érvényes szavazatok összege (MEDSL tagállami fájl, jelöltsorok az üres és érvénytelen sorok nélkül): Nebraska 697 019
  // (a nyers `totalvotes` mező 967 019-es elírása helyett; a megyék összege 697 019), Massachusetts 2 702 942 (megyék: 2 702 984), New York 6 821 999
  // (megyék: 6 821 999) → ez a három tagállam nem kivétel; a 2000-es kivételek: Georgia, Iowa, Wyoming (csak az összes szavazat tér el)
  assert.equal(ex.some((e) => e.year === 2000 && (e.st === ST.ne || e.st === ST.ma || e.st === ST.ny)), false);
  assert.deepEqual(ex.find((e) => e.year === 2000 && e.st === ST.wy), { year: 2000, st: ST.wy, d: 0, r: 0, total: 0.022 });
});

test('megyei eredmények: kézzel ellenőrzött értékek a nyers forrásból', () => {
  const v16 = leanCountyVotes(2016), v20 = leanCountyVotes(2020), v24 = leanCountyVotes(2024);
  const row = (v: { d: Float64Array; r: Float64Array; o: Float64Array }, i: number): number[] => [v.d[i], v.r[i], v.d[i] + v.r[i] + v.o[i]];
  // MEDSL countypres_2000-2016.csv: 2016, Texas, Loving: Clinton 4, Trump 58, összes 65
  assert.deepEqual(row(v16, CTY.loving), [4, 58, 65]);
  // MEDSL: 2016, Connecticut régi megyéi helyett régiók állnak (becslés) – a dokumentált 2016-os Fairfield megye (243 852 / 160 077) nem sor
  assert.equal(leanCountyStatus(CTY.westernCt, 2016), 'est');
  // tonmcg 2020: District of Columbia 317 323 D, 18 586 R, összes 344 356; Cook County 1 725 973 D, 558 269 R, összes 2 321 399; Los Angeles 3 028 885 / 1 145 530 / 4 263 443
  assert.deepEqual(row(v20, CTY.dc), [317323, 18586, 344356]);
  assert.deepEqual(row(v20, CTY.cook), [1725973, 558269, 2321399]);
  assert.deepEqual(row(v20, CTY.losAngeles), [3028885, 1145530, 4263443]);
  // tonmcg 2024: Los Angeles 2 417 109 D, 1 189 862 R, összes 3 728 427; Oglala Lakota 2 567 / 406 / 3 062; Loving 10 / 86 / 97; New York County 533 782 / 113 921 / 647 703;
  // Maui 38 905 / 22 621 / 62 893; Autauga 7 439 / 20 484 / 28 190; Connecticut régiói: Capitol 285 105 / 181 038 / 474 268, Greater Bridgeport 83 461 / 51 519 / 137 015, Western 181 194 / 122 302 / 308 300
  assert.deepEqual(row(v24, CTY.losAngeles), [2417109, 1189862, 3728427]);
  assert.deepEqual(row(v24, CTY.oglala), [2567, 406, 3062]);
  assert.deepEqual(row(v24, CTY.loving), [10, 86, 97]);
  assert.deepEqual(row(v24, CTY.newYork), [533782, 113921, 647703]);
  assert.deepEqual(row(v24, CTY.maui), [38905, 22621, 62893]);
  assert.deepEqual(row(v24, CTY.autauga), [7439, 20484, 28190]);
  assert.deepEqual(row(v24, CTY.capitolCt), [285105, 181038, 474268]);
  assert.deepEqual(row(v24, CTY.bridgeportCt), [83461, 51519, 137015]);
  assert.deepEqual(row(v24, CTY.westernCt), [181194, 122302, 308300]);
  // kétpárti arány 2000–2012 (0,1 %): MEDSL Autauga 2000: Gore 4 942, Bush 11 993 → 29,2 %; Los Angeles 2008: 2 295 853 / 956 425 → 70,6 %;
  // Cook 2012: 1 488 537 / 495 542 → 75,0 %; Harris (TX) 2004: 475 865 / 584 723 → 44,9 %; Broomfield 2004: 10 935 / 12 007 → 47,7 %
  assert.equal(leanCountyShare(2000)[CTY.autauga], 0.292);
  assert.equal(leanCountyShare(2008)[CTY.losAngeles], 0.706);
  assert.equal(leanCountyShare(2012)[CTY.cook], 0.75);
  assert.equal(leanCountyShare(2004)[CTY.harris], 0.449);
  assert.equal(leanCountyShare(2004)[CTY.broomfield], 0.477);
  // New York 2012 (becslés): Kings megye a fájlban 580 225 D, 112 957 R (83,7 %); a fúziós listákkal a hivatalos tagállami összegre skálázva (D ×1,0374, R ×1,1201) 82,6 %
  assert.equal(leanCountyShare(2012)[CTY.kings], 0.826);
  // 2016–2024: az arány a szavazatszámokból
  near(leanCountyShare(2024)[CTY.losAngeles], 2417109 / (2417109 + 1189862), 1e-12, 'Los Angeles 2024');
  near(leanCountyShare(2016)[CTY.loving], 4 / 62, 1e-12, 'Loving 2016');
});

test('pártmodell: dimenziók, együtthatók, illeszkedés', () => {
  assert.deepEqual(leanDims(), ['ba', 'dens', 'blk', 'his', 'asn', 'ain', 'a65', 'inc']);
  const sc = leanDimScale();
  assert.deepEqual(sc.mean, [0.356, 2.3192, 0.11912, 0.19336, 0.05876, 0.00507, 0.17208, 11.31028]);
  assert.deepEqual(sc.sd, [0.11686, 0.73525, 0.12032, 0.16868, 0.06833, 0.0298, 0.04138, 0.25656]);
  // standardizálás a units.json egységeiből: arány 0,1 %-ban, sűrűség fő/km², jövedelem dollár
  const raw = leanRawDims({ ba: 356, dens: 100, blk: 119.12, his: 193.36, asn: 58.76, ain: 5.07, a65: 172.08, inc: 81600 });
  near(raw[0], 0.356, 1e-12, 'ba'); near(raw[1], 2, 1e-12, 'log10 sűrűség'); near(raw[7], Math.log(81600), 1e-12, 'ln jövedelem');
  const z = leanZ({ ba: 356 + 116.86, dens: 100, blk: 119.12, his: 193.36, asn: 58.76, ain: 5.07, a65: 172.08, inc: 81600 });
  near(z[0], 1, 1e-9, 'z(ba)'); near(z[1], (2 - 2.3192) / 0.73525, 1e-9, 'z(dens)'); near(z[2], 0, 1e-9, 'z(blk)');
  near(leanRawDims({ ba: 0, dens: 0, blk: 0, his: 0, asn: 0, ain: 0, a65: 0, inc: 50000 })[1], Math.log10(0.05), 1e-12, 'a sűrűség alsó vágása');
  assert.ok(Number.isNaN(leanZ({ ba: NaN, dens: 10, blk: 0, his: 0, asn: 0, ain: 0, a65: 0, inc: 50000 })[0]));
  // hiányzó medián jövedelem: De Baca megye (NM, 35011). ACS 2020–2024: tagállami medián 64 059 $, egy főre jutó jövedelem 34 932 $ (megye) és 36 218 $ (tagállam)
  assert.deepEqual(leanIncomeEstimates(), [{ row: CTY.deBaca, inc: Math.round((64059 * 34932) / 36218) }]);
  assert.equal(leanIncomeEstimates()[0].inc, 61784);
  const noInc = { ba: 200, dens: 0.3, blk: 5, his: 400, asn: 2, ain: 10, a65: 250, inc: NaN };
  assert.ok(Number.isNaN(leanZ(noInc)[7]));
  near(leanCountyZ(CTY.deBaca, noInc)[7], (Math.log(61784) - 11.31028) / 0.25656, 1e-9, 'z(inc) a becsült jövedelemmel');
  assert.ok(leanCountyZ(CTY.deBaca, noInc).every(Number.isFinite));
  assert.ok(Number.isNaN(leanCountyZ(CTY.autauga, noInc)[7]), 'más megyére nincs becsült jövedelem');
  assert.deepEqual(leanCountyZ(CTY.deBaca, { ...noInc, inc: 50000 }), leanZ({ ...noInc, inc: 50000 }), 'ha van jövedelem a profilban, azt használja');
  // évenként 8 együttható és 9 körzeti állandó
  for (const y of leanYears()) { const c = leanCoef(y); assert.equal(c.beta.length, 8); assert.equal(c.fe.length, 9); assert.ok([...c.beta, ...c.fe].every((x) => Number.isFinite(x) && Math.abs(x) < 1.5)); }
  // illeszkedés (README): 2024-ben R² 0,838, maradék szórás 0,296 logit, keresztellenőrzés 0,827; 2000-ben R² 0,636
  const fit = leanFit();
  assert.deepEqual(fit.map((f) => f.year), leanYears());
  assert.deepEqual(fit[6], { year: 2024, n: 3114, r2: 0.8381, sd: 0.2961, cv: 0.8273 });
  assert.deepEqual(fit[0], { year: 2000, n: 3104, r2: 0.6362, sd: 0.3532, cv: 0.6027 });
  assert.ok(fit.every((f) => f.r2 > 0.6 && f.cv > 0.6 && f.cv < f.r2 && f.sd > 0.25 && f.sd < 0.4 && f.n >= 3104));
  // az átrendeződés adata: a végzettség együtthatója 2000 és 2024 között a négyszeresére nő, a spanyol ajkúaké 2016 után esik, az ázsiaiaké eltűnik
  const ba = leanCoefSeries('ba'), his = leanCoefSeries('his'), asn = leanCoefSeries('asn');
  assert.deepEqual(ba, [0.1101, 0.2338, 0.2757, 0.2709, 0.4466, 0.4644, 0.4784]);
  assert.ok(his[4] > his[5] && his[5] > his[6] && his[6] < 0.5 * his[4]); assert.ok(asn[6] < 0.02 && asn[0] > 0.1);
  assert.throws(() => leanCoefSeries('xyz'));
  // modell: állandó + együtthatók; területre nincs érték
  const c24 = leanCoef(2024), zz = [1, 0, 0, 0, 0, 0, 0, -1];
  near(leanModelLogit(2024, zz, 9), c24.fe[8] + c24.beta[0] - c24.beta[7], 1e-12, 'modell');
  assert.ok(Number.isNaN(leanModelLogit(2024, zz, 0)));
  // a megyei maradék a hívó profiljával: modell + maradék = a megye 2024-es logitja
  near(leanModelLogit(2024, zz, 9) + leanCountyResidualFor(CTY.losAngeles, zz), Math.log(2417109 / 1189862), 1e-9, 'maradék a hívó profiljával');
  assert.ok(Number.isNaN(leanCountyResidualFor(CTY.kalawao, zz)));
  near(leanCountyLogit()[CTY.losAngeles], Math.log(2417109 / 1189862), 1e-12, 'megyei logit');
  // a megyei maradék szórása (szavazattal súlyozva) megegyezik a regresszió maradék szórásával
  const b = leanCountyResidual(), w = leanCountyVotes(2024); let sw = 0, s2 = 0;
  for (let i = 0; i < b.length; i++) if (!Number.isNaN(b[i]) && leanCountyStatus(i, 2024) === 'doc') { const x = w.d[i] + w.r[i]; sw += x; s2 += x * b[i] * b[i]; }
  near(Math.sqrt(s2 / sw), 0.2961, 0.002, 'a maradék szórása 2024');
  for (const y of [2016, 2020] as const) { const r = leanCountyResidual(y); assert.ok(Array.from(r).every((x) => Number.isNaN(x) || Math.abs(x) < 3)); near(pearson(Array.from(r).filter((x) => !Number.isNaN(x)), Array.from(b).filter((x) => !Number.isNaN(x))), 0.9, 0.1, `a ${y}-os és a 2024-es maradék korrelációja`); }
  // a megyén belüli gradiens és a kalibráció adatai
  const g = leanWithinGradient(), cal = leanCalibration();
  assert.equal(g.length, 8); assert.equal(g[5], c24.beta[5], 'az őslakos arány gradiense rögzített');
  assert.deepEqual([cal.rho, cal.lam], [300, 4]);
  assert.ok(cal.rmse[0] > cal.rmse[1] && cal.rmse[1] > cal.rmse[2] && cal.rmse[2] < 0.4, 'a kalibráció csökkenti a körzeti hibát');
  assert.ok(cal.whole[0] >= 15 && cal.whole[1] < 0.5, 'az egész megyékből álló körzetek hibája a kerekítésen belül van');
  // részvételi modell
  const tm = leanTurnoutModel();
  assert.equal(tm.beta.length, 8); assert.equal(tm.fe.length, 9); assert.ok(tm.r2 > 0.6 && tm.sd < 0.25);
  const rate = leanTurnoutModelRate([0, 0, 0, 0, 0, 0, 0, 0], 3); assert.ok(rate > 0.6 && rate < 0.7); assert.ok(Number.isNaN(leanTurnoutModelRate([0, 0, 0, 0, 0, 0, 0, 0], 0)));
  assert.ok(tm.beta[0] > 0 && tm.beta[7] > 0, 'a végzettség és a jövedelem növeli a részvételt');
});

test('face-ek: a megyén belüli szerkezet pontosan visszaadja a megyei és tagállami 2024-es eredményt', () => {
  const nf = leanFaceCount(), start = leanCountyFaceStart(), fc = leanFaceCounty(), v = leanFaceVotes(), L = leanFaceLogit(), off = leanFaceOffset(), sh = leanFaceShare();
  assert.equal(nf, 14441); assert.equal(start.length, 3236); assert.equal(start[3235], 14441); assert.equal(v.length, 14441); assert.equal(L.length, 14441);
  const c24 = leanCountyVotes(2024), st = leanCountyStates(), sv = leanStateVotes(2024), div = leanStateDivisions();
  const D = new Float64Array(3235), V = new Float64Array(3235), SD = new Float64Array(56);
  for (let f = 0; f < nf; f++) {
    const c = fc[f]; assert.ok(f >= start[c] && f < start[c + 1]);
    if (Number.isNaN(L[f])) { assert.equal(div[st[c]], 0, 'csak a területeken nincs érték'); assert.equal(v[f], 0); continue; }
    V[c] += v[f]; D[c] += v[f] * sh[f]; SD[st[c]] += v[f] * sh[f];
  }
  let single = 0, maxDev = 0;
  for (let c = 0; c < 3235; c++) {
    if (Number.isNaN(c24.d[c])) { assert.equal(V[c], 0); continue; }
    assert.equal(V[c], c24.d[c] + c24.r[c], `a face-szavazatok összege a megye kétpárti szavazata (megye ${c})`);
    maxDev = Math.max(maxDev, Math.abs(D[c] - c24.d[c]));
    if (start[c + 1] - start[c] === 1) { single++; assert.equal(off[start[c]], 0); }
  }
  assert.ok(maxDev < 0.01, `a face-ek megyénként a demokrata szavazatszámot adják ki (legnagyobb eltérés ${maxDev} szavazat)`);
  assert.ok(single > 1400 && single < 1600);
  for (let u = 0; u < 56; u++) if (div[u] > 0) near(SD[u], sv.d[u], 0.05, `tagállam ${u} demokrata szavazata a face-ekből`);
  // Kalawao: nincs saját eredmény; a darabja Maui megye logitját kapja, nulla súllyal
  const k = start[CTY.kalawao]; assert.equal(start[CTY.kalawao + 1] - k, 1); assert.equal(v[k], 0); near(L[k], Math.log(38905 / 22621), 1e-12, 'Kalawao'); assert.equal(off[k], 0);
  // területek: NaN
  assert.equal(nan(L), 161); assert.equal(nan(off), 161);
  // az eltérések nagyságrendje: a megyén belüli szórás kisebb, mint a megyék közötti
  let n = 0, s2 = 0; for (let f = 0; f < nf; f++) if (!Number.isNaN(off[f]) && v[f] > 0) { n += v[f]; s2 += v[f] * off[f] * off[f]; }
  const sd = Math.sqrt(s2 / n); assert.ok(sd > 0.2 && sd < 0.7, `a megyén belüli eltérések szórása ${sd}`);
  assert.ok(Array.from(off).every((x) => Number.isNaN(x) || Math.abs(x) < 6));
  // tetszőleges face-unió: megyénként a megyei arányt, tagállamonként a tagállami arányt adja
  const byCounty = leanAggregate(fc, 3235), cs = leanCountyShare(2024);
  for (let c = 0; c < 3235; c++) if (!Number.isNaN(cs[c])) near(byCounty.share[c], cs[c], 1e-8, `megye ${c}`); else assert.ok(Number.isNaN(byCounty.share[c]));
  const byState = leanAggregate(Array.from(fc, (c) => st[c]), 56), ss = leanStateShare(2024);
  for (let u = 0; u < 56; u++) if (div[u] > 0) near(byState.share[u], ss[u], 1e-8, `tagállam ${u}`); else assert.ok(Number.isNaN(byState.share[u]));
  assert.equal(sum(byState.votes), 75007075 + 77294850);
  const all = leanAggregate(new Int8Array(nf), 1); near(all.share[0], leanNationalShare(2024), 1e-9, 'országos arány a face-ekből');
});

test('körzetek: becsült kétpárti arány és pártállás', () => {
  const sizes = { cd120: 435, cd119: 435, sldu: 1958, sldl: 4873 }, missing = { cd120: 0, cd119: 0, sldu: 8, sldl: 40 };
  for (const l of LEAN_LAYERS) {
    for (const y of LEAN_VOTE_YEARS) {
      const s = leanDistrictShare(l, y);
      assert.equal(s.length, sizes[l]); assert.equal(nan(s), missing[l], `${l} ${y}: Puerto Rico körzeteiben nincs elnökválasztás`);
      assert.ok(Array.from(s).every((x) => Number.isNaN(x) || (x > 0.03 && x < 0.99)));
      const lean = leanDistrictLean(l, y); near(lean[0], s[0] - leanNationalShare(y), 1e-12, 'pártállás');
    }
    // a 2016-os, 2020-as és 2024-es körzeti becslések erősen együtt mozognak
    const a = Array.from(leanDistrictShare(l, 2024)).filter((x) => !Number.isNaN(x)), b = Array.from(leanDistrictShare(l, 2016)).filter((x) => !Number.isNaN(x));
    assert.ok(pearson(a, b) > 0.93, `${l}: 2016–2024 korreláció`);
  }
  // az egyetlen körzetből álló tagállamokban a körzet aránya a tagállamé (0,1 % pontossággal): AK, DE, ND, SD, VT, WY
  for (const y of LEAN_VOTE_YEARS) for (const [cd, st] of [[CD.ak, ST.ak], [CD.de, ST.de], [CD.nd, ST.nd], [CD.sd, ST.sd], [CD.vt, ST.vt], [CD.wy, ST.wy]]) {
    near(leanDistrictShare('cd120', y)[cd], leanStateShare(y)[st], 0.00051, `egykörzetes tagállam ${st}, ${y}`);
    near(leanDistrictShare('cd119', y)[cd], leanStateShare(y)[st], 0.00051, `egykörzetes tagállam ${st}, ${y} (119. Kongresszus)`);
  }
  // hivatalos tagállami eredmény (FEC 2024): Wyoming 69 527 D, 192 633 R → 26,5 %
  near(leanDistrictShare('cd120')[CD.wy], 69527 / (69527 + 192633), 0.001, 'Wyoming 2024');
  // a körzetek mediánja az országos arány alatt van (a demokrata szavazatok koncentráltabbak), de nem messze tőle
  const s = Array.from(leanDistrictShare('cd120')).sort((x, y) => x - y), med = s[217];
  assert.ok(med > 0.44 && med < 0.5, `a körzetek mediánja ${med}`);
});

test('a 2026-os képviselőházi választás: tények és a belőlük adódó környezet', () => {
  const h = leanHouse2026();
  assert.equal(h.length, 435);
  assert.equal(h.filter((x) => x.winner === 'D').length, 260); assert.equal(h.filter((x) => x.winner === 'R').length, 175);
  assert.equal(h.filter((x) => x.flip === 'D').length, 52); assert.equal(h.filter((x) => x.flip === 'R').length, 4);
  assert.equal(h.filter((x) => x.runoff).length, 2); assert.equal(h.filter((x) => x.contested).length, 415);
  assert.deepEqual(['D', 'R', 'B', 'I', ''].map((p) => h.filter((x) => x.incumbent === p).length), [183, 176, 0, 1, 75]);
  for (const x of h) {
    if (x.contested) { assert.ok(x.dShare > 0 && x.rShare > 0 && x.dShare + x.rShare <= 1.0011); if (!x.runoff) assert.equal(x.winner, x.dShare > x.rShare ? 'D' : 'R'); assert.ok(Number.isFinite(x.over)); }
    else { assert.ok(Number.isNaN(x.share2p) && Number.isNaN(x.over)); }
    if (x.flip) assert.equal(x.flip, x.winner);
    assert.ok(x.lean > 0.1 && x.lean < 0.95);
  }
  // kézzel ellenőrzött sorok (house_2026_districts.csv, Wikipedia 1393874362. változat)
  const pick = (i: number): unknown[] => { const x = h[i]; return [x.winner, x.dShare, x.rShare, x.incumbent, x.flip]; };
  assert.deepEqual(pick(CD.al01), ['R', 0.41, 0.589, '', '']);            // AL-1: Carl (R) 58,9 %, Jones (D) 41,0 %; a hivatalban lévő visszavonult
  assert.deepEqual(pick(CD.ne02), ['D', 0.568, 0.406, '', 'D']);          // NE-2: Powell (D) 56,8 %, Harding (R) 40,6 %; demokrata nyereség
  assert.deepEqual(pick(CD.pa10), ['D', 0.55, 0.447, 'R', 'D']);          // PA-10: Stelson (D) 55,0 %, Perry (R, hivatalban) 44,7 %
  assert.deepEqual(pick(CD.tx15), ['D', 0.623, 0.377, 'R', 'D']);         // TX-15: Pulido (D) 62,3 %, De La Cruz (R, hivatalban) 37,7 %
  assert.deepEqual(pick(CD.me02), ['R', 0.492, 0.508, '', 'R']);          // ME-2: LePage (R) 50,8 %, Dunlap (D) 49,2 %; republikánus nyereség
  assert.deepEqual(pick(CD.ny14), ['D', 0.784, 0.214, 'D', '']);          // NY-14: Ocasio-Cortez (D) 78,4 %, Hysenaj (R) 21,4 %
  assert.deepEqual(pick(CD.wy), ['R', 0.335, 0.542, '', '']);             // WY: Gray (R) 54,2 %, Kinney (D) 33,5 %
  assert.deepEqual(pick(CD.ak), ['R', NaN, 0.514, 'R', '']);              // AK: Begich (R) 51,4 %, a kihívó független
  assert.deepEqual(pick(CD.fl10), ['D', NaN, NaN, 'D', '']);              // FL-10: Frost (D) ellenfél nélkül, százalék nélkül
  assert.deepEqual(pick(CD.ca40), ['R', NaN, 1, 'R', '']);                // CA-40: két republikánus jelölt (52,5 % + 47,5 %)
  // küldöttek: DC 87,3 % D, Amerikai Szamoa 60,7 % R, Guam 51,0 % D, Északi-Mariana-szigetek 63,7 % R, Puerto Rico: nem volt választás, Virgin-szigetek 76,9 % D
  assert.deepEqual(leanDelegates2026(), [{ st: 8, winner: 'D', share: 0.873 }, { st: 51, winner: 'R', share: 0.607 }, { st: 52, winner: 'D', share: 0.51 }, { st: 53, winner: 'R', share: 0.637 },
    { st: 54, winner: '', share: NaN }, { st: 55, winner: 'D', share: 0.769 }]);
  // országos szavazatösszeg (Wikipedia-infobox): D 67 308 741 (56,3 %), R 50 342 101 (42,1 %), részvétel 48,8 %
  const nat = leanHouse2026National();
  assert.deepEqual([nat.d, nat.r, nat.dShare, nat.rShare, nat.turnout], [67308741, 50342101, 0.563, 0.421, 0.488]);
  near(nat.share2p, 0.5721, 0.0001, 'országos kétpárti arány 2026');
  // a körzetek becsült pártállása és a 2026-os eredmény rangkorrelációja a megvívott körzetekben: > 0,9 (README: 0,973)
  const cont = h.filter((x) => x.contested), rk = pearson(ranks(cont.map((x) => x.lean)), ranks(cont.map((x) => x.share2p)));
  assert.ok(rk > 0.9, `rangkorreláció ${rk}`); near(rk, 0.9726, 0.003, 'rangkorreláció');
  // környezet: a megvívott körzetek átlagos eltolódása a 2024-es alapvonalhoz képest ~0,34 logit (50 %-nál ~8,5 pont) a demokraták javára
  const env = leanEnv2026();
  assert.equal(env.n, 415); assert.ok(env.e > 0.3 && env.e < 0.38 && env.inc > 0 && env.inc < 0.15);
  near(env.raw, env.e, 0.02, 'nyers átlag'); near(env.med, env.e, 0.03, 'medián'); near(env.nat, Math.log(nat.share2p / (1 - nat.share2p)) - Math.log(leanNationalShare(2024) / (1 - leanNationalShare(2024))), 0.0002, 'országos szavazatarányból');
  // a körzeti felül- és alulteljesítés átlaga nulla, szórása a csomagban közölt érték
  const ov = cont.map((x) => x.over), m = sum(ov) / ov.length, sd = Math.sqrt(sum(ov.map((x) => (x - m) ** 2)) / ov.length);
  near(m, 0, 0.003, 'a felül- és alulteljesítés átlaga'); near(sd, env.sd, 0.003, 'a felül- és alulteljesítés szórása');
  near(h[CD.tx15].over, 0.56, 0.02, 'TX-15 felülteljesítés');
});

test('részvétel: megyei arányok és az országos sor', () => {
  // országos szavazat / CVAP a megyei becslésekből: 2016 58,8 %, 2020 66,4 %, 2024 63,4 %
  const want: Record<LeanVoteYear, number> = { 2016: 0.588, 2020: 0.664, 2024: 0.634 };
  for (const y of LEAN_VOTE_YEARS) {
    const t = leanCountyTurnout(y), tot = leanCountyTotal(y); let v = 0, c = 0;
    for (let i = 0; i < t.length; i++) if (!Number.isNaN(t[i])) { v += tot[i]; c += tot[i] / t[i]; }
    near(v / c, want[y], 0.003, `országos részvétel ${y}`);
    assert.ok(Array.from(t).every((x) => Number.isNaN(x) || x > 0.15));
  }
  // néhány nagyon kis megyében az arány 1 fölötti (a CVAP mintavételi hibája): Loving (TX) 97 szavazat
  const t24 = leanCountyTurnout(2024);
  assert.equal(Array.from(t24).filter((x) => x > 1).length, 5); assert.ok(t24[CTY.loving] > 1);
  near(t24[CTY.losAngeles], 0.587, 0.0005, 'Los Angeles 2024'); near(leanCountyTurnout(2020)[CTY.losAngeles], 0.654, 0.0005, 'Los Angeles 2020');
  // országos sor (benchmarks.json): 1976 81 601 344 szavazat / 146 548 ezer fő; 2018 113 631 829 / 249 748; 2020 158 430 091 / 252 274; 2024 155 238 302 / 260 363
  const tn = leanNationalTurnout();
  assert.equal(tn.length, 24); assert.equal(tn[0].year, 1976); assert.equal(tn[23].year, 2024); assert.ok(!tn.some((r) => r.year === 2022));
  const at = (y: number): unknown[] => { const r = tn.find((x) => x.year === y); assert.ok(r); return [r.kind, r.ballots, r.vap, r.kindOfSource]; };
  assert.deepEqual(at(1976), ['P', 81601, 146548, 'academic']); assert.deepEqual(at(2018), ['M', 113632, 249748, 'official']);
  assert.deepEqual(at(2020), ['P', 158430, 252274, 'official']); assert.deepEqual(at(2024), ['P', 155238, 260363, 'official']);
  const mean = (k: string): number => { const r = tn.filter((x) => x.kind === k); return sum(r.map((x) => x.rate)) / r.length; };
  assert.equal(tn.filter((x) => x.kind === 'P').length, 13); assert.equal(tn.filter((x) => x.kind === 'M').length, 11);
  near(mean('P'), 0.556, 0.002, 'elnökválasztási átlag'); near(mean('M'), 0.363, 0.002, 'félidős átlag');
  near(tn[23].rate, 0.596, 0.0005, 'részvétel 2024');
  // félidőben a közölt szavazat nélküli körzetek száma (kézzel a house_races_1976_2024.csv-ből): a sor ott alsó határ
  assert.deepEqual(tn.filter((x) => x.kind === 'M').map((x) => x.unreported), [15, 11, 14, 12, 13, 21, 6, 5, 3, 5, 4]); assert.ok(tn.every((x) => x.kind === 'M' || x.unreported === 0));
});
