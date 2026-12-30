import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  HOUSE_SEATS, STATE_UNITS, apportion, apportionOrder, apportionmentPop, apportionmentPopYears, apportionmentYears, ballotMeasures2026, benchmarkSeries, benchmarks, congressYears, ecAnomalies, ecElection, ecYears,
  electionsMeta, electionsPack, electorCensusYears, electorsByCensus, governors2026, house2026, houseAggregate, houseCycles, houseSeat, houseSeatRange, houseSize, apportionedSeats, electionSource, electionSourceKind, houseWinners, midterms, otherWinners,
  presAdjustments, presSource, presSourceKind, presState, presYears, priority2020, seatsByCensus, senate2026, senate2026Totals, senateAggregate, senateRaces, turnout,
} from '../src/usa/pack-elections.ts';

// a közös gerinc (stage/spine.json, `st`) sorrendje: FIPS szerint 50 állam + DC, majd az öt terület
const USPS = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY AS GU MP PR VI'.split(' ');
const S = (u: string): number => { const i = USPS.indexOf(u); assert.ok(i >= 0, u); return i; };
const sum = (a: ArrayLike<number>): number => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; };
const count = (s: string, c: string): number => s.split(c).length - 1;

test('választási csomag: méret, fejléc, források, státuszok', () => {
  const bytes = readFileSync(new URL('../data/usa/elections.json', import.meta.url)).length;
  assert.ok(bytes <= 230000, `elections.json ${bytes} bájt, a keret 230 000`);
  const m = electionsMeta();
  assert.equal(m.v, 1); assert.equal(m.asOf, '2026-12-30');
  assert.ok(m.sources.every((s) => ['official', 'academic', 'tertiary'].includes(s.kind) && s.url.startsWith('https://') && s.lic.length > 0));
  assert.ok(Object.keys(m.status).length > 100 && Object.values(m.status).every((s) => ['doc', 'est', 'mixed'].includes(s)));
  assert.equal(m.status['bm.tp'], 'est'); assert.equal(m.status['ec.sv'], 'doc'); assert.equal(m.status['hagg.vd'], 'mixed'); assert.equal(m.status['bench.house'], 'est');
  // minden tábla forrásazonosítója szerepel a fejlécben; a 2026-os táblák forrása harmadlagos
  const ids = new Map(m.sources.map((s) => [s.id, s.kind])), p = electionsPack();
  for (const id of [p.ec.src, p.ea.src, p.app.src, ...p.pres.src, ...p.house.src, ...p.senate.src, ...p.hagg.src, ...p.sagg.src, p.mid.src, p.turn.src, p.bm.src]) assert.ok(ids.has(id), id);
  for (const id of [p.y26.sen.src, p.y26.gov.src, p.y26.house.src, p.bm.src, p.mid.src]) assert.equal(ids.get(id), 'tertiary');
  assert.equal(ids.get(p.ec.src), 'official'); assert.equal(ids.get('medsl'), 'academic');
});

test('elektori kollégium 1789–2024: az évenkénti összegek a hivatalos létszámot adják', () => {
  const years = ecYears();
  assert.equal(years.length, 60); assert.equal(years[0], 1789); assert.equal(years[59], 2024);
  for (const y of years) {
    const e = ecElection(y)!;
    assert.equal(sum(e.states.map((s) => s.ev)), e.electors, `${y}: az állami elektorszámok összege`);
    const per = e.candidates.map(() => 0); for (const s of e.states) for (const [c, v] of s.votes) per[c] += v;
    e.candidates.forEach((c, i) => assert.equal(per[i], c.ev, `${y} ${c.name}`));
    assert.equal(sum(per), e.cast); assert.ok(e.cast <= (e.doubleVote ? 2 : 1) * e.electors);
    const vper = e.vice.map(() => 0); for (const s of e.states) for (const [c, v] of s.vp) vper[c] += v;
    e.vice.forEach((c, i) => assert.equal(vper[i], c.ev, `${y} alelnök ${c.name}`)); assert.equal(e.vice.length === 0, e.doubleVote); assert.ok(sum(vper) <= e.electors);
    if (y >= 1964) assert.equal(e.electors, 538, `${y}: 538 elektor`);
    assert.equal(e.doubleVote, y <= 1800);
  }
  assert.deepEqual(years.filter((y) => ecElection(y)!.decidedBy !== 'E'), [1800, 1824, 1876]);
  assert.equal(ecElection(1788), undefined);
});

test('elektori kollégium: a NARA tábláiból kézzel ellenőrzött értékek', () => {
  const ev = (y: number, re: RegExp): number => sum(ecElection(y)!.candidates.filter((c) => re.test(c.name)).map((c) => c.ev));
  const st = (y: number, u: string): Record<string, number> => { const e = ecElection(y)!, r = e.states.find((x) => x.s === S(u))!; return Object.fromEntries(r.votes.map(([c, v]) => [e.candidates[c].name.split(' ').pop()!, v])); };
  assert.equal(ev(2024, /Trump/), 312); assert.equal(ev(2024, /Harris/), 226);
  assert.equal(ev(2020, /Biden/), 306); assert.equal(ev(2020, /Trump/), 232);
  // 2016: 304–227, hét elektor más jelöltre szavazott (Texas 2, Washington 4, Hawaii 1): a NARA „Other” oszlopai egy „*” sorban
  assert.equal(ev(2016, /Trump/), 304); assert.equal(ev(2016, /Clinton/), 227); assert.equal(ev(2016, /^\*$/), 7);
  assert.deepEqual(st(2016, 'TX'), { Trump: 36, '*': 2 }); assert.deepEqual(st(2016, 'WA'), { Clinton: 8, '*': 4 }); assert.deepEqual(st(2016, 'HI'), { Clinton: 3, '*': 1 });
  assert.deepEqual(st(2024, 'ME'), { Trump: 1, Harris: 3 }); assert.deepEqual(st(2024, 'NE'), { Trump: 4, Harris: 1 });
  // alelnöki szavazatok: 2024-ben Nebraska megosztott (Vance 4, Walz 1), országosan Vance 312, Walz 226
  const ne = ecElection(2024)!.states.find((x) => x.s === S('NE'))!, vice = ecElection(2024)!.vice;
  assert.deepEqual(Object.fromEntries(ne.vp.map(([c, v]) => [vice[c].name.split(' ').pop()!, v])), { Vance: 4, Walz: 1 });
  assert.equal(vice.find((v) => /Vance/.test(v.name))!.ev, 312); assert.equal(vice.find((v) => /Walz/.test(v.name))!.ev, 226);
  const e24 = ecElection(2024)!; assert.match(e24.candidates[e24.winner].name, /Trump/); assert.equal(e24.candidates[e24.winner].party, 'R'); assert.equal(e24.majority, 270);
  // 2000: Bush 271, Gore 266; DC három elektorából egy tartózkodott
  assert.equal(ev(2000, /Bush/), 271); assert.equal(ev(2000, /Gore/), 266);
  const dc = ecElection(2000)!.states.find((x) => x.s === S('DC'))!; assert.equal(dc.ev, 3); assert.equal(sum(dc.votes.map((v) => v[1])), 2);
  // 1789: 69 elektor két-két szavazattal, Washington mind a 69-et megkapta; 1800: Jefferson–Burr 73–73, a Ház döntött
  const e1789 = ecElection(1789)!; assert.equal(e1789.electors, 69); assert.equal(e1789.cast, 138); assert.equal(ev(1789, /Washington/), 69);
  assert.equal(ev(1800, /Jefferson/), 73); assert.equal(ev(1800, /Burr/), 73);
  // 1824: Jackson 99 szavazattal vezetett, a Ház John Quincy Adamst (84) választotta meg
  const e1824 = ecElection(1824)!; assert.equal(ev(1824, /Jackson/), 99); assert.match(e1824.candidates[e1824.winner].name, /Adams/); assert.equal(e1824.candidates[e1824.winner].ev, 84);
  assert.equal(ev(1876, /Hayes/), 185); assert.equal(ev(1876, /Tilden/), 184);
  assert.equal(ev(1912, /Wilson/), 435); assert.equal(ev(1912, /Roosevelt/), 88); assert.equal(ev(1912, /Taft/), 8);
  // 1864: tizenegy déli állam szerepel a táblában elektori szavazat nélkül
  assert.equal(ecElection(1864)!.states.filter((s) => s.ev === 0).length, 11); assert.equal(ecElection(1864)!.electors, 233);
  const an = ecAnomalies(); assert.equal(an.length, 136);
  assert.ok(an.some((a) => a.year === 2016 && a.s === S('TX') && a.kind === 'ps')); assert.ok(an.some((a) => a.year === 2000 && a.s === S('DC') && a.kind === 'ne'));
});

