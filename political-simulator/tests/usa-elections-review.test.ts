/**
 * A választási hullám átvizsgálásának visszatérő próbái (src/usa): minden itt lévő eset egy korábban elfogadott hibás eredményt, összeomlást vagy fel nem ismert hibás állapotot rögzít.
 * Dokumentáltan nem induló valós tisztségviselők; pártonkívüli eredmények; előválasztási vereségek napja és bejegyzése; szabályváltozás, felfüggesztés és új körzetbeosztás futó versenyek mellett;
 * a kampánymodell (lakóhely, irány, gyenge hivatalban lévő, független jelölt, leszámolási rend); a pártrendszer növekedése megengedőbb rendben; az ellenőrzők érzékenysége.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, ymd } from '../src/core/calendar.ts';
import { initUs, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import type { OfficeKey, UsRace, UsState } from '../src/usa/types.ts';
import { OF, USPS, parseOffice, stOf } from '../src/usa/office.ts';
import { electionDay, nextRegular, raceRules, setRule, stRule, termStart } from '../src/usa/rules.ts';
import { chamber, electOf, holder, officesOf, stations, vacate } from '../src/usa/seats.ts';
import { create, isFict, isReal, ownPos, person, realCanRun } from '../src/usa/people.ts';
import { cityHeads, stateOfficers } from '../src/usa/pack-people-state.ts';
import { batch, defeat, enter, field, heldBy, incumbentRuns, nominationDay, nominees, open, primaryDates, raceById, raceId, raceOf, valence, type BatchSeat } from '../src/usa/race.ts';
import { cycleOf } from '../src/usa/elect-federal.ts';
import { decQ } from '../src/usa/cols.ts';
import * as D from '../src/usa/data.ts';
import * as P from '../src/usa/parties.ts';
import * as V from '../src/usa/voters.ts';

setStrict(true);
const A = 'USA-0', B = 'USA-1', copy = (w: World): World => { const c = JSON.parse(JSON.stringify(w)) as World; usLoad(c); return c; };
const to = (w: World, day: number, each?: () => void): World => { while (w.day < day) { labStep(w); each?.(); } return w; };
const memo = new Map<string, string>(), order: [string, number][] = [['nyit', 0], ['2027-02', dayOf(2027, 2, 1)], ['2028-01', dayOf(2028, 1, 3)], ['2030-02', dayOf(2030, 2, 10)], ['2030-11', electionDay(2030) - 1], ['2032-02', dayOf(2032, 2, 10)], ['2032-11', electionDay(2032) + 1]];
/** A világ egy közös futás megadott pontján (a futás egyszer készül el, a próbák másolatot kapnak). */
function at(name: string, seed = 'usa-w2-review'): World {
  if (seed !== 'usa-w2-review') { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); return to(w, order.find(([n]) => n === name)![1]); }
  if (!memo.has(name)) { let w: World; const done = order.filter(([n]) => memo.has(n)); if (done.length) w = JSON.parse(memo.get(done[done.length - 1][0])!) as World; else { w = newGame({ seed: 'usa-w2-review', mode: 'observer', country: 'HUN' }); initUs(w); } for (const [n, d] of order) { if (memo.has(n)) continue; to(w, d); memo.set(n, JSON.stringify(w)); if (n === name) break; } }
  return copy(JSON.parse(memo.get(name)!) as World);
}
const seen = (w: World, re: RegExp): boolean => validate(w).some((m) => re.test(m));

