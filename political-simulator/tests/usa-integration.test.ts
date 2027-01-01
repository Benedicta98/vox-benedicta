/**
 * Az intézményi modulok összeillesztése: a modulhatárokon megállapított szabályok próbái (U/spec/w3-lead.md, B szakasz). Megszűnő körzet időközi versenye; egy személy egyszerre egy versenyben;
 * az összesítések létszáma; a beiktatás utáni kongresszusi elnökválasztás; alkotmányos zár az eredeti értéken; iskolaszéki cserélődés; ritka körzetoszlopok; törvénnyel adott szabály hatálybalépése; naplófajta; ki írja a jogállást.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf } from '../src/core/calendar.ts';
import { initUs, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { run } from '../src/usa/hooks.ts';
import { setStrict } from '../src/usa/guard.ts';
import type { UsMeasure, UsPlan, UsState } from '../src/usa/types.ts';
import { USPS, stOf } from '../src/usa/office.ts';
import { electionDay, fedRule, inaugurationDay, setRule, stRule, termStart } from '../src/usa/rules.ts';
import { elect, electOf, exists, holder, schoolOffset, stations, vacate } from '../src/usa/seats.ts';
import { create, isFict, isReal, person, realCanRun, realLeaves } from '../src/usa/people.ts';
import { batch, conclude, decide, emerge, enter, heirAt, heldBy, incumbentRuns, open, raceOf, settle, withdraw } from '../src/usa/race.ts';
import { applyPolicy, measure } from '../src/usa/congress.ts';
import { presidency } from '../src/usa/executive.ts';
import { REFORMS, ballot } from '../src/usa/states.ts';
import { faceMap, packSplits, splitsOf } from '../src/usa/plan.ts';
import { faceCount, facesOf, schoolCol } from '../src/usa/data.ts';
import { encQ, fillQ } from '../src/usa/cols.ts';
import { enc2, encYear, yearAt } from '../src/usa/util.ts';

setStrict(true);
const memo = new Map<string, string>(), order: [string, number][] = [['2027-02', dayOf(2027, 2, 1)], ['2028-11', electionDay(2028) + 2], ['2029-01', dayOf(2029, 1, 4)], ['2029-02', dayOf(2029, 2, 1)]];
/** A világ egy közös futás megadott pontján (a futás egyszer készül el, a próbák másolatot kapnak). */
function at(name: string): World {
  if (!memo.has(name)) { let w: World; const done = order.filter(([n]) => memo.has(n)); if (done.length) w = JSON.parse(memo.get(done[done.length - 1][0])!) as World; else { w = newGame({ seed: 'usa-int', mode: 'observer', country: 'HUN' }); initUs(w); } for (const [n, d] of order) { if (memo.has(n)) continue; to(w, d); memo.set(n, JSON.stringify(w)); if (n === name) break; } }
  const c = JSON.parse(memo.get(name)!) as World; usLoad(c); return c;
}
const to = (w: World, day: number, each?: () => void): World => { while (w.day < day) { labStep(w); each?.(); } return w; };
/** A hely betöltője a próba kedvéért kitalált személy (valós személy helye ciklus közben nem üresedhet meg). */
function fictional(w: World, of: string): string { const us = w.us!, r = of.split(':')[1].split('-'), s = us.fed.hou.find((x) => x.st === stOf(r[0]) && x.d === Number(r[1]))!; if (isFict(s.h)) return s.h; const p = create(w, { st: s.st, party: s.p || 'USA-0', key: `${of}@próba` })!; s.h = p.id; delete s.doc; p.of = of; p.since = s.since; us.sv++; return p.id; }
/** Próbabeosztás: a `less` tagállam egyetlen körzetté olvad, a `more` tagállam három részre oszlik, a többi változatlan. */
function regroup(us: UsState, y: number, less: number, more: number): UsPlan {
  const n = us.geo.cd.n.slice(), of = new Array<number>(faceCount()).fill(1); n[less] = 1; n[more] = 3;
  for (let st = 0; st < 51; st++) { const f = facesOf('st', st), m = faceMap(us, us.geo.cd, st); for (let i = 0; i < f.length; i++) of[f[i]] = st === more ? 1 + Math.floor((3 * i) / f.length) : st === less ? 1 : m.d1[i]; }
  return { y, base: 0, n, by: {}, of: enc2(of), sp: '' };
}

