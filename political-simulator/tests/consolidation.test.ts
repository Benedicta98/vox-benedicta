/**
 * A hatalomkoncentráció menete (src/polity/contest.ts, src/polity/regime.ts): hatókör, konszolidációs szakasz, utóhatás, kísérletek, saját leépítésből eredő választási előny, hatalmi lépés, telítődő mozgósítás.
 * A tesztek megépítik az állapotot, és azt ellenőrzik, hogy a hatás az állapotból következik, mindkét irányban: a kapuk nyílnak és zárulnak. A dokumentált gyakoriságokat a tools/bench programjai mérik.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { stateHash } from '../src/core/hash.ts';
import { seedState } from '../src/core/rng.ts';
import { DEEP_DOWN, FIRM, IDLE, RATE, YIELD, YIELD_REST, accepts, contest, ownLoss, reachDown, reachUp, yieldOf, type ContestIn } from '../src/polity/contest.ts';
import { D, I, NI } from '../src/polity/dims.ts';
import { OPP, WILL, annul, attempt, govOf, leftOver, monthly, outrage, ownEdge, seizeGround, stepPolity, tilt } from '../src/polity/regime.ts';
import type { Country, World } from '../src/world/types.ts';

type Ev = { d: number; k: string; t: string; why: string[]; fx: string[] };
const first = newGame({ seed: 'konszolidáció', mode: 'observer', country: 'HUN' }); stepPolity(first);
const world = (): World => structuredClone(first), zero = (): number[] => new Array<number>(NI).fill(0);
const input = (o: Partial<ContestIn> = {}): ContestIn => ({ base: zero(), names: 'Próba Párt', share: 0.6, power: 0.9, resist: 0.3, commit: 0.3, eu: 0, oppWhy: ['a kormányoldal gyengén elkötelezett (30/100)'], ...o });
/** `n` hónap; a leépítés hatását a mutatókra is érvényesíti, mint a rezsimmodul */
const months = (w: World, c: Country, o: ContestIn, n: number, ev: Ev[] = []): number[] => { let last = zero(); for (let i = 0; i < n; i++) { w.day += 30; const r = contest(w, c, o, (e) => ev.push({ ...e, d: w.day })); for (let k = 0; k < NI; k++) c.pol!.i[k] = Math.max(0.005, c.pol!.i[k] + r.extra[k] + r.reach[k]); last = r.mult; } return last; };
const flat = (c: Country, v: number): void => { for (let k = 0; k < NI; k++) if (k !== I.corr) c.pol!.i[k] = v; };
const opened = (a = 0): { w: World; c: Country } => { const w = world(), c = w.countries.SWE, P = c.pol!; flat(c, 0.8); delete P.cs; delete P.cm; delete P.cb; P.cg = { gn: c.govNo, a, dir: -1, from: w.day, until: w.day + 240, o: 1, p: 1 }; return { w, c }; };

test('K1 hatókör: erőfölény nélkül és erős elkötelezettségnél nulla; az erőfölénnyel és az elkötelezettség gyengeségével nő; a reformé a többséggel és a mozgósítással', () => {
  assert.equal(reachDown(0.4, 0.4, 0.3), 0); assert.equal(reachDown(0.3, 0.6, 0.1), 0); assert.equal(reachDown(1.2, 0.2, FIRM), 0); assert.equal(reachDown(1.2, 0.2, 0.97), 0);
  assert.ok(reachDown(0.6, 0.5, 0.6) > 0 && reachDown(0.65, 0.5, 0.6) > reachDown(0.6, 0.5, 0.6) && reachDown(0.6, 0.45, 0.6) > reachDown(0.6, 0.5, 0.6) && reachDown(0.6, 0.5, 0.55) > reachDown(0.6, 0.5, 0.6)); assert.ok(reachDown(1.5, 0, 0) <= 1 && reachDown(1.5, 0, 0) - reachDown(1, 0, 0) < 0.2 * reachDown(0.5, 0, 0), 'a hatókör telítődik');
  assert.equal(reachUp(0.45, 0), 0); assert.ok(reachUp(0.55, 0) > 0 && reachUp(0.65, 0) > reachUp(0.55, 0) && reachUp(0.55, 0.3) > reachUp(0.55, 0));
});

