/**
 * Illesztés a globális motorhoz (src/usa/link.ts): az amerikai országsor a mély modell tükre, a motor általános lépései nem írják, a hirtelen összeomlás ága viszont megmarad.
 * Minden kikapcsolt általános lépéshez olyan állapotot építünk, amelyben a lépés biztosan (vagy a megadott hónapok alatt gyakorlatilag biztosan) írna: ha a kapcsoló kikerül a motorból, a teszt elbukik.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { rngOf } from '../src/game/context.ts';
import type { Country, World } from '../src/world/types.ts';
import { iso, parseDay, ymd } from '../src/core/calendar.ts';
import { stepElections, stepWorld } from '../src/world/diplomacy.ts';
import { govOf, openUp, stepPolity } from '../src/polity/regime.ts';
import { militaryCoup } from '../src/polity/court.ts';
import { stepIntl } from '../src/diplomacy/index.ts';
import { openDispute } from '../src/diplomacy/disputes.ts';
import { onDefault } from '../src/diplomacy/crises.ts';
import { destinations } from '../src/diplomacy/migration.ts';
import { knownRealNames } from '../src/people/realnames.ts';
import { sync, usDetach, usExec, usLoad, usOn, useNames, validate } from '../src/usa/index.ts';
import { usGov } from '../src/usa/link.ts';
import { setStrict } from '../src/usa/guard.ts';
import { isReal } from '../src/usa/log.ts';
import { nameOf } from '../src/usa/people.ts';
import { holder } from '../src/usa/seats.ts';
import { electionDay } from '../src/usa/rules.ts';
import { MODS, isolate, type Mod } from '../src/usa/hooks.ts';
import { labStep } from '../src/usa/lab.ts';

setStrict(true);
const cache = new Map<string, string>(), copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const world = (seed: string, country = 'HUN'): World => { const k = seed + country; let s = cache.get(k); if (!s) cache.set(k, (s = JSON.stringify(newGame({ seed, mode: 'observer', country, us: true })))); return JSON.parse(s) as World; };
const row = (w: World): Country => w.countries.USA;
const ok = (w: World, what = ''): void => assert.deepEqual(validate(w), [], `${iso(w.day)} ${what}`);
/** Léptetés a napig; havonta ellenőriz. */
const go = (w: World, to: number | string, each?: () => void): void => { const e = typeof to === 'string' ? parseDay(to) : to; while (w.day < e) { tick(w); if (ymd(w.day).d === 2) { ok(w); each?.(); } } };
/** A politikai mezők képe. */
const politics = (c: Country): string => JSON.stringify([c.parties, c.leader, c.leaderQ, c.head, c.headQ, c.headUntil, c.headTerms, c.headParty, c.govNo, c.govSince, c.nextElection, c.lastElection, c.upper, c.elite, c.base]);

test('a kezdőnapi országsor ugyanaz, akár a játszott ország az USA, akár nem; a mély modell állapota is', () => {
  const a = world('l1'), b = world('l1', 'USA'); ok(a); ok(b);
  assert.deepEqual(row(a), row(b)); assert.deepEqual(a.us, b.us);
  const c = row(a), E = c.elite!; assert.equal(c.leader, nameOf(a.us!, a.us!.fed.pres.h)); assert.equal(E.hos, E.hog); assert.ok(c.leaderQ && c.headQ === c.leaderQ); assert.equal(iso(c.headUntil!), '2029-01-20'); assert.equal(c.nextElection, electionDay(2028));
  assert.equal(c.parties.reduce((s, p) => s + p.seats, 0), 435); assert.equal(Object.values(c.upper!.seats).reduce((s, x) => s + x, 0), 100); assert.equal(c.upper!.est, undefined); assert.equal(c.upper!.next, undefined);
  for (const p of c.parties) { const L = E.p[p.leader!]; assert.ok(L && !L.q && L.role === 'L'); assert.ok(p.fac!.length <= 4 && p.fac![0].name === 'derékhad'); assert.ok(['USA-0', 'USA-1'].includes(p.id)); }
  for (const x of Object.values(E.p)) if (x.q) assert.deepEqual(Object.keys(x).sort(), ['born', 'fame', 'id', 'name', 'party', 'q', 'role', 'sex', 'since'], 'valós személy a motor saját kulcsaival'); else assert.ok(!isReal(x.id));
  assert.equal(a.archive!.USA.length, 1); assert.deepEqual(a.archive!.USA[0].seats, [['Demokraták', 260], ['Republikánusok', 175]], 'a kezdő sor a dokumentált választási eredmény');
});

