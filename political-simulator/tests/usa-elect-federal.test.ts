/** Szövetségi választások: elektori kollégium, a Kongresszus választása, megüresedések és kinevezések, összesítések, valós személyek védelme, determinizmus. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, iso } from '../src/core/calendar.ts';
import { initUs } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { validate } from '../src/usa/check.ts';
import { setStrict } from '../src/usa/guard.ts';
import { heldBy } from '../src/usa/race.ts';
import { resetQueue, run } from '../src/usa/hooks.ts';
import { isReal } from '../src/usa/log.ts';
import { DC, OF, USPS, stOf } from '../src/usa/office.ts';
import { congressStart, electionDay, inaugurationDay, nextRegular, ruleLabelOf, ruleOk, setRule } from '../src/usa/rules.ts';
import { electOf, holder, seat, stations, tallyFed, vacate } from '../src/usa/seats.ts';
import { create, person } from '../src/usa/people.ts';
import { fillQ } from '../src/usa/cols.ts';
import { enc2 } from '../src/usa/util.ts';
import { faceMap } from '../src/usa/plan.ts';
import { faceCount, facesOf } from '../src/usa/data.ts';
import type { UsEcProcess, UsPlan } from '../src/usa/types.ts';
import { allotElectors, college, compact, cycleFor, cycleOf, federalControl, isPresYear, lastCycle, midtermLoss, senateClass } from '../src/usa/elect-federal.ts';

setStrict(true);
const fresh = (seed = 'usa-ef'): World => { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); return w; };
const until = (w: World, day: number, each?: (w: World) => void): void => { while (w.day < day) { labStep(w); if (each) each(w); } };
const sum = (o: Record<string, number> | undefined): number => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
const clone = (w: World): World => JSON.parse(JSON.stringify(w)) as World;
const D = 'USA-0', R = 'USA-1', L = 'USA-L';

test('elektorok elosztása: a győztes mindent visz, körzetenkénti és arányos rend', () => {
  assert.deepEqual(allotElectors('w', 10, [0.3, 0.45, 0.25]), [0, 10, 0]);
  assert.deepEqual(allotElectors('d', 5, [0.52, 0.48], [[0.6, 0.4], [0.45, 0.55], [0.55, 0.45]]), [4, 1]);
  assert.deepEqual(allotElectors('d', 4, [0.49, 0.51], [[0.6, 0.4], [0.4, 0.6]]), [1, 3]);
  assert.deepEqual(allotElectors('p', 10, [0.52, 0.45, 0.03]), [5, 5, 0]); // a 3%-os jelölt a küszöb alatt marad
  assert.deepEqual(allotElectors('p', 11, [0.5, 0.3, 0.2]), [6, 3, 2]);
  assert.ok(ruleOk(4, 'ec.alloc', 'p') && !ruleOk(4, 'ec.alloc', 'q'), 'az arányos elosztás a szimulációban felvehető szabályérték'); assert.match(ruleLabelOf(4, 'ec.alloc', 'p').v!, /arányos/);
  assert.deepEqual(allotElectors('d', 3, [0.6, 0.4]), [3, 0]); // körzeti adat nélkül az egység győztese kap mindent
  assert.deepEqual(allotElectors('w', 0, [0.6, 0.4]), [0, 0]);
});

test('szenátusi osztályok és elnökválasztási évek a dokumentált rend szerint', () => {
  const w = fresh();
  for (let y = 2028; y <= 2050; y += 2) for (const s of w.us!.fed.sen) assert.equal(nextRegular(w, OF.sen(s.st, s.cl), electionDay(y) - 1) === electionDay(y), s.cl === senateClass(y), `${y}/${s.cl}`);
  assert.deepEqual([2027, 2028, 2029, 2030, 2032].map((y) => isPresYear(w, y)), [false, true, false, false, true]);
});

test('a naptár a kezdőnapon: a 2028-as választás és az elektori lánc törvényes napjai', () => {
  const w = fresh(), at = (k: string, key: string): string => { const d = w.us!.el.cal.find((c) => c[1] === k && c[2] === key); return d ? iso(d[0]) : ''; };
  assert.equal(at('gen', '2028'), '2028-11-07'); assert.equal(at('cert', 'ec:2028'), '2028-12-13'); assert.equal(at('ecmeet', '2028'), '2028-12-19'); assert.equal(at('eccount', '2028'), '2029-01-06');
  assert.ok(w.us!.el.cal.every((c) => c[0] >= w.day));
});

test('elektori kollégium és népszavazati megállapodás: létszám, hatályba lépés, a választási évi zárlat', () => {
  const w = fresh(), us = w.us!; assert.deepEqual(college(w), { n: 538, need: 270 });
  const c = compact(w); assert.equal(c.ev, 222); assert.equal(c.on, false); assert.equal(c.st.length, 19); assert.ok(c.st.includes(DC));
  for (const s of ['TX', 'PA']) setRule(w, stOf(s), 'npv', 1, ['teszt: elfogadott törvény'], { quiet: 1 });
  assert.equal(compact(w).ev, 222 + 40 + 19); assert.equal(compact(w).on, true);
  // az elnökválasztás évének július 20-a utáni kilépés arra a választásra már nem hat
  w.day = dayOf(2028, 9, 1); setRule(w, stOf('TX'), 'npv', 0, ['teszt: visszavont törvény'], { quiet: 1 }); setRule(w, stOf('CA'), 'npv', 0, ['teszt: visszavont törvény'], { quiet: 1 });
  assert.ok(compact(w).st.includes(stOf('CA'))); w.day = dayOf(2029, 2, 1); assert.ok(!compact(w).st.includes(stOf('CA')));
  assert.equal(us.log.bad, 0);
});

test('új beosztás: az elfogadott mandátumelosztás már a következő választásra érvényes', () => {
  const w = fresh(), us = w.us!; until(w, dayOf(2027, 1, 5));
  const n = us.geo.cd.n.slice(), a = stOf('TX'), b = stOf('CA'); n[a]++; n[b]--; us.geo.nx = { cd: { ...us.geo.cd, n } as UsPlan, from: dayOf(2027, 6, 1) }; us.st.forEach((u, i) => { if (n[i] !== us.geo.cd.n[i]) { u.evN = n[i] + 2; u.hsN = n[i]; } });
  assert.equal(college(w).n, 538); setRule(w, a, 'npv', 1, ['teszt'], { quiet: 1 }); const before = compact(w).ev; w.day = dayOf(2027, 7, 1); assert.equal(compact(w).ev, before); // +1 és −1: mindkettő tag
  assert.equal(college(w).n, 538);
});

/** Elektori eljárás kézzel összeállított háromszereplős állása a beiktatás előtti napokra. */
function split(w: World, stg: UsEcProcess['stg'], ev: Record<string, number>): UsEcProcess {
  const us = w.us!, mk = (pa: string, of: string): string => create(w, { st: 4, party: pa, key: `${of}@2028:teszt:${pa}` })!.id;
  const tk = [D, R, L].map((pa) => ({ pa, p: mk(pa, 'P'), vp: mk(pa, 'VP') }));
  const e: UsEcProcess = { y: 2028, d: electionDay(2028), stg, tk, ev: { ...ev }, pv: { [D]: 0.44, [R]: 0.4, [L]: 0.16 }, stv: us.st.map((u) => (u.k === 'terr' ? ['', 0] : [R, 0.05])), why: ['teszt'] };
  us.el.ec = e; return e;
}
const chain = (w: World, kind: 'cert' | 'ecmeet' | 'eccount' | 'contingent', key: string, day: number): void => { resetQueue(); w.day = day; run(`due:${kind}`, w, key, day); };

