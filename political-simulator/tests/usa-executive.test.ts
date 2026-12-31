/**
 * A szövetségi végrehajtó hatalom tesztjei: a 2029-es átmenet (a dokumentált kabinet megbízatása lejár, kitalált jelöltek, megbízottak, megerősítés), az utódlási sorrend esetei,
 * az alelnök pótlása, elnök nélküli beiktatás, a rendeletek kapcsolata a megosztott kormányzással, visszavonásuk és bírósági sorsuk, a valós személyek szabályai, azonosság.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, iso } from '../src/core/calendar.ts';
import { initUs, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { isolate, run as fire } from '../src/usa/hooks.ts';
import { isReal } from '../src/usa/log.ts';
import { holder, nextInLine, officeOf, termEnd, vacate } from '../src/usa/seats.ts';
import { die, isFict, person } from '../src/usa/people.ts';
import { inaugurationDay, setRule } from '../src/usa/rules.ts';
import { blockage, cabinetState, contested, orderRuled, orders, presParty, presidency, programme, setAgenda, succeed, succession } from '../src/usa/executive.ts';
import type { UsEntry, UsState } from '../src/usa/types.ts';

setStrict(true);
const fresh = (seed: string): World => { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); return w; };
const copy = (w: World): World => JSON.parse(JSON.stringify(w)) as World;
const run = (w: World, to: number): World => { while (w.day < to) labStep(w); return w; };
const okNow = (w: World, at = ''): void => assert.deepEqual(validate(w), [], `${iso(w.day)} ${at}`);
const D = (y: number, m: number, d: number): number => dayOf(y, m, d);
/** A közös kiindulás: a beiktatás előtti nap és a beiktatás utáni 200. nap állapota (egyszer számolva). */
let PRE = '', POST = '';
const pre = (): World => { if (!PRE) PRE = JSON.stringify(run(fresh('usa-exec-1'), D(2029, 1, 19))); return JSON.parse(PRE) as World; };
const post = (): World => { if (!POST) POST = JSON.stringify(run(pre(), D(2029, 8, 8))); return JSON.parse(POST) as World; };
after(() => { PRE = POST = ''; });
/** Csak ennek a modulnak a kezelői futnak (a többi elkülönítve). */
function alone(f: () => void): void { isolate(['executive']); try { f(); } finally { isolate(null); } }
const hookMonth = (w: World): void => alone(() => { fire('month', w); });
const kinds = (us: UsState, k: string, from: number): UsEntry[] => us.log.e.filter((e) => e.k === k && e.d >= from);

test('kezdőállapot: a dokumentált ciklus, a sorrend és a kabinet; két év alatt valós kormánytag nem távozik', () => {
  const w = fresh('usa-exec-0'), us = w.us!, f = us.fed;
  assert.deepEqual(f.term, { from: D(2025, 1, 20), until: D(2029, 1, 20), no: 60 });
  assert.equal(presidency(us), 'full'); assert.equal(presParty(us), f.pres.p); assert.deepEqual(cabinetState(us), [22, 0, 0]);
  const L = succession(us); assert.equal(L[0], 'VP'); assert.ok(L.indexOf('C:DOS') < L.indexOf('C:TREAS') && L.at(-1) === 'C:DHS', L.join(' ')); assert.equal(L.filter((x) => x.startsWith('C:')).length, 15);
  assert.ok(!L.includes('C:EPA')); okNow(w);
  const cab = f.cab.map((c) => c.h).join(); run(w, D(2028, 6, 1)); assert.equal(f.cab.map((c) => c.h).join(), cab); okNow(w);
  assert.equal(succeed(w, ['1']), true, 'betöltött tisztségnél nincs teendő'); assert.ok(isReal(f.pres.h));
});