test('elektorok helykiosztási időszakonként', () => {
  const cs = electorCensusYears(); assert.equal(cs.length, 23); assert.ok(!cs.includes(1920));
  const e20 = electorsByCensus(2020)!, s20 = seatsByCensus(2020)!;
  assert.equal(e20.length, STATE_UNITS); assert.equal(sum(e20), 538);
  assert.equal(e20[S('CA')], 54); assert.equal(e20[S('TX')], 40); assert.equal(e20[S('FL')], 30); assert.equal(e20[S('NY')], 28); assert.equal(e20[S('DC')], 3);
  for (let i = 0; i < STATE_UNITS; i++) assert.equal(e20[i], i === S('DC') ? 3 : s20[i] + 2);
  assert.equal(sum(electorsByCensus(2010)!), 538); assert.equal(electorsByCensus(2010)![S('CA')], 55);
  assert.equal(sum(electorsByCensus(1950)!), 537); assert.equal(electorsByCensus(1950)![S('DC')], 0); assert.equal(electorsByCensus(1790)![S('VA')], 21);
  // az időszak utolsó választásának állami elektorszámai megegyeznek az elektori táblával
  const last = ecElection(2024)!; for (const r of last.states) assert.equal(r.ev, e20[r.s]);
});

test('helykiosztás 1789–2020: az oszlopok összege a Ház akkori létszáma', () => {
  const size: Record<number, number> = { 1789: 65, 1790: 106, 1800: 142, 1810: 186, 1820: 213, 1830: 242, 1840: 232, 1850: 237, 1860: 243, 1870: 293, 1880: 332, 1890: 357, 1900: 391, 1950: 437 };
  const cs = apportionmentYears(); assert.equal(cs.length, 25);
  for (const c of cs) { const s = seatsByCensus(c)!; assert.equal(sum(s), size[c] ?? 435, `${c}`); assert.equal(houseSize(c), sum(s)); assert.equal(s[S('DC')], 0); }
  assert.deepEqual(seatsByCensus(1920), seatsByCensus(1910));
  const s20 = seatsByCensus(2020)!, s10 = seatsByCensus(2010)!;
  assert.equal(s20[S('CA')], 52); assert.equal(s20[S('TX')], 38); assert.equal(s20[S('FL')], 28); assert.equal(s20[S('NY')], 26); assert.equal(s20[S('MT')], 2); assert.equal(s20[S('WY')], 1);
  assert.equal(s10[S('CA')], 53); assert.equal(s10[S('NY')], 27); assert.equal(s10[S('TX')], 36);
  assert.equal(seatsByCensus(1789)![S('VA')], 10); assert.equal(seatsByCensus(1950)![S('AK')], 1); assert.equal(seatsByCensus(1950)![S('HI')], 1);
});

test('Huntington–Hill: a 2020-as kiosztási népességből a hivatalos helyek és a hivatalos elsőbbségi sorrend', () => {
  const pop = apportionmentPop(2020)!;
  assert.equal(sum(pop), 331108434); assert.equal(pop[S('CA')], 39576757); assert.equal(pop[S('DC')], 0);
  assert.deepEqual(apportion(pop, 435), seatsByCensus(2020));
  // a korábbi kiosztások: 1930-tól pontosan a tényleges helyek; 1910-ben és 1950-ben a később felvett két-két állam 1–1 helye nélkül
  for (const c of [1910, 1930, 1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020]) {
    const a = apportion(apportionmentPop(c)!, apportionedSeats(c)!), s = seatsByCensus(c)!, late = c === 1910 ? ['AZ', 'NM'] : c === 1950 ? ['AK', 'HI'] : [];
    for (const u of late) { assert.equal(a[S(u)], 0); a[S(u)] = 1; } assert.deepEqual(a, s, `${c}`); }
  assert.deepEqual([apportionedSeats(1910), houseSize(1910), apportionedSeats(1950), houseSize(1950), apportionedSeats(1960)], [433, 435, 435, 437, 435]);
  // a hivatalos lista az 51.–445. helyre: első Kalifornia (27 984 993), 444. Michigan, 445. New Jersey (744 155)
  const pr = priority2020(); assert.equal(pr.length, 395);
  assert.deepEqual(pr[0], { seat: 51, s: S('CA'), value: 27984993 }); assert.equal(pr[393].s, S('MI')); assert.deepEqual(pr[394], { seat: 445, s: S('NJ'), value: 744155 });
  const order = apportionOrder(pop, 445); assert.deepEqual(order, pr.map((x) => x.s));
  assert.equal(order[435 - 51], S('MN'), 'a 435. hely Minnesotáé'); assert.equal(order[436 - 51], S('NY'), 'a 436. hely New Yorké lett volna');
  const n = pop.map((p) => (p > 0 ? 1 : 0));
  for (const x of pr) { n[x.s]++; assert.ok(Math.abs(pop[x.s] / Math.sqrt(n[x.s] * (n[x.s] - 1)) - x.value) <= 0.5001, `elsőbbségi érték, ${x.seat}. hely`); }
  // 1940 óta minden népszámlálásra a hivatalos kiosztás jön ki
  assert.deepEqual(apportionmentPopYears(), [1910, 1920, 1930, 1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020]);
  for (let c = 1940; c <= 2020; c += 10) { const p = apportionmentPop(c)!, s = seatsByCensus(c)!.map((v, i) => (p[i] > 0 ? v : 0)); assert.deepEqual(apportion(p, sum(s)), s, `${c}`); }
});

test('Huntington–Hill: determinisztikus szabályok', () => {
  assert.deepEqual(apportion([100, 100], 3), [2, 1], 'pontos döntetlennél a kisebb index');
  assert.deepEqual(apportion([0, 5, 5], 2), [0, 1, 1], 'népesség nélküli egység nem kap helyet');
  assert.deepEqual(apportion([3, 1], 4), [3, 1]);
  assert.deepEqual(apportion(new Float64Array([9, 4, 1]), 3), [1, 1, 1]);
  assert.deepEqual(apportionOrder([100, 100], 4), [0, 1]);
  assert.throws(() => apportion([1, 1, 1], 2), RangeError);
  const big = [39576757, 29183290, 21570527, 20215751, 577719]; assert.deepEqual(apportion(big, 40), apportion(big.slice(), 40)); assert.equal(sum(apportion(big, 40)), 40);
});