test('elektori többség hiányában a Képviselőház tagállami küldöttségei döntenek', () => {
  const w = fresh('usa-ef-cont'), us = w.us!; until(w, dayOf(2027, 1, 20)); w.day = dayOf(2028, 12, 20); us.nx = []; us.el.cal = [];
  const e = split(w, 'meet', { [D]: 240, [R]: 230, [L]: 68 });
  chain(w, 'eccount', '2028', dayOf(2029, 1, 6)); assert.equal(e.stg, 'cont');
  let n = 0; for (;;) { const c = us.el.cal.find((d) => d[1] === 'contingent'); if (!c || n++ > 12) break; us.el.cal = us.el.cal.filter((d) => d !== c); chain(w, 'contingent', '2028', c[0]); }
  if ((e.stg as string) === 'done') {
    // a győztes mögött a tagállami küldöttségek többsége áll
    const lead: Record<string, number> = {}; for (const u of us.st) if (u.k === 'state') { const k: Record<string, number> = {}; for (const s of us.fed.hou) if (USPS[s.st] === u.id && s.h) k[s.p] = (k[s.p] ?? 0) + 1; const o = Object.keys(k).sort((a, b) => k[b] - k[a]); if (k[o[0]] !== k[o[1]]) lead[o[0]] = (lead[o[0]] ?? 0) + 1; }
    assert.ok(lead[e.win!] >= 20, JSON.stringify(lead)); const p = electOf(us, 'P')!; assert.equal(p.p, e.win); assert.equal(p.d, inaugurationDay(w, 2029)); assert.ok(!isReal(p.h));
  } else assert.equal(us.x!['elect-federal']!.vp !== undefined || w.day >= inaugurationDay(w, 2029) - 2, true);
  // az alelnökről a Szenátus dönt a két legtöbb elektort szerző jelölt közül
  const vp = electOf(us, 'VP'); if (vp) assert.ok([D, R].includes(vp.p)); assert.equal(us.log.bad, 0);
});

