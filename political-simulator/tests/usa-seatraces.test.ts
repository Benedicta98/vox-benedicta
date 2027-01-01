/**
 * Névvel követett versenyek a tömegesen eldöntött helyekért (elect-state.ts: a tagállami törvényhozások; elect-local.ts: kis- és középvárosi polgármester, tanács, megyei testület és tisztségek, iskolaszék),
 * a törvényes korhatár (race.ts: mayRun, enter), és a fiktív világmodul kapcsolói (people.ts: NewPerson.g, setHome; hooks.ts, index.ts).
 * A követett verseny dönti el a helyet, a tömeges számítás kihagyja; a győztes a testület megalakulásakor a helyén ül; a `validate` végig üres; a betöltött másolat azonosan folytatja.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, iso, ymd } from '../src/core/calendar.ts';
import { initUs, usDay, usLoad, usMonth, validate } from '../src/usa/index.ts';
import { setStrict } from '../src/usa/guard.ts';
import type { OfficeKey, Pid, UsPerson, UsRace, UsState } from '../src/usa/types.ts';
import { encYear, yearAt } from '../src/usa/util.ts';
import { USPS, kindOf, parseOffice, stOf } from '../src/usa/office.ts';
import { electionDay, nextRegular, raceRules, setRule, termStart } from '../src/usa/rules.ts';
import { bodySeats, chamber, electChamber, elect, exists, holder, putSeat, schoolOffset, stations, vacate } from '../src/usa/seats.ts';
import * as PEOPLE from '../src/usa/people.ts';
import * as RACE from '../src/usa/race.ts';
import * as PARTIES from '../src/usa/parties.ts';
import * as HOOKS from '../src/usa/hooks.ts';
import { counted } from '../src/usa/log.ts';
import { schedule } from '../src/usa/calendar.ts';
import { lean } from '../src/usa/voters.ts';
import { countyCols, legSeats, placeCol, placeTierCount, schoolCol, stateChamberRow } from '../src/usa/data.ts';

setStrict(true);
const { create, isFict, isReal, person, realCanRun, realLeaves } = PEOPLE, { enter, open, raceById } = RACE;
const D = 'USA-0', R = 'USA-1';
const load = (w: World): World => { const v = JSON.parse(JSON.stringify(w)) as World; usLoad(v); return v; };
const step = (w: World): void => { w.day++; if (ymd(w.day).d === 1) usMonth(w); usDay(w); };
const ok = (w: World, what = ''): void => assert.deepEqual(validate(w), [], `${iso(w.day)} ${what}`);
/** Léptetés a megadott napig; a `validate` a választás körüli napokon naponta, máskor hetente (és az utolsó napon) fut. */
function go(w: World, to: number, near = 0): void { while (w.day < to) { step(w); if (Math.abs(w.day - near) <= 2 || (near && w.day % 7 === 0) || w.day === to) ok(w); } }
const E27 = electionDay(2027), E28 = electionDay(2028);
const snaps = new Map<number, string>();
/** A közös világ a megadott nap végén (egyszer számolva). */
function at(day: number): World {
  let s = snaps.get(day); if (!s) { let w: World; const old = [...snaps.keys()].filter((d) => d < day).sort((a, b) => b - a)[0]; if (old === undefined) { w = newGame({ seed: 'seat', mode: 'observer', country: 'HUN' }); initUs(w); } else w = JSON.parse(snaps.get(old)!) as World; while (w.day < day) step(w); s = JSON.stringify(w); snaps.set(day, s); }
  return JSON.parse(s) as World;
}
const eve = (): World => at(E27 - 8), eve28 = (): World => at(E28 - 8);
let n = 0;
const homeOf = (of: OfficeKey): number | undefined => { const r = parseOffice(of); return r.k === 'M' || r.k === 'CC' ? placeCol('cty')[r.i] : r.k === 'SB' ? schoolCol('cty')[r.i] : r.st < 0 ? r.i : undefined; };
/** Új kitalált jelölt a tisztség tagállamából. */
function mk(w: World, of: OfficeKey, party: string, b = 1980): UsPerson { const home = homeOf(of), p = create(w, { st: PEOPLE.stOfOffice(of), party, key: `${of}@proba${n++}`, b, ...(home !== undefined ? { home } : {}) }); assert.ok(p); return p; }
interface Cand { p: Pid; pa: string; q?: number }
/** Követett verseny a kiírt mezőnnyel az általános választás szakaszában. A megnyitás a valódi `open`; a mezőnyt a teszt cseréli le. */
function rig(w: World, of: OfficeKey, day: number, C: Cand[], sp?: 1): UsRace {
  const r = open(w, of, day, { force: 1, ...(sp ? { sp } : {}) })!; assert.ok(r, of); r.c = []; r.stg = 'field'; delete r.pd; delete r.prd; r.open = 1;
  for (const c of C) { const x = enter(w, r, c.p, c.pa, isReal(c.p) ? {} : { q: c.q ?? 0, m: 0 }); x.w = 1; if (x.inc) delete r.open; } r.stg = 'gen'; return r;
}
/** Egyetlen jelölt: a győztes biztos, így a teszt a hely átvezetését méri, nem a sorsolást. */
function sole(w: World, of: OfficeKey, day: number, party: string): { r: UsRace; p: UsPerson } { const p = mk(w, of, party); return { r: rig(w, of, day, [{ p: p.id, pa: party }]), p }; }
const letter = (us: UsState, pa: string): string => (pa === '' ? '_' : us.par.find((p) => p.id === pa)!.ch);
const winner = (w: World, r: UsRace): Pid => { const x = [...w.us!.el.res].reverse().find((q) => q.of === r.of && q.d >= r.day); assert.ok(x, 'nincs eredmény: ' + r.id); return x.w; };
/** A győztes a helyén ül: betöltő, a személy tisztsége, a kamara oszlopai. */
function sitsLeg(w: World, of: OfficeKey, pid: Pid, y: number): void {
  const us = w.us!, r = parseOffice(of), c = chamber(us, r.st, r.k === 'SU' ? 'U' : 'L')!, np = !raceRules(w, of).partisan;
  assert.equal(holder(us, of)!.h, pid, `${of}: a követett verseny győztese nem ül a helyén`); assert.equal(c.h[r.i], pid); assert.equal(PEOPLE.stored(us, pid), undefined);
  if (isFict(pid)) { const p = person(us, pid)!; assert.equal(p.of, of); assert.equal(c.p[r.i], np ? '~' : letter(us, p.p)); assert.equal(yearAt(c.y, r.i), y); assert.equal(c.c[r.i], np ? '.' : p.cu ?? '.'); assert.equal(c.r[r.i], '0'); assert.notEqual(c.o[r.i], '?'); assert.deepEqual(stations(us, pid).filter((s) => s[2] === of && 'ET'.includes(s[1])).map((s) => s[1]), ['E']); }
  else assert.equal(c.r[r.i], '1');
}
const legIn = (st: string, k: 'U' | 'L', f: (of: OfficeKey, i: number, h: Pid) => boolean, w: World): OfficeKey => { const c = chamber(w.us!, stOf(st), k)!; for (let i = 0; i < c.n; i++) { const of = `${k === 'U' ? 'SU' : 'SL'}:${st}-${i}`; if (f(of, i, holder(w.us!, of)!.h)) return of; } throw new Error('nincs megfelelő hely: ' + st + k); };
/** A választás előestéjén kipróbálva (másolaton): a hely, ahol a valós hivatalban lévő alulmarad a kihívóval szemben; a verseny a megadott világban is létrejön. */
function beaten(w: World, list: OfficeKey[]): { of: OfficeKey; h: Pid; r: UsRace } {
  const field = (v: World, of: OfficeKey): UsRace => { const h = holder(v.us!, of)!, pa = lean(v, RACE.unitFor(of)) >= 0 ? D : R, op = h.p === pa ? (pa === D ? R : D) : pa; return rig(v, of, E27, [{ p: h.h, pa: h.p }, { p: mk(v, of, op).id, pa: op, q: 1 }]); };
  for (const of of list) { const h = holder(w.us!, of)!.h, k = n, v = JSON.parse(JSON.stringify(w)) as World, q = field(v, of); v.day = E27; const x = RACE.decide(v, q, 'gen'); if (x && x.w !== h) { n = k; return { of, h, r: field(w, of) }; } }
  throw new Error('nincs hely, ahol a hivatalban lévő veszítene');
}
const canRun = (w: World, of: OfficeKey): boolean => { const h = holder(w.us!, of)!.h; return isReal(h) && nextRegular(w, of, E27 - 1) === E27 && realCanRun(w, h, of) && !realLeaves(w, h, of, termStart(w, of, E27)); };
/** Két világ állapota azonos. */
const same = (a: World, b: World, what: string): void => assert.ok(JSON.stringify(a.us) === JSON.stringify(b.us), what);
/** Futtatás a megadott napig úgy, hogy a választás előestéjén és másnapján betöltött másolat is fut; a végén mindhárom azonos. */
function trio(w: World, day: number, to: number): void {
  go(w, day - 1, day); const a = load(w); go(w, day + 1, day); const b = load(w); go(w, to, day);
  while (a.day < to) step(a); while (b.day < to) step(b); same(a, w, 'az előestén betöltött másolat eltér'); same(b, w, 'a választás után betöltött másolat eltér');
}
const until = (w: World, of: OfficeKey, day: number): number => termStart(w, of, day) + 2;

