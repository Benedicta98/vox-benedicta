/**
 * Bizottsági tagság a Kongresszusban: a dokumentált kezdőállapot, az új Kongresszus egyetlen szervező lépése (arányok, folytatólagos tagok, kitalált új tagok), a törlések, az elnökök rendje, a bizottsági kapu,
 * a pályára gyakorolt mérsékelt hatás, azonosság, méret és költség. A próbák többsége szerkesztett kamarákon fut, csak a Kongresszus moduljával; a hosszú próba a teljes láncon.
 */
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { iso, ymd } from '../src/core/calendar.ts';
import { initUs, usDay, usLoad, usMonth, validate } from '../src/usa/index.ts';
import { MODS, isolate, run, type Mod } from '../src/usa/hooks.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import type { UsCommittee, UsMeasure, UsPerson, UsState } from '../src/usa/types.ts';
import { isReal } from '../src/usa/log.ts';
import { OF } from '../src/usa/office.ts';
import { A64 } from '../src/usa/util.ts';
import { holder, vacate } from '../src/usa/seats.ts';
import { isFict } from '../src/usa/people.ts';
import { NO_SEAT_HU, SEATBY_HU, committee, committees, committeesOf, measure, propose, type Proposal } from '../src/usa/congress.ts';
import * as D from '../src/usa/data.ts';

setStrict(true);
const D0 = 'USA-0', R1 = 'USA-1', P2 = [D0, R1] as const;
afterEach(() => isolate(null));
const BASEMODS: Mod[] = ['rules', 'census', 'parties', 'start', 'seats', 'people', 'voters', 'congress', 'calendar'];
let PROTO = '';
/** Kezdőállapot csak a Kongresszushoz szükséges modulokkal. */
function fresh(): World { isolate(BASEMODS); if (!PROTO) { const w = newGame({ seed: 'usa-committees', mode: 'observer', country: 'HUN' }); initUs(w); PROTO = JSON.stringify(w); } return JSON.parse(PROTO) as World; }
const copy = (w: World): World => JSON.parse(JSON.stringify(w)) as World;
const pos = (v: readonly number[]): string => v.map((x) => A64[Math.max(0, Math.min(63, Math.round(x * 63)))]).join('');
const list = (c: UsCommittee, i: 0 | 1): string[] => (c.m[i] ? c.m[i].split(' ') : []);
const com = (us: UsState, k: string): UsCommittee => us.fed.com.find((c) => c.k === k)!;
const errs = (w: World): string[] => validate(w).filter((x) => x.startsWith('congress:') || x.startsWith('core:json') || x.startsWith('core:log'));
/** A tagság bájtjai: az új mező a nevével együtt. */
const size = (us: UsState): number => us.fed.com.reduce((a, c) => a + `,"m":${JSON.stringify(c.m)}`.length, 0);
const pack = D.fedCommittees().filter((c) => c.type <= 1), pid = (row: number): string => 'r' + D.fedPersonKey(row);

/** Szerkesztett, csupa kitalált tagú Kongresszus; `h`, `s` a demokrata helyek száma. A tagok eltérő ideje ülnek a helyükön. */
function made(h = 235, s = 54, seed = 'c'): World {
  const w = fresh(), us = w.us!, f = us.fed; isolate(['congress', 'check']); us.seed = seed; us.nx = []; us.el.cal = us.el.cal.filter((c) => c[1] === 'fund' || c[1] === 'debt');
  const fake = (id: string, of: string, party: string, cu: number, st: number, since: number): UsPerson => { const P = us.par.find((p) => p.id === party)!, c = P.cur[cu % P.cur.length]; return (us.ppl.a[id] = { id, n: 'Próba Személy', sx: 0, b: 1975, g: 'g'.repeat(7) + pos(c.pos) + 'ggg', st, p: party, cu: c.id, of, since, car: [], fame: 0.3, q: 0 }); };
  f.hou.forEach((x, i) => { const of = OF.house(x.st, x.d), p = P2[(i * 271) % 435 < h ? 0 : 1]; x.since = w.day - 30 - ((i * 97) % 24) * 365; x.h = fake('f8' + i, of, p, i, x.st, x.since).id; x.p = p; delete x.vac; delete x.doc; });
  f.sen.forEach((x, i) => { const of = OF.sen(x.st, x.cl), p = P2[(i * 37) % 100 < s ? 0 : 1]; x.since = w.day - 30 - ((i * 7) % 24) * 365; x.h = fake('f7' + i, of, p, i, x.st, x.since).id; x.p = p; delete x.vac; delete x.doc; });
  f.del.forEach((x, i) => { x.since = w.day - 400; x.h = fake('f69' + i, OF.del(x.st), x.p, i, x.st, x.since).id; delete x.vac; delete x.doc; });
  f.pres = { h: fake('f901', 'P', D0, 1, 1, w.day).id, p: D0, since: w.day }; f.vp = { h: fake('f902', 'VP', D0, 1, 1, w.day).id, p: D0, since: w.day };
  us.sv++; run('seated', w, 'B:cong'); us.x!.congress!.cd = us.x!.congress!.cd.map(() => 1e9); return w;
}
const step = (w: World, n = 1): void => { for (let i = 0; i < n; i++) { w.day++; if (ymd(w.day).d === 1) usMonth(w); usDay(w); } };
const settle = (w: World, m: UsMeasure): UsMeasure => { for (let i = 0; i < 500; i++) { const x = measure(w.us!, m.id)!; if (x.st === 'done') return x; step(w); } throw new Error('az ügy nem zárult le'); };
const taxLaw: Proposal = { k: 'law', t: 'próbajavaslat', by: D0, ch: 'H', dom: 0, to: 0.5, wt: 0.6, why: ['a próba indoka 1'] };

