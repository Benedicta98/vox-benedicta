/**
 * Az amerikai mély modell tisztségei (src/usa/seats.ts): minden tisztségfajta betöltése, megürülése és a megválasztottak hivatalba lépése, a valós személyek zárt eseménylistája,
 * lappangó kulcsok, testületi értesítések, gyorsítótárak. A világ a dokumentált 2027-01-01-i kezdőállapot (initUs); a szimulált szereplők a people.create kitalált személyei.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf } from '../src/core/calendar.ts';
import { initUs, usDay } from '../src/usa/index.ts';
import { validate } from '../src/usa/check.ts';
import { buildRoot } from '../src/usa/init.ts';
import { isolate, on } from '../src/usa/hooks.ts';
import { setStrict } from '../src/usa/guard.ts';
import { create, isReal } from '../src/usa/people.ts';
import { UNKNOWN, VACANT, type OfficeKey, type Pid, type UsChamber } from '../src/usa/types.ts';
import { encYear } from '../src/usa/util.ts';
import { chOf } from '../src/usa/cols.ts';
import { OF, USPS, parseOffice, stOf } from '../src/usa/office.ts';
import { congressStart, electionDay, inaugurationDay, nextRegular, termStart } from '../src/usa/rules.ts';
import { countyCols, governorRows, placeCount, placeIndexByGeoid, placeTierCount, realKey, schoolCount } from '../src/usa/data.ts';
import { admitSeats, bodySeats, caucusOf, chamber, elect, electChamber, electOf, exists, holder, holdersIn, holds, houseIdx, officeOf, officesOf, putCol, putSeat, rebuildHouse, schoolOffset, seat, senIdx, setControl, setLead, setSeatParty, setSpecial, station, stations, tallyFed, tallyStates, termEnd, termsServed, vacate, type SeatOpts } from '../src/usa/seats.ts';

setStrict(true);
// a próba az alsó rétegek saját szerződését vizsgálja: a választásokat lebonyolító és az azokra épülő modulok kezelői itt nem futnak (az együttes futást a tests/usa-cycle.test.ts ellenőrzi)
isolate(['rules', 'calendar', 'seats', 'people', 'parties', 'voters', 'census', 'start', 'check']);
const D = 'USA-0', R = 'USA-1', NOTES: string[] = [];
on('seated', 'check', (_w, key) => { NOTES.push(key); });
const drain = (): string[] => NOTES.splice(0);

let base = '';
/** Friss másolat a dokumentált kezdőállapotról (egyszer épül fel; a JSON-kör maga is a vizsgált út része). */
function fresh(): World { if (!base) { const w = newGame({ seed: 'usa-seats', mode: 'observer', country: 'HUN' }); initUs(w); base = JSON.stringify(w); } drain(); return JSON.parse(base) as World; }
const go = (w: World, day: number): void => { while (w.day < day) { w.day++; usDay(w); } };
let k = 0;
const person = (w: World, party: string = D, st = 0): Pid => create(w, { st, party, key: 'teszt' + k++ })!.id;
const ok = (w: World, m = ''): void => assert.deepEqual(validate(w), [], m);
const el: SeatOpts = { by: 'el' };
/** Áprilisi nap 2027-ben: minden függő változás hatályba lépett, és semelyik vizsgált tisztségnek nincs ciklushatára. */
const CALM = dayOf(2027, 4, 14);
let calm = '';
function calmWorld(): World { if (!calm) { const w = fresh(); go(w, CALM); calm = JSON.stringify(w); } drain(); return JSON.parse(calm) as World; }
const firstReal = (w: World, kind: string, f: (of: OfficeKey) => boolean = () => true): OfficeKey => officesOf(w.us!, kind).find((of) => isReal(holder(w.us!, of)!.h) && officeOf(w.us!, holder(w.us!, of)!.h) === of && f(of))!;
/** Egy valós személy helyének kiürítése a teszt kedvéért: a megbízatás utolsó napján, a törvényes úton. */
const endTerm = (w: World, of: OfficeKey): void => { const e = termEnd(w, of); assert.ok(e > w.day, of); w.day = e; vacate(w, of, 'term', { quiet: 1 }); };

test('a dokumentált kezdőállapot és a függő változások: helyek összege, napok, dokumentált jelölés', () => {
  const w = fresh(), us = w.us!; ok(w);
  const h = tallyFed(us, 'H'), s = tallyFed(us, 'S');
  assert.deepEqual([h.seats[R], h.seats[D], h.ind, h.vac, h.n], [217, 213, 1, 4, 435]);
  assert.deepEqual([s.seats[R], s.seats[D], s.ind, s.vac, s.n], [52, 46, 2, 0, 100]);
  assert.equal(s.grp[D], 48); assert.equal(h.grp[R], 218);
  for (const x of us.fed.sen) if (x.p === '') assert.equal(caucusOf(us, x.h), D);
  assert.equal(us.log.e.length, 0); assert.deepEqual(us.ppl.r, {});
  // a leköszönő tagok a megalakulásig hivatalban maradnak, a megválasztottak várnak
  const cong = congressStart(w, 2027), row = us.nx.find((e) => e.of.startsWith('H:') && e.h && holder(us, e.of)!.h)!, old = holder(us, row.of)!.h;
  go(w, cong - 1); assert.equal(holder(w.us!, row.of)!.h, old); assert.equal(electOf(us, row.of)!.h, row.h); ok(w);
  drain(); go(w, cong); const n = drain();
  assert.equal(holder(us, row.of)!.h, row.h); assert.equal(officeOf(us, old) === row.of, false); assert.equal(electOf(us, row.of), undefined);
  assert.equal(n.filter((x) => x === 'B:cong').length, 1); assert.deepEqual(n.filter((x) => /^[HSD]:/.test(x)), ['S:MN-1'], 'a Kongresszus helyeiről nem megy külön értesítés (csak a dokumentált átlépés miatt ma megürült helyről)');
  assert.deepEqual(us.ppl.r[row.h].car.map((x) => x[1]), ['E']); assert.equal(holder(us, row.of)!.doc, undefined);
  ok(w);
  go(w, dayOf(2027, 2, 1)); ok(w);
  const h2 = tallyFed(us, 'H'), s2 = tallyFed(us, 'S'), g = tallyStates(us);
  assert.deepEqual([h2.seats[D], h2.vacBy[D], h2.seats[R]], [259, 1, 175]); assert.deepEqual([s2.seats[D], s2.ind, s2.seats[R], s2.vacBy[R]], [54, 2, 43, 1]);
  assert.deepEqual([g.gov[D], g.gov[R]], [30, 20]); assert.deepEqual(us.nx, []);
  for (const e of us.log.e) if ((e.a ?? []).some(isReal)) assert.equal(e.src, 'pend', e.t);
  assert.equal(us.log.bad, 0);
});