test('elnökválasztás államonként 1976–2024: hivatalos összegek és kézzel ellenőrzött sorok', () => {
  const ys = presYears(); assert.deepEqual(ys, [1976, 1980, 1984, 1988, 1992, 1996, 2000, 2004, 2008, 2012, 2016, 2020, 2024]);
  const nat = (y: number): [number, number, number] => { let d = 0, r = 0, t = 0; for (let i = 0; i < STATE_UNITS; i++) { const x = presState(y, i)!; d += x.d; r += x.r; t += x.t; assert.ok(x.d > 0 && x.r > 0 && x.other >= 0 && x.third <= x.other); } return [d, r, t]; };
  assert.deepEqual(nat(2024), [75017613, 77302580, 155238302]); assert.deepEqual(nat(2020), [81283501, 74223975, 158430091]); assert.deepEqual(nat(2016), [65853514, 62984828, 136669276]);
  assert.deepEqual(nat(1976), [40825839, 39145771, 81601344]); assert.deepEqual(nat(2000), [50996062, 50456169, 105424288]);
  // az egyetemi kiadás (1976–2000) összegeiből levont üres/érvénytelen szavazólapok és a nebraskai elírás: a nyers fájl jelöltsoraiból kézzel
  //   Nebraska 2000: Bush 433 862, Gore 231 780, Nader 24 540, egyéb 6 837 = 697 019 (a szakaszolt összeg 967 019 volt)
  //   New York 2000: 6 960 215 − 138 216 „Blank Vote/Scattering” = 6 821 999; Massachusetts 2000: 2 733 964 − 31 022 = 2 702 942
  const ne = presState(2000, S('NE'))!; assert.deepEqual([ne.d, ne.r, ne.t, ne.third, ne.thirdName, ne.other], [231780, 433862, 697019, 24540, 'Nader', 31377]);
  assert.equal(presState(2000, S('NY'))!.t, 6821999); assert.equal(presState(2000, S('MA'))!.t, 2702942); assert.equal(presState(1996, S('NY'))!.t, 6316129); assert.equal(presState(1992, S('NY'))!.t, 6926481);
  assert.deepEqual(presAdjustments().map((a) => `${a.year}${USPS[a.s]}:${a.removed}`), ['1992IA:741', '1992NY:152951', '1992WI:961', '1996NY:123000', '2000MA:31022', '2000NE:270000', '2000NV:456', '2000NY:138216']);
  // a javított országos arányok: 1992-ben 43,0 / 37,4 %, 1996-ban 49,2 / 40,7 %, 2000-ben 48,4 / 47,9 %
  const pc = (y: number): number[] => { const [d, r, t] = nat(y); return [Math.round((1000 * d) / t) / 10, Math.round((1000 * r) / t) / 10]; };
  assert.deepEqual(pc(1992), [43, 37.4]); assert.deepEqual(pc(1996), [49.2, 40.7]); assert.deepEqual(pc(2000), [48.4, 47.9]);
  assert.equal(electionsMeta().status['pres.t'], 'mixed'); assert.equal(electionsMeta().status['pres.d'], 'doc');
  // a szakaszolt forrásfájlból (state_president_1976_2024.csv) kézzel
  const ca = presState(2024, S('CA'))!; assert.equal(ca.d, 9276179); assert.equal(ca.r, 6081697); assert.equal(ca.t, 15865475);
  const pa = presState(2024, S('PA'))!; assert.equal(pa.d, 3423042); assert.equal(pa.r, 3543308); assert.equal(pa.t, 7058732);
  const dc = presState(2024, S('DC'))!; assert.equal(dc.d, 294185); assert.equal(dc.r, 21076); assert.equal(dc.t, 325869);
  const ak = presState(1976, S('AK'))!; assert.equal(ak.d, 44058); assert.equal(ak.r, 71555); assert.equal(ak.t, 123574);
  for (let i = 0; i < STATE_UNITS; i++) assert.equal(presState(1992, i)!.thirdName, 'Perot');
  // 1988 New Jersey: a nyers fájl fordított névmezőjéből („Herberg G., Lewin”, Peace & Freedom, 9 953) helyreállított vezetéknév
  const nj88 = presState(1988, S('NJ'))!; assert.deepEqual([nj88.d, nj88.r, nj88.t, nj88.third, nj88.thirdName], [1320352, 1743192, 3099553, 9953, 'Lewin']);
  // nincs megnevezett harmadik jelölt: 46 sor (39 sorban a forrás harmadik sora nem személy, 7 sorban nincs harmadik sor)
  let noThird = 0; for (const y of presYears()) for (let i = 0; i < STATE_UNITS; i++) { const r = presState(y, i)!; if (r.third === 0) { noThird++; assert.equal(r.thirdName, ''); } else assert.ok(r.thirdName.length > 0); }
  assert.equal(noThird, 46); assert.equal(presState(2000, S('OH'))!.third, 0); assert.equal(presState(1976, S('GA'))!.other, 0);
  assert.equal(presSource(2000), 'medsl'); assert.equal(presSource(2004), 'fec'); assert.equal(presSourceKind(2000), 'academic'); assert.equal(presSourceKind(2024), 'official'); assert.equal(presSourceKind(2022), undefined); assert.equal(presState(2024, 51), undefined); assert.equal(presState(2022, 0), undefined);
  // a népszavazás állami győzteseinek elektorai: 2024-ben 312, 2020-ban 306 (a két megosztott állam eltérése kiegyenlíti egymást)
  const evOf = (y: number, dem: boolean): number => sum(ecElection(y)!.states.filter((s) => { const x = presState(y, s.s)!; return dem ? x.d > x.r : x.r > x.d; }).map((s) => s.ev));
  assert.equal(evOf(2024, false), 312); assert.equal(evOf(2020, true), 306);
});

test('Képviselőház: ciklusonként 435 győztes, hivatalos mandátumszámok', () => {
  const lock: Record<number, [number, number, number]> = { 1976: [292, 143, 0], 1994: [204, 230, 1], 1996: [207, 226, 2], 2000: [212, 221, 2], 2006: [233, 202, 0], 2008: [257, 178, 0], 2010: [193, 242, 0],
    2012: [201, 234, 0], 2014: [188, 247, 0], 2016: [194, 241, 0], 2018: [235, 200, 0], 2020: [222, 213, 0], 2022: [213, 222, 0], 2024: [215, 220, 0] };
  const ys = congressYears(); assert.equal(ys.length, 25); assert.equal(ys[0], 1976); assert.equal(ys[24], 2024);
  for (const y of ys) {
    const a = houseAggregate(y)!; assert.equal(a.D + a.R + a.O, 435, `${y}`); assert.equal(a.races, 435);
    if (lock[y]) assert.deepEqual([a.D, a.R, a.O], lock[y], `${y}`);
    assert.ok(a.incWon <= a.incRan && a.incRan <= 435 && a.open === 435 - a.incRan && a.flips < 110 && a.votesD + a.votesR + a.votesOther === a.votesTotal && a.within5 <= a.within10);
    assert.equal(a.incDocumented, y >= 2002 && y <= 2022);
    assert.ok(a.within10 + a.over20 <= 435 - a.noVote && a.over20 > 250 && a.over20 < 360, `${y}: 20 pont fölötti különbségek`);
    // körzeti kilengés: 1976-ban és az újraosztás utáni első választáson nem számítható
    assert.equal(a.swingDistricts === 0, y === 1976 || y % 10 === 2, `${y}`); if (a.swingDistricts) assert.ok(a.swingDistricts > 300 && a.swingSd > 3 && a.swingSd < 11 && Math.abs(a.swingMean) < 8);
  }
  // 2010: 360 összehasonlítható körzetben átlagosan 7,7 ponttal a republikánusok felé; 1994: 5,8 ponttal; 2018: 4,6 ponttal a demokraták felé
  assert.deepEqual([houseAggregate(2010)!.swingDistricts, houseAggregate(2010)!.swingMean, houseAggregate(2010)!.swingSd], [360, -7.7, 6.6]);
  assert.equal(houseAggregate(1994)!.swingMean, -5.8); assert.equal(houseAggregate(2018)!.swingMean, 4.6); assert.equal(senateAggregate(2018)!.swingDistricts, 0);
  assert.deepEqual(houseCycles(), [2012, 2014, 2016, 2018, 2020, 2022, 2024]);
  for (const y of houseCycles()) {
    const w = houseWinners(y)!, a = houseAggregate(y)!; assert.equal(w.length, HOUSE_SEATS);
    assert.deepEqual([count(w, 'D'), count(w, 'R'), count(w, 'O')], [a.D, a.R, a.O], `${y}: a körzetenkénti tábla és az összesítő`);
    let end = 0; for (let i = 0; i < STATE_UNITS; i++) { const [start, n] = houseSeatRange(y, i)!; assert.equal(start, end); end += n; } assert.equal(end, HOUSE_SEATS);
    let noVote = 0, ran = 0, won = 0;
    for (let k = 0; k < HOUSE_SEATS; k++) { const r = houseSeat(y, k)!; assert.ok('DRO'.includes(r.w) && 'DRO-'.includes(r.held) && r.d + r.r <= 1001 && r.noVote === (r.t === 0) && (!r.incWon || r.incRan)); if (r.noVote) noVote++; if (r.incRan) ran++; if (r.incWon) won++; }
    assert.deepEqual([noVote, ran, won], [a.noVote, a.incRan, a.incWon], `${y}`);
  }
  assert.equal(houseSeatRange(2020, S('CA'))![1], 53); assert.equal(houseSeatRange(2022, S('CA'))![1], 52); assert.equal(houseSeat(2012, 435), undefined); assert.equal(houseWinners(2010), undefined);
});