test('kezdőállapot: a 119. Kongresszus ma is ülő tagjai a dokumentált sorrendben, dokumentált eredettel; a méret a keretben', (t) => {
  const w = fresh(), us = w.us!, F = us.fed, sits = { H: new Set([...F.hou, ...F.del].map((s) => s.h)), S: new Set(F.sen.map((s) => s.h)) }; assert.equal(F.com.length, pack.length); let n = 0;
  for (const c of pack) {
    const x = com(us, c.code); assert.deepEqual(x.r, [c.maj, c.min]);
    for (const i of [0, 1] as const) { const want = c.members.filter((m) => m.side === i && sits[c.ch].has(pid(m.row))); if (c.ch === 'H') for (let k = 1; k < want.length; k++) assert.ok(want[k].rank > want[k - 1].rank, c.code); assert.deepEqual(list(x, i), want.map((m) => pid(m.row)), c.code); n += want.length; }
  }
  assert.ok(n > 1200); const v = committee(us, 'AG00')!; assert.equal(v.m[0][0].post, 'chair'); assert.equal(v.m[0][0].p, v.chair); assert.equal(v.m[1][0].post, 'rank'); assert.ok(v.m.flat().every((m) => m.by === 'doc')); assert.equal(committee(us, 'nincs'), undefined); assert.equal(committees(us).length, F.com.length);
  const one = v.m[0][3].p, of = committeesOf(us, one).map((x) => x.k); assert.ok(of.includes('AG00')); const row = pack.find((c) => c.code === 'AG00')!.members.find((m) => pid(m.row) === one)!.row; assert.deepEqual([...of].sort(), D.fedCommitteesOf(row).filter((k) => pack.some((c) => c.code === k)).sort()); assert.deepEqual(committeesOf(us, 'r404'), []); assert.deepEqual(committeesOf(us, ''), []);
  t.diagnostic(`${n} tagság, ${size(us)} bájt`); assert.ok(size(us) <= 14000); assert.deepEqual(errs(w), []); assert.ok(/nem dokumentált/.test(NO_SEAT_HU) && /vetítés/.test(SEATBY_HU.pend));
});

test('2027. január 3.: a valós tagok csak a dokumentált helyüket tarthatják meg (vetítés), új valós tag nem kap helyet; az eseti különbizottság megszűnik', () => {
  const w = fresh(), us = w.us!, was = new Map(us.fed.com.map((c) => [c.k, new Set([...list(c, 0), ...list(c, 1)])])); isolate(BASEMODS); step(w, 2); assert.equal(iso(w.day), '2027-01-03'); assert.equal(us.fed.cong.no, 120); let real = 0;
  for (const c of us.fed.com) for (const i of [0, 1] as const) { assert.ok(list(c, i).length <= c.r[i], c.k); for (const h of list(c, i)) if (isReal(h)) { real++; assert.ok(was.get(c.k)!.has(h), c.k); } }
  assert.ok(real > 700); assert.equal(us.fed.com.some((c) => c.k === 'QJ00' || c.k === 'ZS00'), false); for (const v of committees(us)) for (const m of v.m.flat()) assert.equal(m.by, isReal(m.p) ? 'pend' : 'sim');
  // a sorrend az egyes oldalakon a korábbi sorrend megtartott része, a kiesők az oldal végéről
  const ju = com(us, 'JU00'), doc = pack.find((c) => c.code === 'JU00')!.members; for (const i of [0, 1] as const) { const r = list(ju, i).filter(isReal).map((h) => doc.find((m) => pid(m.row) === h)!); assert.ok(r.every((m) => m.side === 1 - i), 'a többség megfordult'); for (let k = 1; k < r.length; k++) assert.ok(r[k].rank > r[k - 1].rank); }
  const e = us.log.e.find((x) => x.d === w.day && x.t.startsWith('A Kongresszus bizottságai'))!; assert.ok(e && !e.a && e.why.every((s) => /\d/.test(s)) && /nem ismert/.test(e.fx!.join())); assert.deepEqual(errs(w), []);
});