test('minden tisztségfajta: ültetés, lekérdezés, megürítés; állomások, napló, értesítés', () => {
  const w = calmWorld(), us = w.us!, n1 = placeTierCount(1), C = countyCols(), big = C.pop25.findIndex((p, i) => p >= 100_000 && bodySeats('CB', i).n > 0);
  putCol(w, 'cty.bs', { p: '~'.repeat(bodySeats('CB', big).n), y: encYear(0).repeat(bodySeats('CB', big).n), o: '?'.repeat(bodySeats('CB', big).n) }, big);
  const legSt = us.st.findIndex((u) => u.leg.some((c) => c.r.includes('?'))), legK = us.st[legSt].leg.find((c) => c.r.includes('?'))!.k, legI = us.st[legSt].leg.find((c) => c.k === legK)!.r.indexOf('?');
  const city = us.loc.city.findIndex((c) => !c.al && !isReal(c.m.h)), sh = us.cty.sh.indexOf('?'), da = us.cty.da.indexOf('?'), ce = [...us.cty.ex].findIndex((c, i) => c === '?' && !us.cty.h[i]), t2 = n1 + [...us.loc.t2.m].findIndex((c, i) => c === '?' && !us.loc.h[OF.mayor(n1 + i)]);
  const so = us.st.findIndex((u) => u.so.p[0] === '?');
  const vh = us.fed.hou.find((s) => !s.h)!, vs = us.fed.sen.find((s) => !s.h)!, unk = (kd: 'AG' | 'SS' | 'LG'): OfficeKey => officesOf(us, kd).find((of) => holder(us, of)!.h === UNKNOWN)!;
  const list: [OfficeKey, SeatOpts][] = [
    [OF.house(vh.st, vh.d), { by: 'el', m: 0.1234 }], [OF.sen(vs.st, vs.cl), { by: 'app' }],
    [unk('LG'), el], [unk('AG'), el], [unk('SS'), { by: 'app' }], [OF.st('TR', so), el], [OF.leg(legSt, legK, legI), el],
    [OF.cty('CE', ce), el], [OF.cty('SH', sh), el], [OF.cty('DA', da), el], [OF.board(big, 1), el], [OF.mayor(city), el], [OF.mayor(t2), el], [OF.council(city, 2), el], [OF.school(17, 3), { by: 'app' }],
  ];
  for (const [of, o] of list) {
    const p = person(w, R), sv = us.sv; assert.ok(exists(us, of), of); drain();
    seat(w, of, p, R, { ...o, why: ['a választási különbség 12,3%'] });
    const h = holder(us, of)!; assert.deepEqual([h.h, h.p, h.doc, h.lat], [p, R, undefined, undefined], of);
    assert.equal(officeOf(us, p), of); assert.equal(us.ppl.a[p].of, of); assert.ok(us.sv > sv); assert.deepEqual(drain(), [of]);
    const st = stations(us, p); assert.equal(st.at(-1)![1], o.by === 'el' ? 'E' : 'A', of); assert.equal(st.at(-1)![2], of);
    if (o.m) assert.equal(st.at(-1)![3], 123);
    const e = us.log.e.at(-1)!; assert.deepEqual([e.a, e.o, e.src], [[p], [of], 'sim']); ok(w, of);
    // betöltött helyre más nem ültethető
    assert.throws(() => seat(w, of, person(w), D, el), /betöltött/);
    // megürítés: a személy tisztség nélkül marad, az állomás és a bejegyzés okkal együtt megvan
    vacate(w, of, 'resign', { why: ['a ciklus vége előtt távozott'] });
    assert.equal(holder(us, of)!.h, VACANT); assert.equal(officeOf(us, p), ''); assert.equal('of' in us.ppl.a[p], false); assert.equal(stations(us, p).at(-1)![1], 'Q'); assert.deepEqual(drain(), [of]);
    assert.throws(() => vacate(w, of, 'resign'), /már betöltetlen/); ok(w, of);
  }
  const b = us.fed.sen[senIdx(us, vs.st, vs.cl)]; assert.equal(b.vac, w.day); assert.equal(b.p, R); assert.equal(b.app, undefined);
});

test('szövetségi végrehajtó, kabinet és bíróság: a ciklus végén kitalált személyek lépnek be; megerősítés, megbízás, bővülő bíróság', () => {
  const w = calmWorld(), us = w.us!, day = inaugurationDay(w, 2029); w.day = day - 90;
  const pres = person(w), vp = person(w), old = us.fed.pres.h;
  elect(w, { d: day, of: 'P', h: pres, p: D, by: 'el', src: 'sim', m: 0.03 }); elect(w, { d: day, of: 'VP', h: vp, p: D, by: 'el', src: 'sim', m: 0.03 });
  assert.equal(us.fed.pres.h, old); assert.equal(electOf(us, 'P')!.h, pres);
  w.day = day - 1; assert.throws(() => vacate(w, 'P', 'exit'), /ciklushatáron/); assert.throws(() => vacate(w, 'C:' + us.fed.cab[0].k, 'exit'), /ciklushatáron/);
  drain(); go(w, day); assert.equal(us.fed.pres.h, pres); assert.equal(us.fed.vp.h, vp); assert.deepEqual(us.ppl.r[old].car.map((s) => s[1]), ['T']); assert.ok(drain().includes('P'));
  // a kinevezettek megbízatása a kinevező elnök ciklusával ér véget
  const cab = 'C:' + us.fed.cab[0].k; vacate(w, cab, 'exit'); assert.equal(us.fed.cab[0].stt, 'vac');
  const act = person(w); seat(w, cab, act, '', { by: 'app', act: 1 }); assert.equal(us.fed.cab[0].stt, 'act'); assert.equal(holder(us, cab)!.act, 1); assert.equal(stations(us, act).at(-1)![1], 'A');
  drain(); seat(w, cab, act, '', { by: 'app' }); assert.equal(us.fed.cab[0].stt, 'conf'); assert.equal(stations(us, act).at(-1)![1], 'C'); assert.deepEqual(drain(), [cab]);
  // bírói hely: csak június 30-án ürülhet meg, ha valós személyé; a létszám bővülésekor új hely a sor végére
  assert.throws(() => vacate(w, 'J:3', 'exit'), /ciklushatáron/); w.day = dayOf(2029, 6, 30); vacate(w, 'J:3', 'exit'); assert.equal(us.fed.sc.j[3].h, '');
  const j = person(w); seat(w, 'J:3', j, D, { by: 'app' }); assert.deepEqual([us.fed.sc.j[3].by, holder(us, 'J:3')!.p, termEnd(w, 'J:3')], [D, '~', 0]);
  const j9 = person(w); seat(w, 'J:9', j9, D, { by: 'app' }); assert.equal(us.fed.sc.j.length, 10); assert.throws(() => seat(w, 'J:12', person(w), D, { by: 'app' }), /nem létező/);
});