test('Képviselőház: az ismert adathibák kezelve, kézzel ellenőrzött körzetek', () => {
  // 2018, Kalifornia 1. körzet: La Malfa (R) 160 046, Denney (D) 131 548; az egyetemi kiadás megkettőzött sorai (320 092 / 263 096) nem kerültek be
  const ca1 = houseSeat(2018, houseSeatRange(2018, S('CA'))![0])!;
  assert.equal(ca1.w, 'R'); assert.equal(ca1.t, 291594); assert.equal(ca1.r, 549); assert.equal(ca1.d, 451); assert.ok(ca1.incRan && ca1.incWon && !ca1.noVote);
  // 2024, Maine 2. körzet: a rangsorolásos zárókör (Golden 197 151, Theriault 194 445), nem a „Continuing Ballots” sorral növelt összeg
  const me2 = houseSeat(2024, houseSeatRange(2024, S('ME'))![0] + 1)!;
  assert.equal(me2.w, 'D'); assert.equal(me2.t, 391596); assert.equal(me2.d, 503); assert.equal(me2.r, 497); assert.ok(me2.runoff);
  // 2018, Észak-Karolina 9. körzet: az eredményt nem hitelesítették
  const nc9 = houseSeat(2018, houseSeatRange(2018, S('NC'))![0] + 8)!; assert.ok(nc9.special); assert.equal(nc9.w, 'R');
  for (const y of houseCycles()) for (let k = 0; k < HOUSE_SEATS; k++) { const r = houseSeat(y, k)!; assert.ok(!r.special || (y === 2018 && k === houseSeatRange(2018, S('NC'))![0] + 8)); assert.ok(r.t === 0 || r.t > 1000, 'nincs „1/1” szavazatú egyhangú verseny'); }
  // 2022, Alaszka: Peltola (D) az első körös szavazatok szerint a két republikánus együttes szavazata mögött, a rangsorolás után nyert
  const ak = houseSeat(2022, houseSeatRange(2022, S('AK'))![0])!; assert.equal(ak.w, 'D'); assert.equal(ak.t, 262502); assert.ok(ak.d < ak.r);
  // tételes javítások egy második forrásból (Clerk-tábla, illetve az egyetemi kiadás): a sorok D és R ezreléke, összege
  const seat = (y: number, u: string, n: number) => houseSeat(y, houseSeatRange(y, S(u))![0] + n - 1)!;
  const dr = (y: number, u: string, n: number) => { const r = seat(y, u, n); return [r.w, r.d, r.r, r.t, r.noMajor]; };
  assert.deepEqual(dr(2012, 'NM', 2), ['R', 409, 591, 225515, false]);   // Pearce 133 180 (a FEC táblájában 113 180), Erhard 92 162
  assert.deepEqual(dr(2014, 'IN', 3), ['R', 267, 658, 148793, false]);   // Stutzman 97 892, Kuhnle 39 771, Wise 11 130 (a FEC táblájában 102 889 és 6 133)
  assert.deepEqual(dr(2018, 'AK', 1), ['R', 467, 533, 280978, false]);   // Galvin (a demokrata jelölt) 131 199, Young 149 779
  assert.deepEqual(dr(2020, 'AK', 1), ['R', 454, 546, 351982, false]);   // Galvin 159 856, Young 192 126
  assert.deepEqual(dr(2018, 'WI', 4), ['D', 757, 217, 272748, false]);   // Moore 206 487, Rogers (R) 59 091, Raymond (független) 7 170
  assert.deepEqual(dr(2022, 'CA', 2), ['D', 744, 256, 308749, false]);   // Huffman 229 720, Brower (R) 79 029
  assert.deepEqual(dr(2024, 'VT', 1), ['D', 625, 299, 349687, false]);   // Balint 218 398, Coester (R) 104 451
  assert.deepEqual(dr(2024, 'NY', 5), ['D', 729, 271, 230954, false]);   // Meeks 168 425, King 56 689 + 5 840
  // Maine 2. körzete: 2018 és 2024 a rangsorolásos számlálás záróköre (jelző), 2022 az első kör
  const me18 = seat(2018, 'ME', 2), me22 = seat(2022, 'ME', 2);
  assert.deepEqual([me18.w, me18.d, me18.r, me18.t, me18.runoff], ['D', 506, 494, 281371, true]); assert.deepEqual([me22.w, me22.d, me22.r, me22.t, me22.runoff], ['D', 484, 447, 315989, false]);
  // 2012–2024 között egyetlen körzetben sincs a győztes nagy pártnak nulla szavazata, és csak Alaszka 2022-es (többjelöltes, rangsorolásos) sorában kisebb a győztes pártjának aránya a másik nagy pártéénál
  const odd: string[] = [];
  for (const y of houseCycles()) for (let k = 0; k < HOUSE_SEATS; k++) { const r = houseSeat(y, k)!; if (r.t === 0) continue; assert.ok(r.w === 'D' ? r.d > 0 : r.w === 'R' ? r.r > 0 : true); if ((r.w === 'D' && r.d < r.r) || (r.w === 'R' && r.r < r.d)) odd.push(`${y}:${k}`); }
  assert.deepEqual(odd, [`2022:${houseSeatRange(2022, S('AK'))![0]}`]);
  // a hivatalban lévők jelzői: a FEC „(I)” jelzője a választás napi névsor alapján javítva
  const inc = (y: number, u: string, n: number) => { const r = seat(y, u, n); return [r.incRan, r.incWon]; };
  assert.deepEqual(inc(2016, 'NH', 1), [true, false]);    // az ülő Guinta veszített (a FEC a kihívó Shea-Portert jelöli)
  assert.deepEqual(inc(2016, 'FL', 26), [true, true]);    // az ülő Curbelo nyert (a FEC a kihívó Garciát jelöli)
  assert.deepEqual(inc(2016, 'OH', 8), [true, true]);     // Davidson a 2016. júniusi időközi választás óta ülő képviselő
  assert.deepEqual(inc(2018, 'PA', 2), [true, true]);     // Boyle a 13. körzet ülő képviselője
  assert.deepEqual(inc(2020, 'CA', 25), [true, true]);    // Garcia a 2020. májusi időközi választás óta ülő képviselő
  assert.deepEqual(inc(2014, 'MI', 11), [false, false]);  // Bentivolio az előválasztáson kiesett (1 411 beírt szavazat)
  assert.deepEqual(inc(2014, 'LA', 5), [false, false]);   // McAllister a novemberi első fordulóban kiesett; a sor a decemberi pótforduló
  assert.deepEqual(inc(2016, 'KS', 1), [false, false]);   // Huelskamp az előválasztáson kiesett (874 beírt szavazat)
  assert.deepEqual(inc(2018, 'NY', 14), [false, false]);  // Crowley az előválasztáson kiesett (9 348 szavazat kispárti listán)
  assert.deepEqual(inc(2022, 'PA', 12), [false, false]);  // a FEC a nem induló demokrata képviselő republikánus névrokonát jelöli
  assert.deepEqual(houseCycles().map((y) => { const h = houseAggregate(y)!; return `${h.incRan}/${h.incWon}`; }), ['373/351', '387/374', '388/380', '371/342', '386/373', '367/360', '382/371']);
  assert.deepEqual([2002, 2004, 2006, 2008, 2010].map((y) => { const h = houseAggregate(y)!; return `${h.incRan}/${h.incWon}`; }), ['385/381', '400/395', '402/380', '399/380', '393/339']);
  assert.deepEqual(inc(2024, 'WI', 8), [false, false]);   // Wied az aznapi időközi választáson nyert, a választás napján nem volt ülő képviselő
  // 1976–2000: névegyeztetés, a két évvel későbbi névsor próbájával tételesen javítva (57 pótolt győztes, 15 törölt nem ülő győztes, 13 további tétel)
  assert.deepEqual(congressYears().filter((y) => y <= 2000).map((y) => { const h = houseAggregate(y)!; return `${h.incRan}/${h.incWon}`; }), ['383/371', '377/358', '395/362', '378/355', '409/393', '391/385', '410/403', '406/391', '344/325', '383/349', '382/361', '401/395', '400/394']);
  // pártváltások: 1996-ban 37 (Montana egyetlen helye is, amelynek birtokosát a névsor '01' körzettel közli)
  assert.deepEqual([1994, 1996, 2006, 2010, 2018].map((y) => houseAggregate(y)!.flips), [60, 37, 30, 68, 49]);
  // 2020 MI-10: a hely birtokosa a választás napján republikánus volt (a nyers névsor szerint 2020-12-13-ig), ezért nem pártváltás; MI-03 birtokosa valóban nem nagy párti
  const mi = houseSeatRange(2020, S('MI'))![0]; assert.deepEqual([houseSeat(2020, mi + 9)!.w, houseSeat(2020, mi + 9)!.held, houseSeat(2020, mi + 2)!.w, houseSeat(2020, mi + 2)!.held], ['R', 'R', 'R', 'O']);
  // államonként a képviselőházi szavazatok összege nem haladja meg az elnökválasztásét (megkettőzött sorok őre)
  for (const y of [2012, 2016, 2020, 2024]) for (let i = 0; i < STATE_UNITS; i++) { const [st, n] = houseSeatRange(y, i)!; let v = 0; for (let k = 0; k < n; k++) v += houseSeat(y, st + k)!.t; assert.ok(v <= 1.05 * presState(y, i)!.t, `${y} ${USPS[i]}`); }
  // az egyetemi forrás javított pártcímkéi és a szétválasztott 2006-os sorok az összesítőkben: 1994-ben 204–230–1, 2006-ban 233–202
  assert.equal(houseAggregate(1998)!.D, 211); assert.equal(houseAggregate(1990)!.O, 1);
});