test('arányok és méretek: a többségi hányad a kamara megoszlását követi, a kizárólagos bizottságok dokumentált aránya alá nem megy; az etikai bizottság egyenlő; az oldalak pártja és a terhelés rendben', (t) => {
  for (const [h, s] of [[222, 51], [250, 58], [200, 45]] as const) {
    const w = made(h, s), us = w.us!; const N = { H: Math.max(h, 435 - h) / 435, S: Math.max(s, 100 - s) / 100 }, M = { H: h > 217 ? D0 : R1, S: s >= 50 ? D0 : R1 }; const maj = { H: [0, 0], S: [0, 0] };
    for (const c of us.fed.com) {
      const d = pack.find((x) => x.code === c.k)!, n = c.r[0] + c.r[1]; assert.equal(n, d.maj + d.min, c.k); if (c.k === 'SO00' || c.k === 'SLET00') assert.equal(c.r[0], c.r[1]); else { assert.ok(c.r[0] > c.r[1], c.k); maj[c.ch][0] += c.r[0]; maj[c.ch][1] += n; assert.ok(c.r[0] / n >= Math.min(d.maj / n, 1) - 0.5 / n, c.k); }
      for (const i of [0, 1] as const) { const L = list(c, i); assert.equal(L.length, c.r[i], `${c.k}: betöltött oldal`); assert.equal(new Set(L).size, L.length); for (const p of L) assert.equal(us.ppl.a[p].p === M[c.ch], i === 0, c.k + '/' + p); }
      assert.ok(c.chair && list(c, 0).includes(c.chair), c.k); assert.ok(c.rank && list(c, 1).includes(c.rank), c.k);
    }
    // a Képviselőházban a dokumentált 119. Kongresszus kb. 5 százalékpontos többségi többlete marad, a Szenátusban közel nulla
    const eh = maj.H[0] / maj.H[1] - N.H, es = maj.S[0] / maj.S[1] - N.S; assert.ok(eh > 0.03 && eh < 0.08, String(eh)); assert.ok(es > -0.02 && es < 0.04, String(es));
    const load = (L: readonly { h: string }[]): number[] => L.map((x) => committeesOf(us, x.h).length), a = load(us.fed.hou), b = load(us.fed.sen); assert.ok(Math.max(...a) <= 4 && Math.max(...b) <= 6); const zero = a.filter((x) => !x).length; t.diagnostic(`${h}/${s}: képviselő átlag ${(a.reduce((x, y) => x + y, 0) / 435).toFixed(2)}, hely nélkül ${zero}; szenátor ${Math.min(...b)}–${Math.max(...b)}`); assert.ok(zero <= 10, String(zero)); assert.ok(b.filter((x) => !x).length <= 2); assert.deepEqual(errs(w), []);
  }
});