// ================================================================ 1. tagállami törvényhozás
test('törvényhozás: verseny mindkét kamarában és kettő egy többmandátumos körzetben – a győztesek a megalakulás után a helyükön ülnek', () => {
  const w = eve(), us = w.us!, nj = stOf('NJ'), S = legSeats(stateChamberRow(nj, 'L')); let a = -1, b = -1;
  for (let i = 0; i < S.length && a < 0; i++) for (let j = i + 1; j < S.length; j++) if (S[i].district === S[j].district) { a = i; b = j; break; }
  assert.ok(a >= 0); const of1 = `SL:NJ-${a}`, of2 = `SL:NJ-${b}`, of3 = 'SU:NJ-3', up = [of1, of2, of3].map((of, i) => ({ of, ...sole(w, of, E27, i === 1 ? R : D) }));
  // az eredeti betöltők valós személyek: a megbízatásuk a ciklushatárig tart
  const old = up.map((x) => holder(us, x.of)!.h); assert.ok(old.every(isReal));
  go(w, E27, E27); for (const x of up) { assert.equal(raceById(us, x.r.id)?.stg, 'done', `${x.of}: a verseny a választás napján nem dőlt el`); const r = parseOffice(x.of), nx = chamber(us, nj, r.k === 'SU' ? 'U' : 'L')!.nx!; assert.equal(nx.h[r.i], x.p.id, `${x.of}: a győztes nincs a megválasztott összetételben`); assert.equal(nx.p[r.i], letter(us, x.p.p)); assert.equal(nx.y.slice(2 * r.i, 2 * r.i + 2), encYear(2027)); }
  up.forEach((x, i) => assert.equal(holder(us, x.of)!.h, old[i]));
  const w2 = eve(); n -= 3; [of1, of2, of3].forEach((of, i) => sole(w2, of, E27, i === 1 ? R : D)); trio(w2, E27, until(w2, of1, E27));
  go(w, until(w, of1, E27), E27); same(w, w2, 'azonos parancsok, eltérő pálya'); for (const x of up) sitsLeg(w, x.of, x.p.id, 2027);
});

test('törvényhozás: rendes úton (előválasztással) megnyitott verseny – aki nyer, az ül a helyen', () => {
  const w = at(dayOf(2027, 2, 3)), us = w.us!, L = ['SL:NJ-11', 'SL:VA-20', 'SU:VA-7', 'SL:MS-30'].map((of) => { const r = open(w, of, E27, { force: 1 })!, p = mk(w, of, D); enter(w, r, p.id, D, { q: 1, m: 2 }); return r; });
  go(w, dayOf(2028, 1, 15), E27); for (const r of L) sitsLeg(w, r.of, winner(w, r), 2027); assert.equal(us.el.races.filter((r) => r.stg !== 'done' && r.day <= w.day).length, 0);
});

test('törvényhozás: újrainduló valós hivatalban lévő nyer, illetve veszít', () => {
  const w = at(E27 - 1), us = w.us!, keep = legIn('NJ', 'L', (of) => canRun(w, of), w);
  const h1 = holder(us, keep)!, r1 = rig(w, keep, E27, [{ p: h1.h, pa: h1.p }]); assert.equal(r1.c[0].inc, 1);
  const { of: lose, h: h2, r: r2 } = beaten(w, Array.from({ length: 100 }, (_, i) => 'SL:VA-' + i).filter((of) => canRun(w, of)));
  go(w, until(w, lose, E27), E27);
  assert.equal(winner(w, r1), h1.h); sitsLeg(w, keep, h1.h, 2027); assert.deepEqual(stations(us, h1.h).map((s) => s[1]), ['R']); assert.equal(holder(us, keep)!.p, h1.p);
  const x = winner(w, r2); assert.ok(isFict(x)); sitsLeg(w, lose, x, 2027); assert.deepEqual(stations(us, h2).map((s) => s.slice(1)), [['D', lose]]);
  for (const e of us.log.e) if (e.a?.some((p) => p === h1.h || p === h2) && e.d >= E27) assert.ok(['st.leg', 'person'].includes(e.k), e.k);
});

test('törvényhozás: második forduló a tömeges eredmény után (Louisiana) – a váró összetétel az új győztest kapja', () => {
  const w = eve(), us = w.us!, of = Array.from({ length: 105 }, (_, i) => 'SL:LA-' + i).sort((a, b) => Math.abs(lean(w, RACE.unitFor(a))) - Math.abs(lean(w, RACE.unitFor(b))))[0], C = [D, R, D, R].map((pa) => ({ p: mk(w, of, pa).id, pa })), r = rig(w, of, E27, C);
  go(w, E27, E27); assert.equal(r.stg, 'run', 'a verseny a választás napján nem dőlt el'); assert.ok(r.rd! < termStart(w, of, E27));
  const c = chamber(us, r.st, 'L')!, i = parseOffice(of).i, lead = r.c.filter((x) => x.w === 1).sort((a, b) => b.g! - a.g!); assert.equal(c.nx!.h[i], undefined); assert.equal(c.nx!.p[i], letter(us, lead[0].pa));
  // a két forduló között fordul a verseny: az első forduló vezetője veszít
  const other = r.c.find((x) => x.w === 1 && x.pa !== lead[0].pa) ?? lead[1]; for (const x of r.c) { x.q = x === other ? 1 : -1; x.m = x === other ? 60 : -60; }
  const v = load(w); go(w, until(w, of, E27), E27); while (v.day < w.day) step(v); same(v, w, 'a két forduló között betöltött másolat eltér');
  assert.equal(winner(w, r), other.p); assert.notEqual(winner(w, r), lead[0].p); assert.notEqual(other.pa, lead[0].pa); sitsLeg(w, of, other.p, 2027); assert.equal(us.el.res.find((x) => x.of === of)!.run, 1);
});