test('Szenátus: versenyek, osztályok, javítások', () => {
  const all = senateRaces(); assert.equal(all.length, 244);
  const size: Record<number, number> = { 1: 33, 2: 33, 3: 34 };
  for (const y of congressYears()) {
    const a = senateAggregate(y)!, cls = [1, 2, 3][((y - 1976) / 2) % 3];
    assert.equal(a.races - a.specials, size[cls], `${y}: rendes versenyek száma`); assert.equal(a.D + a.R + a.O, a.races); assert.ok(a.incWon <= a.incRan && a.open >= 0);
    if (y >= 2012) { const q = senateRaces(y); assert.equal(q.length, a.races); assert.ok(q.filter((r) => !r.special).every((r) => r.cls === cls)); assert.equal(q.filter((r) => r.w === 'D').length, a.D); assert.equal(q.filter((r) => r.special).length, a.specials); }
  }
  // a forrásból hiányzó két rendes választás csak mandátumként számít; a tévesen rendesnek kódolt 2002-es missouri verseny időközi
  assert.equal(senateAggregate(1980)!.seatOnly, 1); assert.equal(senateAggregate(1986)!.seatOnly, 1); assert.equal(senateAggregate(1986)!.specials, 1); assert.equal(senateAggregate(2002)!.specials, 1);
  assert.equal(sum(congressYears().map((y) => senateAggregate(y)!.seatOnly)), 2);
  const sp = all.filter((r) => r.special).map((r) => `${r.year}${USPS[r.s]}${r.cls}`);
  assert.deepEqual(sp, ['2014HI3', '2014OK3', '2014SC3', '2018MN2', '2018MS2', '2020AZ3', '2020GA3', '2022CA3', '2022OK2', '2024CA1', '2024NE2']);
  const one = (y: number, u: string, special = false) => all.find((r) => r.year === y && r.s === S(u) && r.special === special)!;
  // 2012, Vermont: Sanders független (a forrás „D/IND” címkéje); 72 898 republikánus szavazat a 292 510-ből
  const vt = one(2012, 'VT'); assert.equal(vt.w, 'O'); assert.equal(vt.held, 'O'); assert.equal(vt.d, 0); assert.equal(vt.r, 249); assert.equal(vt.t, 292510);
  const az = one(2020, 'AZ', true); assert.equal(az.w, 'D'); assert.equal(az.held, 'R'); assert.equal(az.t, 3355317); assert.equal(az.d, 512);
  assert.ok(one(2020, 'GA').runoff && one(2020, 'GA', true).runoff && one(2022, 'GA').runoff); assert.equal(one(2020, 'GA').w, 'D');
  assert.equal(one(2024, 'NE', true).w, 'R'); assert.ok(one(2024, 'NE').noMajor); assert.equal(one(2018, 'ME').w, 'O');
  // 2018, Mississippi időközi (pótforduló): a FEC táblájában párt nélküli jelöltek; az egyetemi kiadás szerint Hyde-Smith (R) 486 769, Espy (D) 420 819
  const ms = one(2018, 'MS', true); assert.deepEqual([ms.w, ms.held, ms.d, ms.r, ms.t, ms.noMajor, ms.runoff], ['R', 'R', 464, 536, 907588, false, true]);
  // hivatalban lévő szenátorok (indult/nyert): 2002-ben Minnesota és New Hampshire nyílt hely (a megjelölt tag nem volt az általános választás érdemi jelöltje), 2004-ben Murray (WA) nyert
  assert.deepEqual([2002, 2004, 2006, 2008, 2010, 2012, 2014, 2016, 2018, 2020, 2022, 2024].map((y) => { const a = senateAggregate(y)!; return `${a.incRan}/${a.incWon}`; }), ['27/24', '26/25', '29/23', '30/25', '23/21', '22/21', '28/23', '29/27', '32/27', '31/26', '29/29', '25/22']);
  // 1976–2000: 1978 IL, 1988 RI (újraválasztott) és 1988 CT (vesztes) ülő szenátor a névegyeztetésből kimaradt, pótolva
  assert.deepEqual(congressYears().filter((y) => y <= 2000).map((y) => { const a = senateAggregate(y)!; return `${a.incRan}/${a.incWon}`; }), ['25/16', '22/15', '26/16', '30/28', '29/26', '28/21', '27/23', '32/31', '27/23', '26/24', '20/19', '29/26', '29/23']);
  assert.deepEqual(senateRaces(2020).filter((r) => r.incRan && !r.incWon).map((r) => r.s), ['AL', 'AZ', 'CO', 'GA', 'GA'].map(S));
  // 2020, Alaszka: Gross a demokrata jelölt (146 068), Sullivan 191 112, összesen 353 986
  const ak20 = one(2020, 'AK'); assert.deepEqual([ak20.w, ak20.d, ak20.r, ak20.t, ak20.noMajor], ['R', 413, 540, 353986, false]);
  // egyetlen versenyben sincs a győztes nagy pártnak nulla szavazata; 2010 Alaszka: a beírással győztes Murkowski megtámadott, de érvényes 8 160 szavazata a republikánus oszlopban
  for (const r of all) assert.ok(r.t === 0 || (r.w === 'D' ? r.d > 0 : r.w === 'R' ? r.r > 0 : true), `${r.year} ${USPS[r.s]}`);
  assert.equal(senateAggregate(2010)!.votesTotal - senateAggregate(2010)!.votesD - senateAggregate(2010)!.votesR, senateAggregate(2010)!.votesOther);
  // a 2004-es washingtoni sor hibás (8,4 milliós) összege helyett a FEC 2 818 651-es hivatalos összege számít: az országos összeg 90 millió alatt marad
  assert.ok(senateAggregate(2004)!.votesTotal < 90e6 && senateAggregate(2004)!.votesTotal > 80e6);
  const oth = otherWinners(); assert.equal(oth.length, 20);
  assert.ok(oth.some((o) => o.chamber === 'H' && o.year === 1980 && o.s === S('PA') && o.district === 1 && o.name === 'Thomas M. Foglietta'), 'az 1980-as függetlenként megválasztott képviselő'); { const a = houseAggregate(1980)!; assert.deepEqual([a.D, a.R, a.O], [242, 192, 1]); }
  assert.deepEqual(oth[0], { chamber: 'S', year: 1976, s: S('VA'), district: 0, name: 'Harry F. Byrd, Jr.', label: 'independent' });
  assert.equal(oth.filter((o) => o.chamber === 'H' && o.s === S('VT')).length, 8); assert.ok(oth.some((o) => o.year === 2006 && o.s === S('CT') && /Lieberman/.test(o.name)));
  assert.ok(oth.some((o) => o.year === 1996 && o.s === S('MO') && o.district === 8) && oth.some((o) => o.year === 2000 && o.s === S('VA') && o.district === 5));
});