test('hitelesítés: a vitatott tagállam újraszámlálása csak a számlálási hibán belüli különbségnél fordíthat', () => {
  let turned = 0; const w = fresh('usa-ef-rc'), us = w.us!, fl = stOf('FL');
  for (let k = 0; k < 40; k++) {
    us.el.cal = []; w.day = dayOf(2028, 12, 13); us.seed = 'rc' + k; const e = split(w, 'count', { [D]: 270 - 30, [R]: 298 }); const wide = k % 2 === 0;
    us.x!['elect-federal'] = { ap: {}, rc: [[fl, R, D, wide ? 0.004 : 0.0001]] }; chain(w, 'cert', 'ec:2028', w.day); assert.equal(e.stg, 'cert'); assert.equal(sum(e.ev), 538);
    if (e.stv[fl][0] === D) { turned++; assert.ok(!wide, 'nagy különbség nem fordulhat'); assert.equal(e.ev[D], 270); }
  }
  assert.ok(turned > 0 && turned < 15, String(turned));
});

/** Egy közös futás a 2029. évi beiktatás utánig: a lassú lépések egyszer futnak le. */
const snap: Record<string, string> = {}, wrong: string[] = [], held: string[] = [], tks: string[] = [];
let RUN: World | null = null;
const main = (): World => {
  if (RUN) return RUN; const w = fresh('usa-ef-main'), us = w.us!, marks: [string, number][] = [['jan', dayOf(2027, 1, 20)], ['mar', dayOf(2027, 3, 15)], ['nov27', dayOf(2027, 11, 20)], ['elect', electionDay(2028)], ['done', dayOf(2029, 1, 25)], ['mid', dayOf(2031, 1, 10)]];
  for (const [k, d] of marks) { until(w, d, () => { const e = us.el.cal[0]; if (e && e[0] === w.day + 1 && ['gen', 'special', 'cert', 'eccount', 'term'].includes(e[1])) wrong.push(...validate(w)); }); wrong.push(...validate(w)); if (us.el.ec) for (const t of us.el.ec.tk) tks.push(t.p, t.vp); for (const s of us.fed.sen) if (s.app) held.push(OF.sen(s.st, s.cl) + '|' + s.h); snap[k] = JSON.stringify(w); }
  return (RUN = w);
};
const at = (k: string): World => { main(); return JSON.parse(snap[k]) as World; };