test('másik tisztségbe lépő kitalált személy korábbi helye megürül; halál, elmozdítás, visszahívás csak kitalált személynél', () => {
  const w = calmWorld(), us = w.us!, ag = officesOf(us, 'AG').find((of) => holder(us, of)!.h === UNKNOWN)!, st = parseOffice(ag).st, p = person(w, D, st), sen = us.fed.sen.find((s) => !s.h)!, S = OF.sen(sen.st, sen.cl);
  seat(w, ag, p, D, el); drain(); seat(w, S, p, D, { by: 'app' });
  assert.equal(holder(us, ag)!.h, VACANT); assert.equal(officeOf(us, p), S); assert.deepEqual(drain().sort(), [S, ag].sort()); assert.equal(us.fed.sen[senIdx(us, sen.st, sen.cl)].app, 1); ok(w);
  // a kinevezett szenátor megnyeri az időközi választást: ugyanaz a betöltő, új ciklus, nincs értesítés
  setSpecial(w, S, w.day + 100); assert.equal(us.fed.sen[senIdx(us, sen.st, sen.cl)].sp, w.day + 100); assert.throws(() => setSpecial(w, 'G:TX', w.day + 9), /kongresszusi/);
  elect(w, { d: w.day + 1, of: S, h: p, p: D, by: 'el', src: 'sim', m: 0.05 }); drain(); go(w, w.day + 1);
  const x = us.fed.sen[senIdx(us, sen.st, sen.cl)]; assert.deepEqual([x.h, x.n, x.app, x.sp, x.m], [p, 1, undefined, undefined, 0.05]); assert.ok(!drain().includes(S)); assert.equal(stations(us, p).at(-1)![1], 'E');
  // pártváltás a helyen
  setSeatParty(w, S, R); assert.equal(holder(us, S)!.p, R); assert.deepEqual(drain(), [S]);
  for (const [why, code] of [['dead', 'Z'], ['removed', 'V'], ['recalled', 'V']] as const) { const q = person(w, D, st); seat(w, ag, q, D, { ...el, quiet: 1 }); vacate(w, ag, why); assert.equal(stations(us, q).at(-1)![1], code); }
  ok(w);
});