test('a 2026-os választás: Szenátus, kormányzók, Képviselőház', () => {
  const sen = senate2026(); assert.equal(sen.length, 35);
  assert.equal(sen.filter((r) => r.party === 'D').length, 22); assert.equal(sen.filter((r) => r.party === 'R').length, 13); assert.equal(sen.filter((r) => r.flip).length, 9);
  assert.ok(sen.every((r) => r.flip === (r.party !== r.heldBy) && (r.special || r.cls === 2) && r.pct > 40 && r.pct < 100));
  assert.deepEqual(sen.filter((r) => r.special).map((r) => USPS[r.s] + r.cls), ['FL3', 'OH3']);
  // kézzel a kutatási táblából (senate_2026_elections.csv)
  const fl = sen.find((r) => r.s === S('FL'))!; assert.equal(fl.winner, 'Ashley Moody'); assert.equal(fl.party, 'R'); assert.equal(fl.pct, 50.9); assert.ok(fl.incWon);
  const oh = sen.find((r) => r.s === S('OH'))!; assert.equal(oh.winner, 'Sherrod Brown'); assert.equal(oh.party, 'D'); assert.equal(oh.pct, 50.2); assert.ok(oh.flip);
  const al = sen.find((r) => r.s === S('AL'))!; assert.equal(al.winner, 'Barry Moore'); assert.equal(al.pct, 54.7); assert.ok(!al.incWon && !al.flip);
  // a második helyezett pártja és aránya (ugyanabból a táblából): Florida D 48,0; Ohio R 44,9; Nebraska független 44,2
  assert.ok(sen.every((r) => 'DRO'.includes(r.runnerUpParty) && r.runnerUpParty !== r.party && r.runnerUpPct > 0 && r.runnerUpPct < r.pct && r.pct + r.runnerUpPct <= 100));
  assert.deepEqual([fl.runnerUpParty, fl.runnerUpPct], ['D', 48]); assert.deepEqual([oh.runnerUpParty, oh.runnerUpPct], ['R', 44.9]);
  const ne = sen.find((r) => r.s === S('NE'))!; assert.deepEqual([ne.party, ne.pct, ne.runnerUpParty, ne.runnerUpPct, ne.incWon], ['R', 49.8, 'O', 44.2, true]);
  assert.equal(sen.filter((r) => r.runnerUpParty === 'O').length, 4);
  assert.deepEqual(senate2026Totals(), { votes: [40746640, 34009707, 1136615], comp27: [54, 44, 2] });
  // a 2025–2027-es Szenátusból (53 R, 45 D, 2 független) a kilenc demokrata nyereséggel 54 + 2 / 44 lesz
  assert.equal(53 - sen.filter((r) => r.flip && r.party === 'D').length, 44);
  const gov = governors2026(); assert.equal(gov.length, 40);
  const st = gov.filter((g) => g.kind === 's'); assert.equal(st.length, 36); assert.equal(st.filter((g) => g.party === 'D').length, 24); assert.equal(st.filter((g) => g.party === 'R').length, 12);
  assert.deepEqual(gov.filter((g) => g.kind !== 's').map((g) => USPS[g.s] + g.kind), ['DCm', 'GUt', 'MPt', 'VIt']);
  // kézzel a kutatási táblából (facts-states-2026.governors.csv)
  const g = (u: string) => gov.find((x) => x.s === S(u))!;
  assert.deepEqual([g('AL').winner, g('AL').party, g('AL').pct, g('AL').runnerUpParty, g('AL').runnerUpPct], ['Tommy Tuberville', 'R', 51.8, 'D', 47.9]);
  assert.deepEqual([g('AK').winner, g('AK').party, g('AK').pct, g('AK').flip], ['Jonathan Kreiss-Tomkins', 'D', 51.1, true]);
  assert.deepEqual([g('AZ').winner, g('AZ').pct, g('AZ').incWon, g('AZ').flip], ['Katie Hobbs', 55.7, true, false]);
  assert.deepEqual([g('GU').winner, g('GU').party, g('GU').flip], ['Vicente Ada', 'R', true]); assert.equal(g('DC').pct, 84);
  const h = house2026(); assert.deepEqual(h.seats, [260, 175]); assert.equal(sum(h.d), 260); assert.equal(sum(h.r), 175); assert.equal(h.d.length, STATE_UNITS);
  const s20 = seatsByCensus(2020)!; for (let i = 0; i < STATE_UNITS; i++) assert.equal(h.d[i] + h.r[i], s20[i], USPS[i]);
  assert.equal(h.d[S('AL')], 2); assert.equal(h.r[S('AL')], 5); assert.deepEqual(h.votes, [67308741, 50342101, 862764]); assert.deepEqual(h.share, [563, 421, 7]); assert.equal(h.turnout, 488);
});