test('megüresedések 2027 januárjában: a dokumentált kinevezett és a szabály szerint betöltendő hely', () => {
  main(); assert.deepEqual(wrong, []);
  const jan = at('jan').us!, mn = jan.fed.sen.find((s) => s.st === stOf('MN') && s.cl === 1)!, tn = jan.fed.sen.find((s) => s.st === stOf('TN') && s.cl === 1)!;
  // Minnesota: a dokumentált kinevezett ül a helyen, a dokumentált időközi választás napja a naptárban
  assert.ok(isReal(mn.h)); assert.equal(mn.app, 1); assert.equal(iso(mn.sp!), '2027-11-02'); assert.ok(jan.el.cal.some((c) => c[1] === 'special' && c[2] === 'S:MN-1' && c[0] === mn.sp));
  // Tennessee: az utód nem dokumentált – kinevezés vár, időközi választás a következő általános választáson
  assert.equal(tn.h, ''); assert.ok(jan.x!['elect-federal']!.ap['S:TN-1'] > dayOf(2027, 1, 16)); assert.equal(tn.sp, electionDay(2028));
  const m = at('mar'), us = m.us!, t2 = us.fed.sen.find((s) => s.st === stOf('TN') && s.cl === 1)!, p = person(us, t2.h)!;
  assert.ok(p, 'kitalált kinevezett'); assert.equal(t2.app, 1); assert.equal(t2.p, us.st[stOf('TN')].off.G.p); assert.ok(p.car.some((c) => c[1] === 'A' && c[2] === 'S:TN-1')); assert.deepEqual(us.x!['elect-federal']!.ap, {});
  for (const h of held) if (!h.startsWith('S:MN-1') && !h.startsWith('S:SC-2')) assert.ok(!isReal(h.split('|')[1]), h);
});

test('időközi választások: a minnesotai szenátusi és képviselői hely, az utódok a hitelesítés után lépnek hivatalba', () => {
  const us = at('nov27').us!, h = us.fed.hou.find((s) => s.st === stOf('MN') && s.d === 3)!; assert.ok(person(us, h.h), 'a képviselői helyet kitalált személy nyerte'); assert.equal(h.sp, undefined);
  const r = us.el.res.find((x) => x.of === 'S:MN-1')!; assert.ok(r && r.sp === 1); assert.equal(us.fed.hou.filter((s) => !s.h).length, 0);
});

test('a választás napja: összesítés, jelöltpárok, elektorok, megyei és körzeti különbségek', () => {
  const w = at('elect'), us = w.us!, c = cycleOf(us, 2028)!, e = us.el.ec!;
  assert.equal(c.k, 'pres'); assert.equal(sum(c.h), 435); assert.equal(sum(c.s), 100); assert.equal(sum(c.ev), 538); assert.equal(sum(e.ev), 538); assert.ok(Math.abs(sum(c.hv) - 1) < 0.01 && Math.abs(sum(c.pv) - 1) < 0.01);
  assert.equal(e.stg, 'count'); assert.equal(e.stv.length, 56); assert.equal(c.stm!.length, 102); assert.equal(us.el.hm!.at(-1)!.m.length, 870); assert.ok(us.el.cm!.length > 6000); assert.ok(c.why!.length > 0 && c.why!.every((x) => /\d/.test(x)));
  assert.ok(c.to! > 0.45 && c.to! < 0.75); assert.ok(e.sev === undefined || Object.keys(e.sev).every((s) => ['ME', 'NE'].includes(USPS[Number(s)])));
  // a megválasztott Kongresszus egyetlen testületi tétellel várja a megalakulást; minden helynek van váró betöltője
  const d = congressStart(w, 2029); assert.equal(us.nx.filter((x) => x.d === d && x.of === 'B:cong').length, 1); assert.ok(us.nx.filter((x) => x.of.startsWith('H:')).length > 425);
  // valós személy csak a saját helyéért indulhatott: évtized közben újrarajzolt tagállamban ez az a körzet, amelybe a mostani körzete népességének legnagyobb része került (race.ts: heldBy)
  for (const x of us.nx) if (isReal(x.h)) assert.ok(heldBy(us, x.of, w.day).some((of) => holder(us, of)!.h === x.h), x.of);
});

