/**
 * Tagállami választások (src/usa/elect-state.ts): a 2027–2030-as tagállami naptárak a dokumentált ciklusokkal, lépcsőzetes kamarák, közös jelölés, utódlás és megüresedések, visszahívás,
 * a valós személyek zárt eseménylistája, determinizmus, és hosszú futás statisztikái. A világ a dokumentált 2027-01-01-i kezdőállapot (initUs).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf } from '../src/core/calendar.ts';
import { initUs, usDay } from '../src/usa/index.ts';
import { labRun } from '../src/usa/lab.ts';
import { validate } from '../src/usa/check.ts';
import { run } from '../src/usa/hooks.ts';
import { setStrict } from '../src/usa/guard.ts';
import { counted, isReal } from '../src/usa/log.ts';
import { create, isFict } from '../src/usa/people.ts';
import { UNKNOWN, VACANT, type Pid, type UsCycle, type UsState } from '../src/usa/types.ts';
import { OF, USPS, stOf } from '../src/usa/office.ts';
import { electionDay, nextRegular, officeKind, setRule, stNum, stRule, termStart } from '../src/usa/rules.ts';
import { chamber, elect, electOf, exists, holder, nextInLine, putSeat, stations, tallyStates, vacate } from '../src/usa/seats.ts';
import { nextDue, unschedule } from '../src/usa/calendar.ts';
import { EMPTY, NONPART } from '../src/usa/cols.ts';
import { fillVacancy, governorUp, recallHazard, seatsUp, stateElectionDay } from '../src/usa/elect-state.ts';

setStrict(true);
const D = 'USA-0', R = 'USA-1';
const memo = new Map<number, string>();
/** Friss világ az első `n` nap lejátszása után. */
function at(n = 0): World { let s = memo.get(n); if (!s) { const w = newGame({ seed: 'usa-elect-state', mode: 'observer', country: 'HUN' }); initUs(w); for (let i = 0; i < n; i++) { w.day++; usDay(w); } memo.set(n, (s = JSON.stringify(w))); } return JSON.parse(s) as World; }
const CALM = 104; // 2027. április 14.: minden függő változás hatályba lépett
const ok = (w: World, m = ''): void => assert.deepEqual(validate(w), [], m);
const go = (w: World, day: number): void => { while (w.day < day) { w.day++; usDay(w); } };
let k = 0;
/** Kitalált betöltő közvetlen beírása egy tisztségbe (a teszt kedvéért; a valós betöltő a zárt eseménylista miatt ciklus közben nem távozhat). */
function plant(w: World, kind: 'G' | 'LG' | 'AG' | 'SS', st: number, party: string): Pid {
  const us = w.us!, p = create(w, { st, party, key: 'teszt' + k++ })!, of = OF.st(kind, st), since = w.day - 400;
  us.st[st].off[kind] = { h: p.id, p: party, since, by: 'el' }; p.of = of; p.since = since; us.sv++; us.el.races = us.el.races.filter((r) => r.of !== of); return p.id;
}
const codes = (l: readonly number[]): string => l.map((i) => USPS[i]).sort().join(' ');
const all = (us: UsState): number[] => us.st.map((_, i) => i);
const states = (us: UsState): number[] => all(us).filter((i) => us.st[i].k === 'state');