test('félidős mérleg, részvétel, mércék', () => {
  const m = midterms(); assert.equal(m.length, 21); assert.deepEqual(m.map((x) => x.year), Array.from({ length: 21 }, (_, i) => 1946 + 4 * i));
  const row = (y: number) => { const x = m.find((r) => r.year === y)!; return [x.party, x.house, x.senate]; };
  // kézzel a szakaszolt forrásfájlból (midterm_seat_change_wikipedia.csv)
  assert.deepEqual(row(1946), ['D', -54, -11]); assert.deepEqual(row(1994), ['D', -54, -8]); assert.deepEqual(row(2002), ['R', 8, 2]); assert.deepEqual(row(2010), ['D', -63, -6]);
  assert.deepEqual(row(2018), ['R', -41, 2]); assert.deepEqual(row(2022), ['D', -9, 1]); assert.deepEqual(row(2026), ['R', -45, -9]);
  // 2006: az idézett tábla (231 → 199, −32) helyett a hivatalos eredmény (a republikánusok 232 helyről 202-re estek vissza); a Szenátus sora változatlan (−6)
  const m06 = m.find((x) => x.year === 2006)!; assert.deepEqual([m06.party, m06.house, m06.houseBefore, m06.houseAfter, m06.senate, m06.corrected], ['R', -30, 232, 202, -6, true]);
  assert.deepEqual(m.filter((x) => x.corrected).map((x) => x.year), [2006]);
  // 1978-tól a választás utáni helyszám megegyezik a csomag saját győztesszámaival, a változás 2010 kivételével (ott az idézett tábla a választás előtti 256 helyhez mér)
  for (const x of m) {
    if (x.year < 1978) { assert.equal(x.houseByWinners, null); continue; }
    const own = x.year === 2026 ? house2026().seats[x.party === 'D' ? 0 : 1] : houseAggregate(x.year)![x.party as 'D' | 'R'];
    assert.equal(x.houseAfter, own, `${x.year}`); assert.equal(x.houseByWinners, own - houseAggregate(x.year - 2)![x.party as 'D' | 'R'], `${x.year}`);
    if (x.year !== 2010) assert.equal(x.house, x.houseByWinners, `${x.year}`);
  }
  assert.equal(m.find((x) => x.year === 2010)!.houseByWinners, -64);
  for (const x of m) { assert.equal(x.houseAfter - x.houseBefore, x.house, `${x.year}`); assert.equal(x.senateAfter - x.senateBefore, x.senate, `${x.year}`); }
  const h = m.slice(0, 20).map((x) => x.house), b = benchmarks() as { midterm: Record<string, number>; house: Record<string, unknown>; senate: Record<string, unknown>; turnout: Record<string, number> };
  assert.ok(Math.abs(sum(h) / 20 - b.midterm.house_mean) < 0.051); assert.equal(Math.min(...h), b.midterm.house_min); assert.equal(Math.max(...h), b.midterm.house_max);
  // az összesítő mércék a csomag saját (javított) soraiból újraszámolva: a szakaszolt 0,9543 és 0,8556 helyett
  assert.equal(b.house.inc_reelect_rate_all, 0.9563); assert.equal(b.senate.inc_reelect_rate_all, 0.8576); assert.equal(b.turnout.presidential_mean_votes_per_vap, 55.6);
  { const ys = congressYears(), hs = ys.map((y) => houseAggregate(y)!), ss = ys.map((y) => senateAggregate(y)!), r4 = (x: number) => Math.round(1e4 * x) / 1e4, mean = (a: number[]) => a.reduce((p, c) => p + c, 0) / a.length, tot = (a: number[]) => a.reduce((p, c) => p + c, 0);
    assert.equal(r4(tot(hs.map((a) => a.incWon)) / tot(hs.map((a) => a.incRan))), b.house.inc_reelect_rate_all); assert.equal(r4(tot(ss.map((a) => a.incWon)) / tot(ss.map((a) => a.incRan))), b.senate.inc_reelect_rate_all);
    assert.equal(r4(mean(hs.map((a) => a.flips / 435))), b.house.flip_rate_mean); assert.equal(r4(mean(hs.map((a) => a.open / 435))), b.house.open_seat_share_mean);
    assert.equal(r4(mean(ss.map((a) => a.flips / a.races))), b.senate.flip_rate_mean); assert.equal(r4(mean(ss.map((a) => a.open / (a.races - a.seatOnly)))), b.senate.open_seat_share_mean);
    assert.deepEqual(b.house.inc_reelect_rate_range, [0.8626, 0.9896]); assert.deepEqual([b.house.flip_rate_mean, b.house.open_seat_share_mean, b.senate.flip_rate_mean, b.senate.open_seat_share_mean], [0.0793, 0.1088, 0.1885, 0.2063]);
    // a Ház országos kétpárti kilengésének szórása, az egyéb pártok aránya, a 2012–2024-es szenátusi különbségek mediánja
    const r2 = (x: number) => Math.round(100 * x) / 100, share = hs.map((a) => (100 * a.votesD) / (a.votesD + a.votesR)), sw = share.slice(1).map((x, k) => x - share[k]), ms = mean(sw);
    assert.equal(b.house.national_two_party_swing_sd_between_elections, 3.57); assert.equal(r2(Math.sqrt(mean(sw.map((x) => (x - ms) ** 2)))), 3.57); assert.equal(r2(mean(hs.map((a) => (100 * a.votesOther) / a.votesTotal))), b.house.other_party_vote_share_mean);
    const hd = b.house.margin_distribution_2012_2024 as Record<string, number>, sd = b.senate.margin_distribution_2012_2024 as Record<string, number>;
    assert.deepEqual([hd.n, hd.median, sd.n, sd.median], [3027, 28.18, 244, 16.87]); assert.equal(b.midterm.house_mean, -25.6); assert.equal(b.midterm.senate_mean, -3.4); }
  // a Szenátus és az elnökválasztás együttjárása: a versenyenkénti és az állami táblából újraszámolva (2012–2024), időszakonként erősödik
  { const sc = benchmarkSeries('senatePresCorr')!, all = benchmarks() as { senatePresCorr: { periods: number[]; period_mean: number[] }; presStates: { lagCorr: Record<string, number[]> } }, avg = (a: number[]) => sum(a) / a.length;
    const corr = (a: number[], c: number[]) => { const p = avg(a), q = avg(c); return sum(a.map((x, i) => (x - p) * (c[i] - q))) / Math.sqrt(sum(a.map((x) => (x - p) ** 2)) * sum(c.map((x) => (x - q) ** 2))); };
    const two = (y: number, s: number) => { const x = presState(y, s)!; return x.d / (x.d + x.r); };
    assert.deepEqual(sc.y, congressYears());
    for (const y of houseCycles()) { const q = senateRaces(y).filter((r) => !r.special && r.d > 0 && r.r > 0), k = sc.y.indexOf(y); assert.equal(q.length, sc.n[k]); assert.ok(Math.abs(corr(q.map((r) => r.d / (r.d + r.r)), q.map((r) => two(y % 4 === 0 ? y : y - 2, r.s))) - (sc.corr[k] as number)) < 0.002, `${y}`); }
    assert.deepEqual(all.senatePresCorr.periods, [1976, 1988, 1990, 2000, 2002, 2012, 2014, 2024]); assert.deepEqual(all.senatePresCorr.period_mean, [0.341, 0.443, 0.667, 0.858]);
    const L = all.presStates.lagCorr, units = Array.from({ length: STATE_UNITS }, (_, i) => i), ys = presYears();
    L.lag.forEach((lag, k) => { const v = ys.filter((y) => ys.includes(y + lag)).map((y) => corr(units.map((s) => two(y, s)), units.map((s) => two(y + lag, s)))); assert.equal(v.length, L.pairs[k]); assert.ok(Math.abs(avg(v) - L.mean[k]) < 0.00051, `${lag}`); });
    assert.equal(L.mean[0], 0.944); assert.equal(L.mean[11], 0.37);
    // a főváros nélkül, 50 államra a hosszú időközök kapcsolata jóval gyengébb
    const u50 = units.filter((s) => s !== S('DC')); assert.deepEqual([L.mean50[0], L.mean50[5], L.mean50[11]], [0.911, 0.629, 0.066]); assert.equal(+all.presStates.lagCorr.units, 51);
    L.lag.forEach((lag, k) => { const v = ys.filter((y) => ys.includes(y + lag)).map((y) => corr(u50.map((s) => two(y, s)), u50.map((s) => two(y + lag, s)))); assert.ok(Math.abs(avg(v) - L.mean50[k]) < 0.00051, `50 állam, ${lag}`); }); }
  // rangsorolásos választások első körös szavazatszámmal; a táblák forrásának fajtája
  const fr = houseCycles().flatMap((y) => Array.from({ length: 435 }, (_, k) => k).filter((k) => houseSeat(y, k)!.firstRound).map((k) => [y, k])); assert.deepEqual(fr, [[2022, 7], [2022, houseSeatRange(2022, S('ME'))![0] + 1], [2024, 7]]);
  for (const t of ['senate2026', 'governors2026', 'house2026', 'midterms', 'ballotMeasures2026'] as const) { assert.equal(electionSourceKind(t), 'tertiary', t); assert.ok(electionSource(t).startsWith('wp-')); } assert.equal(electionSourceKind('turnout'), 'official');
  // évenkénti mércesorok: az elnökválasztási sor az állami táblából újraszámolva ugyanazt adja
  const ps = benchmarkSeries('presStates')!, pc = benchmarkSeries('presCounties')!;
  assert.deepEqual(ps.y, presYears()); assert.deepEqual(pc.y, [2000, 2004, 2008, 2012, 2016, 2020, 2024]);
  presYears().forEach((y, k) => {
    let d = 0, r = 0, tot = 0, nd = 0; for (let i = 0; i < STATE_UNITS; i++) { const x = presState(y, i)!; d += x.d; r += x.r; tot += x.t; if (x.d > x.r) nd++; }
    assert.equal(ps.total_votes[k], tot, `${y}`); assert.equal(ps.states_D[k], nd, `${y}`); assert.equal(ps.states_R[k], STATE_UNITS - nd, `${y}`);
    assert.ok(Math.abs((ps.dem_pct[k] as number) - (100 * d) / tot) < 0.006 && Math.abs((ps.rep_pct[k] as number) - (100 * r) / tot) < 0.006 && Math.abs((ps.dem_2p_pct[k] as number) - (100 * d) / (d + r)) < 0.006, `${y}`);
  });
  assert.equal(ps.states_flipped[0], null); assert.deepEqual(ps.states_flipped.slice(6), [11, 3, 9, 2, 6, 5, 6]); assert.equal(ps.states_D[12], 20); assert.equal(ps.states_R[12], 31);
  assert.deepEqual(pc.counties_D, [672, 585, 875, 696, 490, 538, 452]); assert.equal(pc.corr_with_previous[0], null); assert.equal(pc.source[0], 'MEDSL');
  const t = turnout(); assert.equal(t.length, 24); assert.ok(!t.some((x) => x.year === 2022), '2022-re nincs dokumentált adat');
  const t24 = t.find((x) => x.year === 2024)!; assert.deepEqual([t24.kind, t24.ballots, t24.vapThousands, t24.pctOfVap], ['P', 155238302, 260363, 59.6]);
  for (const x of t) { assert.equal(x.kind, x.year % 4 === 0 ? 'P' : 'M'); assert.ok(Math.abs((100 * x.ballots) / (1000 * x.vapThousands) - x.pctOfVap) < 0.06, `${x.year}`); }
  // a részvételi sor szavazatszáma elnökválasztási évben az államonkénti tábla országos összege, félidős évben a képviselőházi összesítő összes szavazata
  for (const x of t) {
    if (x.kind === 'P') { let tot = 0; for (let i = 0; i < STATE_UNITS; i++) tot += presState(x.year, i)!.t; assert.equal(x.ballots, tot, `${x.year}`); }
    else assert.equal(x.ballots, houseAggregate(x.year)!.votesTotal, `${x.year}`);
  }
  // 2006: a TX-22 és NJ-13 körzetben a rendes választáshoz olvadt időközi szavazatok (201 917) nélkül 79 993 640 szavazat, a 220 603 ezres szavazókorú népesség 36,3 %-a
  const t06 = t.find((x) => x.year === 2006)!; assert.deepEqual([t06.ballots, t06.vapThousands, t06.pctOfVap], [79993640, 220603, 36.3]);
  // 2018: a szakaszolt 113 631 829 helyett 113 623 576 (ME-02 első körének 289 624 szavazata helyett a zárókör 281 371 szavazata)
  const t18 = t.find((x) => x.year === 2018)!; assert.deepEqual([t18.ballots, t18.pctOfVap, t18.selfReportedVap, t18.selfReportedCitizens], [113623576, 45.5, 49, 53.4]);
  assert.equal(electionsMeta().status['turn.p'], 'mixed'); assert.equal(electionsMeta().status['turn.b'], 'doc');
  assert.deepEqual(t.filter((x) => x.selfReportedCitizens === 0).map((x) => x.year), [1976, 2024]);
});