test('2029: a valós kabinet megbízatása lejár, megbízottak lépnek a helyükre, a kitalált jelölteket hetek alatt megerősítik', (t) => {
  const w = pre(), us = w.us!, f = us.fed, old = f.cab.map((c) => c.h); assert.ok(old.every(isReal)); run(w, D(2029, 1, 20));
  assert.deepEqual([f.term.from, f.term.until, f.term.no], [w.day, D(2033, 1, 20), 61]); assert.ok(isFict(f.pres.h) && isFict(f.vp.h));
  for (const c of f.cab) { assert.ok(isFict(c.h), c.k); if (c.k !== 'WHCOS') assert.equal(c.stt, 'act', c.k); }
  for (const h of old) { assert.equal(officeOf(us, h), ''); assert.deepEqual(us.ppl.r[h]?.car.map((s) => s[1]), ['T']); }
  for (const e of us.log.e) if (e.d === w.day && e.a?.some(isReal)) assert.match(e.t, /megbízatása lejárt|hivatalba lépett|hivatalából/);
  assert.ok(f.msr.filter((m) => m.k === 'nom').length >= 10); okNow(w, 'beiktatás');
  const seen: number[] = [], day0 = w.day; let last = cabinetState(us)[0];
  while (w.day < D(2029, 8, 8)) { labStep(w); const n = cabinetState(us)[0]; for (let i = last; i < n; i++) seen.push(w.day - day0); last = n; if (w.day % 13 === 0) okNow(w); }
  t.diagnostic(`megerősítések napja: ${seen.join(', ')}; állás ${cabinetState(us).join('/')}; elutasítva ${us.log.s['cab.rej'] ?? 0}`);
  assert.ok(cabinetState(us)[0] >= 15); assert.ok(seen[0] >= 1 && seen[Math.floor(seen.length / 2)] <= 120);
  for (const c of f.cab) if (c.stt === 'conf') { const p = person(us, c.h)!; assert.equal(p.of, 'C:' + c.k); assert.equal(p.p, presParty(us)); }
  assert.ok(kinds(us, 'cab', day0).every((e) => e.why.length > 0)); okNow(w);
});

test('utódlás: alelnök → házelnök → … a hivatali sorrendben, a kiváltó ok csak kitalált személyé; az utódlás napján', () => {
  const w = post(), us = w.us!, f = us.fed, p0 = f.pres.h, vp = f.vp.h; assert.throws(() => die(w, us.fed.hou.find((s) => isReal(s.h))!.h));
  die(w, p0); // a halál értesítése lépésen kívül azonnal kiosztódik
  assert.equal(f.pres.h, vp); assert.equal(presidency(us), 'full'); assert.equal(f.vp.h, ''); assert.equal(f.pres.by, 'succ'); assert.equal(f.pres.until, f.term.until); okNow(w);
  const e = kinds(us, 'succ', w.day); assert.ok(e.length >= 2 && e.some((x) => x.why.some((y) => /\d/.test(y))));
  // az alelnöki hely üres: a következő a sorban az első alkalmas
  const cab = f.cab.map((c) => c.h), L = succession(us); assert.equal(L[0], 'VP'); const want = nextInLine(w, 'P'); die(w, f.pres.h);
  assert.equal(presidency(us), 'acting'); if (want) assert.equal(f.pres.h, want); assert.equal(officeOf(us, f.pres.h), 'P'); okNow(w);
  if (!cab.includes(f.pres.h)) assert.deepEqual(f.cab.map((c) => c.h), cab, 'a kabinet az utódlással marad');
});

test('utódlás kivételei: megbízott és túl fiatal kormánytag kimarad; senki sem alkalmas → betöltetlen, egyetlen bejegyzéssel, majd pótlás', () => {
  const w = post(), us = w.us!, f = us.fed; f.lead = { ...f.lead, spk: '', ppt: '' };
  const dos = f.cab.find((c) => c.k === 'DOS')!, tr = f.cab.find((c) => c.k === 'TREAS')!, dod = f.cab.find((c) => c.k === 'DOD')!;
  for (const c of [dos, tr, dod]) assert.ok(c.h); dos.stt = 'act'; tr.stt = 'conf'; dod.stt = 'conf'; const yng = person(us, tr.h)!, b = yng.b; yng.b = 2000;
  const next = dod.h; alone(() => { die(w, f.vp.h); vacate(w, 'P', 'dead', { why: ['1'] }); }); assert.equal(f.pres.h, next); assert.equal(presidency(us), 'acting'); yng.b = b;
  const w2 = post(), g = w2.us!.fed; g.lead = { ...g.lead, spk: '', ppt: '' }; const was = g.cab.map((c) => c.stt); for (const c of g.cab) if (c.stt === 'conf') c.stt = 'act';
  alone(() => { die(w2, g.vp.h); die(w2, g.pres.h); }); assert.equal(presidency(w2.us!), 'vacant'); assert.equal(succeed(w2, ['1']), false); assert.equal(succeed(w2, ['1']), false); assert.equal(w2.us!.log.s['succ.none'], 1);
  assert.deepEqual(validate(w2).filter((x) => x.startsWith('executive')), []); g.cab.forEach((c, i) => { c.stt = was[i]; }); assert.equal(succeed(w2, ['a hely 1 napja üres']), true); assert.equal(presidency(w2.us!), 'acting'); assert.equal(w2.us!.x!.executive!.vac, undefined);
});