test('K1 a futó leépítés a hatókör arányában viszi le a többi területet, erőfölény nélkül csak a sajátját; a többséggel bíró reform is továbbterjed', () => {
  const step = (o: Partial<ContestIn>, up = false): { lead: number; rest: number } => { const { w, c } = opened(); if (up) { c.pol!.cg = { gn: c.govNo, a: 0, dir: 1, from: w.day, until: w.day + 400, o: 2 }; flat(c, 0.4); } w.day += 30;
    const r = contest(w, c, input(o), () => undefined); return { lead: r.extra[I.courts], rest: r.reach[I.press] }; };
  const wide = step({}), half = step({ power: 0.45 }), none = step({ power: 0.3 });
  const rel = DEEP_DOWN[I.press] / DEEP_DOWN[I.courts]; assert.ok(wide.lead < 0 && Math.abs(wide.rest / wide.lead - rel * reachDown(0.9, 0.3, 0.3)) < 1e-9 && wide.rest / wide.lead > 0.45); assert.ok(half.rest < 0 && half.rest / half.lead < 0.7 * (wide.rest / wide.lead)); assert.ok(none.lead < 0 && none.rest === 0);
  const tgt = new Array<number>(NI).fill(0.9), a = step({ tgt, share: 0.45 }, true), b = step({ tgt, share: 0.7 }, true); assert.ok(a.lead > 0 && b.rest > a.rest && b.rest > 0 && b.rest < b.lead);
});

test('K2 a szakasz csak megnyert küzdelemmel indul; a kormányváltás lezárja; az elvesztett küzdelem lassítja; az elfogadott szintnél megáll', () => {
  { const w = world(), c = w.countries.SWE; months(w, c, input({ opp: 0 }), 120); assert.ok(!c.pol!.cg && !c.pol!.dz, 'küzdelem nélkül nincs szakasz'); }
  // hatás és napló: a küszöb átlépésekor önálló bejegyzés készül az elért területekkel és a számokkal
  const { w, c } = opened(), P = c.pol!, ev: Ev[] = []; months(w, c, input(), 24, ev); const big = ev.find((e) => e.k === 'consol')!; assert.ok(big && P.cg!.big === 1); assert.match(big.t, /több területre is kiterjed/); assert.ok(big.why.every((x) => /\d/.test(x)) && /−\d+/.test(big.fx[0])); assert.ok(ownLoss(P, c.govNo) >= 0.06);
  // az elfogadott szint alá nem megy, és amikor már nincs mit leépíteni, a szakasz lezárul
  months(w, c, input(), 240, ev); const acc = P.i.map((_, k) => accepts(0.08 + 1.1 * 0.3, 0.3, YIELD * DEEP_DOWN[k])); assert.ok(P.i.every((x, k) => k === I.corr || x > acc[k] - 0.005), `elfogadott szint ${acc.map((x) => x.toFixed(2)).join(' ')}: ${P.i.map((x) => x.toFixed(2)).join(' ')}`); assert.ok(!P.cg); assert.match(ev.find((e) => e.k === 'consend')!.why[0], /elfogad/);
  // kormányváltás
  const s = opened(), ev2: Ev[] = []; months(s.w, s.c, input(), 24, ev2); s.c.govNo++; const m = months(s.w, s.c, input(), 1, ev2); assert.ok(!s.c.pol!.cg && !s.c.pol!.dz && !s.c.pol!.cs && m.length === NI); assert.match(ev2.find((e) => e.k === 'consend')!.why[0], /kormányváltás/);
  // elvesztett küzdelem: a szakasz fut tovább, de lassabban, és havonta tér vissza a teljes ütemhez
  let seen = false; const q = opened(), e: Ev[] = [], tight = { power: 0.62, resist: 0.6 }; for (let i = 0; i < 80 && !seen && q.c.pol!.cg; i++) { months(q.w, q.c, input({ opp: 0.1, ...tight }), 1, e); seen = e[e.length - 1]?.k === 'stall' && !!q.c.pol!.cg; }
  assert.ok(seen, 'a futó szakasz alatt elbukott kísérletet találni kell');
  { const p = q.c.pol!.cg!.p!; assert.ok(p < 0.6, `ütem ${p}`); assert.match(e[e.length - 1].fx.join(' '), /üteme a felére lassul/); months(q.w, q.c, input({ opp: 0, ...tight }), 1); assert.ok(q.c.pol!.cg!.p! > p); }
});