// ---------------------------------------------------------------- naptár
test('kormányzóválasztások 2027–2030: a dokumentált ciklusok szerint', () => {
  const w = at(), us = w.us!, up = (y: number): string => codes(states(us).filter((i) => governorUp(w, i, y)));
  assert.equal(up(2027), 'KY LA MS'); assert.equal(up(2029), 'NJ VA');
  assert.equal(up(2028), 'DE IN MO MT NC ND NH UT VT WA WV');
  assert.equal(up(2030).split(' ').length, 36); assert.ok(up(2030).includes('NH') && up(2030).includes('VT'));
  // a főváros és a területek saját ciklusa
  assert.equal(codes(all(us).filter((i) => us.st[i].k !== 'state' && governorUp(w, i, 2028))), 'AS PR'); assert.equal(codes(all(us).filter((i) => us.st[i].k !== 'state' && governorUp(w, i, 2030))), 'DC GU MP VI');
});
test('törvényhozási választások 2027–2030, a páratlan évi napok és a kamarák `up` mezője', () => {
  const w = at(), us = w.us!, has = (y: number): string => codes(all(us).filter((i) => us.st[i].leg.some((c) => seatsUp(w, i, c.k, y).length > 0)));
  assert.equal(has(2027), 'LA MS NJ VA'); assert.equal(has(2029), 'NJ VA');
  assert.equal(seatsUp(w, stOf('NJ'), 'U', 2029).length, 0); assert.equal(seatsUp(w, stOf('NJ'), 'L', 2029).length, 80); assert.equal(seatsUp(w, stOf('VA'), 'U', 2029).length, 0); assert.equal(seatsUp(w, stOf('VA'), 'U', 2027).length, 40);
  for (const c of ['AL', 'MD']) assert.equal(seatsUp(w, stOf(c), 'L', 2028).length, 0, c);
  assert.equal(nextDue(us, 'gen', '2027'), electionDay(2027)); assert.equal(nextDue(us, 'gen', '2029'), 0, 'huszonhat hónapon túl nincs tétel');
  for (const i of all(us)) for (const c of us.st[i].leg) { assert.ok(c.up > w.day, USPS[i]); assert.ok(seatsUp(w, i, c.k, new Date(c.up * 864e5).getUTCFullYear()).length > 0, USPS[i] + c.k); }
  assert.equal(stateElectionDay(w, stOf('KY'), 2027), electionDay(2027)); assert.equal(stateElectionDay(w, stOf('CA'), 2027), 0); assert.equal(stateElectionDay(w, stOf('CA'), 2028), electionDay(2028));
  assert.equal(seatsUp(w, stOf('NE'), 'L', 2028).length, 0);
  // a kamaránként összevont számítás minden évben és minden helyen egyezik a szabálykönyvvel
  for (const i of all(us)) for (const c of us.st[i].leg) for (let y = 2027; y < 2037; y++) { const s = new Set(seatsUp(w, i, c.k, y)), a = dayOf(y, 1, 1) - 1; for (let q = 0; q < c.n; q++) assert.equal(s.has(q), nextRegular(w, OF.leg(i, c.k, q), a) === electionDay(y), `${USPS[i]}${c.k}${q} ${y}`); }
});
test('lépcsőzetes kamarák: egy megbízatás alatt minden hely pontosan egyszer (vagy a tízéves rend szerint) kerül sorra, a felek nagyjából egyenlők', () => {
  const w = at(), us = w.us!;
  for (const i of all(us)) for (const c of us.st[i].leg) {
    const p = c.k === 'U' ? 'leg.u.' : 'leg.l.', term = stNum(w, i, `${p}term`), st = String(stRule(w, i, `${p}stagger`)), n = new Array<number>(c.n).fill(0), by: number[] = [];
    for (let y = 2027; y < 2027 + term; y++) { const u = seatsUp(w, i, c.k, y); by.push(u.length); for (const s of u) n[s]++; }
    if (st === '244' || st === 'a244' || st === 'o244') { assert.ok(n.every((x) => x >= 1 && x <= 2), USPS[i]); continue; }
    assert.deepEqual([...new Set(n)], [1], USPS[i] + c.k); assert.equal(by.reduce((a, b) => a + b, 0), c.n);
    if (st === 'h') { const q = by.filter((x) => x > 0); assert.equal(q.length, 2, USPS[i]); assert.ok(Math.abs(q[0] - q[1]) <= Math.max(3, 0.2 * c.n), `${USPS[i]}: ${q}`); }
  }
});
test('szabályváltozás: az `up` és a naptár követi a tagállam új rendjét', () => {
  const w = at(CALM), st = stOf('AL'); setRule(w, st, 'leg.l.term', 2, ['teszt 1']); setRule(w, st, 'leg.l.stagger', 'e2', ['teszt 1']);
  assert.equal(chamber(w.us!, st, 'L')!.up, electionDay(2028)); setRule(w, st, 'gov.cycle', 'oa', ['teszt 1']); assert.ok(governorUp(w, st, 2029)); ok(w);
});