test('törvényhozás: újraszámlálás a váró összetétel kiírása után – a fordított végeredmény pártot is vált', () => {
  // döntetlenhez közeli verseny két párt között: a jelöltek erejét és kampányát másolatokon kipróbálva állítjuk be
  const w = at(E27 - 1), us = w.us!, L = Array.from({ length: 80 }, (_, i) => 'SL:NJ-' + i).sort((x, y) => Math.abs(lean(w, RACE.unitFor(x))) - Math.abs(lean(w, RACE.unitFor(y)))), of = L[0], i = parseOffice(of).i, a = mk(w, of, D), b = mk(w, of, R), r = rig(w, of, E27, [{ p: a.id, pa: D }, { p: b.id, pa: R }]);
  const set = (q: UsRace, x: number): void => { q.c[0].q = Math.min(1, Math.max(-1, x)); q.c[1].q = 0 - q.c[0].q; q.c[0].m = 20 * x; q.c[1].m = -20 * x; };
  const m = (x: number): number => { const v = JSON.parse(JSON.stringify(w)) as World; v.day = E27; const q = raceById(v.us!, r.id)!; set(q, x); RACE.decide(v, q, 'gen'); return q.c[0].g! - q.c[1].g!; };
  let lo = -1.5, hi = 1.5; assert.ok(m(lo) < 0 && m(hi) > 0, 'nem állítható be döntetlen'); for (let k = 0; k < 16; k++) { const x = (lo + hi) / 2; if (m(x) > 0) hi = x; else lo = x; }
  set(r, hi); go(w, E27, E27); assert.equal(r.stg, 'rec', 'a verseny a választás napján nem került újraszámlálásra');
  const nx = chamber(us, r.st, 'L')!.nx!, first = r.c[0].g! >= r.c[1].g! ? r.c[0] : r.c[1], other = r.c.find((c) => c !== first)!; assert.equal(nx.h[i], undefined); assert.equal(nx.p[i], letter(us, first.pa)); assert.ok(r.rc!.due < termStart(w, of, E27));
  r.rc!.m = -0.0004; // az ellenőrzött szám megfordítja a sorrendet
  const v = load(w); go(w, until(w, of, E27), E27); while (v.day < w.day) step(v); same(v, w, 'az újraszámlálás közben betöltött másolat eltér'); assert.equal(winner(w, r), other.p); sitsLeg(w, of, other.p, 2027); assert.equal(us.el.res.find((q) => q.of === of)!.rc, 1);
});

test('törvényhozás: a többségről döntő második forduló a választási nap összesítését is javítja', () => {
  const seen = new Set<string>(), order = Array.from({ length: 40 }, (_, i) => 'SU:VA-' + i).sort(((v) => (a: string, b: string) => Math.abs(lean(v, RACE.unitFor(a))) - Math.abs(lean(v, RACE.unitFor(b))))(eve()));
  for (const of of order) {
    if (seen.size === 2) break;
    // Virginia felsőházában (kis többség) a teszt második fordulós rendet vezet be; a váró összetételt úgy állítja be, hogy az eldöntetlen hely adja a többséget
    const w = eve(), us = w.us!, st = stOf('VA'), i = parseOffice(of).i;
    setRule(w, st, 'gen.runoff', 50, ['1 teszt']); setRule(w, st, 'gen.runoff.scope', 'all', ['1 teszt']); assert.equal(raceRules(w, of).gen, 'runoff');
    const r = rig(w, of, E27, [D, R, D, R].map((pa) => ({ p: mk(w, of, pa).id, pa }))); go(w, E27, E27); assert.equal(r.stg, 'run');
    const lead = r.c.filter((x) => x.w === 1).sort((a, b) => b.g! - a.g!), other = lead[1], first = lead[0].pa, final = other.pa; if (first === final || seen.has(final)) continue; seen.add(final);
    const c = chamber(us, st, 'U')!, nx = c.nx!, ch = (pa: string): string => letter(us, pa), p = nx.p.split(''); assert.deepEqual(c.ctl, [D]); assert.equal(p[i], ch(first));
    // az eldöntetlen hely nélkül 20 republikánus és 19 demokrata: a hely republikánus győzelemmel ad más pártnak többséget
    const count = (x: string): number => p.filter((q, j) => j !== i && q === x).length; for (let j = 0; j < 40; j++) if (j !== i && nx.h[j] === undefined) { if (count(ch(R)) < 20 && p[j] !== ch(R)) p[j] = ch(R); else if (count(ch(R)) > 20 && p[j] === ch(R)) p[j] = ch(D); }
    assert.equal(count(ch(R)), 20); assert.equal(count(ch(D)), 19); electChamber(w, st, 'U', { ...nx, p: p.join('') });
    const cy = us.el.hist.at(-1)!, fl = cy.fl![3], ctl = cy.ch![R] ?? 0; for (const x of r.c) { x.q = x === other ? 1 : -1; x.m = x === other ? 60 : -60; }
    go(w, r.rd!, E27); while (us.el.races.some((x) => x.id === r.id && x.stg !== 'done')) { step(w); ok(w); } assert.equal(winner(w, r), other.p); assert.equal(cy.fl![3], fl + (final === R ? 1 : -1)); assert.equal((cy.ch![R] ?? 0) - ctl, final === R ? 1 : 0); go(w, until(w, of, E27), E27); sitsLeg(w, of, other.p, 2027); assert.deepEqual(chamber(us, st, 'U')!.ctl, final === R ? [R] : []);
  }
  assert.equal(seen.size, 2);
});

test('törvényhozás: a választás napján betöltetlen hely', () => {
  const w = eve(), us = w.us!, st = ['LA', 'MS', 'VA', 'NJ'].find((s) => us.st[stOf(s)].leg.some((c) => c.p.includes('-')));
  let of: OfficeKey; if (st) { const c = us.st[stOf(st)].leg.find((x) => x.p.includes('-'))!; of = `${c.k === 'U' ? 'SU' : 'SL'}:${st}-${c.p.indexOf('-')}`; }
  else { of = legIn('LA', 'U', (_of, _i, h) => !isReal(h), w); vacate(w, of, 'resign', { why: ['1 lemondás'] }); }
  assert.equal(holder(us, of)!.h, ''); ok(w); const { p } = sole(w, of, E27, R); go(w, E27 + 1, E27); assert.equal(holder(us, of)!.h, ''); go(w, until(w, of, E27), E27); sitsLeg(w, of, p.id, 2027);
});

test('törvényhozás: a választás és a megalakulás között megüresedő hely nem törli a megválasztott tagot', () => {
  const w = eve28(), us = w.us!, of = legIn('GA', 'L', (o, _i, h) => !isReal(h) && h !== '' && nextRegular(w, o, w.day) === E28, w), { p } = sole(w, of, E28, D);
  go(w, E28 + 5, E28); vacate(w, of, 'resign', { why: ['1 lemondás'] }); ok(w); assert.equal(chamber(us, parseOffice(of).st, 'L')!.nx!.h[parseOffice(of).i], p.id); go(w, until(w, of, E28), E28); sitsLeg(w, of, p.id, 2028);
});

test('törvényhozás: a kamara nem soron lévő tagja a másik helyét elnyerve átül, a régi helye megürül és betöltődik', () => {
  const w = eve28(), us = w.us!, list = us.st.flatMap((u, st) => u.leg.filter((c) => c.k === 'U' && u.k === 'state' && raceRules(w, `SU:${u.id}-0`).partisan).map((c) => { const at2 = (d: boolean): number => Array.from({ length: c.n }, (_, i) => i).find((i) => (nextRegular(w, `SU:${u.id}-${i}`, w.day) === E28) === d && c.h[i] === undefined && c.p[i] === letter(us, D)) ?? -1; return { st, id: u.id, a: at2(true), b: at2(false) }; })).filter((x) => x.a >= 0 && x.b >= 0); assert.ok(list.length > 1);
  for (const late of [false, true]) {
    const v = eve28(), s = v.us!, { id, a, b } = list[late ? 1 : 0], of = `SU:${id}-${a}`, old = `SU:${id}-${b}`, p = mk(v, of, D), c = chamber(s, stOf(id), 'U')!; putSeat(v, old, c.p[b], yearAt(c.y, b), '-', { h: p.id }); ok(v);
    const r = rig(v, of, E28, [{ p: p.id, pa: D }]); go(v, E28 - 1, E28); if (late) { r.rd = E28 + 28; for (const x of [mk(v, of, D), mk(v, of, D)]) { const q = enter(v, r, x.id, D, { q: 0, m: 0 }); q.w = 1; } setRule(v, stOf(id), 'gen.runoff', 80, ['1 teszt']); /* 80%: három azonos párti, egyforma erejű jelölt közül a választók közepéhez legközelebbi 50% fölé is juthat, a teszt tárgya viszont a második forduló utáni átülés */ setRule(v, stOf(id), 'gen.runoff.scope', 'all', ['1 teszt']); }
    go(v, E28, E28); if (late) { assert.equal(r.stg, 'run', id); const rival = r.c.find((x) => x.w === 1 && x.p !== p.id)!; for (const x of r.c) { delete x.w; if (x === rival || x.p === p.id) x.w = 1; x.q = x.p === p.id ? 1 : -1; x.m = x.p === p.id ? 60 : -60; } }
    go(v, until(v, of, E28), E28); assert.equal(winner(v, r), p.id); sitsLeg(v, of, p.id, 2028); assert.notEqual(holder(s, old)!.h, p.id); go(v, v.day + 130, E28); assert.notEqual(holder(s, old)!.h, '');
  }
});