test('K3 utóhatás: a leépített, elért területek a kormányváltás után csak szivárogva állnak helyre, amíg reform vagy megnyitás meg nem nyitja, vagy az idő el nem telik; a kormány zárja minden elért területre szól', () => {
  const up = (): number[] => zero().map((_, k) => (k === I.corr ? 0 : 0.002)), { w, c } = opened(), P = c.pol!; months(w, c, input(), 12);
  assert.deepEqual([...P.cs!.a].sort(), [0, 1, 2, 3]); { const m = months(w, c, input({ base: up() }), 1); assert.ok(m.every((x, k) => k === I.corr || x === 0), 'a leépítő kormány maga nem állít helyre'); }
  c.govNo++; let m = months(w, c, input({ base: up(), opp: 0 }), 1); if (!P.cg) for (const k of [I.press, I.elect, I.rights]) assert.equal(m[k], IDLE);
  const v = structuredClone(w), q = v.countries.SWE; delete q.pol!.cg; q.pol!.cg = { gn: q.govNo, a: 1, dir: 1, from: v.day, until: v.day + 60, o: 2 }; months(v, q, input({ opp: 0 }), 4); m = months(v, q, input({ base: zero() }), 1); assert.ok(!('1' in q.pol!.dl!) && '2' in q.pol!.dl!, 'a reform a saját területét nyitja meg');
  const t = structuredClone(w), z = t.countries.SWE; delete z.pol!.cg; t.day += 12 * 365; months(t, z, input({ opp: 0 }), 1); assert.equal(z.pol!.dl, undefined, 'idővel elévül');
  const o = structuredClone(w), y = o.countries.SWE; y.pol!.tr = { k: 'opening', until: o.day + 900 }; months(o, y, input({ opp: 0 }), 1); assert.equal(y.pol!.dl, undefined, 'a megnyitás megszünteti');
  // csak a vezető terület, ha nincs erőfölény
  const n = opened(); months(n.w, n.c, input({ power: 0.3 }), 2); assert.deepEqual(n.c.pol!.cs!.a, [0]);
});

test('ugyanaz a mérsékelten elkötelezett kormány szilárd intézmények között a saját mércéje közelében áll meg, közepes intézmények között továbbmegy (nyolc év, ismételt próbák)', () => {
  const low = (lvl: number, commit: number): number[] => { const out: number[] = []; for (let s = 0; s < 40; s++) { const w = world(), c = w.countries.SWE, P = c.pol!; w.rng.contest = seedState('szilárd/' + s); flat(c, lvl); delete P.cg; delete P.cs; delete P.cb; P.mob = 0;
    for (let m = 0; m < 96; m++) { const R = (P.i[I.courts] + P.i[I.parl] + P.i[I.checks] + P.i[I.press] + P.i[I.civil]) / 5, resist = 0.55 * R, power = 0.6, y = yieldOf(commit, power - resist, 0, resist), lvl0 = (5 * R + P.i[I.elect] + P.i[I.opp] + P.i[I.rights] + P.i[I.auton]) / 9, opp = monthly(OPP * attempt({ u: (FIRM - commit) / FIRM, power, drive: 0.5, left: leftOver(lvl0, commit, y.own + YIELD_REST * y.more) })); months(w, c, input({ opp, commit, power, resist, yld: y.own, more: y.more }), 1); } out.push(P.i[I.elect]); } return out.sort((a, b) => a - b); };
  const strong = low(0.9, 0.72), mid = low(0.72, 0.72), firm = low(0.72, 0.88); assert.ok(strong[4] > 0.7 && strong[20] > 0.85, `szilárd: ${strong[0]} … ${strong[4]} … ${strong[20]}`); assert.ok(mid[10] < 0.5, `közepes: ${mid[10]}`); assert.ok(firm[0] > 0.68, `elkötelezett: ${firm[0]}`);
});