test('B1: a körzet megszűnésével az időközi verseny, a naptári tétel és a várakozó megválasztott is megszűnik; a megmaradó körzeté a hatályos beosztásban folytatódik', () => {
  const w = at('2027-02'), us = w.us!, ri = stOf('RI'), mt = stOf('MT'), gone = 'H:RI-2', stays = 'H:RI-1'; assert.equal(us.geo.cd.n[ri], 2); assert.equal(us.geo.cd.n[mt], 2);
  for (const k of [gone, stays]) { fictional(w, k); vacate(w, k, 'resign', { why: ['próba 1'] }); assert.ok(raceOf(us, k)?.sp === 1, k); assert.ok(us.el.cal.some((c) => c[1] === 'special' && c[2] === k)); }
  const r = raceOf(us, gone)!, cand = r.c.map((c) => c.p).filter(isFict); assert.ok(cand.length > 0); const nx = create(w, { st: ri, party: 'USA-0', key: `${gone}@várakozó` })!; elect(w, { d: w.day + 9, of: gone, h: nx.id, p: 'USA-0', by: 'el', src: 'sim' });
  const exp0 = raceOf(us, stays)!.exp!; us.geo.nx = { cd: regroup(us, 2028, ri, mt), from: dayOf(2027, 1, 1) }; run('due:plan', w, '2027'); assert.ok(Math.abs(raceOf(us, stays)!.exp! - exp0) > 0.001, 'a várakozás már az új körzet választóira szól');
  assert.ok(!exists(us, gone)); assert.equal(raceOf(us, gone), undefined); assert.ok(!us.el.races.some((x) => x.of === gone)); assert.ok(!us.el.cal.some((c) => c[2] === gone || c[2].startsWith(gone + '@'))); assert.equal(electOf(us, gone), undefined);
  for (const p of cand) assert.ok(!stations(us, p).some((s) => s[1] === 'D' || s[1] === 'P'), 'vereség nélkül szabadul'); const e = us.log.e.filter((x) => x.o?.[0] === gone && /Elmarad az időközi választás/.test(x.t)); assert.equal(e.length, 1); assert.ok(e[0].why.some((s) => /új beosztással megszűnt/.test(s)));
  const c = raceOf(us, stays)!; assert.ok(c && c.sp === 1 && c.u === 'cd0:RI-1'); assert.equal(us.fed.hou.filter((s) => s.st === mt).length, 3); assert.ok(!JSON.stringify([us.el.races, us.nx, us.el.cal]).includes(gone));
  const day = c.day; to(w, day + 20, () => { if (w.day % 15 === 0) assert.deepEqual(validate(w), []); }); assert.ok(holder(us, stays)!.h, 'a megmaradó körzet időközi választása lezajlott');
});

test('B2: egy személy egyszerre egyetlen versenyben indulhat: összevont körzetben, felvételkor és hivatalba lépésre várva sem kerül másikba', () => {
  const w = at('2027-02'), us = w.us!, E = electionDay(2028), nh = stOf('NH'), a = fictional(w, 'H:NH-1'), b = fictional(w, 'H:NH-2'); us.geo.nx = { cd: regroup(us, 2028, nh, stOf('RI')), from: dayOf(2027, 1, 1) }; us.vv++;
  // az azonos sorszámú körzet képviselője már szenátori jelölt: az összevont körzetben a másik hivatalban lévő indul, hivatalban lévőként
  const s = open(w, 'S:NH-3', E, { force: 1 })!; for (const c of s.c) if (c.p === a || c.p === b) withdraw(w, s, c.p, ['próba 1']); s.c = s.c.filter((c) => c.p !== a && c.p !== b); enter(w, s, a, person(us, a)!.p);
  const h = open(w, 'H:NH-1', E, { force: 1 })!; assert.ok(!h.c.some((c) => c.p === a && c.out === undefined)); assert.throws(() => enter(w, h, a, person(us, a)!.p), /másik versenyben|már jelölt/);
  const own = h.c.find((c) => c.p === b); assert.equal(own?.inc, 1, 'a második hivatalban lévő a maga döntése szerint indul'); assert.equal(h.open, undefined); assert.equal(incumbentRuns(w, 'H:NH-1', E).runs, true); assert.equal(heirAt(w, 'H:NH-1', E), 'H:NH-2');
  // hivatalba lépésre váró személy
  const p = create(w, { st: nh, party: 'USA-1', key: 'G:NH@várakozó' })!; us.nx.push({ d: w.day + 30, of: 'LG:DE', h: p.id, p: 'USA-1', by: 'app', src: 'sim' }); assert.throws(() => enter(w, s, p.id, 'USA-1'), /megválasztva vár/);
  // minden nyitott versenyben: egy személy legfeljebb egyszer
  const seen = new Set<string>(); for (const r of us.el.races) if (r.stg !== 'done') for (const c of r.c) if (c.out === undefined) { assert.ok(!seen.has(c.p), c.p); seen.add(c.p); }
});