test('törvényhozás: pártonkívüli kamara (Nebraska), és a tömörített helyről érkező győztes korábbi helye megürül', () => {
  const w = eve28(), us = w.us!, of = legIn('NE', 'U', (o) => nextRegular(w, o, w.day) === E28, w), { p } = sole(w, of, E28, D);
  // lappangó tisztségviselő a pályalépcső alsóbb fokáról: tárolttá válik, és a régi helye addig az övé, amíg az újba nem lép
  let low: OfficeKey = ''; for (let i = placeTierCount(1); i < placeTierCount(1) + 2500 && !low; i++) { const o = `M:${i}`, h = holder(us, o); if (h?.lat && h.p === D && us.st[placeCol('st')[i]].leg.some((c) => c.k === 'L' && nextRegular(w, `SL:${USPS[placeCol('st')[i]]}-1`, w.day) === E28) && nextRegular(w, o, w.day) > E28) low = o; }
  assert.ok(low); const st = placeCol('st')[parseOffice(low).i], q = PEOPLE.promote(w, holder(us, low)!.h, { st, party: D, home: placeCol('cty')[parseOffice(low).i] }), to = `SL:${USPS[st]}-1`; rig(w, to, E28, [{ p: q.id, pa: D }]);
  go(w, Math.max(until(w, of, E28), until(w, to, E28)), E28); sitsLeg(w, of, p.id, 2028); sitsLeg(w, to, q.id, 2028); assert.notEqual(holder(us, low)!.h, q.lk, `${low}: a továbblépő személy a régi helyén is szerepel`);
});

test('törvényhozás: időközi választás követett versenye', () => {
  const w = at(dayOf(2027, 2, 3)), us = w.us!;
  const c = us.st.map((u, st) => ({ u, st })).flatMap(({ u, st }) => u.leg.map((x) => ({ x, st }))).find(({ x, st }) => x.p.includes('-') && us.el.cal.some((d) => d[1] === 'special' && d[2] === `${x.k === 'U' ? 'SU' : 'SL'}:${USPS[st]}-${x.p.indexOf('-')}`));
  assert.ok(c); const key = `${c.x.k === 'U' ? 'SU' : 'SL'}:${USPS[c.st]}-${c.x.p.indexOf('-')}`, day = us.el.cal.find((d) => d[1] === 'special' && d[2] === key)![0], p = mk(w, key, R); rig(w, key, day, [{ p: p.id, pa: R }], 1);
  go(w, day + 16, day); sitsLeg(w, key, p.id, ymd(w.day - 2).y);
});

test('törvényhozás: pártszakadás és pártváltás a választás és a megalakulás között – a tag az új pártjával ül be', () => {
  const w = eve(), us = w.us!, cu = PARTIES.currents(PARTIES.party(us, D))[0].id, keep = legIn('NJ', 'L', (_of, _i, h) => isReal(h), w);
  const X = ['SL:NJ-3', 'SL:NJ-9', 'SL:NJ-12', 'SU:NJ-5', 'SL:VA-7', 'SL:VA-9', 'SL:MS-3'].map((of) => { assert.notEqual(of, keep); const x = sole(w, of, E27, D); PEOPLE.setCurrent(w, x.p.id, cu); return { of, p: x.p }; });
  // a hivatalban lévő, névvel nyilvántartott kitalált tag újraválasztása ugyanígy a váró összetételben áll
  const sit = legIn('LA', 'L', (_of, _i, h) => !isReal(h) && h !== '', w), q = mk(w, sit, D), c0 = chamber(us, stOf('LA'), 'L')!, i0 = parseOffice(sit).i; PEOPLE.setCurrent(w, q.id, cu); putSeat(w, sit, letter(us, D), yearAt(c0.y, i0), '-', { h: q.id, cu }); rig(w, sit, E27, [{ p: q.id, pa: D }]); X.push({ of: sit, p: q });
  go(w, dayOf(2028, 1, 1), E27); const id = PARTIES.found(w, { n: 'Próba Szárny', s: 'PSZ', pos: [0.9, 0.1, 0.5, 0.5], sty: [0.7, 0.3, 0.3, 0.7], from: D, cu, why: ['1 ok'] }).id; ok(w, 'a kiválás után');
  const moved = X.filter((x) => x.p.p === id); assert.ok(moved.length > 2 && moved.length < X.length, String(moved.length));
  // egyéni pártváltás ugyanebben az időszakban
  const one = X.find((x) => x.p.p === D && x.of !== sit)!; PEOPLE.setParty(w, one.p.id, R, ['1 ok']); assert.equal(us.nx.find((e) => e.h === one.p.id)!.p, R);
  for (const x of X) { const r = parseOffice(x.of), nx = chamber(us, r.st, r.k === 'SU' ? 'U' : 'L')!.nx!; assert.equal(nx.h[r.i], x.p.id); assert.equal(nx.p[r.i], letter(us, x.p.p), x.of); assert.equal(nx.c[r.i], x.p.cu ?? '.', x.of); } ok(w, 'a pártváltás után');
  const v = load(w); go(w, dayOf(2028, 1, 20)); while (v.day < w.day) step(v); same(v, w, 'a pártváltás után betöltött másolat eltér');
  for (const x of X) { const r = parseOffice(x.of), c = chamber(us, r.st, r.k === 'SU' ? 'U' : 'L')!; assert.equal(holder(us, x.of)!.h, x.p.id); assert.equal(holder(us, x.of)!.p, x.p.p, x.of); assert.equal(c.c[r.i], x.p.cu ?? '.', x.of); }
  // az ellenőrző az eltérést jelzi
  const y = parseOffice(moved[0].of), c = chamber(us, y.st, y.k === 'SU' ? 'U' : 'L')!; c.p = c.p.slice(0, y.i) + letter(us, R) + c.p.slice(y.i + 1); assert.ok(validate(w).some((b) => b.includes('a tag pártja')), JSON.stringify([moved[0], validate(w).slice(0, 3), c.h[y.i]]));
});

test('törvényhozás: pártonkívüli kamara tagja pártváltás után is pártonkívüli jelű helyen ül', () => {
  const w = eve28(), us = w.us!, L = Array.from({ length: 49 }, (_, i) => 'SU:NE-' + i).filter((of) => nextRegular(w, of, w.day) === E28).slice(0, 2).map((of) => ({ of, p: sole(w, of, E28, D).p })), c = (): string => { const x = chamber(us, stOf('NE'), 'U')!; return L.map(({ of }) => (x.nx ?? x).p[parseOffice(of).i]).join(''); };
  go(w, E28 + 3, E28); PEOPLE.setParty(w, L[0].p.id, R, ['1 ok']); assert.equal(c(), '~~'); assert.equal(us.nx.find((e) => e.h === L[0].p.id)!.p, '~'); ok(w); go(w, until(w, L[0].of, E28), E28); PEOPLE.setParty(w, L[1].p.id, R, ['1 ok']); assert.equal(c(), '~~'); ok(w); for (const x of L) sitsLeg(w, x.of, x.p.id, 2028);
});