test('a 2026-os tagállami népszavazások', () => {
  const b = ballotMeasures2026(); assert.equal(b.length, 164);
  assert.equal(b.filter((x) => x.approved).length, 102); assert.equal(new Set(b.map((x) => x.s)).size, 41);
  assert.ok(b.every((x) => ['ref', 'init', 'veto', 'conv', 'auto'].includes(x.kind) && x.topic.length > 0 && x.yesPct > 0 && x.yesPct < 100 && x.month >= 4 && x.month <= 11 && x.day >= 1 && x.day <= 31));
  assert.equal(b.filter((x) => x.month === 11 && x.day === 3).length, 145); assert.equal(b.filter((x) => x.kind === 'init').length, 54); assert.equal(b.filter((x) => x.kind === 'veto').length, 3);
  for (let i = 1; i < b.length; i++) assert.ok(b[i].s >= b[i - 1].s);
  const one = (u: string, id: string, month = 11) => b.find((x) => x.s === S(u) && x.id === id && x.month === month)!;
  // kézzel a kutatási táblából (facts-states-2026.ballot-measures-2026.csv)
  const al = one('AL', 'Amendment 1', 5); assert.deepEqual([al.day, al.kind, al.topic, al.constitutional, al.approved, al.yesPct], [19, 'ref', 'justice', true, true, 81.6]);
  const ak = one('AK', 'Measure 1', 8); assert.deepEqual([ak.day, ak.kind, ak.topic, ak.approved, ak.yesPct], [18, 'init', 'vote', true, 72.2]);
  const ma = one('MA', 'Question 3'); assert.deepEqual([ma.kind, ma.topic, ma.approved, ma.yesPct], ['init', 'vote', false, 39.1]);
  const nv = one('NV', 'Question 7'); assert.deepEqual([nv.topic, nv.approved, nv.yesPct], ['vote', true, 62.1]);
  const dc = one('DC', 'Initiative 86'); assert.deepEqual([dc.kind, dc.approved, dc.yesPct], ['init', true, 73.2]);
  assert.equal(b.filter((x) => x.kind === 'conv').length, 1); assert.equal(b.find((x) => x.kind === 'conv')!.s, S('MI')); assert.ok(!b.find((x) => x.kind === 'conv')!.approved);
  // a minősített többség miatt 50 % fölötti igen mellett is elbukhat egy kérdés (pl. Florida, New Hampshire)
  assert.equal(b.filter((x) => !x.approved && x.yesPct > 50).length, 3);
});