test('hivatalba lépés: elnök, alelnök, új Kongresszus; elnökjelölt soha nem valós személy', () => {
  const w = at('done'), us = w.us!, e = us.el.ec!; assert.equal(e.stg, 'done'); assert.ok(tks.length > 0 && tks.every((p) => !isReal(p)));
  assert.equal(us.fed.pres.h, e.tk.find((t) => t.pa === e.win)!.p); assert.equal(us.fed.pres.p, e.win); assert.equal(us.fed.pres.since, inaugurationDay(w, 2029)); assert.equal(us.fed.vp.p, e.win); assert.equal(cycleOf(us, 2028)!.pw, us.fed.pres.h);
  assert.ok(stations(us, us.fed.pres.h).some((s) => s[1] === 'E' && s[2] === 'P')); const l = e.tk.find((t) => t.pa !== e.win)!; assert.ok(stations(us, l.p).some((s) => s[1] === 'D' && s[2] === 'P'));
  const t = tallyFed(us, 'H'), c = cycleOf(us, 2028)!; assert.equal(t.vac, 0); for (const k of Object.keys(c.h!)) assert.ok(Math.abs((t.seats[k] ?? 0) - c.h![k]) <= 1, k);
  const f = federalControl(us); assert.equal(f.pres, e.win); assert.equal(f.h.length <= 1, true); assert.equal(f.divided, !(f.h.includes(f.pres) && f.s.includes(f.pres)));
});

test('félidős választás: mérleg, összesítés, a sorrend és a korlát', () => {
  const w = at('mid'), us = w.us!, c = lastCycle(us, 'mid')!; assert.equal(c.y, 2030); assert.equal(sum(c.h), 435); assert.equal(sum(c.s), 100); assert.equal(c.ev, undefined);
  const p = us.x!['elect-federal']!.ml!.p; assert.equal(midtermLoss(us), (c.h![p] ?? 0) - (cycleOf(us, 2028)!.h![p] ?? 0)); assert.equal(c.inc!.length, 4); assert.ok(c.inc![1] <= c.inc![0]);
  for (let y = 2040; y < 2140; y++) cycleFor(w, y, electionDay(y), y % 2 ? 'odd' : 'mid'); assert.ok(us.el.hist.length <= 64); for (let i = 1; i < us.el.hist.length; i++) assert.ok(us.el.hist[i].d > us.el.hist[i - 1].d); assert.ok(cycleOf(us, 2139));
});

test('determinizmus: mentés utáni folytatás a választás napja előtt azonos', () => {
  const w = at('nov27'), a = clone(w); until(w, electionDay(2028) + 1); const b = clone(at('nov27')); until(b, electionDay(2028) - 1); const c = clone(b); until(c, electionDay(2028) + 1);
  assert.equal(JSON.stringify(c.us), JSON.stringify(w.us)); assert.notEqual(JSON.stringify(a.us), JSON.stringify(w.us));
});

test('szenátusi üresedés: kinevezés a tagállami szabály szerint (pártkötöttség, csak választás)', () => {
  const w = at('done'), us = w.us!; const put = (st: string): { of: string; p: string } => {
    const s = us.fed.sen.filter((x) => x.st === stOf(st)).sort((a, b) => Number(isReal(a.h)) - Number(isReal(b.h)))[0], of = OF.sen(s.st, s.cl);
    // próbához a helyet kitalált szenátor tölti be, aki lemond
    if (isReal(s.h)) { s.h = ''; s.vac = w.day; delete s.doc; us.sv++; const p = create(w, { st: s.st, party: s.p, key: of + '@próba' })!; seat(w, of, p.id, s.p, { by: 'app', why: ['próba: 1 hely'] }); }
    vacate(w, of, 'resign', { why: ['próba: 1 lemondás'] }); return { of, p: s.p };
  };
  const nc = put('NC'), wi = put('WI'), wa = put('WA'), x = us.x!['elect-federal']!;
  assert.ok(x.ap[nc.of] > w.day); assert.equal(x.ap[wi.of], undefined); assert.ok(x.ap[wa.of] > w.day);
  const sp = (of: string): number => us.fed.sen.find((s) => OF.sen(s.st, s.cl) === of)!.sp ?? 0; assert.ok(sp(wi.of) > w.day + 60 && sp(wi.of) < dayOf(2029, 12, 31)); assert.ok(sp(wa.of) < dayOf(2029, 12, 31));
  until(w, w.day + 45); assert.deepEqual(validate(w), []); const a = holder(us, nc.of)!; assert.ok(a.h && !isReal(a.h)); assert.equal(a.p, nc.p); assert.equal(holder(us, wa.of)!.p, us.st[stOf('WA')].off.G.p); assert.equal(holder(us, wi.of)!.h, '');
  let by: string | undefined; until(w, dayOf(2030, 1, 25), () => { const h = holder(us, wi.of)!; if (h.h) by ??= h.by; }); assert.deepEqual(validate(w), []); assert.equal(by, 'el', 'a helyet választás tölti be (a megválasztott később más hivatalba is távozhat)');
});