test('a kiírás idempotens, és a parancs hatása azonnal látszik', () => {
  const w = world('l1'); w.mode = 'sandbox'; for (const d of ['2027-01-01', '2027-01-03', '2027-02-01', '2027-03-17']) { go(w, d); sync(w); const s = JSON.stringify(w); sync(w); assert.equal(JSON.stringify(w), s, d); }
  const c = row(w), v = c.parties[0].ideo!.v[0]; assert.equal(usExec(w, { c: 'sb-party', party: 'USA-0', pos: [0.2, 0.27, 0.28, 0.38] }), null); ok(w); assert.ok(c.parties[0].ideo!.v[0] < v - 0.05, `${v} → ${c.parties[0].ideo!.v[0]}`); assert.ok(c.parties[0].ideo!.cum!['us-current'][0] < 0, 'az elmozdulás oka nyilvántartva');
});

test('a motor általános választói, párt- és elitlépése nem írja az országsort', () => {
  const w = world('l2'); go(w, '2027-02-05'); const c = row(w), P = c.pol!; c.satisfaction = 12;
  let s = politics(c); stepWorld(w); assert.equal(politics(c), s, 'stepWorld: támogatottság, pártrendszer'); assert.equal(c.acc, undefined);
  // választási nap az általános modellben
  const d = w.day, e = c.nextElection, n = w.archive!.USA.length; w.day = e; s = politics(c); stepElections(w); assert.equal(politics(c), s, 'stepElections'); assert.equal(w.archive!.USA.length, n); w.day = d;
  // elitlépés, pártprofil, hiányzó pártelnök pótlása, a tiltakozás ára
  P.mob = 0.9; const p = c.parties[0]; p.leader = ''; c.parties[1].ideo!.mo = new Array<number>(11).fill(0.01); c.parties[1].ideo!.mt = 24; const v = c.parties.map((q) => JSON.stringify([q.ideo!.v, q.ideo!.ig, q.ideo!.og, q.support, q.fac, q.leader])), pol = JSON.stringify(c.elite); for (let i = 0; i < 7; i++) { w.day += 30; stepPolity(w); }
  assert.deepEqual(c.parties.map((q) => JSON.stringify([q.ideo!.v, q.ideo!.ig, q.ideo!.og, q.support, q.fac, q.leader])), v); assert.equal(JSON.stringify(c.elite), pol);
});

test('a hatalmi kísérleteket, a fordulópontokat és az alkotmányreformot nem az általános motor viszi; a folyamatos elmozdulás megmarad', () => {
  const w = world('l2'); go(w, '2027-02-05'); const c = row(w), P = c.pol!; c.govNo = 2; c.govSince = w.day; const i0 = [...P.i];
  // gyengén elkötelezett, fenyegetett, friss kormány: az általános motor havi 10–20% eséllyel indítana átalakítást
  for (const p of c.parties) { p.ideo!.v[4] = 0.04; p.ideo!.v[5] = 0.04; } for (const p of c.parties) { p.support = p.inGov ? 0.25 : 0.75; p.seats = p.inGov ? 350 : 85; } for (const p of c.parties) c.upper!.seats[p.id] = p.inGov ? 80 : 20; c.satisfaction = 25; P.con!.pr = { k: 'parliamentary', from: w.day, due: w.day + 10, route: 'parliament', by: '', gn: 2, why: ['próba'] };
  for (let i = 0; i < 90; i++) { w.day += 30; P.regime = 2; stepPolity(w); } const kinds = new Set(P.log.map((e) => e.k));
  for (const k of ['drive-', 'drive+', 'stall', 'consol', 'emergency', 'conch', 'confail', 'opening', 'revolt']) assert.ok(!kinds.has(k), 'általános esemény: ' + k); assert.equal(P.cg, undefined); assert.equal(P.rc, undefined, 'nincs hatalmi kör'); assert.ok(P.con!.pr, 'az eljárást nem az általános réteg zárta le'); assert.equal(c.inst.system, 'presidential');
  const moved = P.i.reduce((a, x, k) => a + (k === 8 ? 0 : i0[k] - x), 0); assert.ok(moved > 0.3, `a folyamatos elmozdulás fut (${moved})`); assert.ok(Object.keys(P.cum ?? {}).some((k) => k.startsWith('gov')) || P.hist.length > 0);
});