// ---------------------------------------------------------------- megüresedések
test('utódlás: mind az 56 egységben a szabály szerinti sorrend, a helyettes helye is betöltődik', () => {
  const w = at(CALM), us = w.us!; let lg = 0, ss = 0;
  for (const st of all(us)) {
    const G = OF.st('G', st); plant(w, 'G', st, D); if (us.st[st].off.LG && officeKind(w, OF.st('LG', st)) === 'el') plant(w, 'LG', st, R);
    const next = nextInLine(w, G), rule = String(stRule(w, st, 'gov.succ')); vacate(w, G, 'dead');
    const h = holder(us, G)!; assert.ok(h.h !== VACANT && h.h !== UNKNOWN, USPS[st]); assert.equal(h.by, 'succ');
    if (next && !next.startsWith('~')) assert.equal(h.h, next, USPS[st]); else assert.ok(isFict(h.h));
    if (isReal(h.h)) assert.ok(next === h.h);
    if (exists(us, OF.st('LG', st))) { lg++; const l = holder(us, OF.st('LG', st))!; assert.ok(l.h && l.h !== h.h && !isReal(l.h), USPS[st]); } else if (rule === 'ss') ss++;
  }
  assert.ok(lg >= 48 && ss >= 2, `${lg} ${ss}`); ok(w);
});
test('más tagállami tisztség megüresedése: kitalált személy kinevezése; a kinevező a kormányzó', () => {
  const w = at(CALM), us = w.us!, st = stOf('GA'); plant(w, 'G', st, R); plant(w, 'AG', st, D); vacate(w, 'AG:GA', 'resign');
  const h = holder(us, 'AG:GA')!; assert.ok(isFict(h.h)); assert.equal(h.p, R); assert.equal(h.by, 'app');
  const before = JSON.stringify(us.st); fillVacancy(w, 'AG:GA', []); assert.equal(JSON.stringify(us.st), before, 'betöltött tisztséghez nem nyúl');
  assert.throws(() => fillVacancy(w, 'S:GA-2', [])); ok(w);
});
test('megüresedett törvényhozási hely: időközi választás vagy kinevezés a szabály szerint', () => {
  for (const [c, kind] of [['GA', 's'], ['OH', 'k'], ['NE', 'g'], ['PA', 's']] as const) {
    const w = at(CALM), us = w.us!, st = stOf(c), of = OF.leg(st, 'U', 3), ch = chamber(us, st, 'U')!; assert.equal(stRule(w, st, 'leg.vac'), kind);
    // a dokumentált valós tag ciklus közben nem távozhat: a hely előbb kitalált tagot kap
    if (ch.h[3]) { delete ch.h[3]; ch.r = ch.r.slice(0, 3) + '0' + ch.r.slice(4); us.sv++; }
    const was = c === 'NE' ? NONPART : ch.p[3]; putSeat(w, of, was, 2024, '-', { h: create(w, { st, party: c === 'NE' ? D : was === '0' ? D : R, key: 'tag' + c })!.id }); vacate(w, of, 'dead'); assert.equal(ch.p[3], EMPTY);
    const d = nextDue(us, 'special', of); assert.ok(d > w.day && d < w.day + 200, c); ok(w);
    const x = JSON.parse(JSON.stringify(w)) as World; unschedule(x, 'special', of); assert.ok(validate(x).some((m) => m.includes('kiírt választás')));
    w.day = d - 1; us.el.cal = us.el.cal.filter((q) => q[0] >= d); run('due:special', w, of, d);
    assert.notEqual(ch.p[3], EMPTY); if (c === 'NE') assert.equal(ch.p[3], NONPART); if (kind === 'k') assert.equal(ch.p[3], was, 'a kinevezett az előd pártjából kerül ki');
  }
});

