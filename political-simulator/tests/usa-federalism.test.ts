/**
 * Szövetségi–tagállami viszony (src/usa/federalism.ts): a konfliktus a szakpolitikai távolságból, a hatáskör vitatottságából és az ellentétes pártállásból nő; az ítéletek és a törvények a megfelelő irányba
 * mozdítják a mérleget; a mérleg új döntés nélkül visszatér; a viták az okukkal együtt megszűnnek; normaszegés csak kitalált tisztségviselőnél; determinizmus.
 * A más modulokba nyúló műveletek egy részét a teszt saját párja helyettesíti (FsPorts), a végén a valódi modulokkal futó hosszú próba áll.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { initUs, usLoad } from '../src/usa/index.ts';
import { labRun } from '../src/usa/lab.ts';
import { validate } from '../src/usa/check.ts';
import { isolate, run } from '../src/usa/hooks.ts';
import { setStrict } from '../src/usa/guard.ts';
import { counted, isReal } from '../src/usa/log.ts';
import { create } from '../src/usa/people.ts';
import { DOMAINS, type UsCase, type UsMeasure, type UsState } from '../src/usa/types.ts';
import { stOf } from '../src/usa/office.ts';
import { HALF_YEARS, conflicts, defyHazard, onLaw, onRuling, power, room, shift, stepMonth, type FsPorts } from '../src/usa/federalism.ts';
import type { Proposal } from '../src/usa/congress.ts';

setStrict(true);
const D = 'USA-0', R = 'USA-1', IMM = DOMAINS.indexOf('immig'), HEALTH = DOMAINS.indexOf('health');
let base = '';
const at = (): World => { if (!base) { const w = newGame({ seed: 'usa-federalism', mode: 'observer', country: 'HUN' }); initUs(w); base = JSON.stringify(w); } return JSON.parse(base) as World; };
interface Calls { cases: UsCase[]; props: Proposal[]; pol: [number, number, string][] }
/** A szomszéd modulok legegyszerűbb helyettesítői: a hívásokat rögzítik, a szakpolitikát közvetlenül átírják. */
function ports(): FsPorts & { c: Calls } {
  const c: Calls = { cases: [], props: [], pol: [] };
  return { c,
    propose: (w, p) => { c.props.push(p); const m = { id: 'm' + c.props.length, k: p.k, t: p.t, by: p.by, ch: 'H', dom: p.dom, to: p.to, wt: p.wt, d0: w.day, st: 'com', due: w.day + 30, why: p.why, ref: p.ref } as UsMeasure; w.us!.fed.msr.push(m); return m; },
    petition: (w, q) => { const k: UsCase = { ...q, id: 'c' + c.cases.length, d0: w.day, due: w.day + 200 }; c.cases.push(k); w.us!.fed.sc.doc.push(k); return k; },
    fed: (w, k, to, by) => { c.pol.push([-1, k, by]); w.us!.fed.pol[k] = to; },
    st: (w, i, k, to, by) => { c.pol.push([i, k, by]); w.us!.st[i].pol[k] = to; } };
}
/** Szembenálló helyzet: a szövetségi szakpolitika jobbra, a D-vezetésű tagállamoké balra áll (vagy `flip` esetén mindenki a szövetségivel egyezik); semleges bizottsági és bírósági napirend. */
function opposed(w: World, gap = 0.3): UsState {
  const us = w.us!; us.fed.pol = DOMAINS.map(() => 0.65); us.fed.msr = []; us.fed.sc.doc = []; us.fed.ctl = { h: [R], s: [R] };
  for (const u of us.st) u.pol = DOMAINS.map(() => (u.off.G?.p === D ? Math.round(100 * (0.65 - gap)) / 100 : 0.65));
  const x = us.x!.federalism!; x.pol = [...us.fed.pol]; x.ref = [...us.fed.pol]; x.mv = DOMAINS.map(() => 0); return us;
}
const months = (w: World, n: number, P: FsPorts, each?: () => void): void => { for (let i = 0; i < n; i++) { w.day += 30; stepMonth(w, P); if (each) each(); } };
const decide = (w: World, id: string, out: 1 | -1, P: FsPorts): void => { const s = w.us!.fed.sc, c = s.doc.find((e) => e.id === id)!; s.doc = s.doc.filter((e) => e !== c); s.dec.push({ d: w.day, id, k: c.k, t: c.t, out, why: ['1 teszteset'], fx: [] }); onRuling(w, id, P); };
const x = (w: World) => w.us!.x!.federalism!;
/** Csendes perköteg: a tesztben közvetlenül felvett hatásköri per és ügye. */
function suit(w: World, by: 'st' | 'us', st: number, dom: number, dir: -1 | 1, id = 'cX'): void {
  x(w).s = [{ by, st, dom, n: 9, dir, d0: w.day - 300, due: w.day, c: id }];
  w.us!.fed.sc.doc.push({ id, k: 'fed', t: 'teszt', d0: w.day, due: w.day + 100, dom, dir, why: ['1 teszteset'] });
}