test('valós személy: minden, a zárt eseménylistán kívüli hívás hibát dob', () => {
  const w = calmWorld(), us = w.us!, H = firstReal(w, 'H'), rep = holder(us, H)!, st = parseOffice(H).st, vacS = us.fed.sen.find((s) => !s.h)!, S = OF.sen(vacS.st, vacS.cl), G = firstReal(w, 'G'); person(w); const before = JSON.stringify(us);
  const no = (f: () => void, re: RegExp): void => assert.throws(f, re);
  // másik tisztség: választással, kinevezéssel, közvetlenül és a várólistán át sem
  no(() => seat(w, S, rep.h, rep.p, { by: 'app' }), /valós személy: nem nevezhető ki/);
  no(() => seat(w, S, rep.h, rep.p, { by: 'el' }), /valós személy: csak a már betöltött/);
  no(() => seat(w, 'J:0', rep.h, D, { by: 'app' }), /valós személy/); no(() => seat(w, 'C:' + us.fed.cab[0].k, rep.h, '', { by: 'app' }), /valós személy/);
  no(() => seat(w, S, rep.h, rep.p, { by: 'el', src: 'user' }), /valós személy: homokozóból/); no(() => seat(w, H, rep.h, rep.p, { by: 'el', src: 'user' }), /valós személy: homokozóból/);
  no(() => seat(w, S, rep.h, rep.p, { by: 'el', src: 'pend' }), /kezdőnap után/); no(() => seat(w, S, rep.h, rep.p, { by: 'el', src: 'doc' }), /kezdőnap után/);
  no(() => elect(w, { d: w.day + 9, of: S, h: rep.h, p: rep.p, by: 'el', src: 'sim' }), /valós személy: csak a már betöltött/);
  no(() => elect(w, { d: w.day + 9, of: S, h: rep.h, p: rep.p, by: 'app', src: 'sim' }), /valós személy: nem nevezhető ki/);
  no(() => elect(w, { d: w.day + 9, of: S, h: rep.h, p: rep.p, by: 'el', src: 'pend' }), /csak a kezdőnapon/);
  no(() => elect(w, { d: w.day + 9, of: H, h: rep.h, p: rep.p === D ? R : D, by: 'el', src: 'sim' }), /pártja nem változhat/);
  no(() => seat(w, H, rep.h, rep.p === D ? R : D, el), /pártja nem változhat/); no(() => setSeatParty(w, H, ''), /pártja nem változhat/);
  // a helyére mást sem lehet ciklus közben választani
  const fic = Object.keys(us.ppl.a)[0]; if (fic) no(() => elect(w, { d: w.day + 9, of: H, h: fic, p: D, by: 'el', src: 'sim' }), /ciklushatáron/); assert.ok(fic, 'van kitalált személy a kísérlethez');
  // új beosztás nélkül másik körzetért sem indulhat
  const H2 = officesOf(us, 'H', stOf('CA')).filter((of) => isReal(holder(us, of)!.h)); no(() => elect(w, { d: w.day + 9, of: H2[1], h: holder(us, H2[0])!.h, p: holder(us, H2[0])!.p, by: 'el', src: 'sim' }), /csak a már betöltött/);
  // utódlás csak a hivatali sorrend szerint
  no(() => seat(w, S, rep.h, rep.p, { by: 'succ' }), /hivatali sorrend/); no(() => seat(w, 'VP', holder(us, 'C:' + us.fed.cab[0].k)!.h, R, { by: 'succ' }), /hivatali sorrend/);
  // távozás: lemondás, halál, elmozdítás, visszahívás soha; semleges távozás csak ciklushatáron; átlépés csak függő dokumentált változásnál
  for (const key of [H, G, 'P', 'J:0', 'C:' + us.fed.cab[1].k]) {
    for (const why of ['dead', 'resign', 'removed', 'recalled'] as const) no(() => vacate(w, key, why), /valós személy: ez a távozási ok/);
    for (const why of ['exit', 'term', 'limit', 'lost', 'primlost'] as const) no(() => vacate(w, key, why), /ciklushatáron/);
    no(() => vacate(w, key, 'moved'), /kezdőnap előtt eldőlt/);
  }
  // állomások
  for (const c of 'ACNWVZQF') no(() => station(w, rep.h, c, H), /nem megengedett pályaállomás/);
  no(() => station(w, rep.h, 'E', S), /csak a betöltött/); no(() => station(w, rep.h, '?', H), /ismeretlen pályaállomás/);
  // valós kamarai tag és polgármester
  const ls = us.st.findIndex((u) => u.leg.some((c) => Object.values(c.h).some(isReal))), c = us.st[ls].leg.find((x) => Object.values(x.h).some(isReal))!, i = Number(Object.keys(c.h).find((s) => isReal(c.h[+s]))), at = OF.leg(ls, c.k, i), pid = c.h[i], other = [...c.p].findIndex((_, j) => j !== i);
  no(() => putSeat(w, at, chOf(us, D), 2027, '-'), /ciklushatáron/); no(() => putSeat(w, OF.leg(ls, c.k, other), chOf(us, D), 2027, '-', { h: pid }), /valós személy/);
  no(() => electChamber(w, ls, c.k, { d: w.day + 5, p: c.p, y: c.y, o: c.o, c: c.c, r: c.r, h: { [other]: pid } }), /valós személy/);
  no(() => electChamber(w, ls, c.k, { d: w.day + 5, p: c.p, y: c.y, o: c.o, c: c.c, r: '0'.repeat(c.n), h: { [i]: pid } }), /valós személy/);
  no(() => setLead(w, st, 'L', 'spk', rep.h), /valós személy: új vezetői/);
  assert.equal(JSON.stringify(us), before, 'a hibát dobó hívások nem változtatnak az állapoton');
});

test('valós személy: a megengedett események (újraválasztás, vereség, ciklus vége, utódlás) a rögzített sablonokkal', () => {
  const w = calmWorld(), us = w.us!, cong = congressStart(w, 2029), vote = electionDay(2028); w.day = vote;
  const keep = firstReal(w, 'H'), lose = firstReal(w, 'H', (of) => of !== keep), a = holder(us, keep)!, b = holder(us, lose)!, n0 = us.fed.hou[houseIdx(us, parseOffice(keep).st, parseOffice(keep).i)].n!, f = person(w, R);
  station(w, a.h, 'R', keep); station(w, b.h, 'D', lose);
  elect(w, { d: cong, of: 'B:cong', h: '', p: '', by: 'el', src: 'sim' }); elect(w, { d: cong, of: keep, h: a.h, p: a.p, by: 'el', src: 'sim', m: 0.21 }); elect(w, { d: cong, of: lose, h: f, p: R, by: 'el', src: 'sim', m: 0.02 });
  assert.equal(holder(us, lose)!.h, b.h, 'a vesztes a megbízatása végéig hivatalban marad'); w.day = cong - 1; ok(w); drain(); const logs = us.log.e.length;
  go(w, cong); assert.deepEqual(drain().filter((x) => x === 'B:cong'), ['B:cong']);
  const s = us.fed.hou[houseIdx(us, parseOffice(keep).st, parseOffice(keep).i)]; assert.deepEqual([s.h, s.n, s.m, s.doc], [a.h, n0 + 1, 0.21, undefined]); assert.equal(us.ppl.r[a.h].car.filter((x) => x[1] === 'R').length, 1);
  assert.ok(!us.log.e.slice(logs).some((e) => e.a?.includes(a.h)), 'az újraválasztott hivatalba lépése nem esemény'); assert.deepEqual(us.ppl.r[b.h].car.map((x) => x[1]).filter((x) => x !== 'E'), ['D']); assert.equal(officeOf(us, b.h), '');
  assert.equal(holder(us, lose)!.h, f); assert.equal(us.ppl.a[f].w, 1);
  // ciklushatáron a semleges távozás megengedett; az állomás X
  const g = firstReal(w, 'G', (of) => termEnd(w, of) > w.day), gh = holder(us, g)!.h; w.day = termEnd(w, g); vacate(w, g, 'exit'); assert.equal(us.ppl.r[gh].car.at(-1)![1], 'X'); assert.equal(us.log.e.at(-1)!.t, '{p0} távozott hivatalából: {o0}.');
  // utódlás a hivatali sorrend szerint: a kormányzóhelyettes a kormányzói tisztségbe lép
  const w2 = calmWorld(), u2 = w2.us!, G = officesOf(u2, 'G').find((of) => { const h = u2.st[parseOffice(of).st].off.LG?.h; return !!h && isReal(h) && isReal(holder(u2, of)!.h); })!, LG = 'LG' + G.slice(1), lg = holder(u2, LG)!;
  endTerm(w2, G); drain(); seat(w2, G, lg.h, lg.p, { by: 'succ' });
  assert.equal(holder(u2, G)!.h, lg.h); assert.equal(holder(u2, G)!.by, 'succ'); assert.equal(holder(u2, LG)!.h, VACANT); assert.equal(u2.ppl.r[lg.h].car.at(-1)![1], 'S'); assert.equal(u2.log.e.at(-1)!.t, '{p0} az utódlási rend alapján hivatalba lépett: {o0}.');
  assert.deepEqual(drain().sort(), [G, LG].sort()); assert.equal(u2.log.bad, 0); ok(w2);
});