/** Próbabeosztás egyetlen tagállamra: a mostani körzetszám új sorszáma `f` szerint, összesen `n` körzet. */
function redraw(us: UsState, y: number, st: number, n0: number, f: (d: number) => number): UsPlan {
  const n = us.geo.cd.n.slice(), of = new Array<number>(faceCount()).fill(1); n[st] = n0; for (let s = 0; s < 51; s++) { const a = facesOf('st', s), m = faceMap(us, us.geo.cd, s); for (let i = 0; i < a.length; i++) of[a[i]] = s === st ? f(m.d1[i]) : m.d1[i]; }
  return { y, base: 0, n, by: {}, of: enc2(of), sp: '' };
}
/** A személyek kivétele minden folyamatban lévő versenyből (a próba tiszta kiinduló helyzete). */
const clear = (w: World, ...p: string[]): void => { for (const r of w.us!.el.races.slice()) for (const c of r.c.slice()) if (p.includes(c.p) && c.out === undefined && !c.inc) withdraw(w, r, c.p, ['próba 1']); };

test('B2: a máshová induló képviselő az összevont körzet versenyéből akkor is kimarad, ha a körzete az új beosztásban a saját sorszámát viseli', () => {
  const w = at('2027-02'), us = w.us!, E = electionDay(2028), nm = stOf('NM'), a = fictional(w, 'H:NM-1'), b = fictional(w, 'H:NM-2'); us.geo.nx = { cd: redraw(us, 2028, nm, 2, (d) => (d <= 2 ? 2 : 1)), from: dayOf(2027, 1, 1) }; us.vv++;
  assert.deepEqual(heldBy(us, 'H:NM-2', E), ['H:NM-1', 'H:NM-2']); clear(w, a, b); const s = open(w, 'S:NM-2', E, { force: 1 })!; clear(w, a, b); s.c = s.c.filter((c) => c.p !== a && c.p !== b); enter(w, s, b, person(us, b)!.p);
  const h = open(w, 'H:NM-2', E, { force: 1 })!; assert.ok(!h.c.some((c) => c.p === b)); assert.ok(s.c.some((c) => c.p === b && c.out === undefined), 'a szenátori jelöltsége megmarad'); assert.equal(h.c.some((c) => c.p === a && c.inc === 1), h.open === undefined);
});