test('megosztott Kongresszusban a kormányoldal ereje a gyengébbik kamara aránya', () => {
  const w = world('l1'), c = row(w); go(w, '2027-02-01'); const g = c.parties.find((p) => p.inGov)!, h = g.seats / 435, s = (c.upper!.seats[g.id] ?? 0) / 100; assert.ok(Math.abs(govOf(w, c).share - Math.min(h, s)) < 1e-9);
  c.upper!.seats = { 'USA-0': 90, 'USA-1': 10 }; assert.ok(Math.abs(govOf(w, c).share - (g.id === 'USA-1' ? Math.min(h, 0.1) : h)) < 1e-9); const u = usGov(w); assert.equal(u.head, c.leader); assert.deepEqual(u.parties, [g.id]); assert.equal(u.divided, true);
});

test('hirtelen összeomlás: valós elnök hivatali ideje alatt nincs, kitalált elnöknél az ág megmarad', () => {
  const run = (real: boolean, max: number): number => { const w = world('l3'), c = row(w); if (!real) { delete c.leaderQ; } for (let i = 1; i <= max; i++) { w.day += 1; c.stability = 0.03; c.pol!.regime = 4; stepWorld(w); if (c.pol!.junta) return i; } return 0; };
  // ugyanaz a mag: ha a valós elnökre vonatkozó tiltás hiányzik, az esemény a másik futással azonos hónapban következne be
  const k = run(false, 500); assert.ok(k > 0, 'az összeomlás ága nem fut'); assert.equal(run(true, k + 3), 0);
});

test('elnökváltás: személy, párt, naptár, archívum és a teljes kormányváltási tranzakció', () => {
  let done = false;
  for (const seed of ['e3', 'e5', 'e6']) {
    const w = world(seed), c = row(w), g0 = c.govNo; go(w, '2028-11-07'); const A = w.archive!.USA, head = A.find((r) => r.kind === 'head')!; ok(w, 'a választás napján');
    assert.equal(head.day, electionDay(2028)); assert.equal(head.seats!.reduce((s, x) => s + x[1], 0), 538); for (const k of ['lower', 'upper'] as const) assert.equal(A.find((r) => r.kind === k && r.sim)!.day, w.day); assert.equal(c.lastElection, w.day); assert.equal(c.lastContest, w.day); assert.equal(c.nextElection, electionDay(2030)); assert.equal(c.govNo, g0, 'a beiktatásig nincs kormányváltás');
    go(w, '2029-01-19'); const real = c.leader; assert.ok(c.leaderQ); go(w, '2029-01-20'); ok(w, 'beiktatás'); const us = w.us!, E = c.elite!; assert.notEqual(c.leader, real); assert.equal(c.leader, nameOf(us, us.fed.pres.h)); assert.equal(c.leaderQ, undefined); assert.equal(c.govNo, g0 + 1); assert.equal(c.headTerms, 1); assert.equal(iso(c.headUntil!), '2033-01-20'); assert.ok(!E.p[E.hog!].q);
    const old = Object.values(E.p).find((a) => a.name === real); assert.ok(!old || old.role === 'X'); assert.ok(E.log.some((e) => e.k === 'hog' && e.d === w.day && e.why.length > 0));
    const sat = c.satisfaction; go(w, '2029-02-01'); if (us.fed.pres.p !== 'USA-1') { done = true; assert.equal(iso(c.govSince), '2029-01-20'); assert.ok(c.satisfaction > sat + 3, `${sat} → ${c.satisfaction}`); } else assert.equal(iso(c.govSince), '2025-01-20', 'azonos párti utódnál a kopás tovább halad');
    if (done) break;
  }
  assert.ok(done, 'egyik magon sem került másik párthoz az elnökség');
});