test('zsugorodó oldal: a legrövidebb bizottsági szolgálatú tagok esnek ki, a többiek megtartják a helyüket; a belépők a sor végére kerülnek a kamarai szolgálati idő rendjében', () => {
  const w = made(250, 58), us = w.us!, was = copy(w).us!; let cut = 0, add = 0;
  // két bizottsági hely nélkül maradó demokrata hely fordul át csak annyira, hogy a többség megmaradjon, de az arány csökkenjen: a legrégebb óta ülők nem érintettek
  const flip = us.fed.hou.filter((x) => x.p === D0).sort((a, b) => b.since - a.since).slice(0, 26); flip.forEach((x, i) => { const id = 'f6' + i; us.ppl.a[id] = { ...us.ppl.a[x.h], id, p: R1, cu: us.par[1].cur[0].id, since: w.day }; delete us.ppl.a[x.h].of; x.h = id; x.p = R1; x.since = w.day; }); us.sv++; const gone = new Set(flip.map((x) => x.h)); run('seated', w, 'B:cong');
  for (const c of us.fed.com) { if (c.ch !== 'H') continue; for (const i of [0, 1] as const) {
    const before = list(com(was, c.k), i), stay = before.filter((p) => us.ppl.a[p].of !== undefined), now = list(c, i), kept = now.filter((p) => before.includes(p)); assert.deepEqual(kept, stay.slice(0, kept.length), `${c.k}: a sorrend megmarad`); assert.equal(kept.length, Math.min(stay.length, c.r[i]), `${c.k}: csak a sor vége eshet ki`); cut += stay.length - kept.length;
    const fresh = now.slice(kept.length); assert.ok(fresh.every((p) => !before.includes(p))); add += fresh.length; for (let k = 1; k < fresh.length; k++) assert.ok(holder(us, us.ppl.a[fresh[k]].of!)!.since >= holder(us, us.ppl.a[fresh[k - 1]].of!)!.since);
  } } assert.ok(cut > 0 && add > 0, `${cut}/${add}`); assert.ok([...gone].some((p) => committeesOf(us, p).length > 0), 'az új tagok is kapnak helyet'); assert.deepEqual(errs(w), []);
});

test('távozás: a tag aznap minden helyét elveszti, a kieső elnököt a bizottság legrégebbi kitalált tagja követi, az utód semmit nem örököl; más nem változik', () => {
  const w = made(), us = w.us!, c = com(us, 'WM00'), old = c.chair!, of = us.ppl.a[old].of!, seats = committeesOf(us, old).map((x) => x.k); assert.ok(seats.length >= 1); const was = copy(w).us!; isolate(['seats', 'people', 'congress', 'check']); vacate(w, of, 'resign', { why: ['próba 1'] });
  assert.deepEqual(committeesOf(us, old), []); assert.equal(holder(us, of)!.h, ''); assert.notEqual(c.chair, old); assert.ok(isFict(c.chair)); assert.ok(list(c, 0).includes(c.chair!));
  for (const x of us.fed.com) for (const i of [0, 1] as const) assert.deepEqual(list(x, i), list(com(was, x.k), i).filter((p) => p !== old), x.k);
  const P = 'f99001', q = us.fed.hou.find((s) => OF.house(s.st, s.d) === of)!; us.ppl.a[P] = { ...us.ppl.a[old], id: P, of, since: w.day }; q.h = P; q.p = D0; q.since = w.day; delete q.vac; us.sv++; const mid = JSON.stringify(us.fed.com); run('seated', w, of); assert.equal(JSON.stringify(us.fed.com), mid); assert.deepEqual(committeesOf(us, P), []); assert.deepEqual(errs(w).filter((x) => /bizottság|tag|hely/.test(x)), []);
});

test('elnökök: új elnök a legrégebbi kitalált tag, ritka mellőzéssel; a többség fordulásakor a rangidős tag lesz az elnök; egy tag egy bizottságot vezet, pártvezető egyet sem', (t) => {
  let first = 0, passed = 0; for (let k = 0; k < 6; k++) {
    const w = made(235, 54, 'el' + k), us = w.us!, F = us.fed, top = new Set(Object.values(F.lead)), heads = new Set(F.com.flatMap((c) => [c.chair!, c.rank!])); assert.equal(heads.size, 2 * F.com.length); for (const h of heads) assert.ok(!top.has(h));
    for (const c of F.com) for (const i of [0, 1] as const) { const h = i ? c.rank! : c.chair!, L = list(c, i), senior = L.filter((p) => !top.has(p) && (p === h || !heads.has(p)) && !us.ppl.a[p].of!.startsWith('D:')); if (senior[0] === h) first++; else passed++; }
  } t.diagnostic(`rangidős ${first}, mellőzött ${passed}`); assert.ok(first > 0.85 * (first + passed)); assert.ok(passed > 0);
  // fordulás: a képviselőházi többség egy választással átkerül a másik párthoz, a vezetők ülve maradnak
  const w = made(222, 54, 'fo'), us = w.us!, was = new Map(us.fed.com.map((c) => [c.k, { ...c }])), lead = new Set([...us.fed.com.flatMap((c) => [c.chair, c.rank]), ...Object.values(us.fed.lead)]); let n = 0;
  for (const x of us.fed.hou) if (n < 12 && x.p === D0 && !lead.has(x.h)) { x.p = R1; us.ppl.a[x.h].p = R1; n++; } us.sv++; run('seated', w, 'B:cong'); assert.deepEqual(us.fed.ctl.h, [R1]); const now = new Set(Object.values(us.fed.lead)); let turned = 0;
  for (const c of us.fed.com) if (c.ch === 'H' && !now.has(was.get(c.k)!.rank!)) { assert.equal(c.chair, was.get(c.k)!.rank, c.k); turned++; } assert.ok(turned > 15); assert.deepEqual(errs(w), []);
});