// ---------------------------------------------------------------- valós személyek
test('dokumentáltan nem induló (cikluskorlátos vagy visszavonuló) valós tisztségviselő soha nem indul újra', () => {
  const w = at('2027-02'), us = w.us!, rows: [string, OfficeKey][] = [], K: Record<string, string> = { L: 'LG', A: 'AG', S: 'SS', T: 'TR', U: 'AU' }, M = D.mayorRows();
  cityHeads().forEach((c, i) => { if (c.nextNote === 'l' || c.nextNote === 'r') rows.push([c.nextNote, OF.mayor(M[i].place)]); }); for (const o of stateOfficers()) if (o.termEndNote === 'l' || o.termEndNote === 'r') rows.push([o.termEndNote, `${K[o.kind]}:${USPS[o.st]}`]);
  assert.ok(rows.length >= 14, String(rows.length)); let real = 0;
  for (const [, of] of rows) { const h = holder(us, of); if (!h || !isReal(h.h)) continue; const gi = parseOffice(of).k === 'M' ? M.find((m) => m.place === parseOffice(of).i)!.gi : stateOfficers().map((o) => D.officerRows().find((q) => q.st === o.st && q.kind === o.kind)).find((q) => `${K[q!.kind]}:${USPS[q!.st]}` === of)!.gi; if (h.h !== 'r' + D.realKey(gi)) continue; real++; assert.equal(realCanRun(w, h.h, of), false, of); assert.equal(incumbentRuns(w, of, nextRegular(w, of, w.day)).runs, false, of); }
  assert.ok(real >= 13, `${real} hivatalban lévő`);
  // a már megnyílt versenyekben sem szerepelnek, és a ciklusuk végén semlegesen távoznak
  for (const r of us.el.races) if (rows.some(([, of]) => of === r.of)) assert.ok(!r.c.some((c) => isReal(c.p)), r.id);
});
test('a dokumentált kezdőnap szerint novemberben választó városok ciklusa nem kerül a tagállam feltételezett tavaszi napjára', () => {
  const w = at('nyit'), N = D.placeNames(), day = (n: string): number => nextRegular(w, OF.mayor(N.indexOf(n)), w.day);
  for (const [n, y] of [['Houston', 2027], ['Austin', 2028], ['El Paso', 2028], ['Tulsa', 2028]] as const) { const i = N.indexOf(n); assert.equal(day(n), electionDay(y), n); assert.equal(termStart(w, OF.mayor(i), day(n)), dayOf(y + 1, 1, 1), n); for (const s of [0, 1]) assert.equal(ymd(nextRegular(w, OF.council(i, s), w.day)).m, 11, n); }
  assert.equal(day('Dallas'), dayOf(2027, 5, 1)); assert.equal(day('Milwaukee'), dayOf(2028, 4, 4), 'utódlással kezdett szolgálat nem mutat választási napot'); assert.ok(!w.us!.el.races.some((r) => r.of === OF.mayor(N.indexOf('Houston')) && r.day === dayOf(2027, 5, 1)));
});
test('valós személy vereségei: az előválasztásé az előválasztás napján, bejegyzéssel; tömeges eldöntésben csak általános választási vereség', () => {
  const w = at('2028-01'), us = w.us!, E = electionDay(2028), seats = officesOf(us, 'H').filter((of) => isReal(holder(us, of)!.h) && !raceOf(us, of)), S = seats.map((of): BatchSeat => ({ of, u: 'cd:' + of.slice(2), ch: us.par.find((p) => p.id === holder(us, of)!.p)?.ch ?? '_', y: 2024, o: '?' }));
  assert.ok(seats.length > 100); for (let k = 0; k < 6; k++) for (const x of batch(w, S, { day: E + 7 * k, kind: 'pres', partisan: true })) assert.notEqual(x.k, 'prim');
  const of = seats.find((o) => primaryDates(w, parseOffice(o).st, 2028).d > 0)!, h = holder(us, of)!; w.day = E; defeat(w, h.h, of, { k: 'prim', m: 0.2 }, E, h.p); const s = stations(us, h.h).at(-1)!; assert.equal(s[1], 'P'); assert.equal(s[0], nominationDay(w, parseOffice(of).st, E)); assert.ok(s[0] < E - 20);
  // minden valós vereség állomása a tisztség saját választásának vagy előválasztásának napja, és a követett versenyek vereségei a naplóban vannak
  const v = at('2028-01'), u = v.us!, log = new Set<string>(); to(v, E + 40, () => { for (const e of u.log.e) if (e.d === v.day && e.a && isReal(e.a[0]) && /alulmaradt|nem szerezte/.test(e.t)) log.add(e.a[0] + e.o![0]); }); let d = 0;
  for (const id of Object.keys(u.ppl.r)) for (const x of u.ppl.r[id].car) if ((x[1] === 'D' || x[1] === 'P') && x[0] > dayOf(2028, 1, 3) && /^(H|S|D|G|LG|AG|SS):/.test(x[2])) { d++; if (x[1] === 'P') assert.notEqual(x[0], E, x[2]); assert.ok(log.has(id + x[2]), `${x[2]}: a vereségnek nincs bejegyzése`); } assert.ok(d >= 5, String(d));
});
test('kormányzóhelyettes: az előválasztáson kiesett kormányzó mellett nem kap általános választási vereséget', () => {
  const w = at('2030-02'), us = w.us!; to(w, dayOf(2030, 2, 11)); let n = 0; const seenG = new Set<string>();
  to(w, electionDay(2030) + 60, () => { for (const r of us.el.races) if (r.of.startsWith('G:') && r.stg === 'done' && !seenG.has(r.of) && String(stRule(w, r.st, 'gov.lg.elect')) === 'j') { seenG.add(r.of); const LG = 'LG:' + USPS[r.st], inc = r.c.find((c) => c.inc), h = holder(us, LG); if (!h?.h) continue; n++; if (inc?.g === undefined) assert.ok(!stations(us, h.h).some((s) => s[1] === 'D' && s[2] === LG && s[0] >= electionDay(2030)), r.of); } }); assert.ok(n >= 15, String(n));
  // a kormányzó saját állomása dönt: előválasztási vereség után a helyettes sem indult
  for (const of of seenG) { const LG = 'LG:' + of.slice(2); for (const id of [...Object.keys(us.ppl.r), ...Object.keys(us.ppl.a)]) if (stations(us, id).some((s) => s[1] === 'D' && s[2] === LG && s[0] === electionDay(2030))) assert.ok([...Object.keys(us.ppl.r), ...Object.keys(us.ppl.a)].some((g) => stations(us, g).some((s) => s[1] === 'D' && s[2] === of && s[0] >= electionDay(2030))), LG); }
});