test('B2: összevont körzetben a két hivatalban lévő találkozik: valós személyek a szabályok szerint, külön-külön; az alulmaradt kitalált és a tömeges eldöntés is a maga helye szerint', () => {
  // valós személyek: mindegyik pontosan akkor indul, ha a zárt eseménylista megengedi, és a semleges ciklusvégi távozás nem érte
  const v = at('2027-02'), u = v.us!, E = electionDay(2028); let met = 0, seen = 0;
  u.geo.nx = { cd: { ...redraw(u, 2028, stOf('NH'), 1, () => 1) }, from: dayOf(2027, 1, 1) }; for (const s of ['NH', 'RI', 'ME', 'ID', 'WV', 'MT', 'NM', 'NE', 'NV', 'KS', 'IA', 'UT']) {
    const st = stOf(s), n = u.geo.cd.n[st]; u.geo.nx.cd = redraw(u, 2028, st, n - 1, (d) => Math.max(1, d - 1)); u.vv++; const L = heldBy(u, `H:${s}-1`, E), H = L.map((x) => holder(u, x)!); if (L.length < 2 || !H.every((x) => isReal(x.h))) continue; seen++; for (const r of u.el.races.slice()) if (r.of === `H:${s}-1`) u.el.races.splice(u.el.races.indexOf(r), 1);
    const r = open(v, `H:${s}-1`, E, { force: 1 })!, may = H.filter((x) => realCanRun(v, x.h, x.of) && !realLeaves(v, x.h, x.of, termStart(v, x.of, E))).map((x) => x.h).sort(); assert.deepEqual(r.c.filter((c) => isReal(c.p)).map((c) => c.p).sort(), may, s); for (const c of r.c) if (isReal(c.p)) assert.equal(c.inc, 1); if (may.length === 2) met++;
  }
  assert.ok(seen >= 5 && met >= 1, `${seen} ${met}`);
  // két kitalált hivatalban lévő két pártból: a verseny után mindkettő pályáján ott az eredmény, akármelyikük győz
  const wins = ['USA-0', 'USA-1'].map((first) => { const w = at('2027-02'), us = w.us!, a = fictional(w, 'H:NH-1'), b = fictional(w, 'H:NH-2'); for (const [p, id] of [[a, first], [b, first === 'USA-0' ? 'USA-1' : 'USA-0']]) { const q = person(us, p)!; us.fed.hou.find((x) => x.h === p)!.p = id; q.p = id; delete q.cu; q.b = 1985; } us.sv++; clear(w, a, b);
  us.geo.nx = { cd: redraw(us, 2028, stOf('NH'), 1, () => 1), from: dayOf(2027, 1, 1) }; us.vv++; const r = open(w, 'H:NH-1', E)!; assert.ok(r, 'két hivatalban lévő találkozása mindig követett verseny'); assert.deepEqual(r.c.filter((c) => c.inc).map((c) => c.p).sort(), [a, b].sort());
  for (const c of r.c.slice()) if (!c.inc) withdraw(w, r, c.p, ['próba 1']); w.day = E; const x = decide(w, r, 'gen')!; conclude(w, r, x); const lost = x.w === a ? b : a; assert.equal(x.inc, 'w'); assert.equal(x.flip, undefined, 'a győztes a maga helyét tartja meg'); assert.ok(stations(us, x.w).some((s) => 'RE'.includes(s[1]) && s[0] === E)); assert.ok(stations(us, lost).some((s) => s[1] === 'D' && s[0] === E)); assert.ok(us.log.e.some((e) => e.a?.[0] === lost && /alulmaradt a választáson/.test(e.t))); return x.w === a ? 1 : 2; }); assert.deepEqual([...wins].sort(), [1, 2]);
  // tömeges eldöntés: az első képviselő máshová indul, a hivatalban lévő a második
  const z = at('2027-02'), y = z.us!, c1 = fictional(z, 'H:NH-1'), c2 = fictional(z, 'H:NH-2'); person(y, c2)!.b = 1985; clear(z, c1, c2); y.geo.nx = { cd: redraw(y, 2028, stOf('NH'), 1, () => 1), from: dayOf(2027, 1, 1) }; y.vv++; const g = open(z, 'S:NH-3', E, { force: 1 })!; clear(z, c1, c2); g.c = g.c.filter((c) => c.p !== c1 && c.p !== c2); enter(z, g, c1, person(y, c1)!.p);
  z.day = E; const row = { of: 'H:NH-1', u: 'cd:NH-1', ch: y.par.find((p) => p.id === person(y, c2)!.p)!.ch, y: 2026, o: '?', at: heirAt(z, 'H:NH-1', E) }; assert.equal(row.at, 'H:NH-2'); const out = batch(z, [row], { day: E, kind: 'mid', partisan: true })[0]; assert.equal(out.ran, 1); settle(z, row, { ...out, k: 'hold', ch: row.ch }, E); assert.equal(electOf(y, 'H:NH-1')!.h, c2);
});

test('B2: hivatalba lépésre váró személy a saját helyéért sem indul újra; az aznap megnyílt verseny jelöltje a nap későbbi döntéseiben már foglalt', () => {
  const w = at('2027-02'), us = w.us!, E = electionDay(2028), of = 'H:NM-3', a = fictional(w, of); person(us, a)!.b = 1985; clear(w, a); assert.equal(incumbentRuns(w, of, E).runs, true); us.nx.push({ d: E + 90, of: 'LG:NM', h: a, p: person(us, a)!.p, by: 'app', src: 'sim' }); us.sv++; assert.equal(incumbentRuns(w, of, E).runs, false); us.nx.pop(); us.sv++;
  // a várományosok közül egyetlen alkalmas marad; a napi jelöltforrás a versenye megnyílása előtt épül fel
  const st = stOf('NM'), pa = 'USA-0', one = create(w, { st, party: pa, key: 'váromány@próba', b: 1980 })!; one.car = [[w.day - 900, 'E', 'SU:NM-2']]; for (const p of Object.values(us.ppl.a)) if (p.id !== one.id && p.st === st && p.p === pa && p.of === undefined && p.out === undefined && p.dead === undefined) p.out = w.day;
  const before = JSON.stringify(w), n = 60, got = emerge(w, 'S:NM-2', pa, n, w.day); assert.ok(got.includes(one.id), 'az alkalmas várományos sorra kerül'); const v = JSON.parse(before) as World; usLoad(v); const x = v.us!; emerge(v, 'S:AZ-1', pa, 1, v.day); // a napi forrás felépül
  const r = open(v, 'S:NM-1', electionDay(2030), { force: 1 })!; r.c = r.c.filter((c) => c.pa !== pa); enter(v, r, one.id, pa); assert.ok(!emerge(v, 'S:NM-2', pa, n, v.day).includes(one.id), 'aki aznap jelölt lett, nem kerül másik versenybe'); assert.ok(x.el.races.includes(r));
});