test('bizottsági kapu: ha az illetékes bizottság többségi oldala ellenzi, a javaslat elakad, bár a kamara megszavazná; ugyanazok a tagok más bizottságban nem akadályozzák', () => {
  let stop = 0, pass = 0; const n = 6;
  for (let k = 0; k < n; k++) for (const where of ['WM00', 'AS00'] as const) {
    const w = made(275, 66, 'ka' + k), us = w.us!; const L = list(com(us, 'WM00'), 0); // az adóügyi bizottság többségi oldala a gazdasági tengely jobb szélén áll
    for (const p of L) us.ppl.a[p].g = 'g'.repeat(7) + pos([0.98, 0.5, 0.5, 0.5]) + 'ggg';
    if (where !== 'WM00') { const a = com(us, 'WM00'), b = com(us, 'AS00'), free = us.fed.hou.map((s) => s.h).filter((h) => us.ppl.a[h].p === D0 && !L.includes(h)); a.m = [free.slice(0, a.r[0]).join(' '), a.m[1]]; b.m = [L.slice(0, b.r[0]).join(' '), b.m[1]]; a.chair = free[0]; b.chair = L[0]; }
    us.sv++; const x = settle(w, propose(w, taxLaw)!); if (where === 'WM00') { if (x.res === 'failed' && !x.v) { stop++; assert.ok(x.why.some((s) => s.includes('Adó- és Bevételi Bizottság') && /−?\d,\d\d/.test(s)), x.why.join('|')); assert.ok(us.log.e.some((e) => e.k === 'block' && e.t.startsWith('A javaslat nem jutott ki a bizottságból'))); } } else if (x.v?.hf) { const v = Object.values(x.v.hf); if (v.reduce((a, c) => a + c[0], 0) > v.reduce((a, c) => a + c[1], 0)) pass++; }
  }
  assert.equal(stop, n); assert.ok(pass >= n - 1, `a kamara megszavazta: ${pass}/${n}`);
});

test('a kitalált elnök álláspontja a küszöb közelében dönthet; valós elnök a pártja programjával számít, saját mutatója nem jelenik meg', () => {
  const go = (econ: number, real: boolean): UsMeasure => { const w = made(275, 66, 'eln'), us = w.us!, c = com(us, 'WM00'); for (const p of list(c, 0)) us.ppl.a[p].g = 'g'.repeat(7) + pos([0.98, 0.5, 0.5, 0.5]) + 'ggg'; us.ppl.a[c.chair!].g = 'g'.repeat(7) + pos([econ, 0.5, 0.5, 0.5]) + 'ggg';
    if (real) { const seat = us.fed.hou.find((s) => s.h === c.chair)!, h = pid(pack.find((x) => x.code === 'WM00')!.members.find((m) => m.side === 1)!.row); for (const x of us.fed.com) x.m = [x.m[0].split(' ').filter((p) => p !== c.chair).join(' '), x.m[1]]; seat.h = h; c.m = [`${h} ${c.m[0]}`, c.m[1]]; c.chair = h; } us.sv++; return settle(w, propose(w, taxLaw)!); };
  const a = go(0.98, false), r = go(0.2, true); assert.equal(a.res, 'failed'); assert.ok(a.why.some((s) => /kitalált elnökének mutatója −/.test(s)), a.why.join('|')); assert.ok(!r.why.some((s) => /elnökének mutatója/.test(s)), r.why.join('|'));
});