/** Törés és helyreállás: a motor saját függvényeivel. */
function broken(w: World, back: string): void { const c = row(w); militaryCoup(w, c, rngOf(w, 'próba')); assert.equal(usOn(w), false); go(w, w.day + 1); assert.equal(w.us!.on, 0); go(w, back); openUp(w, c, rngOf(w, 'próba'), 'restore', ['próba']); }
const FED = (w: World): string[] => { const f = w.us!.fed; return [f.pres.h, f.vp.h, ...f.hou.map((s) => s.h), ...f.sen.map((s) => s.h), ...f.del.map((s) => s.h), ...f.cab.map((s) => s.h), ...f.sc.j.map((s) => s.h)].filter(Boolean); };
test('felfüggesztés és újraindulás: üres szövetségi tisztségek, működő tagállamok, a törvényes választással kitalált személyek', () => {
  for (const [focus, at, back, eve, sat] of [['HUN', '2027-05-10', '2028-02-01', '2028-11-06', '2029-01-20'], ['USA', '2029-05-10', '2029-10-01', '2030-11-04', '2031-01-03']] as const) {
    const w = world('l4', focus); go(w, at); const gov = w.us!.st.map((u) => u.off.G?.h ?? ''); broken(w, back); assert.deepEqual(FED(w), [], 'szövetségi tisztség betöltve a felfüggesztés alatt'); assert.ok(w.us!.off!.why.length > 0); assert.ok(w.us!.st.filter((u, i) => u.off.G?.h && gov[i]).length >= 50);
    const s = w.us!.log.e.filter((e) => e.k === 'suspend'); assert.equal(s.length, 1); assert.ok(w.us!.log.e.filter((e) => e.d >= w.us!.off!.d && e.d <= w.us!.off!.d + 1).every((e) => !(e.a ?? []).some(isReal)), 'valós személy a megszakadás bejegyzései között');
    const v = copy(w); go(w, parseDay(eve) - 1); assert.equal(w.us!.on, 0, 'páratlan évben és a választás előtt nem indul újra'); go(w, eve); assert.equal(w.us!.on, 1); assert.equal(usOn(w), true); ok(w, 'újraindulás');
    go(v, eve); assert.equal(JSON.stringify(v.us), JSON.stringify(w.us), 'a felfüggesztett állapot mentésből ugyanoda jut');
    go(w, sat); ok(w); const F = w.us!.fed; assert.ok(F.hou.filter((q) => q.h).length >= 430); assert.ok(FED(w).every((h) => !isReal(h)), 'valós személy az újraindult szövetségi tisztségekben'); assert.ok(holder(w.us!, 'P')!.h, 'nincs (megbízott) elnök'); go(w, w.day + 120); ok(w);
  }
});

test('eltérő adatcsomag: háttérben a mély modell leválik és az általános modell választ a törvényes napon; amerikai játszmában hiba', () => {
  const w = world('l1'); go(w, '2027-06-01'); const same = JSON.stringify(w); usLoad(w); assert.equal(JSON.stringify(w), same, 'egyező csomagnál a betöltés nem változtat');
  w.us!.pk.dig = 'más'; usLoad(w); assert.equal(w.us, undefined); assert.ok(Object.keys(w.rng).every((k) => !k.startsWith('us:'))); const c = row(w), n = w.archive!.USA.length; assert.equal(c.nextElection, electionDay(2028)); while (w.day < parseDay('2029-02-01')) tick(w);
  assert.deepEqual(w.archive!.USA.slice(n).filter((r) => r.kind === 'head').map((r) => iso(r.day)), ['2028-11-07']); assert.equal(c.parties.reduce((s, p) => s + p.seats, 0), 435); assert.equal(c.nextElection, electionDay(2030));
  const u = world('l1', 'USA'); u.us!.pk.n = [1, 2, 3]; assert.throws(() => usLoad(u), /másik változatával/); assert.ok(u.us); const x = world('l1'); usDetach(x, 'próba'); assert.ok(x.nation.news.some((q) => /általános országmodell/.test(q.title)));
});

test('valós nevek: a mély modell világában a motor kitalált szereplői sem viselhetik az adatcsomag neveit; más világban a készlet változatlan', () => {
  useNames(null); const n = knownRealNames().size, w = world('l5', 'GBR'); useNames(w); const K = new Set(knownRealNames()); assert.ok(K.size > n + 10000); useNames(null); assert.equal(knownRealNames().size, n);
  go(w, '2029-03-01'); let all = 0; for (const c of Object.values(w.countries)) for (const a of Object.values(c.elite?.p ?? {})) if (!a.q) { all++; assert.ok(!K.has(a.name), `${c.id}: ${a.name}`); } assert.ok(all > 1000); for (const a of Object.values(w.nation.actors)) if (!a.q) assert.ok(!K.has(a.name), a.name);
  newGame({ seed: 'l5', mode: 'observer', country: 'HUN' }); assert.equal(knownRealNames().size, n, 'új, mély modell nélküli játék a szűkebb készlettel fut');
});