test('lappangó hivatalban lévő követett versenyben: hivatalban lévőként indul, győzelme újraválasztás, a megválasztás éve és az eredete megmarad', () => {
  const w = eve28(), us = w.us!, out: { of: OfficeKey; r: UsRace; inc: UsPerson; car: number; y: number; o: string; ch: string }[] = [], leg = (of: OfficeKey): boolean => 'SU SL'.includes(kindOf(of));
  const cell = (of: OfficeKey): { ch: string; o: string } => { if (!leg(of)) return cellOf(us, of); const r = parseOffice(of), c = chamber(us, r.st, r.k === 'SU' ? 'U' : 'L')!; return { ch: c.p[r.i], o: c.o[r.i] }; };
  const keys = [...['NJ', 'VA', 'LA', 'MS'].flatMap((st) => Array.from({ length: 40 }, (_, i) => `SL:${st}-${i}`)), ...Array.from({ length: 3000 }, (_, i) => `M:${n1 + i}`), ...['SB', 'CB'].flatMap((k) => Array.from({ length: 3000 }, (_, i) => `${k}:${i}-1`)), ...['CE', 'SH'].flatMap((k) => Array.from({ length: 3000 }, (_, i) => `${k}:${i}`))], seen: Record<string, number> = {};
  for (const of of keys) {
    const k = kindOf(of), q = k + (exists(us, of) && 'AB'.includes(cell(of).ch) ? '~' : ''); if ((seen[q] ?? 0) >= (leg(of) ? 6 : 2) || ((k === 'CB' || k === 'SB') && !(bodySeats(k, parseOffice(of).i).n > 1)) || !exists(us, of)) continue; const h = holder(us, of)!; if (!h.lat || ymd(h.since).y < 2027) continue;
    const day = nextRegular(w, of, E28); if (!(day > 0 && day <= electionDay(2031)) || RACE.incumbentRuns(w, of, day).runs === false) continue;
    const { ch, o } = cell(of), r = open(w, of, day, { force: 1 }); if (!r) continue; /* a követett versenyek száma elérte a korlátot */ const inc = r.c.find((c) => c.inc); assert.ok(inc, `${of}: a hivatalban lévő nem hivatalban lévőként indul`); assert.equal(r.open, undefined);
    const p = person(us, inc.p)!; assert.equal(p.lk, h.h); assert.equal(p.of, of); assert.equal(holder(us, of)!.h, p.id); assert.equal(holder(us, of)!.since, h.since); assert.deepEqual(cell(of), { ch, o }); if (h.p && h.p !== '~' && h.p !== '?') assert.equal(p.p, h.p);
    if (ch === 'A') assert.equal(p.p, us.env.top[0]); if (ch === 'B') assert.equal(p.p, us.env.top[1]);
    seen[q] = (seen[q] ?? 0) + 1; r.c = r.c.filter((c) => c === inc); inc.w = 1; out.push({ of, r, inc: p, car: p.car.length, y: ymd(h.since).y, o, ch });
  }
  assert.ok((seen.SL ?? 0) >= 6 && Object.keys(seen).length >= 4 && Object.keys(seen).some((k) => k.endsWith('~')), JSON.stringify(seen)); ok(w); const v = load(w);
  for (const x of out.filter((q) => leg(q.of))) assert.equal(RACE.mayRun(w, x.inc.id, x.of, x.r.day), true);
  // a versenyek a saját napjukon dőlnek el; a hosszú futás helyett a legkorábbi választásig és a megalakulásig
  const first = Math.min(...out.map((x) => x.r.day)), D1 = out.filter((x) => x.r.day === first), end = Math.max(...D1.map((x) => until(w, x.of, first))); assert.ok(D1.length > 0);
  while (w.day < end) { step(w); if (Math.abs(w.day - first) <= 1) ok(w); } ok(w); while (v.day < w.day) step(v); same(v, w, 'a megnyitás után betöltött másolat eltér');
  for (const x of D1) { if (x.r.c.some((c) => c.p === x.inc.id && c.out !== undefined) || x.inc.out !== undefined || x.inc.dead !== undefined || x.r.stg !== 'done' || x.r.c.find((c) => c.w === 1)?.p !== x.inc.id) continue; const h = holder(us, x.of)!; assert.equal(h.h, x.inc.id, x.of); assert.equal(ymd(h.since).y, x.y, x.of); assert.deepEqual(cell(x.of), { ch: x.ch, o: x.o }, x.of); assert.deepEqual(stations(us, x.inc.id).slice(x.car).map((s) => s.slice(1)), [['R', x.of, 1]]); assert.equal(us.el.res.find((q) => q.of === x.of)?.inc ?? 'w', 'w'); seen.won = (seen.won ?? 0) + 1; }
  assert.ok(seen.won > 0);
});

test('törvényhozás: a megalakulás előtt megnyitott következő verseny az új betöltőkhöz igazodik', () => {
  const w = eve(), us = w.us!, of = 'SL:NJ-3', { p } = sole(w, of, E27, D), old = holder(us, of)!.h; assert.ok(isReal(old)); go(w, E27 + 3, E27);
  const next = nextRegular(w, of, w.day), r = open(w, of, next, { force: 1 })!; if (!r.c.some((c) => c.p === old)) enter(w, r, old, holder(us, of)!.p); assert.equal(r.c.find((c) => c.p === old)!.inc, 1); ok(w);
  // tömegesen eldöntött hely, ahol a valós betöltőt lappangó új tag váltja: a versenyben egyikük sem marad hivatalban lévőként
  const c = chamber(us, stOf('NJ'), 'L')!, j = Array.from({ length: c.n }, (_, i) => i).find((i) => isReal(c.h[i] ?? '') && c.nx!.h[i] === undefined && yearAt(c.nx!.y, i) === 2027 && realCanRun(w, c.h[i], `SL:NJ-${i}`))!, of2 = `SL:NJ-${j}`, old2 = c.h[j], r2 = open(w, of2, next, { force: 1 })!; if (!r2.c.some((x) => x.p === old2)) enter(w, r2, old2, holder(us, of2)!.p); ok(w);
  go(w, until(w, of, E27)); assert.equal(holder(us, of2)!.lat, 1); assert.equal(r2.c.some((x) => x.p === old2 || x.inc), false); assert.equal(holder(us, of)!.h, p.id); assert.equal(r.c.some((c) => c.p === old), false, 'a leváltott valós személy a versenyben maradt'); assert.equal(r.c.filter((c) => c.inc).every((c) => c.p === p.id), true);
});

test('törvényhozás: az újraválasztott lappangó tag, ha a következő versenye még a megalakulás előtt megnyílik, az új összetételben is a helyén marad', () => {
  const w = eve28(), us = w.us!, st = stOf('GA'), c = chamber(us, st, 'L')!, S = Array.from({ length: c.n }, (_, i) => i).filter((i) => !isReal(c.h[i] ?? '') && c.h[i] === undefined && c.p[i] !== '-' && c.p[i] !== '?').slice(0, 12); for (const i of S) putSeat(w, `SL:GA-${i}`, c.p[i], 2026, 'b');
  go(w, E28 + 3, E28); const i = S.find((x) => c.nx!.h[x] === undefined && yearAt(c.nx!.y, x) === 2026); assert.ok(i !== undefined, 'nincs újraválasztott lappangó tag'); const of = `SL:GA-${i}`, key = holder(us, of)!.h, q = PEOPLE.promote(w, key, { st, party: holder(us, of)!.p });
  const r = open(w, of, nextRegular(w, of, w.day), { force: 1 })!; assert.ok(r.c.some((x) => x.p === q.id)); assert.equal(q.of, of); assert.equal(c.nx!.h[i!], q.id); ok(w);
  go(w, until(w, of, E28)); assert.equal(holder(us, of)!.h, q.id); assert.equal(yearAt(c.y, i!), 2026); assert.equal(c.o[i!], 'b'); assert.equal(r.c.find((x) => x.p === q.id)!.inc, 1);
});