test('hivatalba lépés egy napon többen, láncban: aki máshová lép, annak a helye nem lejárt megbízatásként ürül meg', () => {
  const w = calmWorld(), us = w.us!, un = (kd: 'AG' | 'SS'): OfficeKey[] => officesOf(us, kd).filter((of) => holder(us, of)!.h === UNKNOWN), [A, B] = un('AG'), C = un('SS')[0], p = person(w), q = person(w), r = person(w), d = w.day + 3;
  seat(w, A, p, D, el); seat(w, B, q, D, el);
  elect(w, { d, of: B, h: p, p: D, by: 'el', src: 'sim' }); elect(w, { d, of: C, h: q, p: D, by: 'el', src: 'sim' }); elect(w, { d, of: A, h: r, p: R, by: 'el', src: 'sim' }); ok(w);
  // ugyanarra a helyre és napra szóló új tétel a régi helyére lép
  elect(w, { d, of: A, h: r, p: D, by: 'el', src: 'sim' }); assert.equal(us.nx.filter((e) => e.of === A).length, 1);
  drain(); go(w, d); assert.deepEqual([A, B, C].map((of) => holder(us, of)!.h), [r, p, q]); assert.deepEqual(drain().sort(), [A, B, C].sort());
  assert.ok(![p, q].some((x) => stations(us, x).some((s) => s[1] === 'T'))); ok(w);
  // a hivatalba lépés előtt elhunyt megválasztott helye betöltetlen marad
  const z = person(w); elect(w, { d: d + 1, of: A, h: z, p: D, by: 'el', src: 'sim' }); us.ppl.a[z].dead = d; go(w, d + 1); assert.equal(holder(us, A)!.h, VACANT);
  assert.throws(() => elect(w, { d: w.day + 1, of: 'LG:ZZ', h: r, p: D, by: 'el', src: 'sim' }), /nem létező/); assert.throws(() => elect(w, { d: w.day - 1, of: A, h: r, p: D, by: 'el', src: 'sim' }), /elmúlt/);
  assert.throws(() => elect(w, { d: w.day + 1, of: A, h: UNKNOWN, p: D, by: 'el', src: 'sim' }), /megnevezett személy nélkül/); assert.throws(() => elect(w, { d: w.day + 1, of: A, h: `~${A}@2030`, p: D, by: 'el', src: 'sim' }), /tárolt személy/);
});

test('tagállami kamara: a megválasztott összetétel a megalakulásig vár, egy lépésben cserélődik, egyetlen testületi értesítéssel', () => {
  const w = calmWorld(), us = w.us!, st = stOf('GA'), ch = chamber(us, st, 'L')!, was = ch.p, n = ch.n, f = person(w, D, st), d = w.day + 4, dch = chOf(us, D), rch = chOf(us, R), maj = Math.floor(n / 2) + 1;
  const nx = { d, p: dch.repeat(maj) + rch.repeat(n - maj), y: encYear(2028).repeat(n), o: '-'.repeat(n), c: '.'.repeat(n), r: '0'.repeat(n), h: { 5: f } } satisfies NonNullable<UsChamber['nx']>;
  setControl(w, st, 'L', [D, R]); assert.deepEqual(ch.ctl, [D, R]);
  electChamber(w, st, 'L', nx); assert.equal(ch.p, was); assert.equal(officeOf(us, f), ''); ok(w); go(w, d - 1); assert.equal(ch.p, was); drain();
  go(w, d); assert.equal(ch.p, nx.p); assert.equal(ch.nx, undefined); assert.deepEqual(drain(), ['B:leg:GA']); assert.deepEqual(ch.ctl, [D], 'a rögzített koalíció az új összetétellel megszűnik'); assert.deepEqual(ch.m, { [dch]: maj, [rch]: n - maj });
  assert.equal(officeOf(us, f), 'SL:GA-5'); assert.deepEqual(ch.h, { 5: f }); ok(w);
  // lappangó betöltő: a kulcs a megválasztás évéből következik, és más helyek változásától nem függ
  const L = holder(us, 'SL:GA-7')!; assert.deepEqual([L.h, L.lat, L.p], ['~SL:GA-7@2028', 1, D]); assert.equal(officeOf(us, L.h), 'SL:GA-7'); assert.equal(officeOf(us, '~SL:GA-7@2020'), '');
  putSeat(w, 'SL:GA-8', rch, 2030, 'c'); assert.equal(holder(us, 'SL:GA-7')!.h, L.h); assert.equal(holder(us, 'SL:GA-8')!.h, '~SL:GA-8@2030'); assert.equal(ch.m[dch], maj - 1); assert.deepEqual(ch.ctl, 2 * (maj - 1) > n ? [D] : []);
  assert.equal(holder(us, 'SL:GA-9999'), null); drain();
  // megürülés és lappangó személy beültetése
  vacate(w, 'SL:GA-7', 'resign', { why: ['a ciklus vége előtt távozott'] }); assert.equal(holder(us, 'SL:GA-7')!.h, VACANT); assert.equal(us.log.e.at(-1)!.t, '{o0}: a tisztség megüresedett.');
  seat(w, 'SL:GA-7', '~SL:GA-7@2027', R, { by: 'el', origin: 'c', cu: '.' }); assert.equal(holder(us, 'SL:GA-7')!.h, '~SL:GA-7@2027'); assert.equal(ch.o[7], 'c'); assert.throws(() => seat(w, 'SL:GA-7', '~SL:GA-8@2027', R, el), /nem ehhez a helyhez/); assert.throws(() => seat(w, 'G:GA', '~G:GA@2027', R, el), /tárolt személy/); ok(w);
  // hibás bemenet
  assert.throws(() => electChamber(w, st, 'L', { ...nx, d: d + 9, p: nx.p.slice(1) }), /oszlophossz/); assert.throws(() => electChamber(w, st, 'L', { ...nx, d: d + 9, p: '=' + nx.p.slice(1) }), /ismeretlen pártkód/); assert.throws(() => electChamber(w, stOf('NE'), 'L', nx), /nem létező kamara/);
  // Nebraska pártonkívüli egykamarás törvényhozása kimarad az egységes kormányzások közül
  assert.deepEqual(chamber(us, stOf('NE'), 'U')!.ctl, ['~']); assert.equal(us.st[stOf('NE')].tri, '');
});