test('hírek: évente legfeljebb hat megőrzött amerikai hír háttérben; a külpolitikai irány kormányváltáskor változik', () => {
  const w = world('e3'); const keep = new Map<number, number>(); let seen = 0; while (w.day < parseDay('2029-03-01')) { tick(w); for (const x of w.nation.news) if (x.day === w.day && x.country === 'USA' && /^(Egyesült Államok: |.*Egyesült Államok (elnöke|alelnöke)$)/.test(x.title)) { seen++; assert.ok(!/\{[po]\d/.test(x.title + x.body), x.title); if (x.w >= 0.62) keep.set(ymd(x.day).y, (keep.get(ymd(x.day).y) ?? 0) + 1); } }
  assert.ok(seen > 3); assert.ok(w.us!.log.fw <= 6); for (const [y, n] of keep) assert.ok(n <= 8, `${y}: ${n}`); // a motor saját (gazdasági, besorolási) hírei nem számítanak a keretbe
  const u = world('l1', 'USA'), I = u.intl!; I.fp.USA = 0.5; I.gov.USA = row(u).govNo; stepIntl(u); assert.equal(I.fp.USA, 0.5, 'azonos kormánynál a külpolitikai irány változatlan'); row(u).govNo++; stepIntl(u); assert.notEqual(I.fp.USA, 0.5); assert.equal(I.gov.USA, row(u).govNo);
});

test('amerikai játszmában az USA a nemzetközi modul számára is háttérország: viták, együttműködések, menekültek, adósságválság, kezdeti viszonyok', () => {
  const a = world('l7', 'USA'), b = world('l7', 'HUN'), k = (w: World, x: string): number => w.rel[x < 'USA' ? x + '|USA' : 'USA|' + x] ?? 0; for (const x of ['CUB', 'IRN', 'PRK', 'RUS', 'CHN']) assert.equal(k(a, x), k(b, x), `a kezdeti viszony eltér: ${x}`);
  const n = a.nation.threads.length, d = openDispute(a, 'USA', 'CUB', { topic: 'trade', what: 'a kereskedelem', v: 1 }, rngOf(a, 'intl')); assert.equal(d.wait, undefined, 'a vita az alvó nemzeti réteg döntésére várna'); assert.equal(a.nation.threads.length, n);
  row(a).policyStance.fiscal = -0.5; onDefault(a, row(a)); assert.ok(row(a).policyStance.fiscal >= 0.6, 'a hitelprogram kiigazítása elmaradt');
  a.nation.effect.border = 1; const D = destinations(a, a.countries.MEX); delete a.nation.effect.border; assert.deepEqual(D, destinations(a, a.countries.MEX), 'az alvó nemzeti réteg határpolitikája hatna');
  const at = a.nation.threads.length; a.intl!.flow = { 'MEX>USA': 9000 }; stepIntl(a); assert.equal(a.nation.threads.length, at); // a menekültügyi döntési helyzet sem nyílik meg
  const coop = (w: World): number => { while (w.day < parseDay('2031-01-01')) tick(w); return w.intl!.pacts.filter((p) => p.kind === 'coop' && (p.a === 'USA' || p.b === 'USA')).length; }; assert.ok([1, 2, 3].reduce((s, i) => s + coop(world('l7' + i, 'USA')), 0) > 0, 'a játszott USA egyetlen kétoldalú együttműködést sem kötött');
});

test('az illesztő csak tükröz: a mély modell tizenegy éven át ugyanazt a pályát járja be nélküle is', () => {
  const plain = (w: World): string => { const u = copy(w.us!); delete u.x!.link; delete (u.log as Partial<typeof u.log>).fw; delete (u.log as Partial<typeof u.log>).fy; delete u.log.fd; return JSON.stringify(u); }, at = (mods: readonly Mod[] | null): string[] => { const w = world('t2'), out: string[] = []; isolate(mods === null ? null : [...mods]); try { for (let i = 1; i <= 365 * 11; i++) { labStep(w); if (i % 365 === 0) out.push(plain(w)); } } finally { isolate(null); } return out; };
  const a = at(null), b = at(MODS.filter((m) => m !== 'link')); a.forEach((x, i) => assert.ok(x === b[i], `${i + 1}. év: a tükrözés visszahatott a mély modellre`));
});
