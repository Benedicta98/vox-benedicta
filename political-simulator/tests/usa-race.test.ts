/**
 * Az amerikai mély modell versenyei (src/usa/race.ts): azonosítók, a valós személyek szabályai, jelöltek megjelenése, választási rendszerek, a szakaszok lánca naptári tételekkel, a feldolgozási
 * sorrendtől való függetlenség, a tömeges eldöntés mechanizmusa és arányai, a többéves futás a többi választási modullal együtt. A mércék a csomag dokumentált arányai (benchmarks), sávként.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, weekday, ymd } from '../src/core/calendar.ts';
import { initUs, usDay, validate } from '../src/usa/index.ts';
import { labRun } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { CAPS, type OfficeKey, type UsCand, type UsRace, type UsState } from '../src/usa/types.ts';
import { USPS, parseOffice, stOf } from '../src/usa/office.ts';
import { electionDay, nextRegular, raceRules, setRule, termStart } from '../src/usa/rules.ts';
import { chamber, electOf, holder, officesOf, stations } from '../src/usa/seats.ts';
import { isFict, create, isReal, person, realCanRun, realLeaves, setMe, stored } from '../src/usa/people.ts';
import { lean } from '../src/usa/voters.ts';
import { nextDue } from '../src/usa/calendar.ts';
import { counted } from '../src/usa/log.ts';
import { benchmarks } from '../src/usa/data.ts';
import { batch, conclude, decide, dhondt, emerge, enter, field, incumbentRuns, nominees, open, primaryDates, raceById, raceId, raceOf, rating, runners, settle, tracked, valence, withdraw, type BatchSeat } from '../src/usa/race.ts';

setStrict(true);
const D = 'USA-0', R = 'USA-1';
let base = '';
function fresh(): World { if (!base) { const w = newGame({ seed: 'usa-race', mode: 'observer', country: 'HUN' }); initUs(w); base = JSON.stringify(w); } return JSON.parse(base) as World; }
const go = (w: World, day: number): void => { while (w.day < day) { w.day++; usDay(w); } };
let calm = '';
/** 2027 áprilisa: minden függő változás hatályba lépett. */
function spring(): World { if (!calm) { const w = fresh(); go(w, dayOf(2027, 4, 14)); calm = JSON.stringify(w); } return JSON.parse(calm) as World; }
const E28 = electionDay(2028), clear = (w: World): UsState => { const us = w.us!; us.el.races = []; us.el.cal = us.el.cal.filter((c) => c[1] !== 'cert' && c[1] !== 'runoff' && c[1] !== 'recount'); return us; };
let n = 0;
/** Verseny saját mezőnnyel: a megadott pártok kitalált jelöltjei, egyforma erővel. */
function rig(w: World, of: OfficeKey, ps: string[], day = E28, q: number[] = []): UsRace {
  const us = clear(w), r = open(w, of, day, { force: 1 })!; r.c = []; r.open = 1; delete r.pd; delete r.prd; r.stg = 'field';
  ps.forEach((p, i) => { const x = create(w, { st: r.st, party: p, key: `${of}@rig${n++}`, sx: 0, b: 1975 })!; enter(w, r, x.id, p, { q: q[i] ?? 0, m: 0 }); }); void us; return r;
}
const nominate = (r: UsRace): void => { for (const c of r.c) c.w = 1; r.stg = 'gen'; };
const real = (us: UsState, kind: string, ok: (of: OfficeKey) => boolean): OfficeKey => officesOf(us, kind).find((of) => isReal(holder(us, of)!.h) && ok(of))!;

test('azonosító, besorolás, arányos kiosztás, előválasztási napok', () => {
  assert.equal(raceId('H:AL-1', E28), 'H:AL-1@2028'); assert.equal(raceId('S:NY-1', 21000, true), 'S:NY-1@21000');
  assert.deepEqual([0.3, 0.1, 0.05, 0.01, -0.01, -0.05, -0.1, -0.3].map(rating), ['safe0', 'likely0', 'lean0', 'toss', 'toss', 'lean1', 'likely1', 'safe1']);
  assert.deepEqual(dhondt([0.5, 0.3, 0.2], 5), [0, 1, 0, 2, 0]);
  const w = fresh();
  assert.deepEqual(primaryDates(w, stOf('TX'), 2026), { d: dayOf(2026, 3, 3), r: dayOf(2026, 5, 26) }); assert.equal(primaryDates(w, stOf('CA'), 2028).r, 0);
  for (const y of [2027, 2028, 2030, 2033]) for (let s = 0; s < 51; s++) { const p = primaryDates(w, s, y); assert.equal(ymd(p.d).y, y); assert.ok(p.d < electionDay(y) - 30 && (p.r === 0 || p.r > p.d), USPS[s] + y); }
  assert.equal(weekday(primaryDates(w, stOf('MS'), 2027).d), 2);
});