test('kezdőállapot: a mérleg feltevéstáblája, nulla konfliktus, bővített állapot', () => {
  const w = at(), us = w.us!; assert.deepEqual(validate(w), []);
  assert.equal(us.fed.pw.length, DOMAINS.length); assert.ok(us.st.every((u) => u.cf === 0)); assert.deepEqual(conflicts(us), []);
  assert.ok(power(us, IMM) > 0.7 && power(us, DOMAINS.indexOf('edu')) < 0.3 && power(us, DOMAINS.indexOf('justice')) < 0.3);
  const v = JSON.parse(JSON.stringify(w)) as World; delete v.us!.x!.federalism; usLoad(v); assert.deepEqual(v.us!.x!.federalism, us.x!.federalism);
});
test('mozgástér: a szövetségi hatáskörrel szűkül, a területeken és a fővárosban kisebb, az olvasás nem ír', () => {
  const w = at(), us = w.us!, s = JSON.stringify(us), tx = stOf('TX');
  assert.ok(room(us, tx, IMM) < room(us, tx, 3)); assert.ok(room(us, stOf('DC'), 3) < room(us, tx, 3) && room(us, stOf('GU'), 3) < room(us, stOf('DC'), 3));
  assert.equal(JSON.stringify(us), s); const r = room(us, tx, IMM); x(w).md[IMM] = 0.5; assert.ok(room(us, tx, IMM) < r);
  x(w).md[IMM] = 0; x(w).d.push({ st: tx, dom: IMM, d0: w.day }); const n = room(us, tx, IMM); assert.ok(n > r); x(w).d[0].con = w.day; assert.ok(room(us, tx, IMM) < n);
});
test('a konfliktus a szakpolitikai távolsággal és az ellentétes pártállással nő', () => {
  const cf = (gap: number, pres = R): UsState => { const w = at(), us = opposed(w, gap); us.fed.pres.p = pres; us.fed.ctl = { h: [pres], s: [pres] }; months(w, 12, ports()); return us; };
  const a = cf(0.1), b = cf(0.3), c = cf(0.3, D), ca = stOf('CA'), tx = stOf('TX');
  assert.ok(b.st[ca].cf > 2 * a.st[ca].cf, `${a.st[ca].cf} → ${b.st[ca].cf}`); assert.ok(b.st[ca].cf > 0.4); assert.ok(b.st[tx].cf < 0.05);
  assert.ok(c.st[ca].cf < 0.3 * b.st[ca].cf, 'azonos programú kormányzatok között kisebb');
  const l = conflicts(b, 5); assert.equal(l.length, 5); for (let i = 1; i < 5; i++) assert.ok(l[i - 1][1] >= l[i][1]); assert.equal(b.st[l[0][0]].off.G.p, D);
});
test('összhangban nincs fellépés: távolság vagy szembenállás nélkül sem per, sem ellenállás', () => {
  for (const [gap, pres] of [[0, R], [0.3, D]] as const) {
    const w = at(), us = opposed(w, gap), P = ports(); us.fed.pres.p = pres; us.fed.ctl = { h: [pres], s: [pres] }; months(w, 60, P);
    assert.equal(x(w).d.length, 0); assert.equal(P.c.cases.length, 0); assert.equal(counted(us, 'fs.suit') + counted(us, 'fs.nonco') + counted(us, 'fs.own'), 0);
  }
});
test('szembenállásnál a hivatalok lépnek; a bejegyzések okot tartalmaznak és senkit nem neveznek meg', () => {
  const w = at(), us = opposed(w), P = ports(); months(w, 72, P);
  assert.ok(counted(us, 'fs.suit') >= 1, 'kereset'); assert.ok(counted(us, 'fs.nonco') >= 3, 'ellenállás'); assert.ok(P.c.cases.length >= 1, 'ügy a bíróság előtt');
  for (const c of P.c.cases) { assert.equal(c.k, 'fed'); assert.match(c.ref!, /^fs:(us|st:[A-Z]{2}):\d+$/); assert.ok(c.why.length && c.why.some((s) => /\d/.test(s))); assert.equal(c.dir, c.ref!.startsWith('fs:us') ? -1 : 1); }
  const e = us.log.e.filter((q) => q.k === 'fedst'); assert.ok(e.length > 3); for (const q of e) { assert.equal(q.a, undefined); assert.equal(q.o, undefined); assert.ok(q.why.some((s) => /\d/.test(s)), q.t); }
  for (const d of x(w).d) assert.equal(us.st[d.st].off.G.p, D); assert.equal(us.x!.federalism!.df, undefined);
  assert.deepEqual(validate(w).filter((s) => /^(federalism|core:(json|log))/.test(s)), []);
});
test('a viták az okukkal együtt megszűnnek (kormányváltás)', () => {
  const w = at(), us = opposed(w), P = ports(); months(w, 72, P); assert.ok(x(w).d.length > 0);
  us.fed.pres.p = D; us.fed.ctl = { h: [D], s: [D] }; const n = P.c.cases.length; months(w, 1, P);
  assert.equal(x(w).d.length, 0); assert.ok(x(w).s.every((s) => s.c), 'csak a már a bíróság előtt lévő ügy marad'); months(w, 24, P); assert.equal(P.c.cases.length, n);
});
test('az ítéletek a döntés irányába mozdítják a mérleget, és a vesztes szakpolitikája közeledik', () => {
  const ca = stOf('CA'), one = (by: 'st' | 'us', out: 1 | -1): { dp: number; w: World; P: ReturnType<typeof ports> } => { const w = at(), us = opposed(w), P = ports(), a = us.fed.pw[HEALTH]; suit(w, by, ca, HEALTH, by === 'st' ? -1 : 1); decide(w, 'cX', out, P); assert.equal(x(w).s.length, 0); return { dp: us.fed.pw[HEALTH] - a, w, P }; };
  const a = one('st', 1), b = one('st', -1), c = one('us', 1), d = one('us', -1);
  assert.ok(a.dp < 0 && b.dp > 0 && c.dp > 0 && d.dp < 0);
  assert.ok(a.w.us!.fed.pol[HEALTH] < 0.65); assert.equal(b.w.us!.fed.pol[HEALTH], 0.65); assert.ok(c.w.us!.st[ca].pol[HEALTH] > 0.35); assert.equal(d.w.us!.st[ca].pol[HEALTH], 0.35);
  assert.deepEqual(a.P.c.pol, [[-1, HEALTH, 'court']]); assert.deepEqual(c.P.c.pol, [[ca, HEALTH, 'court']]);
  // más modul ügye (scotus.ts: rulingOf): csak a mérleg mozdul, a `fed` irányába
  const v = at(), y = v.us!.x!.scotus!, p0 = v.us!.fed.pw[HEALTH], k: UsCase = { id: 'cY', k: 'rights', t: 'teszt', d0: v.day - 100, due: v.day, dom: HEALTH, dir: -1, from: 'TX', ref: `st:TX:${HEALTH}`, why: ['1'] };
  y.dc.cY = { c: k, dom: HEALTH, st: stOf('TX'), fed: 1, prec: 0 }; v.us!.fed.sc.dec.push({ d: v.day, id: 'cY', k: 'rights', t: 'teszt', out: 1, why: ['1'], fx: [] }); onRuling(v, 'cY', ports()); assert.ok(v.us!.fed.pw[HEALTH] > p0);
  const w = at(), s = JSON.stringify(w.us!.fed.pw); onRuling(w, 'ismeretlen', ports()); assert.equal(JSON.stringify(w.us!.fed.pw), s);
});
test('törvények: bővítés és szűkítés ellentétes irányba tol; csak az elfogadott törvény hat; a kizáró törvény szűkíti a mozgásteret', () => {
  const w = at(), us = opposed(w), P: Partial<UsMeasure> = { k: 'law', dom: HEALTH, wt: 0.6, why: ['1'], res: 'law' }, law = (to: number, o: Partial<UsMeasure> = {}): number => { const k = o.dom ?? HEALTH, a = us.fed.pw[k]; us.fed.pol[k] = to; onLaw(w, { id: 'm', t: 't', by: R, ch: 'H', d0: 0, st: 'done', due: 0, to, ...P, ...o } as UsMeasure); return us.fed.pw[k] - a; };
  assert.ok(law(0.5) > 0); assert.ok(law(0.65) < 0); assert.equal(law(0.65, { res: 'failed' }), 0); assert.equal(law(0.65), 0, 'elmozdulás nélkül nincs hatás');
  assert.ok(law(0.8, { dom: IMM }) > 0, 'szigorítás szövetségi bővítés'); const r = room(us, 4, HEALTH); assert.ok(law(0.68, { ref: 'fs:pre:' + HEALTH }) > 0.03); assert.ok(room(us, 4, HEALTH) < r); assert.ok(law(0.68, { ref: 'fs:dev:' + HEALTH }) < -0.03);
});
test('eltolás: korlátok között marad, naplóz, hibás bemenetre hibát dob', () => {
  const w = at(), us = w.us!; for (let i = 0; i < 40; i++) shift(w, 3, 0.1, ['1 próba']); assert.ok(us.fed.pw[3] <= 0.97); for (let i = 0; i < 40; i++) shift(w, 3, -0.1, ['1 próba']); assert.ok(us.fed.pw[3] >= 0.03);
  assert.ok(us.log.e.some((e) => e.k === 'fedst' && e.fx?.length)); assert.throws(() => shift(w, 12, 0.1, ['1'])); assert.throws(() => shift(w, 0, NaN, ['1'])); assert.deepEqual(validate(w), []);
});
test('visszatérés a kezdőértékhez: a felezési idő a megadott, mindkét irányból', () => {
  const w = at(), us = w.us!, a = us.fed.pw[HEALTH], b = us.fed.pw[IMM]; shift(w, HEALTH, 0.3, ['1 próba']); shift(w, IMM, -0.3, ['1 próba']);
  const fn = (n: number): void => { for (let i = 0; i < n; i++) yearly(w); }; fn(HALF_YEARS);
  assert.ok(Math.abs(us.fed.pw[HEALTH] - a - 0.15) < 0.003); assert.ok(Math.abs(us.fed.pw[IMM] - b + 0.15) < 0.003); fn(6 * HALF_YEARS); assert.ok(Math.abs(us.fed.pw[HEALTH] - a) < 0.01);
});
/** Csak ennek a modulnak az éves lépése. */
function yearly(w: World): void { isolate(['federalism']); try { run('year', w); } finally { isolate(null); } }
test('friss szövetségi elmozdulásra a szembenálló tagállamok saját szabályozással felelnek; a törvényhozás egyetértése kell hozzá', () => {
  let n = 0, wrong = 0;
  for (let k = 0; k < 6; k++) { const w = at(), us = opposed(w, 0.2), P = ports(); w.day += 1000 * k; us.fed.pol[HEALTH] = 0.8; months(w, 6, P); const own = P.c.pol.filter((q) => q[0] >= 0 && q[2] === 'law'); n += own.length; for (const [i, d] of own) { if (d !== HEALTH) wrong++; assert.equal(us.st[i].off.G.p, D); for (const c of us.st[i].leg) assert.deepEqual(c.ctl, [D]); assert.ok(us.st[i].pol[d] < 0.45); } }
  assert.ok(n >= 3, `saját szabályok: ${n}`); assert.equal(wrong, 0);
});
test('hatásköri törvényjavaslat csak egységes szövetségi kormányzásnál', () => {
  const go = (h: string): Proposal[] => { const w = at(), us = opposed(w), P = ports(); us.fed.ctl = { h: [h], s: [R] }; months(w, 120, P); return P.c.props; };
  assert.equal(go(D).length, 0); const p = go(R); assert.ok(p.length >= 1); for (const q of p) { assert.equal(q.by, R); assert.match(q.ref!, /^fs:(pre|dev):\d+$/); assert.ok(q.to! !== 0.65 && q.why.length); }
});
test('nyílt megtagadás: valós vagy ismeretlen döntő tisztségviselőnél a kockázat nulla', () => {
  assert.equal(defyHazard('rX1', 1, 1), 0); assert.equal(defyHazard('', 1, 1), 0); assert.equal(defyHazard('?', 1, 1), 0); assert.ok(defyHazard('f1', 0.6, 0.3) > 0 && defyHazard('f1', 0.6, 0.3) < 0.08);
  const ca = stOf('CA'), P = ports(); let real = 0, fic = 0, seen: World | null = null;
  const w0 = at(); assert.ok(isReal(w0.us!.st[ca].off.G.h));
  for (let i = 0; i < 300; i++) for (const f of [0, 1]) {
    const w = opposedAt(i, f === 1); suit(w, 'us', ca, HEALTH, 1); x(w).d = [{ st: ca, dom: HEALTH, d0: w.day - 400 }]; decide(w, 'cX', 1, P);
    if (x(w).df) { if (f) { fic++; seen = w; } else real++; }
  }
  assert.equal(real, 0); assert.ok(fic >= 1 && fic < 30, `megtagadás: ${fic}/300`);
  const w = seen!, q = x(w).df!; assert.equal(q.of, 'G:CA'); assert.ok(q.sev > 0 && q.sev < 1); assert.equal(w.us!.st[ca].pol[HEALTH], 0.35, 'a döntést nem hajtották végre'); assert.deepEqual(validate(w).filter((s) => s.startsWith('federalism')), []);
  months(w, 60, P); assert.notEqual(x(w).df?.d0, q.d0, 'a megtagadás véget ér'); assert.ok(w.us!.st[ca].pol[HEALTH] > 0.35, 'az ítéletet végül végrehajtják');
});
let lite: { real: World; fict: World } | null = null;
/** Könnyű másolat a sok ismétléshez: közös, nem módosított részekkel, külön naplóval és saját állapottal. */
function opposedAt(i: number, fict: boolean): World {
  if (!lite) { const real = at(), f = at(); opposed(real); const us = opposed(f), p = create(f, { st: stOf('CA'), party: D, key: 'fs-teszt' })!; us.st[stOf('CA')].off.G = { h: p.id, p: D, since: f.day - 100, by: 'el' }; lite = { real, fict: f }; }
  const w = fict ? lite.fict : lite.real, us = w.us!;
  return { ...w, day: w.day + 30 * i, us: { ...us, fed: JSON.parse(JSON.stringify(us.fed)) as UsState['fed'], st: us.st.map((u) => ({ ...u, pol: [...u.pol] })), log: { e: [], s: {}, fw: 0, fy: 0, bad: 0 }, x: { ...us.x, federalism: JSON.parse(JSON.stringify(us.x!.federalism)) as NonNullable<UsState['x']>['federalism'] } } } as World;
}
test('determinizmus: két futás és a JSON-kör utáni folytatás azonos', () => {
  const go = (cut: boolean): string => { let w = at(); opposed(w); months(w, 30, ports()); if (cut) w = JSON.parse(JSON.stringify(w)) as World; months(w, 30, ports()); return JSON.stringify(w.us); };
  const a = go(false); assert.equal(go(false), a); assert.equal(go(true), a);
});