test('valós személy hivatali sorrend szerint, semleges bejegyzéssel léphet elő; nem az első a sorban soha', () => {
  const w = post(), us = w.us!, f = us.fed, real = f.hou.find((s) => isReal(s.h) && s.p === f.hou[0].p) ?? f.hou.find((s) => isReal(s.h))!; const pid = real.h, party = real.p;
  f.lead = { ...f.lead, spk: pid }; die(w, f.vp.h); die(w, f.pres.h); assert.equal(f.pres.h, pid); assert.equal(f.pres.p, party); assert.equal(presidency(us), 'acting');
  const e = us.log.e.filter((x) => x.a?.includes(pid) && x.d === w.day); assert.equal(e.length, 1); assert.match(e[0].t, /^\{p0\} az utódlási rend alapján hivatalba lépett: \{o0\}\.$/);
  assert.deepEqual(us.ppl.r[pid].car.at(-1)!.slice(1, 3), ['S', 'P']);
  assert.ok(!us.log.e.some((x) => x.d === w.day && x.k !== 'succ' && x.a?.includes(pid)));
});

test('megüresedett alelnöki tisztség: kitalált jelölt, kongresszusi megerősítés', (t) => {
  const w = post(), us = w.us!, f = us.fed, d0 = w.day; die(w, f.vp.h); assert.equal(f.vp.h, ''); run(w, w.day + 7);
  const m = f.msr.find((x) => x.k === 'vp'); assert.ok(m && isFict(m.nom!.p) && m.nom!.of === 'VP'); assert.ok(person(us, m.nom!.p)!.b <= 2029 - 35);
  while (!f.vp.h && w.day < d0 + 500) { labStep(w); if (w.day % 29 === 0) okNow(w); }
  t.diagnostic(`az alelnöki tisztség ${w.day - d0} nap után betöltve, jelölés: ${us.log.s['vp.nom']}`); assert.ok(isFict(f.vp.h) && f.vp.by === 'app' && f.vp.until === f.term.until); okNow(w);
});

test('nincs megválasztott elnök a beiktatásig: a leköszönő távozik, az alelnök vagy a sorrend következő tagja ügyvezető elnök; a következő ciklusban rendeződik', () => {
  for (const withVp of [true, false]) {
    const w = pre(), us = w.us!, f = us.fed, ec = us.el.ec!, x = us.x!['elect-federal']!, vp = us.nx.find((e) => e.of === 'VP')!; assert.equal(ec.stg, 'done'); ec.stg = 'cont'; delete ec.win;
    us.nx = us.nx.filter((e) => e.of !== 'P' && (withVp || e.of !== 'VP')); if (withVp) x.vp = vp.p; else delete x.vp;
    if (!withVp) { f.lead = { ...f.lead, spk: f.hou.find((s) => isReal(s.h))!.h }; } const old = f.pres.h, spk = f.lead.spk; run(w, D(2029, 1, 20));
    assert.notEqual(f.pres.h, old); assert.equal(f.pres.h, withVp ? vp.h : spk); assert.equal(presidency(us), 'acting'); assert.equal(f.pres.since, w.day); assert.equal(officeOf(us, old), ''); assert.deepEqual(us.ppl.r[old].car.at(-1)!.slice(1, 3), ['T', 'P']);
    assert.equal(f.term.no, 61); run(w, D(2029, 3, 1)); assert.ok(!f.msr.some((m) => m.k === 'vp')); assert.deepEqual(validate(w).filter((v) => /executive|seats/.test(v)), []);
  }
});

test('rendeletek: megosztott kormányzásnál és nagy programtávolságnál több; korlátozott lépés; új párt visszavonja; a bírósági döntés visszaállít', (t) => {
  const go = (divided: boolean): { n: number; undo: number; step: number } => {
    let n = 0, undo = 0, step = 0;
    for (let s = 0; s < 5; s++) {
      const w = post(), us = w.us!, f = us.fed, pa = presParty(us), op = us.env.top.find((p) => p !== pa)!; w.rng = {}; w.seed = 'eo' + s; const ex = us.x!.executive!; const n0 = us.log.s['eo.n'] ?? 0, u0 = us.log.s['eo.undo'] ?? 0, pos = programme(us)!;
      ex.eo = [{ n: ++ex.n, d: D(2027, 6, 1), dom: 0, from: 0.5, to: pos[0] > 0.5 ? 0.47 : 0.53, p: op }]; f.pol = f.pol.map(() => 0.5);
      for (let m = 0; m < 24; m++) { f.ctl = divided ? { h: [op], s: [op] } : { h: [pa], s: [pa] }; const before = [...f.pol]; hookMonth(w); f.pol.forEach((v, i) => { const d = Math.abs(v - before[i]); step = Math.max(step, d); }); w.day += 30; }
      n += (us.log.s['eo.n'] ?? 0) - n0; undo += (us.log.s['eo.undo'] ?? 0) - u0;
      const c = contested(us); for (const x of c) assert.ok(x.k === 'exec' && x.ref!.startsWith('eo:') && (x.dir === 1 || x.dir === -1)); assert.ok(orders(us).length <= 24);
      if (c.length) { const e = orders(us).find((o) => 'eo:' + o.n === c[0].ref)!, v = f.pol[e.dom]; assert.equal(orderRuled(w, c[0].ref!, true, ['a bírói összetétel aránya 0,33']), true); assert.ok(Math.abs(f.pol[e.dom] - (v - (e.to - e.from))) < 2e-3); assert.equal(orderRuled(w, c[0].ref!, true, ['1']), false); }
    }
    return { n, undo, step };
  };
  const a = go(true), b = go(false); t.diagnostic(`megosztott: ${JSON.stringify(a)}, egységes: ${JSON.stringify(b)}`);
  assert.ok(a.n > b.n * 1.2 && a.n >= 10, `${a.n} / ${b.n}`); assert.ok(a.undo >= 4); assert.ok(a.step <= 0.061);
});