test('valós személy: csak a betöltött tisztségéért, szimulált jellemző nélkül, visszalépés nélkül', () => {
  const w = spring(), us = clear(w), of = real(us, 'H', (o) => { const h = holder(us, o)!; return realCanRun(w, h.h, o) && !realLeaves(w, h.h, o, termStart(w, o, E28)); }), h = holder(us, of)!;
  assert.equal(incumbentRuns(w, of, E28).runs, true);
  const r = open(w, of, E28, { force: 1 })!, c = r.c.find((x) => x.p === h.h)!; assert.ok(c); assert.equal(c.inc, 1); assert.equal(c.q, 0); assert.equal(c.cu, undefined);
  const v = valence(w, r, c, 'gen'); assert.deepEqual(Object.keys(v.parts).sort().filter((k) => k !== 'money'), ['inc']);
  for (const x of r.c) if (x !== c) assert.ok(!isReal(x.p));
  assert.throws(() => withdraw(w, r, h.h, ['1 ok']), /valós személy/);
  // más tisztségért nem
  const st = parseOffice(of).st, sen = officesOf(us, 'S', st)[0], s = open(w, sen, nextRegular(w, sen, w.day), { force: 1 })!; assert.throws(() => enter(w, s, h.h, h.p), /valós személy/);
  // szimulált jelölti jellemzővel vagy más párttal nem
  const of2 = real(us, 'H', (o) => o !== of && realCanRun(w, holder(us, o)!.h, o) && !!holder(us, o)!.p), h2 = holder(us, of2)!, r2 = open(w, of2, E28, { force: 1 })!; r2.c = [];
  assert.throws(() => enter(w, r2, h2.h, h2.p, { q: 0.5 }), /valós személy/); assert.throws(() => enter(w, r2, h2.h, h2.p, { cu: 'a' }), /valós személy/); assert.throws(() => enter(w, r2, h2.h, h2.p === D ? R : D), /valós személy/);
  // elnök, alelnök: versenyobjektum nincs, az újraindulás a cikluskorlát eltörlése után is kizárt
  assert.equal(open(w, 'P', E28, { force: 1 }), null); assert.equal(incumbentRuns(w, 'P', E28).runs, false);
  assert.throws(() => enter(w, r2, '~SL:AL-1@2022', D), /tárolt vagy valós/);
  assert.deepEqual(validate(w), []);
});

/** Ohio alsóháza csupa szimulált (lappangó) taggal, versenyek nélkül. */
function prepared(): World { const w = spring(), us = clear(w), c = chamber(us, stOf('OH'), 'L')!; c.h = {}; c.y = 'B6'.repeat(c.n); c.r = '0'.repeat(c.n); c.o = 'c'.repeat(c.n); us.sv++; return w; }
test('a jelöltek megjelenése: soha nem valós, a területről, a pártból, foglalt személy nélkül, a pálya megőrzésével', () => {
  const w = prepared(), us = w.us!, st = stOf('OH'), all: string[] = []; let lat = 0;
  for (const k of ['S:OH-3', 'H:OH-3', 'AG:OH', 'G:OH'] as const) for (const p of [D, R]) {
    const ids = emerge(w, k, p, 4, E28); assert.equal(ids.length, 4); assert.equal(new Set(ids).size, 4);
    for (const id of ids) {
      const x = person(us, id)!; assert.ok(!isReal(id) && x, id); assert.equal(x.p, p); assert.equal(x.st, st); assert.ok(2028 - x.b >= 25 && 2028 - x.b <= 74); all.push(x.n);
      if (x.lk) { lat++; assert.equal(stations(us, id)[0][1], 'E'); assert.equal(holder(us, x.lk.slice(1, x.lk.indexOf('@')))!.h, x.lk); }
    }
  }
  assert.ok(lat > 2, 'lappangó törvényhozók is indulnak: ' + lat);
  const w2 = prepared(), again: string[] = []; for (const k of ['S:OH-3', 'H:OH-3', 'AG:OH', 'G:OH']) for (const p of [D, R]) for (const id of emerge(w2, k, p, 4, E28)) again.push(person(w2.us!, id)!.n);
  assert.deepEqual(again, all);
});