test('K4 kísérletek: az esély az elkötelezettség hiányával, az erővel, a kiváltó helyzettel és a leépíthető résszel nő; az elkötelezettség hiányával végig nő; ahol kevés a leépíthető, kicsi', () => {
  const b = { u: 0.1, power: 0.6, drive: 0.5, left: 0.6 }, h = attempt(b); assert.ok(h > 0); assert.equal(attempt({ ...b, u: 0 }), 0); assert.equal(attempt({ ...b, left: 0 }), 0);
  assert.ok(attempt({ ...b, u: WILL }) > h && attempt({ ...b, u: 0.6 }) > 1.2 * attempt({ ...b, u: WILL }) && attempt({ ...b, u: 0.6 }) < 3 * attempt({ ...b, u: WILL }) && attempt({ ...b, power: 0.9 }) > h && attempt({ ...b, drive: 0.9 }) > h);
  // jellemző állapotok (a futások mediánja): választási demokrácia, versengő autoriter rendszer
  const own = (c: number): number => yieldOf(c, 0, 0).own; assert.ok(leftOver(0.75, 0.72, own(0.72)) > 2 * leftOver(0.31, 0.34, own(0.34))); assert.equal(leftOver(0.4, 0.8, YIELD), 0); assert.ok(leftOver(0.9, 0.9, YIELD) < 0.05 && leftOver(0.9, 0.9, YIELD + 0.05) < 0.05, 'a korlátokat nagyrészt elfogadó kormányoldal fenyegetettségben sem bont le érdemben'); assert.ok(leftOver(0.75, 0.72, YIELD + 0.05) > leftOver(0.75, 0.72, YIELD), 'fenyegetettségben több');
});

test('K4 az elfogadott szint: aki eleve kevés korlátot fogad el, arányosan kevesebbet enged tovább; az erőfölény és a szorult helyzet mélyebbre visz, mindenekelőtt a választásoknál', () => {
  const y = (c: number, over: number, stress: number): number => { const v = yieldOf(c, over, stress); return v.own + v.more; };
  assert.ok(y(0.6, 0, 0) > y(0.3, 0, 0) && y(0.3, 0, 0) > 0 && y(0.9, 0, 0) === y(0.85, 0, 0)); assert.ok(y(0.4, 0.8, 0) > y(0.4, 0.3, 0) && y(0.4, 0.3, 0) > y(0.4, 0, 0) && y(0.4, 0.2, 0.8) > y(0.4, 0.2, 0)); assert.equal(yieldOf(0.4, -0.3, 0).more, 0, 'erőfölény nélkül nincs többlet');
  assert.ok(yieldOf(0.8, 0.5, 1).more < 0.5 * yieldOf(0.5, 0.5, 1).more && yieldOf(0.8, 0.5, 1).more > 0, 'a korlátokat nagyrészt elfogadó kormányt a szorult helyzet is kevéssé viszi tovább');
  assert.ok(yieldOf(0.75, 0.3, 0, 0.6).own < 0.6 * yieldOf(0.75, 0.3, 0, 0.35).own && yieldOf(0.75, 0.3, 0, 0.6).own > 0, 'erős intézmények mellett a saját mérce alatti engedmény nagy része nem érvényesül'); { const loss = (c: number): number => 1 - accepts(1, c, 0.6); assert.ok(loss(0.8) < 0.5 * loss(0.7) && loss(0.7) < loss(0.55), 'a nagyrészt elkötelezett kormány a saját mércéje közelében áll meg'); }
  assert.equal(accepts(0.9, FIRM, y(FIRM, 1, 1)), 0.9, 'erős elkötelezettségnél semmilyen helyzet nem visz a saját mérce alá');
  // ugyanaz a kormány húsz év alatt: a többlettel a választások jóval mélyebbre kerülnek, a jogok kevésbé
  const end = (more: number): number[] => { const { w, c } = opened(2); months(w, c, input({ opp: 0, commit: 0.5, yld: yieldOf(0.5, 0, 0).own, more }), 240); return c.pol!.i; }, a = end(0), b = end(0.4);
  assert.ok(a[I.elect] - b[I.elect] > 0.1 && a[I.elect] - b[I.elect] > 1.4 * (a[I.rights] - b[I.rights]) && b[I.rights] < a[I.rights], `${a[I.elect]} → ${b[I.elect]}, ${a[I.rights]} → ${b[I.rights]}`);
});

