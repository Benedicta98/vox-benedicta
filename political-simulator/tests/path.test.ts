/** A helyi és az országos pálya összekapcsolása: országgyűlési jelöltség, mandátum, összeférhetetlenség, képviselői munka, kormányzati tisztség, és a teljes út a miniszterelnökségig. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame, type NewGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { exec } from '../src/game/commands.ts'; import { stateHash } from '../src/core/hash.ts';
import { ROWS, isMixed } from '../src/local/data.ts';
import { keyOf } from '../src/local/gov.ts';
import { isPlayerPm, minister } from '../src/game/context.ts';
import { IND, NAT_ACTIONS, NAT_RULES, STATESEC_MIN, holderValue, bestPost, canServe, collectsCons, homeCons, incompatible, ladder, leadChance, listRank, natOf, nextStep, nomination, personalVote, postScore, vacateParliamentSeat } from '../src/career/national.ts';
import { POLICIES } from '../src/gov/policies.ts';
import type { World } from '../src/world/types.ts';

const town = (name: string): number => ROWS.findIndex((r) => r.n === name && isMixed(r));
const cfg = (name: string, bloc: string, seed = 'path', focus: 'orator' | 'organiser' | 'expert' | 'diplomat' = 'orator'): NewGame => ({ seed, mode: 'real', country: 'HUN', scenario: 'hu-2026-12', character: { name: 'Próba Anna', sex: 1, age: 36, focus, issue: 'health' }, local: { town: town(name), bloc } });
const until = (w: World, d: number): void => { while (w.day < d) tick(w); };
const E = (w: World): number => w.countries.HUN.nextElection;
/** Polgármesteri állás beállítása az egységtesztekhez (a végigjátszás tesztje ilyet nem tesz). */
const mayor = (w: World, known = 0.8, chapter = 0.7): void => { const lc = w.player!.local!, i = lc.town; lc.office = 'mayor'; lc.known = known; lc.chapter = chapter; lc.terms = 1; w.local!.mayor[i] = lc.bloc; w.local!.names[i] = 'Próba Anna'; w.local!.gov![keyOf(i)].you = true; };
const seatOf = (w: World) => w.nation.mps.find((m) => m.actor === w.player!.actor);
const lastParl = (w: World) => w.nation.elections.filter((e) => e.kind === 'parliament').at(-1)!;

// közös kiinduló világ: Szolnok, Tisza-tag polgármester, 75 nappal a 2030-as választás előtt
const BASE = (() => { const w = newGame(cfg('Szolnok', 'TISZA')); until(w, E(w) - 75); mayor(w); return w; })();
const fork = (f?: (w: World) => void): World => { const w = structuredClone(BASE); f?.(w); return w; };