// ---------------------------------------------------------------- visszahívás
test('visszahívás: csak kitalált kormányzó, csak ahol a szabály engedi, alacsony megítélésnél', () => {
  const w = at(CALM + 400), us = w.us!; for (const st of all(us)) if (!isFict(holder(us, OF.st('G', st))!.h)) assert.equal(recallHazard(w, st), 0, USPS[st]);
  const low = (c: string): number => { const st = stOf(c), p = plant(w, 'G', st, D); us.ppl.a[p].ap = 10; us.st[st].ap = 20; return recallHazard(w, st); };
  assert.ok(low('CA') > 0.02); assert.equal(low('TX'), 0); const st = stOf('CA'), G = OF.st('G', st), pid = holder(us, G)!.h; us.ppl.a[pid].ap = 90; us.st[st].ap = 60; assert.equal(recallHazard(w, st), 0);
  // kiírt szavazás: elégedetlenségnél más lép a tisztségbe, elégedettségnél marad
  for (const [ap, out] of [[2, true], [95, false]] as const) {
    const v = JSON.parse(JSON.stringify(w)) as World, u = v.us!, due = v.day + 1; u.ppl.a[pid].ap = ap; u.st[st].ap = ap; u.x!['elect-state']!.rc[G] = { d0: v.day - 10, due, h: pid, why: ['teszt 1'] };
    assert.ok(validate(v).some((m) => m.includes('naptári tétel nélkül'))); v.day = due; run('due:special', v, G, due);
    const h = holder(u, G)!; assert.equal(h.h !== pid, out, `megítélés ${ap}`); assert.ok(isFict(h.h)); assert.deepEqual(u.x!['elect-state']!.rc, {}); if (out) assert.equal(stations(u, pid).at(-1)![1], 'V');
    assert.ok(u.log.e.some((e) => e.k === 'st.recall'));
    // a megtartó szavazás bejegyzése is a (kitalált) tisztségviselőhöz kötődik, hogy a személy lapján és a fiktív modul jelölésével megjelenhessen
    if (!out) assert.ok(u.log.e.some((e) => e.k === 'st.recall' && e.a?.[0] === pid && /megtartották/.test(e.t)));
  }
});