test('törvényhozás a választás napján megalakuló kamarában: a leváltott valós tag semleges bejegyzése, a korábbi hely és az eredet', () => {
  const w = eve28(), us = w.us!, fl = stOf('FL'), of = legIn('FL', 'L', (o, _i, h) => isReal(h) && nextRegular(w, o, w.day) === E28, w), old = holder(us, of)!.h, { p } = sole(w, of, E28, D); assert.equal(termStart(w, of, E28), E28);
  const free = (k: number): OfficeKey => legIn('FL', 'L', (o, i, h) => i > k && o !== of && h !== '' && nextRegular(w, o, w.day) === E28, w);
  // lappangó polgármester: a régi helye csak a kamara megalakulásakor ürül meg; seriff: az eredete a megyei tisztség
  let low: OfficeKey = ''; for (let i = n1; i < placeCol('st').length && !low; i++) { const o = `M:${i}`; if (placeCol('st')[i] === fl && exists(us, o) && holder(us, o)!.lat && nextRegular(w, o, w.day) > E28) low = o; } assert.ok(low);
  const t1 = free(parseOffice(of).i), t2 = free(parseOffice(t1).i), q = PEOPLE.promote(w, holder(us, low)!.h, { st: fl, party: D, home: placeCol('cty')[parseOffice(low).i] }); rig(w, t1, E28, [{ p: q.id, pa: D }]);
  const cb = Array.from(countyCols().st, (s, i) => (s === fl ? `SH:${i}` : '')).find((o) => o !== '' && exists(us, o) && !isReal(holder(us, o)!.h)); assert.ok(cb); const b = mk(w, cb, D);
  putSeat(w, cb, raceRules(w, cb).partisan ? letter(us, D) : 'A', 2024, '-', { h: b.id }); rig(w, t2, E28, [{ p: b.id, pa: D }]); ok(w);
  go(w, E28 + 1, E28); sitsLeg(w, of, p.id, 2028); sitsLeg(w, t1, q.id, 2028); sitsLeg(w, t2, b.id, 2028);
  assert.notEqual(holder(us, low)!.h, q.lk, 'a továbblépő személy a régi helyén is szerepel'); assert.notEqual(holder(us, cb)!.h, b.id); assert.equal(chamber(us, fl, 'L')!.o[parseOffice(t2).i], 'e'); assert.equal(chamber(us, fl, 'L')!.o[parseOffice(of).i], '-');
  assert.deepEqual(us.log.e.filter((e) => e.a?.includes(old) && e.d >= E28).map((e) => [e.t, e.k]), [['{p0} megbízatása lejárt: {o0}.', 'person']]);
});

test('törvényhozás: a követett helyek a választási nap számlálóiban is szerepelnek', () => {
  const of = legIn('NJ', 'L', (o) => canRun(at(E27 - 1), o), at(E27 - 1)), run = (keep: boolean): Record<string, number> => { const w = at(E27 - 1), us = w.us!, h = holder(us, of)!; if (keep) rig(w, of, E27, [{ p: h.h, pa: h.p }]); else sole(w, of, E27, h.p === D ? R : D); const a = { ...us.log.s }; step(w); return Object.fromEntries(['leg.up', 'leg.turn', 'leg.flip', 'leg.unc'].map((k) => [k, (us.log.s[k] ?? 0) - (a[k] ?? 0)])); };
  const a = run(true), b = run(false); assert.equal(b['leg.up'], a['leg.up']); assert.equal(b['leg.turn'], a['leg.turn'] + 1); assert.equal(b['leg.flip'], a['leg.flip'] + 1); assert.equal(b['leg.unc'], a['leg.unc']); assert.ok(a['leg.up'] > 200);
});

// ================================================================ 2. tömegesen eldöntött helyi tisztségek
const n1 = placeTierCount(1);
/** A helyi hely oszlopának jele és eredete. */
function cellOf(us: UsState, of: OfficeKey): { ch: string; o: string } {
  const r = parseOffice(of), at2 = (c: { p: string; o: string }, i: number): { ch: string; o: string } => ({ ch: c.p[i], o: c.o[i] });
  switch (r.k) { case 'M': return at2({ p: us.loc.t2.m, o: us.loc.t2.o }, r.i - n1); case 'CC': return at2(us.loc.city[r.i].cs, r.seat!); case 'CB': return at2(us.cty.bs[r.i], r.seat!); case 'SB': return at2(us.loc.sb, schoolOffset(r.i) + r.seat!); default: { const k = r.k === 'CE' ? 'ex' : r.k === 'SH' ? 'sh' : 'da'; return at2({ p: us.cty[k], o: us.cty.o[k] }, r.i); } }
}
function localOf(w: World, k: string, part: boolean, day = E27): OfficeKey {
  const us = w.us!, body = k === 'CB' || k === 'CC' || k === 'SB';
  for (let i = k === 'M' ? n1 : 0; i < 3500; i++) {
    if (body && !(bodySeats(k as 'CB', i).n > 0)) continue;
    for (const s of body ? [1, 0] : [-1]) { const of = body ? `${k}:${i}-${s}` : `${k}:${i}`; if (!body && !exists(us, of)) continue; if (k === 'CC' && us.loc.city[i]?.al) continue; if (nextRegular(w, of, day - 1) === day && termStart(w, of, day) === day && raceRules(w, of).partisan === part && !isReal(holder(us, of)?.h ?? '')) return of; }
  }
  return '';
}
test('helyi tisztségek: polgármester, tanács, megyei testület, megyei vezető, ügyész, seriff, iskolaszék – a követett verseny dönt, a tömeges számítás kihagyja', () => {
  const w = eve(), us = w.us!, L: { of: OfficeKey; p: UsPerson; r: UsRace }[] = [];
  for (const [k, part] of [['M', true], ['M', false], ['CC', true], ['CC', false], ['CB', true], ['CE', true], ['DA', true], ['SH', true], ['SB', false], ['SB', true]] as const) { const of = localOf(w, k, part); if (!of) { assert.equal(k + part, 'SBtrue', 'nincs vizsgálható hely: ' + k + part); continue; } L.push({ of, ...sole(w, of, E27, part ? R : D) }); }
  assert.ok(new Set(L.map((x) => kindOf(x.of))).size === 7); ok(w); const mem = counted(us, 'lo.n');
  go(w, E27, E27);
  for (const { of, p, r } of L) {
    const np = !raceRules(w, of).partisan, c = cellOf(us, of);
    assert.equal(r.stg, 'done', `${of}: a verseny a választás napján nem dőlt el (a helyet a tömeges számítás töltötte be)`); assert.equal(holder(us, of)!.h, p.id, of); assert.equal(person(us, p.id)!.of, of);
    // pártonkívüli tisztség oszlopában a győztes tömbjének jele áll, pártalapúnál a pártkódja; az eredete ismert
    assert.equal(c.ch, np ? (p.p === us.env.top[0] ? 'A' : 'B') : letter(us, p.p), of); assert.notEqual(c.o, '?', of);
    assert.deepEqual(stations(us, p.id).map((s) => s[1]), ['E'], of);
  }
  assert.ok(counted(us, 'lo.n') > mem + 1000);
  go(w, E27 + 40, E27); for (const { of, p } of L) assert.equal(holder(us, of)!.h, p.id, of);
  const w2 = eve(); n -= L.length; for (const x of L) sole(w2, x.of, E27, raceRules(w2, x.of).partisan ? R : D); trio(w2, E27, E27 + 40); same(w, w2, 'azonos parancsok, eltérő pálya');
});