test('jelöltség: a párt jelöléséhez helyi tisztség kell, függetlenként 500 ajánlás; a határidők a törvény szerintiek', () => {
  assert.equal(NAT_RULES.recs.v, 500); assert.equal(NAT_RULES.deadline.v, 37); assert.equal(NAT_RULES.sheets.v, 69); assert.match(NAT_RULES.recs.url, /^https:\/\/www\.valasztas\.hu\//);
  const a = newGame(cfg('Szolnok', 'TISZA', 'path-a')), pa = a.player!;
  assert.equal(exec(a, { k: 'nrun', how: 'party' }).ok, false, 'tisztség nélkül a párt nem jelöl'); assert.ok(exec(a, { k: 'nrun', how: '' }).ok === false);
  assert.ok(collectsCons(a) < 500, 'ismeretlenül nem gyűlik össze az 500 ajánlás'); assert.ok(exec(a, { k: 'nrun', how: 'ind' }).ok, 'függetlenként bárki készülhet'); assert.equal(pa.local!.bloc, IND, 'aki függetlenként indul, kilép a pártjából'); assert.equal(pa.nat!.run!.state, 'asp');
  until(a, E(a) - 37); assert.equal(pa.nat!.run!.state, 'fail', 'a határnapon ajánlások nélkül meghiúsul'); assert.match(pa.nat!.run!.note!, /500 ajánlás/);
  assert.equal(exec(a, { k: 'nrun', how: 'ind' }).ok, false, 'a bejelentés határideje után nem lehet jelentkezni');
  // polgármesterként: a párt a szavazás előtti 69. napon dönt, a döntés a súlyokból következik
  const b = fork(), pb = b.player!, nm = nomination(b)!; assert.ok(nm.me > 0 && nm.rival > 0); assert.ok(exec(b, { k: 'nrun', how: 'party' }).ok); assert.equal(pb.nat!.run!.state, 'asp'); assert.equal(exec(b, { k: 'nrun', how: 'party' }).ok, true, 'újra kérhető, amíg nincs döntés');
  until(b, E(b) - 69); const st = pb.nat!.run!.state, nm2 = nomination(b)!; assert.equal(st, nm2.me >= nm2.rival ? 'nom' : 'list'); assert.ok(pb.nat!.run!.rank! >= 2);
  // gyenge helyi súllyal a párt mást indít, erőssel a játékost
  const weak = fork((w) => { w.player!.local!.known = 0.05; w.player!.local!.chapter = 0.05; }); exec(weak, { k: 'nrun', how: 'party' }); until(weak, E(weak) - 69); assert.equal(weak.player!.nat!.run!.state, 'list'); assert.ok(weak.player!.nat!.run!.note);
  const strong = fork((w) => { w.player!.local!.known = 0.98; w.player!.local!.chapter = 0.95; w.local!.gov![keyOf(w.player!.local!.town)].sat = 75; }); exec(strong, { k: 'nrun', how: 'party' }); until(strong, E(strong) - 69); assert.equal(strong.player!.nat!.run!.state, 'nom');
  assert.ok(exec(strong, { k: 'nrun', how: '' }).ok, 'a jelölt visszaléphet'); assert.equal(strong.player!.nat!.run, undefined);
  const late = fork((w) => { w.player!.local!.known = 0.98; w.player!.local!.chapter = 0.95; }); exec(late, { k: 'nrun', how: 'party' }); until(late, E(late) - 2); if (late.player!.nat!.run!.state === 'nom') assert.equal(exec(late, { k: 'nrun', how: '' }).ok, false, 'a szavazás előtti harmadik nap után nincs visszalépés');
});

test('a választáson a játékos valódi jelölt: a személyes súlya szavazatot ér, a mandátum a szavazatokból következik', () => {
  const run = (known: number): World => { const w = fork((x) => { x.player!.local!.known = 0.98; x.player!.local!.chapter = 0.95; }); exec(w, { k: 'nrun', how: 'party' }); until(w, E(w) - 69); assert.equal(w.player!.nat!.run!.state, 'nom'); w.player!.local!.known = known; until(w, E(w) - 1); tick(w); return w; };
  const hi = run(0.98), lo = run(0.05), ci = homeCons(hi.player!.local!), cid = hi.nation.cons[ci].id, eh = lastParl(hi), el = lastParl(lo);
  assert.equal(eh.day, hi.day); assert.ok(eh.shares![cid].TISZA > el.shares![cid].TISZA + 0.01, `ismerten több szavazat: ${eh.shares![cid].TISZA} > ${el.shares![cid].TISZA}`);
  for (const w of [hi, lo]) { const e = lastParl(w), p = w.player!, L = p.nat!.last!, won = e.winners![cid] === 'TISZA', m = seatOf(w);
    assert.equal(Object.values(e.seats).reduce((a, b) => a + b, 0), 199); assert.equal(w.nation.mps.length, 199); assert.equal(L.day, w.day); assert.equal(L.won, !!m);
    if (won) { assert.equal(m?.cid, cid, 'a körzet győztese a körzet képviselője'); assert.equal(L.via, 'smc'); assert.equal(w.nation.cons[ci].mp?.actor, p.actor); assert.equal(L.place, 1); }
    else if (m) { assert.equal(m.cid, null); assert.equal(L.via, 'list'); assert.ok(L.rank! <= L.reach!); assert.ok(L.place > 1); }
    else assert.equal(p.nat!.mp, undefined);
    assert.equal(w.nation.mps.filter((x) => x.actor === p.actor).length, m ? 1 : 0); assert.equal(p.nat!.run, undefined);
    // összeférhetetlenség: a megválasztott képviselő nem maradhat polgármester
    assert.ok(incompatible(w.day)); assert.equal(p.local!.office, m ? '' : 'mayor'); if (m) { assert.equal(w.nation.actors[p.actor].role, 'országgyűlési képviselő'); assert.ok(p.log.some((x) => /összeférhetetlenség/.test(x.text))); assert.equal(w.local!.gov![keyOf(p.local!.town)].you, undefined); }
  }
});

test('listás hely: a lista addig ér, amíg a párt mandátumai; a mélyen álló jelölt nem jut be', () => {
  const go = (rank: number): World => { const w = fork(); natOf(w.player!).run = { cons: homeCons(w.player!.local!), how: 'party', day: w.day, state: 'list', rank }; until(w, E(w)); return w; };
  const top = go(3), deep = go(190), e = lastParl(top); assert.ok((e.listSeats?.TISZA ?? 0) >= 3, 'a pártnak van listás mandátuma');
  assert.equal(seatOf(top)?.cid, null); assert.equal(top.player!.nat!.last!.via, 'list'); assert.equal(top.player!.local!.office, '', 'listás képviselőként sem maradhat polgármester'); assert.equal(top.nation.mps.length, 199);
  assert.equal(seatOf(deep), undefined); assert.equal(deep.player!.nat!.mp, undefined); assert.equal(deep.player!.local!.office, 'mayor', 'mandátum nélkül a helyi tisztség megmarad'); assert.match(deep.player!.log.at(-1)!.text, /nem ért mandátumot/);
  assert.ok(listRank(top) >= 2);
});

test('független jelölt: nagy helyi súllyal megnyerheti a körzetet, és párt nélküli képviselő lesz', () => {
  const w = newGame(cfg('Szeged', 'FUGG', 'path-i')), p = w.player!, lc = p.local!; until(w, E(w) - 60); mayor(w, 0.97, 0.95); w.local!.gov![keyOf(lc.town)].sat = 80;
  assert.ok(personalVote(w) > 0.8); assert.ok(collectsCons(w) >= 500); assert.equal(exec(w, { k: 'nrun', how: 'party' }).ok, false, 'pártjelölt csak párttag lehet'); assert.ok(exec(w, { k: 'nrun', how: 'ind' }).ok);
  until(w, E(w) - 37); assert.equal(p.nat!.run!.state, 'reg'); until(w, E(w)); const e = lastParl(w), cid = w.nation.cons[homeCons(lc)].id, L = p.nat!.last!;
  assert.equal(L.ticket, IND); assert.ok(L.share > 0.2, `független arány: ${L.share}`); assert.equal(Object.values(e.seats).reduce((a, b) => a + b, 0), 199); assert.equal(w.nation.mps.length, 199);
  if (e.winners![cid] === IND) { const m = seatOf(w)!; assert.equal(m.party, IND); assert.equal(m.cid, cid); assert.equal(e.seats[IND], 1); assert.deepEqual(e.names[IND], ['független', '#8d8f96']); assert.equal(lc.office, ''); assert.equal(canServe(w), false, 'független képviselő nem kap kormányzati megbízatást');
    assert.ok(!w.nation.news.some((x) => /undefined/.test(x.title + x.body)), 'a hírekben nincs hibás pártnév'); assert.equal(exec(w, { k: 'nact', id: 'caucus' }).ok, false, 'függetlennek nincs frakciója'); p.actions = 5; assert.ok(exec(w, { k: 'nact', id: 'district' }).ok); }
  else { assert.equal(seatOf(w), undefined); assert.equal(lc.office, 'mayor'); }
  for (let d = 0; d < 200; d++) tick(w); assert.ok(w.nation.government, 'a kormányalakítás független képviselő mellett is lezajlik');
});

test('képviselői munka: a heti teendők tekintélyt, beágyazottságot és viszonyt építenek, csökkenő hozadékkal', () => {
  const w = fork(); natOf(w.player!).run = { cons: homeCons(w.player!.local!), how: 'party', day: w.day, state: 'list', rank: 3 }; const p = w.player!, nat = p.nat!;
  assert.equal(exec(w, { k: 'nact', id: 'speech' }).ok, false, 'képviselői munka csak mandátummal'); until(w, E(w)); assert.ok(nat.mp); const s0 = nat.standing, h0 = nat.home, l0 = nat.loyal, r0 = listRank(w);
  p.actions = 9; assert.ok(exec(w, { k: 'nact', id: 'speech' }).ok); const d1 = nat.standing - s0; assert.ok(d1 > 0); assert.ok(exec(w, { k: 'nact', id: 'speech' }).ok); const d2 = nat.standing - s0 - d1; assert.ok(d2 > 0 && d2 < d1, 'ugyanaz a teendő másodszor kevesebbet ér');
  assert.ok(exec(w, { k: 'nact', id: 'committee' }).ok); assert.ok(exec(w, { k: 'nact', id: 'district' }).ok); assert.ok(nat.home > h0); assert.ok(exec(w, { k: 'nact', id: 'caucus' }).ok); assert.ok(nat.loyal > l0); assert.ok(exec(w, { k: 'nact', id: 'question' }).ok);
  assert.equal(p.actions, 9 - 1 - 1 - 2 - 1 - 1 - 1); p.actions = 0; assert.equal(exec(w, { k: 'nact', id: 'speech' }).ok, false, 'idő nélkül nem megy'); assert.equal(exec(w, { k: 'nact', id: 'ministry' }).ok, false, 'minisztériumi munka csak megbízatással');
  // két év következetes munka érezhetően, de nem azonnal emeli a tekintélyt és javítja a listás helyet
  for (let d = 0; d < 730; d++) { if ((((w.day + 4) % 7) + 7) % 7 === 2) for (const id of ['committee', 'speech', 'caucus', 'district']) exec(w, { k: 'nact', id }); tick(w); }
  assert.ok(nat.standing > 0.3 && nat.standing < 0.85, `tekintély két év után: ${nat.standing.toFixed(2)}`); assert.ok(listRank(w) < r0, 'a jobb tekintély jobb listás helyet ér'); assert.equal(NAT_ACTIONS.length, 6);
});

test('kormányzati tisztség: felkérés és kérés a súly alapján; a miniszter a kormány tagja, a tárca ügyei hozzá kerülnek', () => {
  // a próbához kormánypárti képviselő kell: azzal a párttal fut, amelyik a választás után kormányra kerül
  const mk = (bloc: string): World => { const w = newGame(cfg('Szolnok', bloc)); until(w, E(w) - 75); mayor(w); natOf(w.player!).run = { cons: homeCons(w.player!.local!), how: 'party', day: w.day, state: 'list', rank: 3 }; until(w, E(w)); while (w.nation.government!.caretaker || w.nation.formation) tick(w); return w; };
  const w = [mk('TISZA'), mk('FIDESZ')].find((x) => canServe(x))!; assert.ok(w, 'az egyik nagy párt kormányra kerül, és a játékos a képviselője'); const p = w.player!, nat = p.nat!, n = w.nation, me = n.actors[p.actor], bloc = p.local!.bloc, postOf = () => w.player!.nat!.post; assert.ok(nat.mp); assert.ok(n.government!.parties.includes(bloc));
  const post = bestPost(w); assert.ok(postScore(w, post) < STATESEC_MIN, 'frissen megválasztva még kevés a súly'); p.influence = 30; const o1 = exec(w, { k: 'nask', kind: 'statesec' }); assert.ok(o1.ok); assert.equal(postOf(), undefined, o1.text); assert.equal(exec(w, { k: 'nask', kind: 'statesec' }).ok, false, 'fél éven belül nem kérhető újra');
  // tekintéllyel a miniszterelnök maga kér fel (havi mérlegelés)
  nat.standing = 0.75; nat.loyal = 0.8; nat.asked = undefined; for (let d = 0; d < 40 && !nat.offer; d++) tick(w); assert.equal(nat.offer?.kind, 'statesec'); assert.match(nextStep(w), /Felkérést kaptál/); assert.ok(exec(w, { k: 'noffer', ok: true }).ok); assert.equal(postOf()?.kind, 'statesec'); assert.equal(me.role, 'államtitkár'); assert.equal(n.government!.ministers.length, 13);
  p.actions = 5; assert.ok(exec(w, { k: 'nact', id: 'ministry' }).ok);
  // A kérés a súlyok összevetésén múlik, a tárca vezetőjének szakértelme és teljesítménye pedig a játék állásától függ: a próba ezért a szabály mindkét ágát kimondja.
  { const t0 = postOf()!.post, hold = n.government!.ministers.find((x) => x.post === t0)!;
    if (postScore(w, t0) <= holderValue(w, t0) + 0.05) { assert.equal(exec(w, { k: 'nask', kind: 'minister' }).ok, true); assert.equal(postOf()?.kind, 'statesec', 'amíg a tárca vezetőjének súlya nagyobb, a miniszterelnök nem cserél'); hold.output = 0; nat.standing = 0.9; nat.asked = undefined; p.influence = Math.max(p.influence, 10); }
    assert.ok(postScore(w, t0) > holderValue(w, t0) + 0.05, `a játékos súlya ${postScore(w, t0).toFixed(2)}, a miniszteré ${holderValue(w, t0).toFixed(2)}`); }
  assert.equal(exec(w, { k: 'nask', kind: 'minister' }).ok, true); assert.equal(postOf()?.kind, 'minister', 'magas tekintéllyel azonnal is kérhető, ha a súly meghaladja a miniszterét');
  const g = n.government!, m = g.ministers.find((x) => x.actor === p.actor)!; assert.ok(m, 'a játékos a kormány tagja'); assert.equal(g.ministers.length, 13); assert.equal(g.ministers.filter((x) => x.post === m.post).length, 1); assert.equal(minister(n, m.post)?.id, p.actor); assert.equal(me.role, 'miniszter'); assert.notEqual(g.pm, p.actor); assert.equal(isPlayerPm(w), false);
  // miniszterként saját területén törvényjavaslatot nyújthat be; más tárca területén nem
  const mine = POLICIES.find((d) => d.post === m.post), other = POLICIES.find((d) => d.post !== m.post)!; p.influence = 60; assert.equal(exec(w, { k: 'nbill', changes: [{ policy: other.id, to: other.max }] }).ok, false);
  if (mine) { const to = n.policy[mine.id] + mine.step <= mine.max ? n.policy[mine.id] + mine.step : n.policy[mine.id] - mine.step, r = exec(w, { k: 'nbill', changes: [{ policy: mine.id, to }] }); assert.ok(r.ok, r.text); const b = n.bills.at(-1)!; assert.equal(b.by, bloc); assert.equal(b.actor, p.actor); }
  // egy év miniszterség: a tárca megmarad, a havi kormányzati léptetés a játékost nem menti fel
  const f0 = me.fame; for (let d = 0; d < 365; d++) tick(w); assert.equal(postOf()?.kind, 'minister'); assert.ok(g.ministers.some((x) => x.actor === p.actor)); assert.ok(me.fame > f0 + 0.03, `a miniszter ismertsége nő: ${f0.toFixed(3)} → ${me.fame.toFixed(3)}`);
  assert.ok(exec(w, { k: 'nresign', what: 'post' }).ok); assert.equal(postOf(), undefined); assert.equal(n.government!.ministers.length, 13); assert.ok(!n.government!.ministers.some((x) => x.actor === p.actor)); assert.equal(me.role, 'országgyűlési képviselő');
});

test('megüresedő országgyűlési mandátum: az egyéni hely betöltetlen marad és nyilvántartásba kerül, a listásat a párt betölti', () => {
  const w = fork(); natOf(w.player!).run = { cons: homeCons(w.player!.local!), how: 'party', day: w.day, state: 'list', rank: 3 }; until(w, E(w)); const n = w.nation, p = w.player!;
  const li = n.mps.findIndex((m) => m.actor === p.actor); assert.equal(n.mps[li].cid, null); assert.ok(exec(w, { k: 'nresign', what: 'seat' }).ok); assert.equal(n.mps.length, 199); assert.equal(seatOf(w), undefined); assert.equal(p.nat!.mp, undefined); assert.equal(n.vacant?.length ?? 0, 0);
  const si = n.mps.findIndex((m) => m.cid), cid = n.mps[si].cid!, party = n.mps[si].party, real = !!n.mps[si].q; assert.equal(vacateParliamentSeat(w, si, 'próbaképpen lemondott'), true, 'időközi választás lesz'); assert.equal(n.mps.length, 199); assert.equal(n.mps[si].vacant, true); assert.equal(n.cons.find((c) => c.id === cid)!.mp, null); /* valós képviselő távozásának oka mindig a semleges szöveg, bármit ad meg a hívó */ assert.deepEqual(n.vacant!.map((v) => [v.cid, v.party, v.why]), [[cid, party, real ? 'távozott a tisztségből' : 'próbaképpen lemondott']]); assert.ok(n.mps.every((m, i) => m.seat === i));
  const due = n.vacant![0].due; for (let d = 0; d < 60; d++) tick(w); assert.ok(n.government, 'a világ betöltetlen mandátummal is fut tovább'); assert.equal(n.mps[si].vacant, true);
  while (w.day <= due) tick(w); assert.equal(n.mps[si].vacant, undefined, 'az időközi választás betöltötte a helyet'); assert.equal(n.mps[si].cid, cid); assert.ok(n.byel!.some((b) => b.cid === cid && b.prev === party)); assert.equal(n.vacant!.length, 0);
});

test('a képviselő, aki helyi tisztséget szerez, elveszíti a mandátumát; a két megbízatás egy napig sem áll fenn együtt', () => {
  const w = fork(); natOf(w.player!).run = { cons: homeCons(w.player!.local!), how: 'party', day: w.day, state: 'list', rank: 3 }; until(w, E(w)); const p = w.player!, lc = p.local!; assert.ok(p.nat!.mp); assert.equal(lc.office, ''); assert.equal(lc.run, '');
  // a következő önkormányzati választás a következő országgyűlési után van: a mandátumot addig meg kell újítani
  until(w, E(w) - 121); const n0 = p.log.length; tick(w); assert.match(p.log.slice(n0).map((x) => x.text).join(' '), /120 nap múlva/, 'a képviselő figyelmeztetést kap, hogy újra jelöltnek kell lennie'); assert.match(nextStep(w), /A mandátumod a választásig/);
  p.nat!.run = { cons: homeCons(lc), how: 'party', day: w.day, state: 'list', rank: 2 }; until(w, E(w)); assert.ok(p.nat!.mp, 'a lista második helye mandátumot ér'); const t0 = w.day;
  lc.known = 0.97; lc.chapter = 0.95; assert.ok(exec(w, { k: 'lrun', office: 'mayor', ward: 0 }).ok); let both = 0; while (!w.nation.elections.some((e) => e.kind === 'local' && e.day > t0)) { tick(w); if (lc.office && p.nat!.mp) both++; }
  assert.equal(both, 0); if (lc.office) { assert.equal(p.nat!.mp, undefined); assert.equal(seatOf(w), undefined); assert.equal(w.nation.mps.length, 199, 'a listás helyet a párt betölti'); assert.match(p.log.at(-1)!.text, /összeférhetetlen/); } else assert.ok(p.nat!.mp);
});

test('a pártelnöki tisztújítás esélye a súlyból következik; a pálya lépcsői követik az állapotot', () => {
  const w = fork(), p = w.player!, c0 = leadChance(w)!; assert.ok(c0.pm, 'a párt elnöke a hivatalban lévő miniszterelnök'); assert.ok(c0.ch <= 0.1, `polgármesterként a miniszterelnökkel szemben alig van esély: ${c0.ch}`);
  natOf(p).standing = 0.9; natOf(p).mp = { since: w.day, cid: null, ticket: 'TISZA' }; const c1 = leadChance(w)!; assert.ok(c1.ch >= c0.ch);
  // az ismertség hatása ott mérhető, ahol az esély nem a határértéken áll: nyitott tisztújításon (az elnök távozott) az esély az ismertséggel nő
  { const o = fork(), me = o.nation.actors[o.player!.actor], P = o.nation.parties.find((x) => x.id === 'TISZA')!; o.nation.actors[P.leader].active = false; natOf(o.player!).standing = 0.3; const ch = [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => { me.fame = f; const c = leadChance(o)!; assert.equal(c.open, true); return c.ch; }); assert.ok(ch.every((x, i) => !i || x >= ch[i - 1]), ch.join(' ')); assert.ok(ch[4] > ch[0], ch.join(' ')); }
  w.nation.actors[p.actor].fame = 0.9; assert.ok(leadChance(w)!.ch >= c1.ch); delete p.nat!.mp;
  const L = ladder(w); assert.deepEqual(L.map((s) => s.id), ['local', 'councillor', 'mayor', 'mp', 'statesec', 'minister', 'chair', 'pm']); assert.equal(L.find((s) => s.id === 'mayor')!.state, 'now'); assert.equal(L.find((s) => s.id === 'pm')!.state, 'open'); assert.match(nextStep(w), /jelölését|függetlenként/);
});

test('régi mentés és országos indulás: az új mezők nélkül is fut a világ, az országos pályán induló játékost nem érinti', () => {
  // a mag olyan játszma, amelyben a (tétlen) játékost a választásig nem váltják le a párt éléről: a tisztújítási kihívás a játék része, a listás mandátum feltétele viszont a pártelnökség
  const nat = newGame({ seed: 'path-n2', mode: 'real', country: 'HUN', scenario: 'hu-2026-12', character: { name: 'Próba Klára', sex: 1, age: 41, focus: 'expert', issue: 'health' }, party: { id: 'FIDESZ' } }); until(nat, E(nat) + 1);
  assert.equal(nat.nation.parties.find((p) => p.id === 'FIDESZ')!.leader, nat.player!.actor, 'a próbához a játékosnak pártelnöknek kell maradnia');
  assert.equal(nat.player!.nat, undefined); assert.equal(nat.player!.local, undefined); assert.equal(nat.nation.mps.length, 199); assert.ok(nat.nation.mps.some((m) => m.actor === nat.player!.actor), 'a pártelnök a listáról mandátumot kap');
  const w = fork(); exec(w, { k: 'nrun', how: 'party' }); const old = JSON.parse(JSON.stringify(w)) as World; delete old.player!.nat; delete old.nation.vacant; until(old, E(old) + 30); assert.ok(old.player!.nat, 'a hiányzó mező a futás közben létrejön'); assert.equal(old.nation.mps.length, 199);
  // azonos kiindulás és parancsok: azonos világ
  const a = fork(), b = fork(); for (const x of [a, b]) { exec(x, { k: 'nrun', how: 'party' }); until(x, E(x) + 10); } assert.equal(stateHash(a), stateHash(b));
});

/** Bot a végigjátszáshoz: kizárólag parancsokat ad ki (exec), az állapothoz nem nyúl. */
function play(c: NewGame, years: number): { w: World; pm: boolean } {
  const w = newGame(c), n = w.nation, p = w.player!, lc = p.local!; let deleg = false;
  for (let d = 0; d < Math.round(365.25 * years) && !isPlayerPm(w); d++) {
    const wd = (((w.day + 4) % 7) + 7) % 7, nat = p.nat;
    for (const s of n.situations.filter((x) => x.mine)) exec(w, { k: 'decide', id: s.id, opt: s.options[0].id });
    if (lc.pending) exec(w, { k: 'levent', opt: 0 });
    if (wd === 2) {
      if (p.party) {
        if (!deleg) { for (const key of ['formation', 'campaign', 'programme', 'debate', 'lines']) exec(w, { k: 'delegate', key, v: true }); deleg = true; }
        const reg = n.regions[Math.floor(w.day / 7) % n.regions.length].id; for (const a of [{ k: 'act', id: 'interview', issue: 'health' }, { k: 'act', id: 'speech', issue: 'living', region: reg }, { k: 'act', id: 'organise', region: reg }, { k: 'act', id: 'unity' }, { k: 'act', id: 'visit', region: reg }]) if (p.actions > 0) exec(w, a);
      } else {
        if (nat?.mp) { for (const id of nat.post ? ['ministry', 'caucus', 'speech', 'committee'] : ['committee', 'caucus', 'speech', 'district', 'question']) if (p.actions > 0) exec(w, { k: 'nact', id }); }
        else for (const id of ['chapter', 'forum', 'door', 'press', 'forum']) if (p.actions > 0) exec(w, { k: 'lact', id });
        if (!lc.run && !lc.office && !nat?.mp) exec(w, { k: 'lrun', office: 'mayor', ward: 0 });
        const left = E(w) - w.day; if (!nat?.run && left < 300 && left > 40 && (lc.office || lc.terms > 0 || nat?.mp)) exec(w, { k: 'nrun', how: 'party' });
        if (nat?.offer) exec(w, { k: 'noffer', ok: true });
        if (nat?.mp && nat.post?.kind === 'statesec' && w.day - nat.post.since > 200 && p.influence >= 6 && w.day - (nat.asked ?? -999) > 180) exec(w, { k: 'nask', kind: 'minister' });
        if (nat?.mp && p.influence >= 15 && w.day - (n.effect['llead'] ?? -9999) >= 365 && (leadChance(w)?.ch ?? 0) > 0.3) exec(w, { k: 'lnational', how: 'lead' });
      }
    }
    tick(w);
  }
  return { w, pm: isPlayerPm(w) };
}
test('végigjátszás parancsokkal: helyi politikusból önkormányzati tisztségen, országgyűlési mandátumon és pártelnökségen át miniszterelnök', () => {
  const tries: NewGame[] = [cfg('Szolnok', 'FIDESZ', 'b'), cfg('Gödöllő', 'TISZA', 'a'), cfg('Szolnok', 'FIDESZ', 'c'), cfg('Gödöllő', 'TISZA', 'b'), cfg('Szolnok', 'FIDESZ', 'a')]; let done: { w: World; c: NewGame } | null = null; const seen: string[] = [];
  for (const c of tries) { const r = play(c, 24), h = r.w.player!.nat?.held ?? []; seen.push(`${c.seed}/${c.local!.bloc}: ${h.join('>')}${r.pm ? ` – miniszterelnök ${new Date(r.w.day * 864e5).toISOString().slice(0, 10)}` : ''}`); if (r.pm) { done = { w: r.w, c }; break; } }
  console.log('   ' + seen.join('\n   ')); assert.ok(done, 'legalább egy próbában el kell jutni a miniszterelnökségig'); const { w, c } = done!, p = w.player!, held = p.nat!.held!, n = w.nation;
  assert.equal(n.government!.pm, p.actor); assert.equal(n.government!.caretaker, false); assert.ok(held.includes('councillor') || held.includes('mayor'), 'a pálya helyi választott tisztséggel indult'); assert.ok(held.includes('mp'), 'országgyűlési képviselő volt'); assert.ok(held.includes('chair'), 'pártelnök lett'); assert.equal(p.party, c.local!.bloc); assert.equal(n.parties.find((x) => x.id === p.party)!.leader, p.actor);
  assert.equal(p.local!.office, '', 'miniszterelnökként nincs helyi tisztsége'); assert.ok(n.elections.filter((e) => e.kind === 'parliament' && e.simulated).length >= 2, 'legalább két országgyűlési választáson át vezetett az út');
  // nincs csalás: a játszma a kezdőállapotból a naplózott parancsokkal pontosan visszajátszható
  const v = newGame(c), cmds = w.commands; let i = 0; while (v.day < w.day) { while (i < cmds.length && cmds[i].day === v.day) exec(v, cmds[i++].c); tick(v); } assert.equal(i, cmds.length); assert.equal(stateHash(v), stateHash(w), 'a parancsnaplóból ugyanaz a világ áll elő'); assert.ok(isPlayerPm(v));
});