// ---------------------------------------------------------------- választási napok
const long = (seed: string, years: number, each?: (w: World) => void): World => { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); labRun(w, years, each ? { each } : {}); return w; };
test('2027. november: a páratlan évi választás minden tagállami tisztsége és kamarája eldől, a hivatalba lépések a törvényes napon', () => {
  const w = at(), us = w.us!, day = electionDay(2027); go(w, day);
  const c = us.el.hist.find((x) => x.y === 2027)!; assert.equal(c.k, 'odd'); assert.equal(Object.values(c.gov!).reduce((a, b) => a + b, 0), 50); assert.equal(c.fl!.length, 4);
  for (const s of ['LA', 'MS', 'NJ', 'VA']) { const st = stOf(s); for (const x of us.st[st].leg) if (seatsUp(w, st, x.k, 2027).length) { assert.equal(x.nx!.d, termStart(w, OF.leg(st, x.k, 0), day), s); assert.ok(x.up > day); } }
  ok(w); go(w, dayOf(2028, 2, 1)); ok(w);
  for (const s of ['KY', 'LA', 'MS']) for (const q of ['G', 'LG', 'AG', 'SS'] as const) { const h = holder(us, `${q}:${s}`)!; assert.ok(h.h && h.h !== UNKNOWN, `${q}:${s}`); if (isReal(h.h)) assert.ok('RE'.includes(stations(us, h.h).at(-1)![1])); assert.equal(nextRegular(w, `${q}:${s}`, w.day), electionDay(2031)); }
  // közös jelölés: Kentuckyban a kormányzó és a helyettese ugyanannak a pártnak a tagja
  assert.equal(holder(us, 'LG:KY')!.p, holder(us, 'G:KY')!.p);
  const t = tallyStates(us); assert.deepEqual(t.gov, c.gov, 'az összesítés megegyezik a hivatalba lépések utáni állással');
});
test('közös jelölés: a kormányzóval együtt dől el a helyettes, valós helyettes csak a saját tisztségéért', () => {
  const w = at(CALM), us = w.us!, day = electionDay(2027); go(w, day - 1);
  const st = stOf('KY'), d = termStart(w, 'G:KY', day), n = us.st[st].off.LG.h; assert.ok(isReal(n));
  for (const p of [D, R]) {
    const v = JSON.parse(JSON.stringify(w)) as World, pid = create(v, { st, party: p, key: 'kormányzó' + p })!.id; v.day = day; v.us!.el.races = v.us!.el.races.filter((r) => r.of !== 'G:KY');
    elect(v, { d, of: 'G:KY', h: pid, p, by: 'el', src: 'sim', m: 0.05 }); run('elected', v, 'G:KY', day);
    const e = electOf(v.us!, 'LG:KY')!; assert.ok(e); assert.equal(e.d, d); assert.equal(e.p, p); assert.ok(isFict(e.h), 'új kormányzóval új, kitalált helyettes');
    const one = JSON.stringify(v.us!.nx); run('elected', v, 'G:KY', day); assert.equal(JSON.stringify(v.us!.nx), one, 'ismételt értesítés nem változtat');
  }
});
test('determinizmus: két futás és a JSON-kör után folytatott futás egyezik', () => {
  const a = at(300), b = JSON.parse(JSON.stringify(a)) as World; labRun(a, 2.2); labRun(b, 1.1); const c = JSON.parse(JSON.stringify(b)) as World; labRun(c, 0); while (c.day < a.day) { labRun(c, Math.min(1, (a.day - c.day) / 365.25)); }
  assert.equal(JSON.stringify(c.us), JSON.stringify(a.us));
});
/** A tagállami réteget érintő ellenőrzők (a teljes állapot hosszú futását a hullám közös tesztje vizsgálja). */
test('hosszú futás: kormányzók, kamarák, egységes kormányzások és a valós személyek zárt eseménylistája', () => {
  let bad = 0; const seen = new Set<Pid>();
  const w = long('usa-elect-state-h', 30, (x) => {
    if ((x.day / 30 | 0) % 6 === 0) { const v = validate(x); if (v.length) { bad++; assert.deepEqual(v, []); } }
    for (const of of Object.keys(x.us!.x!['elect-state']!.rc)) assert.ok(isFict(x.us!.x!['elect-state']!.rc[of].h));
    for (const u of x.us!.st) for (const q of Object.keys(u.off)) if (isReal(u.off[q].h) && !u.off[q].doc && x.day > x.us!.d0 + 5900) seen.add(u.off[q].h);
  });
  const us = w.us!, H = us.el.hist.filter((c: UsCycle) => c.k !== 'sp'); assert.equal(bad, 0); assert.equal(seen.size, 0, '16 év után nincs valós személy a követett tagállami tisztségekben');
  for (const c of H) { assert.equal(Object.values(c.gov!).reduce((a, b) => a + b, 0), 50, String(c.y)); assert.ok(Object.values(c.tri!).reduce((a, b) => a + b, 0) <= 49); assert.ok((c.fl![2] ?? 0) <= 38); }
  for (const u of us.st) for (const c of u.leg) { assert.ok(!c.r.includes('1'), u.id); if (stNum(w, stOf(u.id), 'leg.np') === 1) assert.ok(/^[~-]+$/.test(c.p), u.id); }
  assert.ok(counted(us, 'leg.up') > 60000); const g = counted(us, 'flip.gov') / 30; assert.ok(g > 0.5 && g < 7, `kormányzói pártváltás évente ${g}`);
});