test('B3, B4, B7: tagállam felvétele után az ellenőrzők a korábbi összesítéseket és küldötti eredményeket elfogadják, az egységes kormányzás jele számolt, a többség nincs rögzítve', () => {
  const w = at('2029-02'), us = w.us!, pr = stOf('PR'); assert.deepEqual(validate(w), []); us.evo.adm = us.evo.adm.filter((a) => a.st !== pr); us.el.cal = us.el.cal.filter((c) => !c[2].startsWith('adm:PR')); us.evo.adm.push({ st: pr, d0: w.day - 900, stg: 'act', due: w.day, why: ['próba 1'] });
  us.el.res.push({ d: electionDay(2028), of: 'D:PR', lv: 'F', st: pr, w: 'f1', wp: 'USA-0', sh: [['USA-0', 1]], m: 1, to: 0.4, inc: 'o', why: ['próba 1'] });
  run('due:rat', w, 'adm:PR:in'); assert.equal(us.st[pr].k, 'state'); assert.equal(us.fed.hou.length, 436); assert.deepEqual(validate(w), []); const G = us.st[pr].off.G, C = us.st[pr].leg; assert.equal(us.x?.seats?.ctl?.['PR/U'], undefined);
  assert.equal(us.st[pr].tri, C.length > 0 && C.every((c) => c.ctl.length === 1 && c.ctl[0] === G.p) ? G.p : ''); assert.equal(us.x!['elect-federal']!.sz!.at(-1)![1], 435);
  us.el.hist.find((c) => c.y === 2028)!.h!['USA-0']--; assert.ok(validate(w).some((m) => /2028: 434 képviselőházi hely/.test(m)), 'a hibás összesítést továbbra is jelzi');
});

test('B5: a beiktatásig eldöntetlen választás után a Képviselőház hetente újra szavaz; döntéskor az elnök aznap hivatalba lép, az ügyvezető visszalép', () => {
  const w = at('2028-11'), us = w.us!, S = us.fed.hou, top = us.env.top; to(w, dayOf(2029, 1, 5)); const e = us.el.ec!, x = us.x!['elect-federal']!;
  // szerkesztett patthelyzet: egyenlő elektorszám, és a tagállami küldöttségek fele-fele arányban
  const half = (n: number): void => { let i = 0; us.st.forEach((u, st) => { if (u.k !== 'state') return; const p = top[i++ < n ? 0 : 1]; for (const s of S) if (s.st === st) s.p = p; }); us.sv++; }, keep = S.map((s) => s.p);
  e.ev = { [top[0]]: 269, [top[1]]: 269 }; us.nx = us.nx.filter((n) => n.of !== 'P' && n.of !== 'VP'); delete e.win; delete x.vp; e.stg = 'cont'; us.sv++; for (const s of us.fed.sen) s.p = top[0]; us.el.cal = us.el.cal.filter((c) => c[1] !== 'eccount'); half(25); /* már az első forduló előtt: a valódi összetétel dönthetne */ run('due:contingent', w, '2028', dayOf(2029, 1, 6)); half(25); us.el.cal = us.el.cal.filter((c) => c[1] !== 'contingent'); us.el.cal.push([w.day + 2, 'contingent', '2028']); us.el.cal.sort((a, b) => a[0] - b[0]);
  assert.equal(x.vp, top[0]); const inaug = inaugurationDay(w, 2029), log: number[] = []; while (w.day < inaug + 30) { if (us.el.cal.some((c) => c[0] === w.day + 1 && c[1] === 'contingent')) log.push(w.day + 1); labStep(w); }
  assert.equal(e.stg, 'cont'); assert.equal(presidency(us), 'acting'); const acting = us.fed.pres.h; assert.ok(us.evo.cr || us.x!.evolution!.wait.length || us.evo.h.some((h) => h.k === 'crisis')); const late = log.filter((d) => d > inaug); assert.ok(late.length >= 3); for (let i = 1; i < late.length; i++) assert.ok(late[i] - late[i - 1] >= 7, 'legfeljebb hetente');
  assert.equal(us.fed.vp.h, '', 'a megválasztott alelnök ügyvezető elnök'); half(26); const next = us.el.cal.find((c) => c[1] === 'contingent')![0]; to(w, next);
  assert.equal(e.stg, 'done'); assert.equal(e.win, top[0]); assert.equal(us.fed.pres.h, e.tk.find((t) => t.pa === top[0])!.p); assert.equal(us.fed.pres.since, w.day); assert.equal(presidency(us), 'full'); assert.equal(us.fed.vp.h, acting, 'az ügyvezető elnök visszatér az alelnöki tisztségbe'); assert.equal(us.fed.term.from, inaug);
  assert.ok(us.log.e.some((q) => q.d === w.day && q.k === 'inaug' && /ügyvezető elnök megbízatása véget ért/.test(q.t))); assert.equal(us.x!.executive!.adm.h, us.fed.pres.h); S.forEach((s, i) => { s.p = keep[i]; });
});