test('választási rendszerek saját mezőnnyel', () => {
  const w = spring();
  // zárt vagy nyitott pártelőválasztás: pártonként egy továbbjutó
  let r = rig(w, 'H:NY-1', [D, D, R, R]); assert.equal(decide(w, r, 'prim'), null); assert.equal(r.stg, 'gen'); assert.equal(nominees(r).length, 2); assert.equal(nominees(r, D).length, 1); assert.ok(r.c.every((c) => c.pr !== undefined));
  let x = decide(w, r, 'gen')!; assert.ok(x); assert.equal(x.sh.length, 2); assert.ok(Math.abs(x.sh[0][1] + x.sh[1][1] - 1) < 2e-3); assert.equal(x.wp, x.sh[0][0]); assert.ok(x.to > 0.3 && x.to < 0.9);
  // közös előválasztás, a két legjobb jut tovább (egy párt két jelöltje is lehet)
  assert.equal(raceRules(w, 'H:CA-12').prim, 'top2'); r = rig(w, 'H:CA-12', [D, D, D, R]); decide(w, r, 'prim'); assert.equal(nominees(r).length, 2); assert.ok(nominees(r).every((c) => c.pa === D), 'erősen demokrata körzet: két demokrata');
  x = decide(w, r, 'gen')!; assert.equal(x.wp, D);
  // négy továbbjutó és rangsorolás
  assert.equal(raceRules(w, 'H:AK-1').gen, 'rcv'); r = rig(w, 'H:AK-1', [D, D, R, R, R], E28, [0.6]); decide(w, r, 'prim'); assert.equal(nominees(r).length, 4); x = decide(w, r, 'gen')!; assert.ok(x.sh[0][1] > 0.5, 'az utolsó fordulóban többsége van');
  // előválasztás második fordulója
  assert.equal(raceRules(w, 'H:TX-13').primRunoff, 50); r = rig(w, 'H:TX-13', [R, R, R, R, D]); decide(w, r, 'prim');
  if (r.stg === 'prun') { assert.equal(nominees(r, R).length, 2); assert.ok(r.prd! > 0); decide(w, r, 'prun'); } assert.equal(r.stg, 'gen'); assert.equal(nominees(r, R).length, 1);
  // ellenjelölt nélkül
  r = rig(w, 'H:AL-4', [R]); x = decide(w, r, 'gen')!; assert.equal(x.m, 1); assert.equal(x.wp, R);
  // arányos lista: a hely a kiosztási sorrend szerinti párté
  setRule(w, -1, 'house.sys', 'pr', ['1 teszt'], { quiet: 1 }); assert.equal(raceRules(w, 'H:MA-1').gen, 'pr');
  const won = [1, 2, 3, 4, 5].map((d) => decide(w, rig(w, `H:MA-${d}`, [D, R]), 'gen')!.wp); assert.ok(won.includes(R) && won.filter((p) => p === D).length >= 3, 'arányos kiosztás Massachusettsben: ' + won.join());
  assert.deepEqual(validate(w), []);
});

test('nyílt első forduló, második forduló, bejegyzett következmények', () => {
  const w = spring(), us = w.us!, G = 'G:GA', dG = nextRegular(w, G, w.day), r = rig(w, G, [D, R, R], dG); assert.equal(raceRules(w, G).gen, 'runoff'); nominate(r); w.day = dG;
  let x = decide(w, r, 'gen');
  // a két republikánus megosztja a tömbjét: többség nélkül második forduló következik
  if (x) { assert.ok(x.sh[0][1] >= 0.5); } else {
    assert.equal(r.stg, 'run'); assert.equal(nextDue(us, 'runoff', r.id), dG + 28); assert.equal(nominees(r).length, 2); assert.ok(r.c.every((c) => c.g! < 0.5)); w.day = dG + 28; x = decide(w, r, 'run')!; assert.ok(x.run === 1 && x.sh.length === 2);
  }
  // Louisiana kormányzóválasztása pártelőválasztás nélkül
  const w2 = spring(), L = 'G:LA', dL = nextRegular(w2, L, w2.day); assert.equal(raceRules(w2, L).gen, 'jungle'); const l = open(w2, L, dL, { force: 1 })!; assert.equal(l.pd, undefined); assert.equal(l.stg, 'gen'); assert.ok(nominees(l).length >= 1);
  w2.day = dL; const y = decide(w2, l, 'gen'); if (!y) assert.equal(l.stg, 'run'); else { conclude(w2, l, y); assert.ok(electOf(w2.us!, L)); assert.equal(electOf(w2.us!, L)!.d, termStart(w2, L, dL)); }
});