test('helyi tisztségek: rendes úton megnyitott versenyek – a győztes ül a helyen', () => {
  const w = at(dayOf(2027, 2, 3)), us = w.us!, L = [localOf(w, 'M', true), localOf(w, 'M', false), localOf(w, 'CB', true), localOf(w, 'SB', false), localOf(w, 'SH', true)].map((of) => { const r = open(w, of, E27, { force: 1 })!; enter(w, r, mk(w, of, D).id, D, { q: 0.8, m: 2 }); if (raceRules(w, of).prim === 'none') for (const c of r.c) c.w = 1; return r; });
  go(w, E27 + 3, E27); for (const r of L) { assert.equal(holder(us, r.of)!.h, winner(w, r), r.of); assert.equal(us.el.res.find((x) => x.of === r.of)!.d, E27, `${r.of}: nem a választás napján dőlt el`); }
});

test('kisvárosi polgármester: az újraválasztott valós hivatalban lévő nem okoz hibát, és csak semleges eseményt kap', () => {
  const w = eve(), us = w.us!, M = Object.keys(us.loc.h).filter((of) => { const h = us.loc.h[of]; return kindOf(of) === 'M' && isReal(h) && nextRegular(w, of, E27 - 1) === E27 && realCanRun(w, h, of) && !realLeaves(w, h, of, termStart(w, of, E27)); }).sort(), a = M.find((of) => raceRules(w, of).partisan)!, b = M.find((of) => !raceRules(w, of).partisan)!; assert.ok(a && b);
  const H = [a, b].map((of) => ({ of, h: holder(us, of)!, c: cellOf(us, of), r: rig(w, of, E27, [{ p: us.loc.h[of], pa: holder(us, of)!.p }]) })); for (const x of H) assert.equal(x.r.c[0].inc, 1);
  go(w, E27 + 60, E27);
  for (const { of, h, c, r } of H) {
    assert.equal(winner(w, r), h.h); assert.equal(us.el.res.find((x) => x.of === of)!.d, E27); assert.equal(holder(us, of)!.h, h.h); assert.equal(cellOf(us, of).ch, c.ch); assert.deepEqual(stations(us, h.h).map((s) => s.slice(1)), [['R', of, 1]]);
    for (const e of us.log.e) if (e.a?.includes(h.h) && e.src !== 'pend') assert.ok(['lo.mayor', 'person'].includes(e.k), e.k);
  }
});

test('kisvárosi polgármester: a vesztes, illetve nem induló valós hivatalban lévő semlegesen távozik', () => {
  const w = eve(), us = w.us!, M = Object.keys(us.loc.h).filter((of) => kindOf(of) === 'M' && isReal(us.loc.h[of]) && nextRegular(w, of, E27 - 1) === E27).sort(), of = M[0], h = us.loc.h[of], { p } = sole(w, of, E27, D);
  go(w, until(w, of, E27) + 30, E27); assert.equal(holder(us, of)!.h, p.id); assert.equal(us.loc.h[of], p.id); assert.deepEqual(stations(us, h).filter((s) => !'TX'.includes(s[1])), []);
  const own = us.log.e.filter((e) => e.a?.includes(h) && e.d >= E27); assert.equal(own.length, 1); assert.match(own[0].t, /megbízatása|távozott/);
});

test('kisvárosi polgármester: a választáson alulmaradt valós hivatalban lévő csak az eredményt és a megbízatása végét kapja', () => {
  const w = at(E27 - 1), us = w.us!, { of, h, r } = beaten(w, Object.keys(us.loc.h).filter((x) => kindOf(x) === 'M' && canRun(w, x)).sort()); go(w, until(w, of, E27) + 30, E27);
  const x = winner(w, r); assert.ok(isFict(x)); assert.equal(holder(us, of)!.h, x); assert.deepEqual(stations(us, h).map((s) => s.slice(1)), [['D', of]]); for (const e of us.log.e) if (e.a?.includes(h) && e.d >= E27) assert.ok(['lo.mayor', 'person'].includes(e.k), e.k);
});

test('helyi időközi választás követett versenye', () => {
  const w = eve(), us = w.us!, of = localOf(w, 'CC', false), day = E27 + 20, p = mk(w, of, R), r = rig(w, of, day, [{ p: p.id, pa: R }], 1); schedule(w, day, 'special', of);
  go(w, day, day); assert.equal(r.stg, 'done', 'a verseny a választás napján nem dőlt el'); assert.equal(holder(us, of)!.h, p.id); go(w, day + 5, day);
});

// ================================================================ 3. korhatár
const mayRun = (w: World, pid: Pid, of: OfficeKey, day: number): boolean => { assert.equal(typeof RACE.mayRun, 'function', 'a race.ts nem ad korhatár-ellenőrzést (mayRun)'); return RACE.mayRun(w, pid, of, day); };
test('korhatár: a 23 éves jelölt felvétele a szenátusi versenybe hibát dob', () => {
  const w = at(dayOf(2027, 2, 3)), of = 'S:NY-3', day = nextRegular(w, of, w.day), r = open(w, of, day, { force: 1 })!, y = ymd(day).y, kid = create(w, { st: stOf('NY'), party: D, key: 'gyerek', b: y - 23 })!, adult = create(w, { st: stOf('NY'), party: D, key: 'felnott', b: y - 30 })!;
  assert.throws(() => enter(w, r, kid.id, D), /korhatár/); assert.equal(r.c.some((c) => c.p === kid.id), false); enter(w, r, adult.id, D);
  const sl = 'SL:NY-4', q = open(w, sl, nextRegular(w, sl, w.day), { force: 1 })!, y2 = ymd(q.day).y, c20 = create(w, { st: stOf('NY'), party: D, key: 'husz', b: y2 - 20 })!, c21 = create(w, { st: stOf('NY'), party: D, key: 'huszonegy', b: y2 - 21 })!;
  assert.throws(() => enter(w, q, c20.id, D), /korhatár/); enter(w, q, c21.id, D); ok(w);
  // a hivatalban lévő a saját helyéért a korhatár alatt is indulhat (a megválasztásakor már teljesítette)
  const own = 'SL:NY-7', st = stOf('NY'), i = 7, young = create(w, { st, party: D, key: 'fiatal', b: y2 - 20 })!, r3 = open(w, own, nextRegular(w, own, w.day), { force: 1 })!; r3.c = []; r3.open = 1; if (isReal(holder(w.us!, own)!.h)) { const c = chamber(w.us!, st, 'L')!; delete c.h[i]; w.us!.sv++; }
  putSeat(w, own, letter(w.us!, D), 2026, '-', { h: young.id }); assert.equal(r3.c.find((c) => c.p === young.id)?.inc, 1); ok(w);
});
test('mayRun: életkor, élet, visszavonulás, másik verseny, lakóhely', () => {
  const w = at(dayOf(2027, 2, 3)), us = w.us!, NY = stOf('NY'), S = 'S:NY-3', day = nextRegular(w, S, w.day), y = ymd(day).y, mkp = (k: string, b: number, st = NY, home?: number): UsPerson => create(w, { st, party: D, key: k, b, ...(home !== undefined ? { home } : {}) })!;
  const a = mkp('a', 1980); for (const [of, lo] of [['S:NY-3', 30], ['H:NY-3', 25], ['G:NY', 30], ['AG:NY', 28], ['P', 35], ['SL:NY-4', 21], ['SU:NY-4', 21]] as const) { const d = nextRegular(w, of, w.day), y1 = ymd(d).y; assert.equal(mayRun(w, mkp('i' + of, y1 - lo).id, of, d), true, of); assert.equal(mayRun(w, mkp('n' + of, y1 - lo + 1).id, of, d), false, of); }
  assert.equal(mayRun(w, mkp('gy', y - 23).id, S, day), false); assert.equal(mayRun(w, a.id, S, day), true); assert.equal(mayRun(w, a.id, 'S:NJ-1', nextRegular(w, 'S:NJ-1', w.day)), false, 'más tagállam');
  const out = mkp('ki', 1970); PEOPLE.retire(w, out.id, ['1 ok']); assert.equal(mayRun(w, out.id, S, day), false); const dead = mkp('halott', 1970); PEOPLE.die(w, dead.id); assert.equal(mayRun(w, dead.id, S, day), false);
  const r = open(w, S, day, { force: 1 })!; enter(w, r, a.id, D); assert.equal(mayRun(w, a.id, S, day), true); assert.equal(mayRun(w, a.id, 'G:NY', nextRegular(w, 'G:NY', w.day)), false, 'másik versenyben');
  // a megválasztott, hivatalba lépésre váró személy más tisztségért nem indulhat, a sajátjáért igen
  elect(w, { d: w.day + 60, of: 'SL:NY-4', h: mkp('varo', 1980).id, p: D, by: 'el', src: 'sim' }); const wait = us.nx.find((e) => e.of === 'SL:NY-4')!.h; assert.equal(mayRun(w, wait, 'SL:NY-5', nextRegular(w, 'SL:NY-5', w.day)), false, 'más tisztségre megválasztva vár'); assert.equal(mayRun(w, wait, 'SL:NY-4', nextRegular(w, 'SL:NY-4', w.day)), true);
  // helyi tisztség: a hely megyéjében kell laknia (ha a lakóhelye ismert)
  const m = localOf(w, 'M', true), st = placeCol('st')[parseOffice(m).i], cty = placeCol('cty')[parseOffice(m).i], far = countyCols().st.findIndex((s, i) => s === st && i !== cty);
  assert.equal(mayRun(w, mkp('itt', 1980, st, cty).id, m, E27), true); assert.equal(mayRun(w, mkp('ott', 1980, st, far).id, m, E27), false);
  // valós személy: csak a betöltött tisztségéért; lappangó, ismeretlen és nem választott tisztség: soha
  const of = legIn('NJ', 'L', (o, _i, h) => isReal(h) && realCanRun(w, h, o), w), h = holder(us, of)!.h; assert.equal(mayRun(w, h, of, E27), true); assert.equal(mayRun(w, h, 'H:NJ-3', E28), false); assert.equal(mayRun(w, 'f999999', S, day), false); assert.equal(mayRun(w, a.id, 'J:0', day), false);
  assert.equal(RACE.AP_GEN, 0.008); assert.equal(RACE.AP_GEN_MAX, 0.15);
});