// ---------------------------------------------------------------- eredmények
test('pártonkívüli polgármester-választás eredményében és bejegyzésében nem áll párt', () => {
  const w = at('2028-01'), us = w.us!, R = us.el.res.filter((r) => r.of.startsWith('M:')); let np = 0;
  for (const r of R) { if (raceRules(w, r.of).partisan) { assert.notEqual(r.wp, '~'); continue; } np++; assert.equal(r.wp, '~'); assert.ok(r.sh.every((s) => s[0] === '~')); assert.equal(r.flip, undefined); assert.ok(!r.why.some((s) => /párt/.test(s)), r.why.join()); }
  assert.ok(np >= 8, String(np)); for (const e of us.log.e) if (e.k === 'lo.mayor' && e.o?.[0] && !raceRules(w, e.o[0]).partisan) { assert.equal(e.p, undefined); assert.ok(!(e.fx ?? []).some((s) => /pártja/.test(s))); }
});
test('az eredmény oka nem tünteti fel az előválasztáson kiesett hivatalban lévő arányát általános választási arányként', () => {
  const w = at('2030-11'), us = w.us!, r = us.el.races.find((x) => x.stg === 'gen' && x.of.startsWith('H:') && !x.c.some((c) => c.inc) && nominees(x).length === 2)!, h = holder(us, r.of)!; r.c.push({ p: h.h, pa: h.p, inc: 1, q: 0, m: 0, pr: 0.4444, ...(isFict(h.h) ? { out: undefined } : {}) } as UsRace['c'][number]); delete (r.c.at(-1) as { out?: number }).out;
  to(w, electionDay(2030)); const x = us.el.res.find((q) => q.of === r.of && q.d === w.day); if (x) { assert.ok(!x.why.some((s) => /hivatalban lévő aránya/.test(s)), x.why.join()); assert.ok(x.why.some((s) => /előválasztáson/.test(s) && /44,4%/.test(s)), x.why.join()); }
  for (const q of us.el.res) { const c = raceById(us, q.of + '@' + ymd(q.d).y)?.c.find((y) => y.inc); if (c && c.g === undefined) assert.ok(!q.why.some((s) => /hivatalban lévő aránya/.test(s))); }
});
test('elnöki eredmény: rangsorolásos tagállamban is a két nagy párt első preferenciái adják a különbséget', () => {
  // Alaszkában egy kis párt a rangsorolás végéig versenyben marad, így az utolsó fordulóból az egyik nagy párt hiányzik
  const w = at('2032-02'), us = w.us!, st = stOf('AK'); assert.equal(stRule(w, st, 'rcv'), 's'); for (let i = 0; i < 80 && V.baseline(w, 'st:' + st, [...us.env.top, 'USA-L'], 'pres').s[2] < 0.42; i++) us.st[st].org['USA-L'].s = 0.95, us.x!.voters!.c['USA-L'] += 0.1, us.env.p['USA-L'] += 0.05;
  to(w, electionDay(2032)); const c = cycleOf(us, 2032)!, v = decQ('cyc.stm', c.stm!)[st], last = V.resolve(w, 'st:' + st, us.el.ec!.tk.filter((t) => [A, B, 'USA-L'].includes(t.pa)).map((t) => ({ pa: t.pa, v: 0 })), { kind: 'pres', sys: 'rcv', day: w.day, key: 'p' });
  assert.ok(last.s.some((x, i) => x === 0 && us.el.ec!.tk[i].pa !== 'USA-L'), last.s.join()); assert.ok(Math.abs(v) < 0.6, String(v));
});