test('B5: ha a Szenátus sem választ alelnököt, a sorrend szerinti (akár valós) ügyvezető elnök szolgál, és a később megválasztott elnöknek adja át a helyét', () => {
  const w = at('2028-11'), us = w.us!, top = us.env.top; to(w, dayOf(2029, 1, 5)); const e = us.el.ec!, x = us.x!['elect-federal']!, keep = us.fed.hou.map((s) => s.p);
  const half = (n: number): void => { let i = 0; us.st.forEach((u, st) => { if (u.k !== 'state') return; const p = top[i++ < n ? 0 : 1]; for (const s of us.fed.hou) if (s.st === st) s.p = p; }); us.sv++; };
  e.ev = { [top[0]]: 269, [top[1]]: 269 }; us.nx = us.nx.filter((n) => n.of !== 'P' && n.of !== 'VP'); delete e.win; delete x.vp; e.stg = 'cont'; us.fed.sen.forEach((s, i) => { s.p = top[i % 2]; }); half(25); us.el.cal = us.el.cal.filter((c) => c[1] !== 'eccount' && c[1] !== 'contingent'); us.el.cal.push([w.day + 13, 'contingent', '2028']); us.el.cal.sort((a, b) => a[0] - b[0]);
  // a házelnök itt valós képviselő: a hivatali sorrend a zárt eseménylista megengedett eleme
  const spk = us.fed.hou.map((s) => s.h).find(isReal)!; us.fed.lead.spk = spk; us.x!.congress!.lead.spk = { p: us.fed.hou.find((s) => s.h === spk)!.p, s: 'pend', d: w.day }; const own = keep[us.fed.hou.findIndex((s) => s.h === spk)];
  const inaug = inaugurationDay(w, 2029); while (w.day < inaug - 1) labStep(w); us.fed.hou.find((s) => s.h === spk)!.p = own; labStep(w); assert.equal(us.fed.pres.h, spk); assert.equal(us.fed.pres.act, 1); assert.equal(us.fed.vp.h, '');
  half(26); to(w, us.el.cal.find((c) => c[1] === 'contingent')![0]); assert.equal(e.win, top[0]); assert.equal(presidency(us), 'full'); assert.ok(isFict(us.fed.pres.h)); assert.equal(us.fed.pres.h, e.tk.find((t) => t.pa === top[0])!.p);
  assert.deepEqual(us.ppl.r[spk].car.slice(-2).map((s) => [s[1], s[2]]), [['S', 'P'], ['T', 'P']]); assert.equal(us.log.bad, 0);
});