test('tagállami kamara valós tagokkal: az új összetétel csak ciklushatárra szólhat, az újraválasztott megtartja a helyét', () => {
  const w = calmWorld(), us = w.us!, st = us.st.findIndex((u) => u.leg.some((c) => Object.values(c.h).filter(isReal).length > 20)), ch = us.st[st].leg.find((c) => Object.values(c.h).filter(isReal).length > 20)!, K = ch.k === 'U' ? 'SU' : 'SL';
  const [i, j] = Object.keys(ch.h).map(Number).filter((x) => isReal(ch.h[x])), a = ch.h[i], b = ch.h[j], at = OF.leg(st, ch.k, i), d = termStart(w, at, nextRegular(w, at, w.day)), n = ch.n;
  const nx = { d, p: ch.p[0].repeat(i) + ch.p.slice(i, i + 1) + ch.p[0].repeat(n - i - 1), y: encYear(2028).repeat(n), o: '-'.repeat(n), c: '.'.repeat(n), r: '0'.repeat(i) + '1' + '0'.repeat(n - i - 1), h: { [i]: a } };
  assert.throws(() => electChamber(w, st, ch.k, { ...nx, d: w.day + 5 }), /valós személy: a megbízatása csak ciklushatáron/);
  w.day = nextRegular(w, at, w.day); station(w, b, 'D', `${K}:${USPS[st]}-${j}`); electChamber(w, st, ch.k, nx); w.day = d - 1; assert.equal(officeOf(us, b), OF.leg(st, ch.k, j)); const logs = us.log.e.length; go(w, d);
  assert.equal(holder(us, at)!.h, a); assert.equal(officeOf(us, b), ''); assert.deepEqual(us.ppl.r[b].car.map((s) => s[1]), ['D']); assert.ok(!us.log.e.slice(logs).some((e) => e.a?.includes(b)), 'a kamarai csere nem ír egyéni bejegyzést'); assert.equal(us.log.bad, 0);
});

test('tömeges oszlopcsere: hossz és jelkészlet, a változatlan helyek névvel nyilvántartott betöltői maradnak', () => {
  const w = calmWorld(), us = w.us!, n = us.cty.sh.length, sh = [...us.cty.sh].flatMap((c, i) => (c === '?' ? [i] : [])), p = person(w, R), q = person(w, R);
  seat(w, OF.cty('SH', sh[0]), p, R, { ...el, quiet: 1 }); seat(w, OF.cty('SH', sh[1]), q, R, { ...el, quiet: 1 });
  const col = us.cty.sh.split(''), y = us.cty.y.sh; col[sh[1]] = chOf(us, D);
  putCol(w, 'cty.sh', { p: col.join(''), y, o: us.cty.o.sh }); assert.equal(officeOf(us, p), OF.cty('SH', sh[0])); assert.equal(officeOf(us, q), ''); assert.equal(stations(us, q).at(-1)![1], 'T'); assert.equal(holder(us, OF.cty('SH', sh[1]))!.p, D); ok(w);
  for (const bad of [{ p: 'x', y, o: us.cty.o.sh }, { p: '='.repeat(n), y, o: us.cty.o.sh }, { p: us.cty.sh, y, o: 'Z'.repeat(n) }]) assert.throws(() => putCol(w, 'cty.sh', bad), /oszlophossz|ismeretlen/);
  assert.throws(() => putCol(w, 'cty.de', 'x'), /nem a tisztségek modulja/); assert.throws(() => putCol(w, 'ch.c', 'x'), /electChamber/); assert.throws(() => putCol(w, 'cty.bs', { p: '~', y: 'AA', o: '?' }, 0), /helyenként vezetett|oszlophossz/);
  // iskolaszékek: egy körzet szelete
  const sd = 40, k2 = bodySeats('SB', sd).n; putCol(w, 'seat.p', { p: 'A'.repeat(k2), y: encYear(2026).repeat(k2), o: '-'.repeat(k2) }, sd); assert.deepEqual([holder(us, OF.school(sd, 0))!.p, holder(us, OF.school(sd, 0))!.h], ['~', `~SB:${sd}-0@2026`]); assert.equal(holder(us, OF.school(sd + 1, 0))!.h, UNKNOWN); assert.equal(us.loc.sb.p.length, schoolOffset(schoolCount()));
  // valós megyei vezető oszlopcserével sem távozhat ciklus közben
  const ce = Number(Object.keys(us.cty.h).find((c) => isReal(us.cty.h[+c].CE ?? '') && termEnd(w, OF.cty('CE', +c)) > w.day)!), ex = us.cty.ex.split(''); ex[ce] = ex[ce] === chOf(us, D) ? chOf(us, R) : chOf(us, D);
  assert.throws(() => putCol(w, 'cty.ex', { p: ex.join(''), y: us.cty.y.ex, o: us.cty.o.ex }), /valós személy/);
});