test('a leépítés mélysége mutatónként eltér: a választások esnek a legnagyobbat, a jogok a legkisebbet; a vezető területen az ütem a szorzóval arányos', () => {
  const { w, c } = opened(2), P = c.pol!, r = contest(w, c, input({ opp: 0 }), () => undefined); assert.ok(Math.abs(r.extra[I.elect] / r.extra[I.opp] - DEEP_DOWN[I.elect] / DEEP_DOWN[I.opp]) < 1e-9 && r.extra[I.elect] < 0 && Math.abs(r.extra[I.elect]) < 2 * RATE);
  months(w, c, input({ opp: 0 }), 48); const fall = P.i.map((x) => 0.8 - x); for (let k = 0; k < NI; k++) if (k !== I.corr && k !== I.elect) assert.ok(fall[I.elect] > fall[k], `${k}`); assert.ok(fall[I.rights] > 0 && fall[I.rights] < 0.7 * fall[I.elect]);
});

test('berendezkedés: ugyanaz a reform régóta fennálló versengő autoriter rendszerben ritkábban sikerül, mint frissen létrejöttben; demokráciában a rendszer kora nem számít; az elakadás oka a kor', () => {
  const run = (regime: number, years: number): { ok: number; stall: number; why: string } => { let ok = 0, stall = 0, why = ''; for (let s = 0; s < 80; s++) { const w = world(), c = w.countries.SWE, P = c.pol!; w.rng.contest = seedState('kor/' + s); w.day += 60 * 365; flat(c, 0.35); P.regime = regime; P.since = w.day - Math.round(years * 365.25); delete P.cg; delete P.cb; delete P.cm;
    const ev: Ev[] = []; for (let m = 0; m < 24 && !ev.length; m++) { w.day += 30; contest(w, c, input({ commit: 0.8, share: 0.6, ref: 0.3, refWhy: ['próba 1'], tgt: zero().map(() => 0.8) }), (e) => ev.push({ ...e, d: w.day })); } if (ev[0]?.k === 'drive+') ok++; else if (ev[0]?.k === 'stall') { stall++; why = ev[0].why[ev[0].why.length - 1]; } } return { ok, stall, why }; };
  const fresh = run(3, 0), old = run(3, 20), dem = run(1, 20), dem0 = run(1, 0); assert.ok(fresh.ok >= old.ok + 15, `${fresh.ok} / ${old.ok} a 80-ból`); assert.ok(old.ok >= 5, 'nem lehetetlen'); assert.match(old.why, /a rendszer \d+ éve áll fenn/); assert.equal(dem.ok, dem0.ok); assert.doesNotMatch(dem.why, /éve áll fenn/);
});