test('B5: a beiktatás után a Szenátus által megválasztott alelnök veszi át az ügyvezetői megbízatást a sorrendben hátrébb állótól; az elnök megválasztásakor visszatér az alelnöki tisztségbe', () => {
  const w = at('2028-11'), us = w.us!, top = us.env.top; to(w, dayOf(2029, 1, 5)); const e = us.el.ec!, x = us.x!['elect-federal']!;
  const half = (n: number): void => { let i = 0; us.st.forEach((u, st) => { if (u.k !== 'state') return; const p = top[i++ < n ? 0 : 1]; for (const s of us.fed.hou) if (s.st === st && s.h !== spk) s.p = p; }); us.sv++; };
  const spk = us.fed.hou.map((s) => s.h).find(isReal)!; us.fed.lead.spk = spk; us.x!.congress!.lead.spk = { p: us.fed.hou.find((s) => s.h === spk)!.p, s: 'pend', d: w.day };
  e.ev = { [top[0]]: 269, [top[1]]: 269 }; us.nx = us.nx.filter((n) => n.of !== 'P' && n.of !== 'VP'); delete e.win; delete x.vp; e.stg = 'cont'; us.fed.sen.forEach((s, i) => { s.p = top[i % 2]; }); half(25); us.el.cal = us.el.cal.filter((c) => c[1] !== 'eccount' && c[1] !== 'contingent'); us.el.cal.push([w.day + 13, 'contingent', '2028']); us.el.cal.sort((a, b) => a[0] - b[0]);
  const inaug = inaugurationDay(w, 2029); while (w.day < inaug) labStep(w); assert.equal(us.fed.pres.h, spk); assert.equal(us.fed.pres.act, 1);
  us.fed.sen.forEach((s) => { s.p = top[0]; }); half(25); to(w, us.el.cal.find((c) => c[1] === 'contingent')![0]); const vp = e.tk.find((t) => t.pa === top[0])!.vp; assert.equal(e.stg, 'cont'); assert.equal(x.vp, top[0]);
  assert.equal(us.fed.pres.h, vp, 'az alelnök aznap ügyvezető elnök'); assert.equal(us.fed.pres.act, 1); assert.equal(us.fed.pres.until, us.fed.term.until); assert.equal(us.fed.vp.h, ''); assert.equal(presidency(us), 'acting'); assert.deepEqual(us.ppl.r[spk].car.slice(-2).map((s) => [s[1], s[2]]), [['S', 'P'], ['T', 'P']]); assert.equal(us.log.bad, 0); assert.deepEqual(validate(w).filter((m) => m.startsWith('executive')), []);
  const e1 = us.log.e.filter((q) => q.d === w.day && q.a?.[0] === spk); assert.equal(e1.length, 1); assert.match(e1[0].t, /^\{p0\} megbízatása lejárt/); half(26); to(w, us.el.cal.find((c) => c[1] === 'contingent')![0]); assert.equal(presidency(us), 'full'); assert.equal(us.fed.pres.h, e.tk.find((t) => t.pa === top[0])!.p); assert.equal(us.fed.vp.h, vp);
});

test('B6: az alkotmányba foglalás az adatcsomag értékével egyező szabálynál is megmarad, betöltés után is', () => {
  const w = at('2027-02'), us = w.us!, st = stOf('OH'), doc = stRule(w, st, 'red.cong'), alt = doc === 'c' ? 'l' : 'c', until = w.day + 9000; setRule(w, st, 'red.cong', alt, ['próba 1']); assert.equal(us.st[st].lock?.['red.cong'], undefined);
  setRule(w, st, 'red.cong', doc, ['próba 1'], { lock: until }); assert.equal(us.st[st].ru['red.cong'], undefined); assert.equal(us.st[st].lock?.['red.cong'], until); assert.deepEqual(validate(w), []); const v = JSON.parse(JSON.stringify(w)) as World; usLoad(v); assert.equal(JSON.stringify(v.us), JSON.stringify(us));
  assert.equal(ballot(v, { st, k: 'ref', t: 'próba', day: electionDay(2028), rule: ['red.cong', alt], by: 'leg', need: 0, why: ['próba 1'] }), null, 'egyszerű törvénnyel nem változtatható'); setRule(v, st, 'red.cong', alt, ['próba 1']); assert.equal(v.us!.st[st].lock?.['red.cong'], undefined, 'más értékre váltva a zár nélküli döntés a zárat is feloldja');
});

test('B8: a feszült iskolakörzetekben többen cserélődnek a testületben', () => {
  const turn = (ten: number): number => { const w = at('2027-02'), us = w.us!, day = dayOf(2027, 4, 6), n = us.loc.sb.ten.length / 2, sc = schoolCol('st'); us.loc.sb.ten = fillQ('sb.ten', n, ten); us.loc.sb.y = encYear(2023).repeat(us.loc.sb.p.length); w.day = day; const y0 = us.loc.sb.y; let k = 0, c = 0; for (const s of ['IL', 'MO', 'OK', 'WI']) run('due:local', w, s); for (let i = 0; i < n; i++) if (['IL', 'MO', 'OK', 'WI'].includes(USPS[sc[i]])) for (let j = schoolOffset(i); j < schoolOffset(i + 1); j++) { k++; if (yearAt(us.loc.sb.y, j) !== yearAt(y0, j)) c++; } return c / k; };
  const calm = turn(0.39), hot = turn(0.95); assert.ok(hot > calm + 0.03, `${calm} → ${hot}`); assert.equal(turn(0.1), calm, 'a küszöb alatt nincs többlet');
});