test('a játékos elnök napirendje: csak saját (kitalált) szereplővel', () => {
  const w = post(), us = w.us!, f = us.fed; assert.equal(setAgenda(w, 2, 0.4), false); person(us, f.pres.h)!.me = 1;
  assert.equal(setAgenda(w, 99, 0.4), false); assert.equal(setAgenda(w, 2, 2), false); assert.equal(setAgenda(w, 2, f.pol[2] > 0.5 ? 0.2 : 0.8), true); assert.equal(us.x!.executive!.ag!.dom, 2); assert.ok(blockage(w) > 0 && blockage(w) <= 1);
  const r = fresh('usa-exec-0'); assert.equal(setAgenda(r, 2, 0.4), false);
});

test('szabályváltozás: a ciklus hosszának módosítása átütemezi a beiktatást; a jelölt és a kormánytag mindig kitalált; betöltés utáni pótlás', () => {
  const w = post(), us = w.us!, f = us.fed; setRule(w, -1, 'pres.term', 6, ['teszt: elfogadott módosítás 6 évre']); assert.ok(f.term.until > w.day); assert.equal(us.el.cal.filter((c) => c[1] === 'inaug').length, 1); assert.equal(us.el.cal.find((c) => c[1] === 'inaug')![0], f.term.until);
  assert.equal(f.term.until, termEnd(w, 'P')); assert.ok(f.msr.every((m) => !m.nom || isFict(m.nom.p)));
  const v = post(); delete v.us!.x!.executive; usLoad(v); assert.deepEqual(validate(v), []); assert.equal(v.us!.x!.executive!.adm.h, v.us!.fed.pres.h);
});

test('azonosság: két futás és a mentésből folytatott futás megegyezik az átmeneten át', () => {
  const a = pre(), b = copy(a); run(a, D(2029, 6, 15)); run(b, D(2029, 2, 20)); const c = copy(b); usLoad(c); run(c, D(2029, 6, 15)); run(b, D(2029, 6, 15));
  assert.equal(JSON.stringify(a.us), JSON.stringify(b.us)); assert.equal(JSON.stringify(b.us), JSON.stringify(c.us));
});

test('16 év: a kabinet cserélődik, minden ciklus a törvényes napon kezdődik, valós személy a zárt listán kívül nem szerepel', (t) => {
  const w = fresh('usa-exec-long'), us = w.us!; let gap = 0, max = 0;
  while (w.day < D(2043, 2, 1)) { labStep(w); if (!us.fed.pres.h) max = Math.max(max, ++gap); else gap = 0; if (w.day % 121 === 0) okNow(w); }
  assert.equal(us.fed.term.from, inaugurationDay(w, 2041)); assert.equal(us.fed.term.no, 64); assert.equal(max, 0); const s = us.log.s;
  t.diagnostic(`megerősítve ${s['cab.conf']}, elutasítva ${s['cab.rej'] ?? 0}, távozott ${s['cab.out'] ?? 0}, rendelet ${s['eo.n'] ?? 0}, visszavonva ${s['eo.undo'] ?? 0}, megtámadva ${s['eo.sued'] ?? 0}, utódlás ${s['succ.n'] ?? 0}`);
  assert.ok((s['cab.conf'] ?? 0) > 40 && (s['cab.out'] ?? 0) > 3); assert.ok(us.fed.cab.every((c) => !isReal(c.h))); assert.ok(holder(us, 'P')!.h);
});