// ---------------------------------------------------------------- szabályváltozás, felfüggesztés, új beosztás
test('szabályváltozás: a már nem esedékes nyitott verseny elmarad, az új napra új verseny nyílik; a négyéves képviselőházi ciklus', () => {
  const run = (snap: string, st: number, key: string, v: number | string, day: number): World => { const w = at(snap); setRule(w, st, key as 'gov.term', v, ['1 teszt']); assert.deepEqual(validate(w), []); to(w, day); return w; };
  const nh = run('2032-02', stOf('NH'), 'gov.term', 4, electionDay(2032) + 10); assert.ok(!nh.us!.el.res.some((r) => r.of === 'G:NH' && r.d > dayOf(2032, 1, 1))); assert.equal(electOf(nh.us!, 'G:NH'), undefined); assert.equal(raceOf(nh.us!, 'G:NH'), undefined);
  const r28 = at('2028-01'), g = holder(r28.us!, 'G:NH')!; setRule(r28, stOf('NH'), 'gov.term', 4, ['1 teszt']); to(r28, electionDay(2028) + 3); assert.equal(holder(r28.us!, 'G:NH')!.h, g.h); assert.ok(!r28.us!.el.res.some((r) => r.of === 'G:NH' && r.d > dayOf(2028, 1, 1)));
  // Pennsylvania a félidős évről az elnökválasztási évre: 2030-ban nincs választás
  const pa = run('2030-02', stOf('PA'), 'gov.cycle', 'p', electionDay(2030) + 2); assert.ok(!pa.us!.el.races.some((r) => r.of === 'G:PA')); assert.equal(electOf(pa.us!, 'G:PA'), undefined);
  // hatévesről négyéves szenátori ciklus: csak a szabály szerint soron lévő osztályok választanak
  const s = at('2032-02'); setRule(s, -1, 'senate.term', 4, ['1 teszt']); const up = new Set(officesOf(s.us!, 'S').filter((of) => nextRegular(s, of, s.day) === electionDay(2032))); assert.ok(up.size > 40); to(s, electionDay(2032) + 2); for (const e of s.us!.nx) if (e.of.startsWith('S:') && e.by === 'el') assert.ok(up.has(e.of) || s.us!.fed.sen.some((q) => OF.sen(q.st, q.cl) === e.of && q.sp !== undefined), e.of);
  const h = run('2032-02', -1, 'house.term', 4, dayOf(2033, 1, 10)), c = cycleOf(h.us!, 2032)!; assert.equal(c.h, undefined); assert.equal(c.hv, undefined); assert.ok(c.s && c.pv); assert.ok(!h.us!.el.res.some((r) => r.of.startsWith('H:') && r.d === electionDay(2032))); assert.equal(nextRegular(h, 'H:CA-1', h.day), electionDay(2034)); assert.deepEqual(validate(h), []);
});
test('felfüggesztett szövetségi réteg: nincs szövetségi verseny és megválasztott, újrainduláskor a versenyek megnyílnak', () => {
  const w = at('2030-02'), us = w.us!; us.on = 0; assert.ok(seen(w, /felfüggesztett/)); to(w, w.day + 1); assert.ok(!us.el.races.some((r) => /^[HSD]:/.test(r.of) && r.stg !== 'done')); assert.ok(!seen(w, /felfüggesztett/));
  assert.equal(open(w, 'S:NV-1', electionDay(2030), { force: 1 }), null); to(w, electionDay(2030) + 3); assert.ok(!us.el.res.some((r) => /^[HSD]:/.test(r.of) && r.d >= electionDay(2030))); assert.ok(!us.nx.some((e) => /^[HSD]:/.test(e.of) && e.by === 'el' && e.d > w.day)); assert.ok(us.el.res.some((r) => r.of.startsWith('G:') && r.d === electionDay(2030)));
});
test('időközi képviselőházi választás elfogadott, még nem hatályos új beosztás mellett a régi körzetben, a régi hely betöltőjével zajlik', () => {
  const w = at('2030-02'), us = w.us!; to(w, dayOf(2032, 1, 5)); assert.ok(us.geo.nx && us.geo.nx.cd.y === 2032 && us.el.cal.some((c) => c[1] === 'plan'), 'a népszámlálás utáni, elfogadott beosztás a jövő januári hatálybalépésre vár');
  const E = electionDay(2032), moved = us.fed.hou.map((s) => OF.house(s.st, s.d)).filter((of) => holder(us, of)!.h && !heldBy(us, of, E).includes(of) && heldBy(us, of, E).length > 0 && isFict(holder(us, of)!.h)); assert.ok(moved.length > 0, 'van olyan körzet, amelynek az utódja más számú');
  const of = moved[0], who = heldBy(us, of, E)[0], other = holder(us, who)!.h; vacate(w, of, 'dead'); const s = us.fed.hou.find((x) => OF.house(x.st, x.d) === of)!; assert.ok(s.sp! > w.day); const r = raceById(us, raceId(of, s.sp!, true))!; assert.ok(r && r.u === 'cd0:' + of.slice(2)); assert.ok(!r.c.some((c) => c.inc || c.p === other)); assert.deepEqual(validate(w), []);
  to(w, s.sp! + 45); const h = holder(us, of)!; assert.ok(h.h && isFict(h.h) && h.h !== other); const o = person(us, other)!;
  // a másik körzet képviselőjét az időközi választás nem érinti; a saját helyét csak a tőle független, saját életpálya-esemény (halál, visszavonulás) ürítheti meg az ablakon belül
  assert.ok(!stations(us, other).some((c) => c[2] === of), 'a másik körzet képviselője nem jelenik meg az időközi választás körzetében'); assert.ok(holder(us, who)!.h === other || o.dead !== undefined || o.out !== undefined, 'a másik körzet képviselője a helyén marad'); assert.deepEqual(validate(w), []);
});
test('a négyéves ciklusú küldött félidős napra eső időközi választása a saját napján dől el', () => {
  const w = at('2030-02'), us = w.us!; to(w, dayOf(2030, 6, 20)); const s = us.fed.del.find((x) => x.st === stOf('PR'))!; if (isReal(s.h)) { const p = create(w, { st: s.st, party: s.p, key: 'D:PR@próba' })!; s.h = p.id; p.of = 'D:PR'; p.since = s.since; us.sv++; }
  vacate(w, 'D:PR', 'dead'); assert.equal(s.sp, electionDay(2030)); to(w, electionDay(2030)); const e = electOf(us, 'D:PR'); assert.ok(e || us.el.races.some((r) => r.of === 'D:PR' && (r.stg === 'rec' || r.stg === 'run'))); assert.ok(!us.el.races.some((r) => r.of === 'D:PR' && r.stg === 'gen'));
});