test('pálya: a kitalált bizottsági vezető ismertsége és kampánykasszája mérsékelten nő, másé nem; valós vezetőhöz nem tartozik ilyen adat', () => {
  const w = made(), us = w.us!, c = com(us, 'SSFI00'), plain = us.fed.sen.map((s) => s.h).find((h) => !us.fed.com.some((x) => x.chair === h || x.rank === h))!, f = (h: string): [number, number] => [us.ppl.a[h].fame, us.ppl.a[h].wc ?? 0]; const a = f(c.chair!), b = f(c.rank!), p = f(plain); run('year', w);
  assert.ok(f(c.chair!)[0] > a[0] && f(c.chair!)[0] - a[0] < 0.03 && f(c.chair!)[1] > a[1]); assert.ok(f(c.rank!)[0] > b[0] && f(c.rank!)[0] - b[0] < f(c.chair!)[0] - a[0]); assert.deepEqual(f(plain), p); for (let i = 0; i < 40; i++) run('year', w); assert.ok(f(c.chair!)[1] <= 0.5);
  const r = fresh(), before = JSON.stringify(r.us!.ppl); isolate(['congress', 'check']); run('year', r); assert.equal(JSON.stringify(r.us!.ppl), before);
});

test('tizenhat év három magon a teljes láncon: valós tag soha nem kap új helyet, a tagság havonta érvényes, a hely nélküli és a dokumentált állítások rendben, a méret a keretben', (t) => {
  const out: string[] = []; for (const seed of ['bz1', 'bz2', 'bz3']) {
    isolate(MODS.filter((m) => m !== 'link' && m !== 'career' && m !== 'sandbox')); const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); const us = w.us!, now = (): Set<string> => new Set(us.fed.com.flatMap((c) => [...list(c, 0), ...list(c, 1)].filter(isReal).map((h) => `${c.k}/${h}`))); let was = now(), max = size(us), real = 0; const end = w.day + Math.round(16 * 365.25);
    while (w.day < end) { labStep(w); const d = ymd(w.day); if (d.d !== 1 && !(d.m === 1 && d.d === 4)) continue; const n = now(); for (const x of n) assert.ok(was.has(x), `${seed} ${iso(w.day)}: új hely valós tagnak: ${x}`); was = n; max = Math.max(max, size(us)); for (const c of us.fed.com) for (const h of [c.chair, c.rank]) if (isReal(h) && us.fed.cong.no > 119) { real++; const p = pack.find((x) => x.code === c.k)!; assert.ok(h === pid(p.chair) || h === pid(p.ranking)); } if (d.m === 7 || (d.m === 1 && d.d === 4)) assert.deepEqual(errs(w), [], `${seed} ${iso(w.day)}`); }
    out.push(`${seed}: legfeljebb ${max} bájt, ma ${size(us)}, valós tagság ${was.size}`); assert.ok(max <= 14000, String(max));
  } t.diagnostic(out.join('; '));
});

test('azonosság: két futás egyezik, a menet közben mentett és betöltött állapot azonosan folytatódik, és a tagság nélküli régi mentés pótolható', () => {
  const go = (cut: boolean): string => { let w = made(230, 52, 'az'); for (let i = 0; i < 900; i++) { step(w); if (i === 200 || i === 500) { const s = w.us!.fed.hou[i % 435]; s.h = ''; s.vac = w.day; w.us!.sv++; run('seated', w, OF.house(s.st, s.d)); } if (w.day === 20821 + 2) run('seated', w, 'B:cong'); if (cut && i % 211 === 7) { w = copy(w); usLoad(w); } } return JSON.stringify(w.us); };
  const a = go(false); assert.equal(go(false), a); assert.equal(go(true), a);
  const w = fresh(), want = JSON.stringify(w.us!.fed.com.map((c) => c.m)); for (const c of w.us!.fed.com) delete (c as Partial<UsCommittee>).m; isolate(BASEMODS); usLoad(w); assert.equal(JSON.stringify(w.us!.fed.com.map((c) => c.m)), want);
});

test('költség: a szervező lépés a kongresszusi állapot szöveggé alakításához mérve olcsó', (t) => {
  const w = made(), us = w.us!, base = JSON.stringify(us.fed.com), best = (f: () => void, pre: () => void = () => {}): number => { let m = Infinity; for (let i = 0; i < 120; i++) { pre(); const a = performance.now(); f(); m = Math.min(m, performance.now() - a); } return m; };
  const thin = (): void => { us.fed.com = JSON.parse(base) as UsCommittee[]; for (const c of us.fed.com) c.m = [0, 1].map((i) => list(c, i as 0 | 1).filter((_, k) => k % 4).join(' ')) as [string, string]; us.log.e.length = 0; }, ref = best(() => { JSON.stringify(us.fed); }), org = best(() => run('seated', w, 'B:cong'), thin);
  t.diagnostic(`megalakulás (vezetőkkel, naplóval) ${org.toFixed(2)} ms, viszonyítás ${ref.toFixed(2)} ms`); assert.ok(org < 40 * ref, `${org} / ${ref}`);
});