test('K6 választási előny: folytonosan nő azzal, amit a hivatalban lévő kormány maga bontott le; aki nem bontott le semmit, vagy már nincs hivatalban, annak nincs', () => {
  const w = world(), c = w.countries.SWE, P = c.pol!; P.i[I.elect] = 0.75; P.i[I.press] = 0.75; delete P.dz; assert.equal(tilt(c), 1);
  const at = (l: number, gn = c.govNo): number => { const v = zero(); v[I.elect] = l; v[I.press] = l; P.dz = { gn, l: v }; return tilt(c); }, a = at(0.02), b = at(0.1), d = at(0.2);
  assert.ok(1 < a && a < b && b < d && d < 1.35, `${a} ${b} ${d}`); assert.equal(at(0.2, c.govNo - 1), 1);
  // a küszöb alatti részt a régi képlet számolja: kétszer nem számít
  P.i[I.elect] = 0.5; P.i[I.press] = 0.6; const v = zero(); v[I.elect] = 0.1; P.dz = { gn: c.govNo, l: v }; assert.ok(ownEdge(P, c.govNo) < 1e-9); v[I.elect] = 0.2; assert.ok(ownEdge(P, c.govNo) > 0.05);
});

test('K7 hatalmi lépés: saját leépítés nélkül nulla; az elkötelezettséggel és az ellenállással simán csökken; demokráciából is megtörténhet, erős intézmények mellett gyakorlatilag nem', () => {
  assert.equal(seizeGround(0, 0.2, 0.2), 0); let last = 1; for (let k = 0; k <= 10; k++) { const v = seizeGround(0.1, 0.3 + 0.045 * k, 0.35); assert.ok(v <= last + 1e-12 && last - v < 0.35); last = v; } assert.equal(last, 0);
  assert.ok(seizeGround(0.1, 0.4, 0.35) > seizeGround(0.1, 0.4, 0.5) && seizeGround(0.1, 0.4, 0.55) === 0 && seizeGround(0.02, 0.4, 0.35) < seizeGround(0.08, 0.4, 0.35));
  // vesztes választás választási demokráciában: ugyanaz az állapot százszor
  const trial = (lvl: number, commit: number, own: number): number => { let n = 0; const w = world(), c = w.countries.SWE; for (let k = 0; k < 100; k++) { const P = c.pol!; flat(c, lvl); P.regime = 1; P.mob = 0.1; c.stability = 0.6; delete P.tr; P.dz = { gn: c.govNo, l: zero().map((_, j) => (j === I.corr ? 0 : own)) };
    if (annul(w, c, { dem: commit, law: commit, pop: 0.5, share: 0.6, tenure: 5, names: 'x', party: true })) { n++; const e = P.log[P.log.length - 1]; assert.equal(e.k, 'annul'); assert.ok(e.why.some((x) => /átlagosan \d+ ponttal leépültek/.test(x))); } } return n; };
  const some = trial(0.55, 0.35, 0.12); assert.ok(some >= 15 && some <= 75, `${some}/100`); assert.equal(trial(0.55, 0.35, 0), 0); assert.equal(trial(0.55, 0.85, 0.12), 0); assert.ok(trial(0.9, 0.35, 0.12) <= 0.5 * some);
  // elhalasztott választás a rendes havi lépésen át: a leépítő, vereség előtt álló kormány alatt előfordul, a semmit le nem bontó alatt soha
  const run = (own: number): number => { let n = 0; const w = world(); for (let k = 0; k < 60; k++) { for (const id of ['SWE', 'ITA', 'ESP', 'POL', 'ROU', 'PRT']) { const c = w.countries[id], P = c.pol!; if (P.log.some((e) => e.k === 'emergency')) { n++; P.log = []; } delete P.last; delete P.tr; delete P.cg; flat(c, 0.55); P.regime = 1; P.mob = 0; c.orgs = c.orgs.filter((x) => x !== 'EU');
        for (const p of c.parties) { p.support = p.inGov ? 0.05 : p.support; p.seats = p.inGov ? 200 : 40; if (p.inGov && p.ideo) { p.ideo.v[D.dem] = 0.25; p.ideo.v[D.law] = 0.25; } } c.nextElection = w.day + 200; P.dz = { gn: c.govNo, l: zero().map((_, j) => (j === I.corr ? 0 : own)) }; } w.day += 30; stepPolity(w); } return n; };
  const yes = run(0.12), no = run(0); assert.ok(yes >= 2, `elhalasztott választás: ${yes}`); assert.equal(no, 0);
});