// ---------------------------------------------------------------- a kampány modellje
test('a lakóhely többlete az egység egészére semleges: a lakóhely nélküli (valós) hivatalban lévő nem kerül hátrányba', () => {
  const w = at('2028-01'), us = w.us!, E = electionDay(2028); let n = 0, t = 0, most = 0; const lg = (p: number): number => Math.log(p / (1 - p));
  for (const r of us.el.races) { if (!r.of.startsWith('H:') || r.day !== E) continue; const inc = r.c.find((c) => c.inc && isReal(c.p) && (c.pa === A || c.pa === B)), ch = r.c.find((c) => inc && c.pa !== inc.pa && (c.pa === A || c.pa === B)); if (!inc || !ch) continue; const f = field(w, { ...r, c: [inc, ch].map((c) => ({ ...c, w: 1 as const })), stg: 'gen' }, 'gen'), o = { kind: 'mid', sys: 'plur', day: E, key: 'h' } as const, x = lg(V.resolve(w, r.u, f, o).s[0]) - lg(V.resolve(w, r.u, f.map(({ home: _h, ...c }) => c), o).s[0]); n++; t += x; most = Math.max(most, Math.abs(x)); }
  assert.ok(n > 25); assert.ok(Math.abs(t / n) < 0.01 && most < 0.04, `${t / n} ${most}`);
});
test('a jelölt iránya a saját körzetében mérve számít, és a naplózott ok megegyezik a hatással', () => {
  const w = at('2028-01'), us = w.us!, lg = (p: number): number => Math.log(p / (1 - p)), p = us.par.find((x) => x.id === A)!, out = p.pos.map((x) => Math.max(0.02, x - 0.1)), cost = (d: string): number => { const f = (pos?: number[]): number => V.resolve(w, d, [{ pa: A, v: 0, ...(pos ? { pos } : {}) }, { pa: B, v: 0 }], { kind: 'mid', sys: 'plur', day: w.day + 90, key: 'x' }).s[0]; return lg(f(out)) - lg(f()); };
  const swing = cost('cd:PA-7'), safe = cost('cd:PA-3'), far = cost('cd:PA-13'); assert.ok(far < swing && swing < safe - 0.03, `${far} ${swing} ${safe}`); assert.ok(swing < -0.05 && swing > -0.3, String(swing)); assert.ok(Math.abs(V.fitShift(w, 'cd:PA-7', A, out) - swing) < 0.03, `${V.fitShift(w, 'cd:PA-7', A, out)} ${swing}`);
  const r = us.el.races.find((x) => x.of.startsWith('H:') && x.c.some((c) => isFict(c.p) && c.pa === A))!, c = r.c.find((x) => isFict(x.p) && x.pa === A)!; assert.equal(valence(w, r, c, 'gen').parts.fit, V.fitShift(w, r.u, A, ownPos(person(us, c.p)!)));
});
test('a gyenge kitalált hivatalban lévő ellen több és tapasztaltabb kihívó indul, valós hivatalban lévő személye nem számít', () => {
  const T = { w: [0, 0, 0], s: [0, 0, 0] }, w0 = at('2032-11'); to(w0, dayOf(2033, 1, 10)); const E = electionDay(2034); let all = 0;
  for (const [k, sc, ap] of [['s', 0, 65], ['w', 0.35, 25]] as const) { const w = copy(w0), us = w.us!; us.el.races = []; us.el.cal = us.el.cal.filter((c) => c[1] !== 'cert'); for (const kind of ['H', 'S'] as const) for (const of of officesOf(us, kind)) { const h = holder(us, of)!, p = isFict(h.h) ? person(us, h.h)! : undefined; if (!p || (h.p !== A && h.p !== B) || nextRegular(w, of, w.day) !== E) continue; p.ap = ap; if (sc) p.sc = sc; else delete p.sc; us.el.races = []; const r = open(w, of, E, { force: 1 }); if (!r || !r.c.some((c) => c.inc)) continue; const opp = r.c.filter((c) => c.pa === (h.p === A ? B : A)); T[k][0]++; T[k][1] += opp.length; if (opp.some((c) => person(us, c.p)!.car.length > 1 || person(us, c.p)!.of !== undefined || person(us, c.p)!.lk !== undefined)) T[k][2]++; all++; } }
  assert.ok(all > 150); const [a, b] = [T.w, T.s].map((x) => [x[1] / x[0], x[2] / x[0]]); assert.ok(a[0] > b[0] + 0.02, `jelöltek ${a[0]} / ${b[0]}`); assert.ok(a[1] > b[1] + 0.02, `korábbi tisztséggel ${a[1]} / ${b[1]}`);
});
test('független jelöltek is indulnak, a kívülről érkezők aránya a forrástábla szerinti', () => {
  const w = at('2032-02'), us = w.us!; let ind = 0, n = 0, out = 0, all = 0; for (const r of us.el.races) { if (!raceRules(w, r.of).partisan) continue; n++; if (r.c.some((c) => c.pa === '' && isFict(c.p))) ind++; if (r.of.startsWith('S:') || r.of.startsWith('G:')) for (const c of r.c) { if (c.inc || (c.pa !== A && c.pa !== B) || !isFict(c.p)) continue; all++; const p = person(us, c.p)!; if (p.lk === undefined && p.of === undefined && !p.car.some((s) => 'ERAS'.includes(s[1]))) out++; } }
  assert.ok(ind / n > 0.04 && ind / n < 0.35, `${ind}/${n}`); assert.ok(out / all < 0.45, `kívülről: ${out}/${all}`); assert.deepEqual(validate(w), []);
});
test('tömegesen eldöntött helyek: a kis párt esélye a leszámolás rendjétől és a saját körzetétől függ', () => {
  const w = at('2028-01'), us = w.us!, st = stOf('OH'), pos = [0, 1, 2, 3].map((i) => (us.par[0].pos[i] + us.par[1].pos[i]) / 2), id = P.found(w, { n: 'Próbapárt', s: 'PP', pos, sty: [0.5, 0.5, 0.5, 0.5], why: ['1 teszt'] }).id; us.st[st].org[id] = { s: 0.95, c: [1] }; const T = us.env.top, share = (): number => V.baseline(w, 'st:' + st, [...T, id]).s[2];
  us.env.p[id] = 0; for (let i = 0; i < 60 && share() < 0.33; i++) us.env.p[id] += 0.05; const n = chamber(us, st, 'L')!.n, ch = us.par.find((p) => p.id === id)!.ch, S = Array.from({ length: n }, (_, i): BatchSeat => ({ of: `SL:OH-${i}`, u: `sl:OH-${i}`, ch: '-', y: 0, o: '?', open: true })), won = (f?: (v: World) => void): number => { const v = copy(w); v.us!.env.p[id] = us.env.p[id]; f?.(v); return batch(v, S, { day: electionDay(2028), kind: 'mid', partisan: true }).filter((x) => x.ch === ch).length; };
  const plur = won(), rcv = won((v) => setRule(v, st, 'rcv', 's', ['1 teszt'], { quiet: 1 })), run = won((v) => setRule(v, st, 'gen.runoff', 50, ['1 teszt'], { quiet: 1 })); assert.ok(rcv > plur + 5 && run > plur + 5, `többségi ${plur}, rangsorolásos ${rcv}, második fordulós ${run}`);
  assert.deepEqual(V.secondRound([0.4, 0.35, 0.25], [us.par[0].pos, us.par[1].pos, pos], 0, 1)[2], 0);
});
test('mozgósítás: semleges megítélésnél nincs naptári hátrány az elnök pártjával szemben', () => {
  const w = at('2028-01'), us = w.us!, T = us.env.top, f = (ap: number, kind: 'mid' | 'pres', y: number): number => { us.env.ap = ap; w.day = dayOf(y, 3, 1); return V.baseline(w, 'us', T, kind).s[0]; }; const s = us.fed.pres.p === T[0] ? 1 : -1;
  assert.ok(Math.abs(f(50, 'mid', 2030) - f(50, 'mid', 2028)) < 1e-9); assert.ok(s * (f(40, 'mid', 2030) - f(40, 'mid', 2028)) < -0.002); assert.ok(s * (f(60, 'mid', 2030) - f(60, 'mid', 2028)) > 0.002);
});