/** Az első jelölt erejének beállítása úgy, hogy a különbség a megadott korlát alatt legyen. */
function tie(w: World, r: UsRace, lim: number): boolean {
  let lo = -1, hi = 1; for (let i = 0; i < 40; i++) { const q = (lo + hi) / 2; r.c[0].q = q; const v = JSON.parse(JSON.stringify(w)) as World, c = raceById(v.us!, r.id)!; decide(v, c, 'gen'); const m = c.c[0].g! - c.c[1].g!; if (Math.abs(m) < lim) return true; if (m > 0) hi = q; else lo = q; } return false;
}
test('szoros eredmény: újraszámlálás naptári tétellel, a győztes csak a számlálási eltérésen belül változhat; hivatalba lépés', () => {
  const w = spring(); w.day = E28; let done = 0;
  for (const seat of ['H:FL-13', 'H:PA-7', 'H:PA-10', 'H:AZ-1', 'H:AZ-6', 'H:NC-1']) {
    const of: OfficeKey = seat;
    const v = JSON.parse(JSON.stringify(w)) as World, us = v.us!, r = rig(v, of, [D, R]); nominate(r); if (!tie(v, r, 0.0008)) continue; done++;
    assert.equal(decide(v, r, 'gen'), null, of); assert.equal(r.stg, 'rec'); assert.ok(r.rc && r.rc.due > E28 && r.rc.due < termStart(v, of, E28)); assert.equal(nextDue(us, 'recount', r.id), r.rc.due); const lead = r.c[0].g! > r.c[1].g! ? r.c[0] : r.c[1];
    assert.deepEqual(validate(v).filter((m) => m.startsWith('race:')), []);
    us.el.cal = us.el.cal.filter((c) => c[0] >= r.rc!.due && c[2] === r.id); us.nx = []; const due = r.rc.due; v.day = due - 1; go(v, due);
    assert.equal(r.stg, 'done'); const res = us.el.res.at(-1)!; assert.equal(res.of, of); assert.equal(res.rc, 1); if (res.w !== lead.p) assert.ok(r.rc.m < 0.0008); assert.equal(electOf(us, of)!.h, res.w); assert.equal(electOf(us, of)!.d, termStart(v, of, E28)); assert.ok(nextDue(us, 'cert', r.id) > due);
    assert.equal(res.wn, person(us, res.w)!.n); assert.ok(res.why.length >= 2 && res.why.some((t) => /\d/.test(t)));
  }
  assert.ok(done >= 4, `${done} versenyben sikerült szoros eredményt beállítani`);
});

test('az elhunyt jelölt helyére a párt mást állít; a visszalépés csak kitaláltnál', () => {
  const w = spring(), r = rig(w, 'S:OH-3', [D, R], nextRegular(w, 'S:OH-3', w.day)); nominate(r); const a = r.c[0]; person(w.us!, a.p)!.dead = w.day; person(w.us!, a.p)!.out = w.day;
  const x = decide(w, r, 'gen'); assert.ok(a.out !== undefined && a.w === undefined); const c = r.c.find((q) => q.pa === D && q !== a)!; assert.ok(c && c.g !== undefined); assert.ok(x === null || x.w !== a.p);
  // jelöltállítás közben a párt egyetlen jelöltjének kiesése után késői induló lép be
  const r3 = rig(w, 'S:VA-2', [D, R], nextRegular(w, 'S:VA-2', w.day)); person(w.us!, r3.c[1].p)!.out = w.day; decide(w, r3, 'prim'); assert.equal(nominees(r3, R).length, 1); assert.notEqual(nominees(r3, R)[0], r3.c[1]);
  const r2 = rig(w, 'S:NC-2', [D, D, R], nextRegular(w, 'S:NC-2', w.day)); withdraw(w, r2, r2.c[1].p, ['állása 3,0%']); assert.equal(runners(r2, 'prim', D).length, 1); decide(w, r2, 'prim'); assert.equal(nominees(r2, D)[0], r2.c[0]);
});

test('a jelölt többlete és a mezőny alakja: botrány, erő, hivatalban lét, irány', () => {
  const w = spring(), us = w.us!, r = rig(w, 'S:MI-2', [D, R], nextRegular(w, 'S:MI-2', w.day)), c = r.c[0], v0 = valence(w, r, c, 'gen'); person(us, c.p)!.sc = 0.5; const v1 = valence(w, r, c, 'gen'); assert.ok(v1.v < v0.v - 0.1 && v1.parts.sc < 0); c.q = 0.5; assert.ok(valence(w, r, c, 'gen').v > v1.v); assert.ok(valence(w, r, c, 'prim').parts.q > valence(w, r, c, 'gen').parts.q);
  c.inc = 1; const pid = us.env.pid, i0 = valence(w, r, c, 'gen').parts.inc; us.env.pid = 0.4; assert.ok(valence(w, r, c, 'gen').parts.inc > i0, 'gyengébb pártkötődésnél nagyobb a személyes szavazat'); us.env.pid = pid;
  const f = field(w, r, 'gen'); assert.equal(f.length, 2); assert.ok(f.every((x) => x.pos?.length === 4 && Number.isFinite(x.v)));
});