test('közvetlen elnökválasztás és hatályos megállapodás: az országos szavazás győztese lesz az elnök', () => {
  const w = at('nov27'), us = w.us!; until(w, electionDay(2028) - 1); const base = JSON.stringify(w);
  setRule(w, -1, 'ec.mode', 'npv', ['teszt: 1 módosítás'], { quiet: 1 }); until(w, dayOf(2028, 12, 14)); let e = us.el.ec!; const top = Object.keys(e.pv).sort((a, b) => e.pv[b] - e.pv[a])[0];
  assert.equal(e.stg, 'done'); assert.equal(e.win, top); assert.deepEqual(e.ev, {}); assert.equal(electOf(us, 'P')!.p, top); until(w, dayOf(2029, 1, 21)); assert.equal(us.fed.pres.p, top); assert.deepEqual(validate(w), []);
  const v = JSON.parse(base) as World; for (const s of ['TX', 'PA']) v.us!.st[stOf(s)].ru.npv = 1; until(v, electionDay(2028)); e = v.us!.el.ec!; const win = Object.keys(e.pv).sort((a, b) => e.pv[b] - e.pv[a])[0]; assert.ok(e.ev[win] >= 281, JSON.stringify(e.ev)); assert.match(e.why[0], /megállapodás/);
});

test('mandátumelosztás változása: a körzet tartós azonosítója szerint, a megszűnő hely nélkül', () => {
  const w = at('nov27'), us = w.us!, a = stOf('MT'), b = stOf('RI'), n = us.geo.cd.n.slice(); n[a] = 3; n[b] = 1;
  // egyszerű próbabeosztás: Montana lapjai sorban három körzetbe, Rhode Island egyetlen körzetbe kerül, a többi tagállam változatlan
  const of = new Array<number>(faceCount()).fill(1); for (let st = 0; st < 51; st++) { const f = facesOf('st', st), m = faceMap(us, us.geo.cd, st); for (let i = 0; i < f.length; i++) of[f[i]] = st === a ? 1 + Math.floor((3 * i) / f.length) : st === b ? 1 : m.d1[i]; }
  us.geo.nx = { cd: { y: 2028, base: 0, n, by: {}, of: enc2(of), o2: '~~'.repeat(of.length), fr: fillQ('plan.fr', of.length, 0) } as UsPlan, from: dayOf(2028, 1, 1) };
  us.st.forEach((u, i) => { u.hsN = n[i]; if (u.k === 'state') u.evN = n[i] + 2; }); us.el.cal.push([congressStart(w, 2029), 'plan', '2029']); us.el.cal.sort((x, y) => x[0] - y[0]);
  until(w, electionDay(2028)); const c = cycleOf(us, 2028)!; assert.equal(sum(c.h), 435); assert.equal(sum(us.el.ec!.ev), 538); assert.ok(electOf(us, 'H:MT-3')); assert.equal(electOf(us, 'H:RI-2'), undefined);
  until(w, dayOf(2029, 1, 8)); assert.equal(us.fed.hou.filter((s) => s.st === a).length, 3); assert.equal(us.fed.hou.filter((s) => s.st === b).length, 1); assert.ok(us.fed.hou.every((s) => !!s.h)); assert.equal(us.el.ec!.stg, 'done'); assert.deepEqual(validate(w), []);
});