test('a Képviselőház újraépítése, áthúzódó körzetszám, új tagállam helyei', () => {
  const w = calmWorld(), us = w.us!, cong = congressStart(w, 2033), tx = stOf('TX'), n = us.st.map((u) => (u.k === 'state' ? u.hs : 0)); w.day = electionDay(2032);
  const last = OF.house(tx, n[tx]), mv = holder(us, last)!, target = OF.house(tx, 3), old = holder(us, target)!, n2 = n.slice(); n2[tx]--; n2[stOf('CA')]++;
  assert.ok(isReal(mv.h));
  // elfogadott új beosztás mellett a hivatalban lévő tagállamon belül másik számú körzetben indulhat újra; új körzetbe is választható valaki
  us.geo.nx = { cd: { y: 2032, base: 1, n: n2, by: {} }, from: electionDay(2032) }; const caNew = OF.house(stOf('CA'), n2[stOf('CA')]), f = person(w);
  station(w, mv.h, 'R', target); elect(w, { d: cong, of: target, h: mv.h, p: mv.p, by: 'el', src: 'sim' }); elect(w, { d: cong, of: caNew, h: f, p: D, by: 'el', src: 'sim' }); elect(w, { d: cong, of: 'B:cong', h: '', p: '', by: 'el', src: 'sim' });
  assert.throws(() => rebuildHouse(w, n2), /új Kongresszus/); assert.equal(exists(us, caNew), false);
  w.day = cong - 1; const keepKey = OF.house(tx, 5), keep = holder(us, keepKey)!.h; w.day = cong; us.st[tx].hs--; us.st[stOf('CA')].hs++;
  const sv = us.sv; rebuildHouse(w, n2); assert.ok(us.sv > sv); us.geo.cd = us.geo.nx.cd; w.day = cong - 1; go(w, cong);
  assert.equal(us.fed.hou.length, 435); assert.equal(exists(us, last), false); assert.equal(holder(us, keepKey)!.h, keep); assert.equal(officeOf(us, mv.h), target); assert.equal(holder(us, target)!.h, mv.h); assert.equal(officeOf(us, old.h), ''); assert.equal(officeOf(us, f), caNew); assert.deepEqual(validate(w).filter((x) => x.startsWith('seats:')), []);
  // felvétel: két szenátusi hely a két legkisebb osztályban, a küldötti hely megszűnik
  const pr = stOf('PR'), del = holder(us, 'D:PR')!.h; us.st[pr].k = 'state'; admitSeats(w, pr); const cl = us.fed.sen.filter((s) => s.st === pr).map((s) => s.cl), c = [1, 2, 3].map((x) => us.fed.sen.filter((s) => s.cl === x).length);
  assert.equal(new Set(cl).size, 2); assert.ok(Math.max(...c) - Math.min(...c) <= 1); assert.equal(exists(us, 'D:PR'), false); assert.equal(officeOf(us, del), ''); assert.throws(() => admitSeats(w, pr), /már vannak/);
  assert.equal(us.fed.sen.at(-1)!.st, pr, 'az új helyek a sor végére kerülnek');
});

test('a főváros polgármestere: egy tisztség két kulccsal, a települési sor tükör', () => {
  const w = calmWorld(), us = w.us!, i = placeIndexByGeoid('1150000'), G = 'G:DC'; assert.equal(us.loc.city[i].al, G);
  assert.equal(holder(us, OF.mayor(i))!.of, G); assert.equal(holder(us, OF.mayor(i))!.h, holder(us, G)!.h); assert.equal(us.loc.city[i].m.h, holder(us, G)!.h); assert.ok(!officesOf(us, 'M').includes(OF.mayor(i))); assert.equal(officeOf(us, holder(us, G)!.h), G);
  const g = holder(us, G)!.h; w.day = termEnd(w, G); vacate(w, OF.mayor(i), 'term'); assert.equal(us.loc.city[i].m.h, VACANT); assert.equal(officeOf(us, g), ''); ok(w);
});

test('megbízatás vége és ciklusszám a szabályokból', () => {
  const w = calmWorld(), us = w.us!;
  assert.equal(termEnd(w, 'P'), inaugurationDay(w, 2029)); assert.equal(termEnd(w, 'C:' + us.fed.cab[2].k), inaugurationDay(w, 2029)); assert.equal(termEnd(w, firstReal(w, 'H')), congressStart(w, 2029)); assert.equal(termEnd(w, 'J:1'), 0);
  for (const key of [...officesOf(us, 'S'), ...officesOf(us, 'G')]) { const e = termEnd(w, key); assert.ok(e > w.day && e < w.day + 366 * 6.1, `${key}: ${e - w.day}`); }
  // a választás és a hivatalba lépés között is a közelgő váltás a vége
  const G = 'G:TX', vote = nextRegular(w, G, w.day), t = termStart(w, G, vote); w.day = vote + 5; assert.equal(termEnd(w, G), t); w.day = t; assert.ok(termEnd(w, G) > t);
  const w2 = calmWorld(), u2 = w2.us!; assert.equal(termsServed(w2, 'P'), 1); assert.equal(termsServed(w2, 'G:TX'), 1);
  const multi = governorRows().filter((g) => !g.next && g.gi >= 0 && g.since > 0 && w2.day - g.since > 5 * 365.25 && us.st[g.st].k === 'state'); for (const g of multi) if (holder(u2, 'G:' + USPS[g.st])!.h === 'r' + realKey(g.gi)) assert.ok(termsServed(w2, 'G:' + USPS[g.st]) >= 2, USPS[g.st]);
  const h = u2.fed.hou.find((s) => s.h && s.n && s.n > 3)!; assert.equal(termsServed(w2, OF.house(h.st, h.d)), h.n);
});

test('testületi létszámok: modellfeltevésként jelölve, a megadott sávokban; helyenként nem vezetett testületnél 0', () => {
  const C = countyCols(); let nb = 0;
  for (let i = 0; i < C.name.length; i++) { const b = bodySeats('CB', i); if (b.n) { nb++; assert.ok(b.n >= 3 && b.n <= 9 && b.est === 1 && C.pop25[i] >= 100_000 && C.gov[i] === 1); } }
  assert.ok(nb > 500 && nb < 626); for (let i = 0; i < placeTierCount(1); i++) { const n = bodySeats('CC', i).n; assert.ok(n >= 5 && n <= 15); } assert.equal(bodySeats('CC', placeTierCount(1)).n, 0); assert.equal(bodySeats('CC', placeCount() + 5).n, 0);
  for (let i = 0; i < schoolCount(); i++) { const n = bodySeats('SB', i).n; assert.ok(n >= 5 && n <= 9); }
});