// ---------------------------------------------------------------- pártrendszer
test('megengedőbb választási rend negyven év alatt több életképes pártot és nagyobb kis párti szavazatarányt hoz', () => {
  const one = (pr: boolean, seed: string): { v: number; n: number } => { const w = at('2028-01', seed), us = w.us!; if (pr) { for (let s = 0; s < 50; s++) { setRule(w, s, 'access', 0, ['1 teszt'], { quiet: 1 }); setRule(w, s, 'leg.sys', 'pr', ['1 teszt'], { quiet: 1 }); } setRule(w, -1, 'house.sys', 'pr', ['1 teszt'], { quiet: 1 }); } to(w, dayOf(2069, 1, 20)); assert.deepEqual(validate(w), []); const c = cycleOf(us, 2068)!, T = us.env.top; let n = 0; for (let s = 0; s < 50; s++) n += P.viable(w, s).length / 50; return { v: Object.keys(c.hv!).filter((p) => !T.includes(p)).reduce((s, p) => s + c.hv![p], 0), n }; };
  // két mag átlaga: egyetlen futásban a kiválások véletlenje a kis pártok arányát a többszörösére vagy a harmadára viheti
  const SEEDS = ['usa-w2-review', 'pz1'], end = (pr: boolean): { v: number; n: number } => { const r = SEEDS.map((s) => one(pr, s)); return { v: r.reduce((s, x) => s + x.v, 0) / r.length, n: r.reduce((s, x) => s + x.n, 0) / r.length }; };
  const a = end(false), b = end(true); assert.ok(b.v > 0.08 && b.v > 2.5 * a.v, `egyéb szavazat ${a.v} → ${b.v}`); assert.ok(b.n > 4.02 && b.n > a.n - 0.01, `életképes pártok tagállamonként ${a.n} → ${b.n}`); assert.ok(a.v < 0.09);
});