// ================================================================ 4–6. a fiktív modul kapcsolói
test('create: a megadott 14 jel változatlanul bekerül, az erő az első hétből számolódik, a többi sorsolás ugyanaz; g nélkül a személy bájtra azonos', () => {
  const w = at(dayOf(2027, 2, 3)), v = JSON.parse(JSON.stringify(w)) as World, o = { st: 32, party: D, key: 'jelek' }, g = 'A_-9z0BCDEFGHI';
  const a = create(w, o)!, b = create(v, { ...o, g, fic: 1 })!; assert.equal(b.g, g); assert.equal(b.fic, 1); assert.ok(!('fic' in a));
  assert.deepEqual({ ...b, g: 0, q: 0, fic: 0 }, { ...a, g: 0, q: 0, fic: 0 }); assert.notEqual(a.q, b.q);
  const t = PEOPLE.traits(b), z = PEOPLE.traits(a), s = (x: number[]): number => ((x[2] + x[3] + x[5] + x[6]) / 4 - 0.53) * 2.2; if (Math.abs(b.q) < 1) assert.ok(Math.abs(b.q - a.q - (s(t) - s(z))) < 2e-4);
  assert.equal(create(v, { ...o, key: 'eros', g, q: 0.3 })!.q, 0.3); for (const bad of ['', 'rövid', g + 'A', 'A_-9z0BCDEFGH!']) assert.throws(() => create(v, { ...o, key: 'x' + bad, g: bad }), /vonásjel/);
  // a megadott jelek nélküli alak a bevezetés előtti programmal azonos személyt ad (a rögzített érték a jelek bevezetése előtti, az intézményi kalibrációt már tartalmazó változatból való; az azonosító sorszáma a 4b hullám kalibrációjával eggyel nőtt, mert a kezdőnapi versenyekben eggyel több személy születik)
  assert.equal(JSON.stringify(a), PIN); ok(v);
});
const PIN = '{"id":"f71","n":"Stephen Johnston","sx":0,"b":1993,"g":"qRxdusnaRVb3YS","st":32,"p":"USA-0","car":[],"fame":0.0696,"q":0.2847,"seen":20852}';

test('setHome: csak tisztség és jelöltség nélküli kitalált személyre; a nap közös jelöltforrása követi', () => {
  assert.equal(typeof PEOPLE.setHome, 'function', 'a people.ts nem ad költözést (setHome)');
  const w = at(dayOf(2027, 2, 3)), us = w.us!, NY = stOf('NY'), NJ = stOf('NJ'), C = countyCols().st, nj = C.indexOf(NJ), ny = C.indexOf(NY), p = create(w, { st: NY, party: D, home: ny, key: 'koltozo', b: 1975 })!, sv = us.sv;
  PEOPLE.setHome(w, p.id, NJ, nj); assert.equal(p.st, NJ); assert.equal(p.home, nj); assert.equal(us.sv, sv); ok(w);
  assert.throws(() => PEOPLE.setHome(w, p.id, NY, nj), /megye/); assert.throws(() => PEOPLE.setHome(w, p.id, 99, nj)); assert.throws(() => PEOPLE.setHome(w, holder(us, 'G:NY')!.h, NJ, nj), /valós/);
  const held = Object.values(us.ppl.a).find((x) => x.of !== undefined); if (held) assert.throws(() => PEOPLE.setHome(w, held.id, NJ, nj), /tisztség/);
  const r = open(w, 'S:NJ-1', nextRegular(w, 'S:NJ-1', w.day), { force: 1 })!; enter(w, r, p.id, D); assert.throws(() => PEOPLE.setHome(w, p.id, NY, ny), /verseny/);
  // a nap közös jelöltforrásának felépülése után költöző személyek: aznap már az új tagállamukban érhetők el, a régiben nem
  const Q = new Set(Array.from({ length: 40 }, (_, i) => create(w, { st: NY, party: D, home: ny, key: 'koltozo/' + i, b: 1975 })!.id)), hits = (st: string, from: number): Pid[] => [0, 1, 2].flatMap((i) => RACE.emerge(w, `SL:${st}-${from + i}`, D, 24, w.day)).filter((id) => Q.has(id));
  step(w); assert.ok(hits('NY', 4).length > 0); for (const id of Q) if (person(us, id)!.st === NY) PEOPLE.setHome(w, id, NJ, nj); assert.equal(hits('NY', 9).length, 0); assert.ok(hits('NJ', 4).length > 0); ok(w);
});

test('a fiktív modul helye: sorrend, csonk, jelölések', async () => {
  const M = HOOKS.MODS as readonly string[]; assert.equal(M[M.indexOf('start') + 1], 'fiction'); assert.equal(M[M.indexOf('fiction') + 1], 'link'); assert.ok(HOOKS.wiring().includes('month:fiction'));
  const w = newGame({ seed: 'fic', mode: 'observer', country: 'HUN' }); assert.throws(() => (initUs as (x: World, o?: unknown) => void)(w, { fic: { id: 'x' } }), /ismeretlen kitalált település/);
  const v = at(dayOf(2027, 2, 3)), pos = [0.5, 0.5, 0.5, 0.5], sty = [0.7, 0.3, 0.3, 0.7], a = PARTIES.found(v, { n: 'Próba Lista', s: 'PL', pos, sty, only: 32, why: ['1 ok'], fic: 1 }); assert.equal(a.fic, 1); assert.ok(!('fic' in PARTIES.found(v, { n: 'Másik Lista', s: 'ML', pos, sty, only: 32, why: ['1 ok'] })));
});