test('betöltők keresése terület és párt szerint', () => {
  const w = calmWorld(), us = w.us!, ga = stOf('GA'), all = holdersIn(us, ga, ['SU', 'SL'], D); assert.ok(all.length > 50); for (const of of all) assert.equal(holder(us, of)!.p, D);
  const few = holdersIn(us, ga, ['SU', 'SL'], D, { max: 10 }); assert.equal(few.length, 10); assert.ok(few.every((x) => all.includes(x)) && new Set(few).size === 10);
  assert.deepEqual(holdersIn(us, ga, ['H'], R).length + holdersIn(us, ga, ['H'], D).length, us.st[ga].hs);
  const sh = us.cty.sh.indexOf('?'), st = countyCols().st[sh]; putSeat(w, OF.cty('SH', sh), chOf(us, R), 2026, '-'); assert.deepEqual(holdersIn(us, st, ['SH'], R, { cty: [sh] }), [OF.cty('SH', sh)]); assert.deepEqual(holdersIn(us, st, ['SH'], R, { cty: [] }), []);
  assert.deepEqual(officesOf(us, 'S', ga).length, 2); assert.throws(() => officesOf(us, 'SL'), /nem névvel követett/);
});

test('a gyorsítótár a mentés után és a helyben frissítés közben is ugyanazt adja; a futás determinisztikus', () => {
  const run = (cut: boolean): string => {
    let w = fresh(); go(w, w.day + 2); if (cut) w = JSON.parse(JSON.stringify(w)) as World; k = 0;
    go(w, dayOf(2027, 1, 25)); const ag = officesOf(w.us!, 'AG').filter((of) => holder(w.us!, of)!.h === UNKNOWN); for (const of of ag.slice(0, 5)) seat(w, of, create(w, { st: parseOffice(of).st, party: R, key: 'd' + of })!.id, R, el);
    if (cut) w = JSON.parse(JSON.stringify(w)) as World; vacate(w, ag[1], 'resign'); go(w, w.day + 10); ok(w); return JSON.stringify(w.us);
  };
  const a = run(false); assert.equal(run(true), a); assert.equal(run(false), a);
  // a helyben frissített mutató egyezik az állapotból újraszámolttal
  const w = calmWorld(), us = w.us!, cp = JSON.parse(JSON.stringify(us)) as typeof us; go(w, w.day + 1);
  for (const s of us.fed.hou) { assert.equal(officeOf(us, s.h), officeOf(cp, s.h)); assert.equal(houseIdx(us, s.st, s.d), houseIdx(cp, s.st, s.d)); }
  // a dokumentált, egyidejűleg betöltött tisztségek mindkettője ismert
  for (const c of us.st) for (const l of c.leg) for (const s of Object.keys(l.h)) assert.ok(holds(us, l.h[+s], `${l.k === 'U' ? 'SU' : 'SL'}:${c.id}-${s}`));
});

test('üres gyökérből: a kezdőnapon a hely létrejön, később dokumentált állapot nem vehető fel', () => {
  const w = newGame({ seed: 'usa-seats-2', mode: 'observer', country: 'HUN' }); buildRoot(w); const us = w.us!; us.par = (JSON.parse(base) as World).us!.par; const q = holder((JSON.parse(base) as World).us!, 'P')!.h; drain();
  seat(w, 'H:TX-2', q, R, { by: 'el', src: 'doc', since: 100, n: 4 }); seat(w, 'H:AL-1', VACANT, D, { by: 'el', src: 'doc', since: 200 }); assert.deepEqual(us.fed.hou.map((s) => [s.st, s.d, s.doc, s.n, s.vac]), [[0, 1, 1, undefined, 200], [stOf('TX'), 2, 1, 4, undefined]]);
  assert.equal(tallyFed(us, 'H').vacBy[D], 1); assert.deepEqual(drain(), []); assert.equal(us.log.e.length, 0); assert.deepEqual(us.ppl.r, {}); assert.equal(officeOf(us, q), 'H:TX-2'); assert.throws(() => seat(w, 'S:TX-9', q, R, { by: 'el', src: 'doc' }), /nem létező/);
  w.day++; assert.throws(() => seat(w, 'H:TX-3', q, R, { by: 'el', src: 'doc' }), /kezdőnap után/); assert.throws(() => seat(w, 'H:TX-3', VACANT, R, { by: 'el' }), /vacate/); assert.throws(() => seat(w, 'H:TX-2', 'x1', R, el), /hibás személyazonosító/); assert.throws(() => seat(w, 'H:TX-2', 'f99', R, el), /ismeretlen kitalált/); assert.throws(() => seat(w, 'H:AL-1', person(w), 'USA-77', el), /ismeretlen párt/);
});

test('nem dokumentált nevű győztesek: a kezdőnapon felvett tételek egységenként egyetlen bejegyzéssel lépnek hatályba', () => {
  const w = fresh(), us = w.us!, st = us.st.findIndex((u) => ['LG', 'AG', 'SS'].every((x) => (u.off as Record<string, { h: string }>)[x]?.h === UNKNOWN)), i = st >= 0 ? st : stOf('MI'), of = ['AG', 'SS'].map((x) => `${x}:${USPS[i]}`), d = w.day + 60; assert.ok(of.every((x) => exists(us, x)));
  for (const x of of) elect(w, { d, of: x, h: UNKNOWN, p: UNKNOWN, by: 'el', src: 'pend' }); go(w, d); const L = us.log.e.filter((e) => e.d === d && e.t.includes('új ciklus kezdődött')); assert.equal(L.length, 1); assert.deepEqual(L[0].o, of); for (const x of of) assert.equal(holder(us, x)!.h, UNKNOWN); ok(w);
});

test('teljesítmény: tízezer lekérdezés és a mutatók újraépítése', () => {
  const w = calmWorld(), us = w.us!, S: OfficeKey[] = []; for (const kd of ['H', 'S', 'G', 'M']) S.push(...officesOf(us, kd)); for (let i = 0; i < 180; i++) S.push('SL:GA-' + i); for (let i = 0; i < 3000; i += 7) S.push('SH:' + i, 'SB:' + (i % 800) + '-1');
  let best = Infinity, reb = Infinity; for (let r = 0; r < 12; r++) { const t = performance.now(); for (let i = 0; i < 10_000; i++) holder(us, S[i % S.length]); best = Math.min(best, performance.now() - t); }
  for (let r = 0; r < 12; r++) { us.sv++; const t = performance.now(); officeOf(us, us.fed.pres.h); reb = Math.min(reb, performance.now() - t); }
  console.log(`# holder ×10 000: ${best.toFixed(1)} ms; mutatók újraépítése: ${reb.toFixed(2)} ms`); assert.ok(best <= 20, `${best} ms`); assert.ok(reb <= 3, `${reb} ms`);
});