test('B12: a ritka és a sűrű tárolás ugyanazt a beosztást adja, és a ritka töredék méretű', () => {
  const w = at('2027-02'), us = w.us!, nf = faceCount(), st = stOf('OH'), f = facesOf('st', st), of = new Array<number>(nf).fill(1), o2 = new Array<string>(nf).fill('~~'), fr = new Float64Array(nf); for (let i = 0; i < f.length; i++) of[f[i]] = 1 + (i % 3); o2[f[0]] = enc2([2]); fr[f[0]] = 20 / 63; o2[f[4]] = enc2([3]); fr[f[4]] = 5 / 63;
  const n = us.geo.cd.n.slice(); n[st] = 3; const dense: UsPlan = { y: 2030, base: 0, n, by: {}, of: enc2(of), o2: o2.join(''), fr: encQ('plan.fr', fr) }, sparse: UsPlan = { y: 2030, base: 0, n, by: {}, of: enc2(of), sp: packSplits(splitsOf(dense)) };
  assert.deepEqual(splitsOf(sparse), [[f[0], 2, 20], [f[4], 3, 5]]); const a = faceMap(us, dense, st), b = faceMap(us, sparse, st); assert.deepEqual(b.d1, a.d1); assert.deepEqual(b.d2, a.d2); assert.deepEqual(b.f2, a.f2); assert.ok(JSON.stringify(sparse).length < 0.45 * JSON.stringify(dense).length);
});

test('B13: az elnöki rendelet külön naplófajta', () => { const w = at('2027-02'), us = w.us!; applyPolicy(w, 5, us.fed.pol[5] + 0.03, 'eo', ['próba 1']); assert.equal(us.log.e.at(-1)!.k, 'eo'); applyPolicy(w, 5, us.fed.pol[5] - 0.03, 'law', ['próba 1']); assert.equal(us.log.e.at(-1)!.k, 'law'); });

test('B15: a törvénnyel módosított választási rend a futó választás után lép hatályba; a Bíróság létszáma az elfogadás napján', () => {
  const w = at('2027-02'), us = w.us!, pass = (key: string, v: string | number): UsMeasure => { const m: UsMeasure = { id: 'm9' + key, k: 'rule', t: 'próba', by: 'USA-0', ch: 'H', wt: 0.7, d0: w.day, st: 'done', due: w.day, d1: w.day, res: 'law', why: ['próba 1'], rule: [key, v] }; us.fed.done.push(m); assert.equal(measure(us, m.id), m); run('law', w, m.id); return m; };
  w.day = dayOf(2028, 5, 2); pass('house.sys', 'rcv'); assert.equal(fedRule(w, 'house.sys'), 'smd'); const day = us.el.cal.find((c) => c[1] === 'rat' && c[2] === 'rule:house.sys')![0]; assert.ok(day > electionDay(2028) && day < dayOf(2029, 3, 1)); w.day = day; us.el.cal = us.el.cal.filter((c) => c[2] !== 'rule:house.sys'); run('due:rat', w, 'rule:house.sys'); assert.equal(fedRule(w, 'house.sys'), 'rcv');
  pass('scotus.size', 11); assert.equal(fedRule(w, 'scotus.size'), 11);
});

test('B19: a népszavazati megállapodás kérdésének saját támogatói képe van, és nem szerepel a tagállami reformok között', () => {
  assert.ok(!REFORMS.some((r) => r.key === 'npv')); const w = at('2027-02'), sup = (s: string): number => { const b = ballot(w, { st: stOf(s), k: 'init', t: 'csatlakozás az országos népszavazati megállapodáshoz', day: electionDay(2028), rule: ['npv', 1], by: 'mozgalom', need: 0.5, why: ['próba 1'] }); return b ? b.sup : NaN; };
  const S = ['AZ', 'MI', 'OH', 'ID', 'UT', 'NV', 'AR', 'OK'].map(sup).filter((x) => x === x); assert.ok(S.length >= 4); const m = S.reduce((a, b) => a + b, 0) / S.length; assert.ok(m > 0.47 && m < 0.62, String(m));
});

test('B21: az egység jogállását és a tagállammá válás napját csak a gyökér felépítése és az evolution.ts írja', () => {
  const dir = new URL('../src/usa/', import.meta.url), writers = readdirSync(dir).filter((f) => f.endsWith('.ts') && /\bu\.adm = |st\[[^\]]+\]\.adm = |\bu\.k = '|st\[[^\]]+\]\.k = '/.test(readFileSync(new URL(f, dir), 'utf8'))); assert.deepEqual(writers, ['evolution.ts']);
});