test('az eredmény nem függ a versenyek feldolgozási sorrendjétől', () => {
  const w = spring(); w.us!.el.cal = []; w.us!.nx = []; const us = w.us!; us.el.races = [];
  for (const seat of [...officesOf(us, 'S').filter((o) => nextRegular(w, o, w.day) === E28).slice(0, 14), ...['H:PA-7', 'H:PA-8', 'H:NC-1', 'H:TX-28', 'H:CA-13', 'H:GA-2', 'H:OK-5', 'H:MI-7']]) open(w, seat, E28, { force: 1 });
  const s = JSON.stringify(w), run = (perm: (a: string[]) => string[]): Record<string, unknown> => {
    const v = JSON.parse(s) as World, ids = perm(v.us!.el.races.map((r) => r.id)), out: Record<string, unknown> = {}; v.day = dayOf(2028, 9, 20); for (const id of ids) decide(v, raceById(v.us!, id)!, 'prim'); // az előválasztási állomás napja a verseny előválasztásáé, ez legfeljebb az aktuális nap lehet
    for (const id of ids.slice().reverse()) decide(v, raceById(v.us!, id)!, 'prun');
    v.day = E28; for (const id of ids) { const r = raceById(v.us!, id)!, x = decide(v, r, 'gen'); out[id] = [r.stg, x?.wp, x?.m, x?.to, x?.wn, r.c.map((c) => [c.pr, c.g])]; if (x) conclude(v, r, x); } return Object.fromEntries(Object.entries(out).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
  };
  const a = run((x) => x); assert.deepEqual(run((x) => x.slice().reverse()), a); assert.deepEqual(run((x) => x.slice().sort((p, q) => (p.slice(-8) + p < q.slice(-8) + q ? 1 : -1))), a); assert.ok(Object.keys(a).length > 15);
});

// ---------------------------------------------------------------- tömeges eldöntés
const legSeatsOf = (us: UsState, st: number, k: 'U' | 'L', y = 2024): BatchSeat[] => { const c = chamber(us, st, k)!; return Array.from({ length: c.n }, (_, i) => ({ of: `${k === 'U' ? 'SU' : 'SL'}:${USPS[st]}-${i}`, u: `${k === 'U' ? 'su' : 'sl'}:${USPS[st]}-${i}`, ch: c.p[i], y, o: 'c' })); };
/** Csupa szimulált tagból álló kamarák. */
function latentWorld(): World { const w = spring(), us = clear(w); for (const u of us.st) for (const c of u.leg) c.h = {}; us.sv++; return w; }
test('tömeges eldöntés: determinisztikus, a helyek sorrendjétől független, az oszlopok jelentése', () => {
  const w = latentWorld(), us = w.us!, S = [0, 9, 22, 38, 43].flatMap((st) => [...legSeatsOf(us, st, 'L'), ...legSeatsOf(us, st, 'U')]); w.day = E28; const o = { day: E28, kind: 'pres' as const, partisan: true }, a = batch(w, S, o), before = us.ppl.n;
  assert.deepEqual(batch(w, S, o), a); assert.equal(us.ppl.n, before, 'személy nem jön létre');
  a.forEach((x, i) => { if (x.k === 'hold') { assert.deepEqual([x.ch, x.y, x.o], [S[i].ch, S[i].y, S[i].o]); assert.equal(x.ran, 1); } else { assert.equal(x.y, 2028); assert.match(x.o, /^[-cbsmeluwh]$/); assert.equal(x.k === 'flip', x.ch !== S[i].ch && S[i].ch !== '?' && S[i].ch !== '-'); } assert.ok(x.m >= 0 && x.m <= 1 && x.cu.length === 1); });
  // külön-külön kérve ugyanaz, kivéve a közös szavazólapú többmandátumos körzeteket
  const F = legSeatsOf(us, 9, 'L'); assert.deepEqual(batch(w, F.slice().reverse(), o).reverse(), batch(w, F, o));
  // nem létező hely, megüresedett hely, ismeretlen betöltő
  const [e, v, u] = batch(w, [{ ...F[0], ch: '!' }, { ...F[1], ch: '-', y: 0 }, { ...F[2], y: 0 }], o); assert.equal(e.ch, '!'); assert.equal(v.k, 'new'); assert.equal(v.ran, undefined); assert.notEqual(u.k, 'hold');
  // pártonkívüli helyi testület: tömbjelek; Nebraska: `~`
  const N = batch(w, [{ of: 'CC:0-0', u: 'pl:0', ch: '?', y: 0, o: '?' }, { of: 'CC:0-1', u: 'pl:0', ch: 'A', y: 2025, o: 'c' }, { of: 'SH:5', u: 'cty:5', ch: '~', y: 2022, o: 'c' }], { ...o, kind: 'local', partisan: false }); for (const x of N) assert.match(x.ch, /^[AB]$/);
  const ne = batch(w, legSeatsOf(us, stOf('NE'), 'U').map((x) => ({ ...x, ch: '~' })), { ...o, partisan: false }); assert.ok(ne.every((x) => x.ch === '~')); assert.ok(ne.some((x) => x.k === 'hold') && ne.some((x) => x.k === 'new'));
});

test('tömeges eldöntés: a hivatalban lét előnye, a cikluskorlát, a magasabb tisztségért induló helye, az arányos rendszer', () => {
  const w = latentWorld(), us = w.us!, all = Array.from({ length: 50 }, (_, st) => st).filter((st) => us.st[st].k === 'state' && chamber(us, st, 'L') && USPS[st] !== 'NE'), S = all.flatMap((st) => legSeatsOf(us, st, 'L')), stat = (x: ReturnType<typeof batch>): number[] => { const q = x.length, ran = x.filter((y) => y.ran).length; return [ran / q, x.filter((y) => y.k === 'hold').length / ran, x.filter((y) => y.m === 1).length / q, x.filter((y) => y.k === 'prim').length / ran]; };
  const [ran, hold, unc, prim] = stat(batch(w, S, { day: E28, kind: 'pres', partisan: true }));
  assert.ok(ran > 0.7 && ran < 0.95, `újraindulók ${ran}`); assert.ok(hold > 0.86 && hold < 0.99, `újraválasztottak ${hold}`); assert.ok(unc > 0.28 && unc < 0.48, `ellenjelölt nélkül ${unc}`); assert.ok(prim > 0.008 && prim < 0.04, `jelölést vesztők ${prim}`);
  // cikluskorlát: Florida alsóháza (8 év)
  const fl = legSeatsOf(us, stOf('FL'), 'L', 2020); assert.ok(batch(w, fl, { day: E28, kind: 'pres', partisan: true }).every((x) => x.ran === undefined));
  // magasabb tisztségért induló lappangó tag helye nyitott
  const p2 = prepared(), oh = legSeatsOf(p2.us!, stOf('OH'), 'L', holderYear(p2.us!)), r = rig(p2, 'H:OH-4', [R], E28); for (const id of emerge(p2, 'H:OH-4', R, 12, E28)) if (person(p2.us!, id)!.lk) enter(p2, r, id, R); const gone = r.c.map((c) => person(p2.us!, c.p)!.lk).filter((k): k is string => !!k).map((k) => k.slice(1, k.indexOf('@'))).filter((k) => k.startsWith('SL:')); assert.ok(gone.length > 0);
  const out = batch(p2, oh, { day: E28, kind: 'pres', partisan: true }); oh.forEach((s, i) => { if (gone.includes(s.of)) assert.notEqual(out[i].k, 'hold', s.of); });
  // arányos rendszer: a kisebbségi párt a helyek nagyjából arányos részét kapja
  const h = Array.from({ length: 9 }, (_, i): BatchSeat => ({ of: `H:MA-${i + 1}`, u: `cd:MA-${i + 1}`, ch: '0', y: 2024, o: 'c', open: true })); assert.ok(batch(w, h, { day: E28, kind: 'pres', partisan: true }).filter((x) => x.ch === '1').length <= 1); setRule(w, -1, 'house.sys', 'pr', ['1 teszt'], { quiet: 1 }); assert.ok(batch(w, h, { day: E28, kind: 'pres', partisan: true }).filter((x) => x.ch === '1').length >= 2);
});
const holderYear = (us: UsState): number => Number(holder(us, 'SL:OH-0')!.h.split('@')[1]);

test('tömegesen eldöntött követett tisztség átvezetése', () => {
  const w = spring(), us = clear(w), of = real(us, 'H', (o) => { const h = holder(us, o)!; return h.p === D && lean(w, 'cd:' + o.slice(2)) > 0.3 && realCanRun(w, h.h, o) && !realLeaves(w, h.h, o, termStart(w, o, E28)); }), h = holder(us, of)!, s: BatchSeat = { of, u: 'cd:' + of.slice(2), ch: '0', y: 0, o: '?' }; w.day = E28;
  settle(w, s, { ch: '0', y: 2028, o: 'l', cu: '.', m: 0.4, k: 'prim', ran: 1 }, E28); const e = electOf(us, of)!; assert.notEqual(e.h, h.h); assert.equal(e.p, D); assert.ok(isFict(e.h)); // az új tag a pályalépcső alsóbb fokáról vagy a közéleten kívülről érkezik, mint a követett versenyekben
  assert.equal(stations(us, h.h).at(-1)![1], 'P'); assert.equal(stations(us, e.h).at(-1)![1], 'E');
});

// ---------------------------------------------------------------- több ciklus a többi választási modullal
test('négy év: részletezettség, korlátok, ellenőrzők, és a megszakított futás azonos folytatása', () => {
  const w = JSON.parse(JSON.stringify(spring())) as World; go(w, dayOf(2028, 1, 3)); const us = w.us!, t = tracked(us);
  assert.ok((t.S ?? 0) >= 33 && (t.G ?? 0) >= 11 && (t.H ?? 0) >= 80, JSON.stringify(t)); assert.ok(us.el.races.length <= CAPS.races); assert.deepEqual(validate(w), []);
  for (const r of us.el.races) if (parseOffice(r.of).k === 'H' && r.day === E28 && !r.open && Math.abs(r.exp ?? 0) > 0.2) assert.ok(r.c.filter((c: UsCand) => c.pa === r.c.find((x) => x.inc)?.pa).length > 1 || r.c.length < 2 || r.sp === 1 || Math.abs(lean(w, r.u)) < 0.35, `${r.id}: követett verseny ok nélkül`);
  go(w, dayOf(2028, 9, 20)); const v = JSON.parse(JSON.stringify(w)) as World; for (const x of [w, v]) labRun(x, 0.4); assert.equal(JSON.stringify(v.us), JSON.stringify(w.us)); assert.deepEqual(validate(w), []);
  assert.ok(us.el.races.every((r) => r.stg === 'done' || r.day > w.day)); assert.ok(us.el.res.length > 100 && us.el.res.length <= CAPS.res); assert.equal(raceOf(us, 'S:OH-3')?.day === E28, false);
  // minden valós személy csak a saját tisztségéről szóló eredményben szerepel; a kitalált győztes neve megmarad
  for (const r of us.el.res) if (!isReal(r.w)) assert.ok(r.wn); assert.equal(us.log.bad, 0);
});

test('arányok több cikluson: újraválasztás, nyitott helyek, jelölést vesztők, ellenjelölt nélküli helyek', () => {
  const w = newGame({ seed: 'usa-race-aranyok', mode: 'observer', country: 'HUN' }); initUs(w); labRun(w, 12); const us = w.us!, H = us.el.hist.filter((h) => h.k === 'pres' || h.k === 'mid'), sum = (f: (h: (typeof H)[number]) => number): number => H.reduce((s, h) => s + f(h), 0);
  assert.equal(H.length, 6); const B = benchmarks() as { house: { inc_reelect_rate_all: number; inc_reelect_rate_range: number[]; flip_rate_range: number[] }; senate: { inc_reelect_rate_range: number[] } }, re = sum((h) => h.inc![1]) / sum((h) => h.inc![0]), rs = sum((h) => h.inc![3]) / sum((h) => h.inc![2]), fl = sum((h) => h.fl![0]) / (435 * H.length), un = sum((h) => h.unc!) / (435 * H.length), pr = counted(us, 'race.prim.H') / Math.max(1, counted(us, 'race.run.H') + counted(us, 'race.prim.H'));
  assert.ok(re > B.house.inc_reelect_rate_range[0] - 0.03 && re <= B.house.inc_reelect_rate_range[1], `Ház újraválasztás ${re}`); assert.ok(rs > B.senate.inc_reelect_rate_range[0] && rs <= 1, `Szenátus újraválasztás ${rs}`); assert.ok(fl > B.house.flip_rate_range[0] && fl < B.house.flip_rate_range[1], `pártváltó helyek ${fl}`); assert.ok(un > 0.04 && un < 0.22, `ellenjelölt nélkül ${un}`); assert.ok(pr > 0.003 && pr < 0.05, `jelölést vesztők ${pr}`);
  assert.deepEqual(validate(w), []);
});

test('név nélküli személykulcs: a hívótól kapott név nem hat a verseny sorsolásaira; a kulcs `~c:` kezdetű és egyedi; a fikciójel az eredménysorra is rákerül', () => {
  const of = 'H:OH-1', st = stOf('OH'), G = 'AbCdEfGhIjKlMn';
  /** Ugyanaz a verseny két azonos világban: a kitalált jelölt neve tér el, minden más azonos. */
  const run = (name: string, lk?: string): { sh: [string, number][]; m: number; wn?: string; fic?: 1; w: string } => {
    const w = spring(); clear(w); const a = create(w, { st, party: D, key: 'nevproba', name, sx: 0, b: 1980, g: G, q: 0.1, fic: 1, ...(lk ? { lk } : {}) })!, b = create(w, { st, party: R, key: of + '@ellenfel', sx: 0, b: 1975 })!;
    assert.equal(a.lk, lk); if (lk) assert.equal(stored(w.us!, lk)?.id, a.id);
    const r = open(w, of, E28, { force: 1 })!; r.c = []; r.open = 1; delete r.pd; delete r.prd; r.stg = 'field'; enter(w, r, a.id, D, { q: 0.1, m: 0 }); enter(w, r, b.id, R, { q: 0, m: 0 });
    decide(w, r, 'prim'); const x = decide(w, r, 'gen')!; return { sh: x.sh, m: x.m, wn: x.wn, fic: x.fic, w: x.w === a.id ? 'a' : 'b' };
  };
  const k1 = run('Próba Elemér', '~c:proba/1'), k2 = run('Egészen Más Név', '~c:proba/1'); assert.deepEqual(k1.sh, k2.sh, 'azonos kulccsal a név nem számít'); assert.equal(k1.m, k2.m);
  const n1 = run('Próba Elemér'), n2 = run('Egészen Más Név'); assert.notDeepEqual(n1.sh, n2.sh, 'kulcs nélkül a sorsolás a névből indul');
  // a győztes kitalált szereplő fikciójele az eredménysoron is megmarad; a másik jelölt győzelménél nincs ilyen mező
  for (const x of [k1, k2, n1, n2]) { if (x.w === 'a') assert.equal(x.fic, 1); else assert.ok(!('fic' in x) || x.fic === undefined); }
  const strong = (() => { const w = spring(); clear(w); const a = create(w, { st, party: D, key: 'nevproba2', name: 'Győztes Jelölt', sx: 0, b: 1980, fic: 1, lk: '~c:proba/2' })!, b = create(w, { st, party: R, key: of + '@ellenfel', sx: 0, b: 1975 })!; const r = open(w, of, E28, { force: 1 })!; r.c = []; r.open = 1; delete r.pd; delete r.prd; r.stg = 'field'; enter(w, r, a.id, D, { q: 1, m: 60 }); enter(w, r, b.id, R, { q: -1, m: -60 }); decide(w, r, 'prim'); const x = decide(w, r, 'gen')!; return { x, a, b, w }; })();
  if (strong.x.w === strong.a.id) { assert.equal(strong.x.fic, 1); assert.equal(strong.x.wn, 'Győztes Jelölt'); } else assert.ok(strong.x.fic === undefined);
  // hibás és foglalt kulcs
  const w = spring(); assert.throws(() => create(w, { st, party: D, key: 'k1', lk: 'H:OH-1@2028' }), /személykulcs/); assert.throws(() => create(w, { st, party: D, key: 'k2', lk: '~H:OH-1@2028' }), /személykulcs/);
  assert.ok(create(w, { st, party: D, key: 'k3', lk: '~c:proba/3' })); assert.throws(() => create(w, { st, party: D, key: 'k4', lk: '~c:proba/3' }), /személykulcs/); assert.deepEqual(validate(w), []);
});

test('a játékos személyének jelölése: legfeljebb egy; valós és elhunyt személy nem jelölhető; a jelölés törölhető', () => {
  const w = spring(), us = w.us!, st = stOf('OH'), a = create(w, { st, party: D, key: 'jatekos-a' })!, b = create(w, { st, party: R, key: 'jatekos-b' })!;
  setMe(w, a.id); assert.equal(a.me, 1); assert.deepEqual(validate(w), []);
  setMe(w, b.id); assert.ok(!('me' in a)); assert.equal(b.me, 1); assert.equal(Object.values(us.ppl.a).filter((p) => p.me).length, 1); assert.deepEqual(validate(w), []);
  setMe(w, b.id); assert.equal(b.me, 1); setMe(w, null); assert.equal(Object.values(us.ppl.a).filter((p) => p.me).length, 0);
  const real = Object.values(us.fed.lead).find((h) => typeof h === 'string' && isReal(h)) as string | undefined ?? holder(us, 'P')!.h; assert.ok(isReal(real)); assert.throws(() => setMe(w, real), /valós/); assert.throws(() => setMe(w, 'f999999'), /nincs ilyen/);
  b.dead = w.day; assert.throws(() => setMe(w, b.id), /elhunyt/); assert.equal(Object.values(us.ppl.a).filter((p) => p.me).length, 0);
});