// ---------------------------------------------------------------- a valódi modulokkal
test('a megtagadás alkotmányos válságot nyit az evolution.ts-ben, és a vége lezárja', () => {
  const w = at(), us = opposed(w), ca = stOf('CA'), P = ports(), p = create(w, { st: ca, party: D, key: 'fs-valsag' })!; us.st[ca].off.G = { h: p.id, p: D, since: w.day - 100, by: 'el' };
  for (let i = 0; i < 4000 && !x(w).df; i++) { w.day++; suit(w, 'us', ca, HEALTH, 1, 'v' + i); x(w).d = [{ st: ca, dom: HEALTH, d0: w.day - 400 }]; us.st[ca].pol[HEALTH] = 0.35; us.fed.pol[HEALTH] = 0.65; decide(w, 'v' + i, 1, P); us.fed.sc.dec = []; }
  assert.ok(x(w).df, 'kitalált kormányzónál előfordul'); assert.equal(us.evo.cr?.k, 'court'); assert.equal(us.evo.cr!.sev, x(w).df!.sev);
  us.st[ca].off.G = { h: us.st[stOf('NY')].off.G.h, p: D, since: w.day, by: 'el' }; months(w, 1, P); // a döntő tisztséget más tölti be
  assert.equal(x(w).df, undefined); assert.equal(us.evo.cr, undefined);
});
test('együtt a többi modullal: 7 év két magon – érvényes állapot, korlátos mérleg, okokkal naplózott viták, személy megnevezése nélkül', () => {
  let acts = 0;
  for (const seed of ['fs-a', 'fs-b']) {
    const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); const us = w.us!, p0 = [...us.fed.pw]; let year = 0, cf = 0;
    labRun(w, 7, { each: (v) => {
      for (const c of v.us!.st) assert.ok(c.cf >= 0 && c.cf <= 1); cf = Math.max(cf, ...v.us!.st.map((u) => u.cf));
      const q = x(v).df; if (q) assert.ok(!isReal(q.h)); if (++year % 12 === 0) assert.deepEqual(validate(v), []);
    } });
    acts += ['fs.suit', 'fs.nonco', 'fs.fsuit', 'fs.own'].reduce((a, k) => a + counted(us, k), 0);
    assert.ok(cf > 0.15, `legnagyobb konfliktus ${cf}`); us.fed.pw.forEach((v, k) => assert.ok(Math.abs(v - p0[k]) < 0.35, `${DOMAINS[k]}: ${p0[k]} → ${v}`)); assert.ok(us.fed.pw.some((v, k) => Math.abs(v - p0[k]) > 0.002), 'a döntések mozdítják a mérleget');
    for (const e of us.log.e) if (e.k === 'fedst') { assert.equal(e.a, undefined); assert.ok(e.why.length >= 1); }
  }
  assert.ok(acts > 5, `fellépések: ${acts}`);
});
test('együtt a többi modullal: a félbeszakított és visszatöltött futás azonos', () => {
  const w = newGame({ seed: 'fs-c', mode: 'observer', country: 'HUN' }); initUs(w); labRun(w, 1.6); const v = JSON.parse(JSON.stringify(w)) as World; labRun(w, 0.8); labRun(v, 0.8);
  assert.equal(JSON.stringify(v.us!.x!.federalism), JSON.stringify(w.us!.x!.federalism)); assert.deepEqual(v.us!.fed.pw, w.us!.fed.pw); assert.equal(JSON.stringify(v.us), JSON.stringify(w.us));
});