// ---------------------------------------------------------------- ellenőrzők
test('az ellenőrzők a választási állapot sérüléseit felismerik', () => {
  const see = (snap: string, name: string, f: (us: UsState, w: World) => void, re: RegExp): void => { const w = at(snap); assert.deepEqual(validate(w), [], snap); f(w.us!, w); assert.ok(seen(w, re), name); }, H = (us: UsState): UsRace => us.el.races.find((r) => r.stg === 'gen' && r.of.startsWith('H:'))!, fict = (us: UsState): UsRace => us.el.races.find((r) => r.stg === 'gen' && r.c.some((c) => c.w && isFict(c.p) && !person(us, c.p)!.of))!, cut = (us: UsState, k: string): void => { us.el.cal = us.el.cal.filter((c) => c[1] !== k); };
  see('2030-11', 'nap', (us) => { H(us).day += 20; }, /törvényes választási napja|azonosító/); see('2030-11', 'terület', (us) => { H(us).u = 'cd:WY-1'; }, /területe/); see('2030-11', 'tagállam', (us) => { H(us).st = 0; }, /területe/); see('2030-11', 'gen tétel', (us) => { cut(us, 'gen'); }, /szövetségi választási nap/);
  see('2030-11', 'hiányzó jelölt', (us) => { const r = fict(us); delete us.ppl.a[r.c.find((c) => c.w && isFict(c.p) && !person(us, c.p)!.of)!.p]; }, /nincs a személyek között/); see('2030-11', 'elhunyt jelölt', (us, w) => { const r = fict(us); person(us, r.c.find((c) => c.w && isFict(c.p))!.p)!.dead = w.day - 3; }, /elhunyt/);
  see('2030-11', 'téves hivatalban lévő', (us) => { fict(us).c.find((c) => isFict(c.p) && !person(us, c.p)!.of)!.inc = 1; }, /nem ő tölti be/); see('2030-11', 'két jelölt', (us, w) => { const r = us.el.races.find((x) => x.stg === 'gen' && x.of.startsWith('S:') && raceRules(w, x.of).prim === 'open' && nominees(x, A).length === 1 && nominees(x, A)[0].pr !== undefined)!, p = create(w, { st: r.st, party: A, key: 'S@próba' })!; r.stg = 'field'; enter(w, r, p.id, A).w = 1; r.stg = 'gen'; }, /két jelöltje/);
  see('2032-11', 'kimaradt győztesek', (us) => { us.nx = us.nx.filter((e) => !e.of.startsWith('H:')); }, /nincs megválasztott/); see('2032-11', 'két tisztség', (us) => { const n = us.nx.filter((e) => e.of.startsWith('H:') && isFict(e.h)); n[1].h = n[0].h; }, /két tisztségre/); see('2032-11', 'elektorok', (us) => { const c = us.el.hist.at(-1)!; c.ev![Object.keys(c.ev!)[0]] += 30; }, /elektor/);
  see('2032-02', 'el.hm', (us) => { us.el.hm!.at(-1)!.m = us.el.hm!.at(-1)!.m.slice(4); }, /képviselőházi eredmények oszlopának/); see('2032-02', 'el.cm', (us) => { us.el.cm = us.el.cm!.slice(4); }, /megyei elnöki/); see('2032-02', 'prim', (us) => { cut(us, 'prim'); }, /előválasztás napja/); see('2032-02', 'local', (us) => { cut(us, 'local'); }, /polgármester-választás napja/); see('2032-02', 'nem létező tisztség', (us) => { [...us.el.res].reverse().find((r) => !r.sp)!.of = 'H:WY-9'; /* rendes választás eredménye: a beosztás évében tartott időközi választásnál a régi körzet szabályos */ }, /eredmény nem létező tisztségről/);
});