test('K7 a hatalmi lépés a választásokat teljes erővel éri, a jogokból annyit vesz el, amennyi még van: alacsony szintről kisebb az esés', () => {
  const drop = (lvl: number): { elect: number; opp: number } => { const w = world(), c = w.countries.SWE, P = c.pol!; for (let k = 0; k < 400; k++) { flat(c, lvl); P.regime = 1; P.mob = 0; c.stability = 0.6; delete P.tr; delete P.sus; P.dz = { gn: c.govNo, l: zero().map((_, j) => (j === I.corr ? 0 : 0.12)) }; if (annul(w, c, { dem: 0.2, law: 0.2, pop: 0.5, share: 0.6, tenure: 5, names: 'x', party: true })) return { elect: lvl - P.i[I.elect], opp: lvl - P.i[I.opp] }; } throw new Error('nem történt meg'); };
  const hi = drop(0.6), lo = drop(0.35); assert.ok(Math.abs(hi.elect - lo.elect) < 1e-9 && lo.opp < 0.7 * hi.opp && lo.opp > 0, JSON.stringify([hi, lo]));
});

test('K8c mozgósítás: a támadás méretével nő és telítődik; hogy hány mutató romlik egyszerre, nem számít', () => {
  const f = (...x: number[]): number => outrage(x); assert.equal(f(), 0); assert.equal(f(0), 0); assert.ok(f(0.01) > f(0.005) && f(0.02) - f(0.015) < f(0.01) - f(0.005) && f(1) < 2 * f(0.02)); assert.equal(f(0.01, 0.01, 0.01, 0.01, 0.01), f(0.01)); assert.equal(f(0.01, 0.004), f(0.01));
  const mob = (dl: number): number => { const w = world(), c = w.countries.POL, P = c.pol!; flat(c, 0.7); P.mob = 0; for (const p of c.parties) if (p.inGov) { if (p.ideo) { p.ideo.v[D.dem] = 0.1; p.ideo.v[D.law] = 0.1; } } const g = govOf(w, c); assert.ok(g.party); P.cg = { gn: c.govNo, a: dl, dir: -1, from: w.day, until: w.day + 900, o: 1, p: 1 }; for (let i = 0; i < 6; i++) { w.day += 30; stepPolity(w); } return P.mob; };
  const m = mob(1); assert.ok(m > 0.05 && m < 0.6, `a futó leépítés fél év alatt mozgósít: ${m}`);
});

test('régi mentés: az új mezők nélkül betöltött világ hiba nélkül folytatható; a futás közbeni mentés és betöltés azonos folytatást ad', () => {
  const w = newGame({ seed: 'kons-mentés', mode: 'observer', country: 'HUN' }); for (let d = 0; d < 1500; d++) tick(w); const all = Object.values(w.countries); assert.ok(all.some((c) => c.pol?.cg?.o === 1 && c.pol.dz) && all.some((c) => c.pol?.dl), 'a mezők használatban vannak');
  const old = JSON.parse(JSON.stringify(w)) as World, same = JSON.parse(JSON.stringify(w)) as World; for (const c of Object.values(old.countries)) { const P = c.pol; if (!P) continue; delete P.dl; delete P.dz; if (P.cg) { delete P.cg.p; delete P.cg.big; } } delete (old.rng as Record<string, unknown>).seize;
  for (let d = 0; d < 400; d++) { tick(old); tick(w); tick(same); } assert.equal(stateHash(w), stateHash(same)); for (const c of Object.values(old.countries)) if (c.pol) assert.ok(c.pol.i.every((x) => x >= 0 && x <= 1), c.id);
});
