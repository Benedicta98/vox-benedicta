/**
 * Karriermód (career.ts): a játékos kitalált személyként indul, a tisztségeket valódi szimulált választásokon szerzi meg, a parancsok a tulajdonos modulok függvényein át hatnak.
 * Teljes pálya (tanács → polgármester → tagállami törvényhozó → kormányzó → szenátor → elnök) forgatókönyv szerint, vereségek utáni újrapróbálkozással; mentés kampány közben és függő döntéssel; a parancsnapló visszajátszása;
 * halál, visszavonulás, visszatérés, pártváltás, pártalapítás; valós személy soha nem vehető át és nem szorítható ki.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, iso, ymd } from '../src/core/calendar.ts';
import { initUs, usExec, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { CAPS, type OfficeKey, type Pid, type UsCareer, type UsChoice, type UsCommand, type UsPerson } from '../src/usa/types.ts';
import { badPlayerName, canRun, officeHu, pending, startOptions } from '../src/usa/career.ts';
import { OF, USPS, kindOf, parseOffice, stOf } from '../src/usa/office.ts';
import { chamber, exists, holder, stations, vacate } from '../src/usa/seats.ts';
import { create, isFict, isReal, nameOf, person } from '../src/usa/people.ts';
import { open, raceById, raceOf, unitFor, withdraw } from '../src/usa/race.ts';
import { lean } from '../src/usa/voters.ts';
import { faceCols, facesOf, legSeats, placeCol, realNames, stateChamberRow } from '../src/usa/data.ts';
import { nextRegular, officeKind, raceRules } from '../src/usa/rules.ts';
import { isolate, run as fire } from '../src/usa/hooks.ts';

setStrict(true);
const D = 'USA-0', R = 'USA-1', TX = stOf('TX'), PA = stOf('PA'), CA = stOf('CA'), MI = stOf('MI');
const cache = new Map<string, string>();
/** Friss világ a magból (a felépítés magonként egyszer fut). */
function world(seed: string): World { let s = cache.get(seed); if (!s) { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); cache.set(seed, (s = JSON.stringify(w))); } return JSON.parse(s) as World; }
const ok = (w: World, what = ''): void => assert.deepEqual(validate(w), [], `${iso(w.day)} ${what}`);
const me = (w: World): UsPerson => person(w.us!, w.player!.us!.p)!;
const car = (w: World): UsCareer => w.player!.us!;
const go = (w: World, n: number): void => { for (let i = 0; i < n; i++) labStep(w); };
const run = (w: World, c: UsCommand): void => assert.equal(usExec(w, c), null, JSON.stringify(c));
const refuse = (w: World, c: UsCommand, re: RegExp): void => { const a = JSON.stringify(w.us) + JSON.stringify(w.player), e = usExec(w, c); assert.ok(e !== null, 'el kellett volna utasítani: ' + JSON.stringify(c)); assert.match(e, re); assert.ok(JSON.stringify(w.us) + JSON.stringify(w.player) === a, 'az elutasított parancs nyomot hagyott: ' + JSON.stringify(c)); };
const START = { c: 'start', lv: 'L', name: 'Teszt Elek', sx: 0, b: 1985 } as const;
/** A névvel nyilvántartott valós betöltők helyei. */
function reals(w: World): Map<OfficeKey, Pid> { const us = w.us!, m = new Map<OfficeKey, Pid>(), put = (of: OfficeKey): void => { const h = holder(us, of)?.h; if (h && isReal(h)) m.set(of, h); }; for (const s of us.fed.hou) put(OF.house(s.st, s.d)); for (const s of us.fed.sen) put(OF.sen(s.st, s.cl)); us.st.forEach((u, st) => { for (const k of ['G', 'LG', 'AG', 'SS'] as const) put(OF.st(k, st)); for (const c of u.leg) for (const i of Object.keys(c.h)) put(OF.leg(st, c.k, +i)); }); us.loc.city.forEach((_, i) => put('M:' + i)); put('P'); put('VP'); return m; }

test('kezdés testületi helyen: a hely összetétele és a valós betöltők köre nem változik, azonos parancs azonos világot ad', () => {
  const w = world('k1'), before = reals(w), o = startOptions(w, PA); assert.ok(o.some((x) => x.k === 'seat' && x.of.startsWith('CC:')) && o.some((x) => x.k === 'seat' && x.of.startsWith('CB:')) && o.some((x) => x.k === 'seat' && x.of.startsWith('SB:')) && o.some((x) => x.k === 'run' && x.of === 'P'));
  const a = JSON.stringify(w); startOptions(w, CA); canRun(w, 'G:PA'); assert.equal(JSON.stringify(w), a, 'a lekérdezés írt az állapotba');
  for (const [st, pick] of [[PA, 'CC:'], [PA, 'CB:'], [PA, 'SB:'], [TX, 'SU:'], [TX, 'SL:'], [MI, 'SL:']] as const) {
    const v = world('k1'), x = startOptions(v, st).find((q) => q.k === 'seat' && q.of.startsWith(pick) && (q.p === undefined || q.p === R))!; assert.ok(x, USPS[st] + pick);
    const r = parseOffice(x.of), leg = pick[0] === 'S' && pick !== 'SB:' ? chamber(v.us!, st, pick === 'SU:' ? 'U' : 'L')! : undefined, p0 = leg?.p, n0 = leg?.nx?.p; run(v, { ...START, st, party: R, of: x.of }); ok(v, x.of);
    assert.equal(holder(v.us!, x.of)!.h, car(v).p); assert.equal(me(v).of, x.of); assert.equal(me(v).me, 1); assert.deepEqual(stations(v.us!, car(v).p).map((s) => s[1]), ['E']); assert.deepEqual(reals(v), before, 'egy valós betöltő elmozdult');
    if (leg) { const c = chamber(v.us!, st, leg.k)!; assert.equal(c.p, p0); assert.equal(c.nx?.p, n0); go(v, 25); ok(v); assert.equal(holder(v.us!, x.of)!.h, car(v).p, `${x.of} (${r.i}): az új törvényhozás megalakulása után is a helyén ül`); }
    if (pick !== 'CC:' && pick !== 'SL:') continue; const u = world('k1'); run(u, { ...START, st, party: R, of: x.of }); if (leg) go(u, 25); assert.ok(JSON.stringify(u) === JSON.stringify(v), 'azonos parancs eltérő világ');
  }
});

test('a kezdés elutasított esetei nyom nélkül: valós személy, valós betöltő helye, kor, név, párt, hely', () => {
  const w = world('k1'), us = w.us!, real = holder(us, 'S:CA-1')!.h, q = { ...START, st: PA, party: D }; assert.ok(isReal(real));
  refuse(w, { ...q, pid: real }, /Valós személy/); refuse(w, { ...q, st: CA, of: 'SL:CA-0' }, /valós személy/); refuse(w, { ...q, b: 2010 }, /év közötti/); refuse(w, { ...q, name: realNames()[0] }, /név nem használható/); refuse(w, { ...q, name: '  ' }, /név nem használható/);
  refuse(w, { ...q, party: 'USA-x' }, /párt/); refuse(w, { ...q, of: 'CC:999-0' }, /nem létezik|tagállam/); refuse(w, { ...q, of: 'M:5', as: 'seat' }, /testületi hely/); refuse(w, { ...q, lv: 'F' }, /jelöltként/); refuse(w, { ...q, of: 'VP' }, /Alelnök/); refuse(w, { ...q, of: 'xx' }, /Ismeretlen/);
  const x = startOptions(w, TX).find((o) => o.k === 'seat' && o.of.startsWith('SL:') && o.p === R)!; refuse(w, { ...q, st: TX, of: x.of }, /következő párté/); refuse(w, { c: 'run', of: 'G:PA' }, /Nincs futó pálya/);
  run(w, q); refuse(w, q, /Már fut/);
});

test('kezdés jelöltként: a nyitott elnökjelölési küzdelemben; korhatár alatt elutasítva', () => {
  const w = world('k1'); refuse(w, { ...START, lv: 'F', st: PA, party: D, of: 'P', b: 2000 }, /35 év/); run(w, { ...START, lv: 'F', st: PA, party: D, of: 'P' }); ok(w); assert.equal(w.us!.el.nom.find((n) => n.pa === D)!.c[0].p, car(w).p); assert.equal(car(w).race, 'P@2028');
  refuse(w, { c: 'run', of: 'CC:5-0' }, /elnökválasztási küzdelem/i); go(w, 40); ok(w); run(w, { c: 'withdraw' }); go(w, 8); ok(w); assert.equal(car(w).race, undefined); refuse(w, { c: 'run', of: 'P' }, /már szerepelt/);
});

test('meglévő kitalált személy átvétele (K5): csak élő, felnőtt, szabad kitalált személy; a hivatala megmarad', () => {
  const w = world('k1'), us = w.us!; const p = create(w, { st: PA, party: D, key: 'CC:5-0@proba', b: 1980, home: placeCol('cty')[5] })!, minor = create(w, { st: PA, party: D, key: 'CC:5-0@proba2', b: 2012 })!;
  refuse(w, { ...START, st: PA, party: D, pid: minor.id }, /legalább a 21/); const cand = us.el.races.flatMap((r) => r.c).find((c) => !isReal(c.p))!.p; refuse(w, { ...START, st: PA, party: D, pid: cand }, /jelölt/); refuse(w, { ...START, st: PA, party: D, pid: 'f999999' }, /kitalált személy/);
  const v = JSON.parse(JSON.stringify(w)) as World; run(w, { ...START, st: PA, party: R, pid: p.id, of: 'CC:5-1' }); ok(w); assert.equal(car(w).p, p.id); assert.equal(me(w).n, p.n, 'a neve a sajátja marad'); assert.equal(me(w).of, 'CC:5-1'); assert.equal(me(w).p, D);
  run(w, { c: 'retire' }); ok(w); assert.equal(me(w).of, undefined); // átvétel a hivatalával együtt
  run(v, { ...START, st: PA, party: D, of: 'CC:5-2' }); const old = car(v).p; run(v, { c: 'retire' }); const g = Object.values(v.us!.ppl.a).find((x) => x.of !== undefined && x.dead === undefined && !v.us!.el.races.some((r) => r.c.some((c) => c.p === x.id)) && !v.us!.nx.some((e) => e.h === x.id));
  if (g) { const of = g.of!; refuse(v, { ...START, st: g.st, party: g.p, pid: g.id, as: 'seat', of: of === 'CC:5-3' ? 'CC:5-4' : 'CC:5-3' }, /már betölt|nem ebben/); run(v, { ...START, st: g.st, party: g.p, pid: g.id }); ok(v); assert.equal(me(v).of, of); assert.equal(person(v.us!, old)!.me, undefined, 'egyszerre egy játékos van'); }
});

// ---------------------------------------------------------------- a teljes pálya
const LADDER = ['M', 'L', 'G', 'S', 'P'] as const; type Rung = (typeof LADDER)[number];
const rungOf = (of?: OfficeKey): Rung | '' => { const k = of ? kindOf(of) : ''; return k === 'SU' || k === 'SL' ? 'L' : k === 'M' || k === 'G' || k === 'S' || k === 'P' ? k : ''; };
interface Trip { got: Partial<Record<Rung, string>>; tries: number; lost: number; kinds: Record<string, number>; log: [number, UsCommand][]; mid?: World; gov?: World; w: World }
/**
 * Egy egyszerű stratégia: mindig a következő fok valamelyik, a lakóhelye szerint elérhető tisztségéért indul, amint a nevezés nyitva áll; vereség után újra próbálkozik. A függő döntésekben váltakozó lehetőséget választ. A választások kimenetelébe
 * semmi nem nyúl bele: a játékos a kitalált szereplők közös versenyfüggvényén indul, és mivel végig egyenletesen osztja be a munkaidejét, a munkamegosztás sem ad neki többletet (career.ts: WORK).
 */
function climb(seed: string, st: number, party: string, of: OfficeKey, years: number): Trip {
  const w = world(seed), us = w.us!, T: Trip = { got: {}, tries: 0, lost: 0, kinds: {}, log: [], w }, do1 = (c: UsCommand): string | null => { const e = usExec(w, c); if (e === null) T.log.push([w.day, c]); return e; }; assert.equal(do1({ ...START, sx: 1, b: 2002, st, party, of }), null);
  const cty = me(w).home!, U = USPS[st], sign = party === us.env.top[0] ? 1 : -1, F = faceCols(), mayors: OfficeKey[] = [], legs: OfficeKey[] = [], pc = placeCol('cty'); for (let i = 0; i < pc.length; i++) if (pc[i] === cty) mayors.push('M:' + i);
  for (const c of us.st[st].leg) for (let i = 0; i < c.n; i++) { const d = legSeats(stateChamberRow(st, c.k))[i].district; if (d < 0 || [...facesOf(c.k === 'U' ? 'su' : 'sl', d)].some((f) => F.cty[f] === cty)) legs.push(OF.leg(st, c.k, i)); }
  const aim: Record<Rung, () => OfficeKey[]> = { M: () => mayors, L: () => legs, G: () => ['G:' + U], S: () => us.fed.sen.filter((s) => s.st === st).map((s) => OF.sen(st, s.cl)), P: () => ['P'] }; let i = 0; const end = w.day + Math.round(years * 365.25);
  while (w.day < end && i < LADDER.length && !car(w).end) {
    labStep(w); for (let x = pending(us, w); x; x = pending(us, w)) { T.kinds[x.k] = (T.kinds[x.k] ?? 0) + 1; const opt = x.k === 'run' ? 'yes' : x.opts[(w.day >> 1) % x.opts.length][0]; assert.equal(do1({ c: 'choose', opt }), null, `${iso(w.day)} ${x.ref} ${opt}`); }
    const k = rungOf(me(w).of); if (k !== '' && T.got[k] === undefined) { const at = me(w).of!, S = stations(us, car(w).p).filter((s) => s[2] === at); assert.ok(S.some((s) => s[1] === 'E'), `${at}: a tisztséget nem választáson szerezte`); T.got[k] = iso(w.day); if (LADDER.indexOf(k) >= i) i = LADDER.indexOf(k) + 1; ok(w, k); if (k === 'G') T.gov = JSON.parse(JSON.stringify(w)) as World; }
    const c = car(w); if (w.day % 14 === 0 && c.race === undefined && i < LADDER.length && !us.nx.some((e) => e.h === c.p)) {
      const L = aim[LADDER[i]]().filter((q) => q !== me(w).of).map((q): [OfficeKey, number] => [q, q === 'P' ? 0 : sign * lean(w, unitFor(q)) + (raceOf(us, q)?.open ? 0.1 : 0)]).sort((a, b) => b[1] - a[1]);
      for (const [q] of L) if (canRun(w, q).ok && do1({ c: 'run', of: q }) === null) { T.tries++; if (!T.mid && raceOf(us, q)?.stg === 'field') T.mid = JSON.parse(JSON.stringify(w)) as World; break; }
    }
    if (ymd(w.day).d === 2 && ymd(w.day).m === 1) ok(w);
  }
  T.lost = me(w).l ?? 0; return T;
}
/**
 * A próbák: rögzített magok és kezdőhelyek, sorban. Az első siker elég; ha a modell hangolása miatt egy pálya megváltozik, a következő lép a helyére (kiválasztásuk: átlag feletti sorsolt vonású szereplők, mert a teljes pálya kiváló adottságokkal is
 * évtizedeket vesz igénybe).
 */
const TRIPS: readonly [string, number, string, OfficeKey][] = [['b2', TX, R, 'CC:66-0'], ['b2', stOf('FL'), R, 'CC:42-0']];
let done: Trip | undefined;
test('teljes pálya valódi választásokon: tanács → polgármester → tagállami törvényhozó → kormányzó → szenátor → elnök', () => {
  const seen: string[] = []; for (const [seed, st, party, of] of TRIPS) { const t = climb(seed, st, party, of, 40); seen.push(`${seed}/${of}: ${JSON.stringify(t.got)}, ${t.tries} indulás, ${t.lost} vereség`); if (LADDER.every((k) => t.got[k] !== undefined)) { done = t; break; } }
  assert.ok(done, 'egyik rögzített pálya sem ért fel az elnöki tisztségig: ' + seen.join(' | ')); const t = done, us = t.w.us!; assert.equal(us.fed.pres.h, car(t.w).p); assert.equal(us.fed.pres.by, 'el'); assert.ok(t.tries >= 5); assert.equal(us.log.bad, 0);
  assert.ok((t.kinds.vote ?? 0) > 0 && (t.kinds.sign ?? 0) > 0 && (t.kinds.run ?? 0) > 0, 'a tisztségekből döntésre váró ügyek következtek: ' + JSON.stringify(t.kinds)); labStep(t.w); assert.ok(car(t.w).log.length <= CAPS.careerLog); for (const k of ['polgármester', 'tagállami', 'kormányzó', 'szövetségi szenátor', 'elnök']) assert.ok(car(t.w).log.some((x) => x.m === 1 && x.t.startsWith('Hivatalba lépett: ' + k)), 'hiányzó mérföldkő: ' + k);
  // elnökként: aláírás, vétó, napirend, jelölés
  const w = t.w, kinds: Record<string, number> = {}, picked: Pid[] = []; for (let n = 0; n < 420; n++) { labStep(w); for (let x: UsChoice | undefined = pending(us, w); x; x = pending(us, w)) { kinds[x.k] = (kinds[x.k] ?? 0) + 1; const opt = x.k === 'sign' ? (kinds.sign % 3 === 0 ? 'no' : 'yes') : x.opts[0][0]; if (x.k === 'nom') { assert.ok(x.opts.every((q) => !isReal(q[0]) || q[0].length < 5)); picked.push(opt); } run(w, { c: 'choose', opt }); } if (n % 100 === 50) assert.equal(typeof usExec(w, { c: 'stance', dom: n / 50 | 0, to: 0.7 }), 'object'); }
  ok(w); assert.ok(kinds.sign > 0, 'az elnök elé egyetlen ügy sem került'); assert.equal(person(us, car(w).p)!.of, 'P');
  // megüresedett bírói hely: a játékos választ a kitalált jelöltek közül, a Szenátus dönt, a megerősített jelölt hivatalba lép
  const j = us.fed.sc.j.findIndex((x) => x.h && !isReal(x.h)); assert.ok(j >= 0, 'nincs kitalált bíró'); const of = `J:${j}`; vacate(w, of, 'resign', { why: ['próba, 1 hely'] }); let chosen = '', id = '';
  for (let n = 0; n < 240 && !holder(us, of)!.h; n++) { labStep(w); for (const x of [car(w).pend, ...(car(w).more ?? [])]) if (x?.k === 'nom' && x.ref.startsWith(`n:${of}@`) && !chosen) { run(w, { c: 'choose', opt: x.opts[0][0], ref: x.ref }); const m = us.fed.msr.find((q) => q.nom?.of === of); assert.ok(m, 'a jelölés nem került a Szenátus elé'); chosen = m.nom!.p; id = m.id; ok(w, 'bírójelölés'); } if (n % 40 === 0) ok(w); }
  assert.ok(chosen, 'az elnök nem kapott lehetőséget a bírójelölésre'); assert.ok(!isReal(chosen)); const m = us.fed.done.find((q) => q.id === id); if (m?.res === 'ok') assert.equal(holder(us, of)!.h, chosen); ok(w);
});

test('mentés a kampány közepén és függő döntéssel: a visszatöltött világ azonosan folytatja', () => {
  const w = world('k1'); run(w, { ...START, st: PA, party: D, of: 'CC:5-0' }); assert.equal(pending(w.us!, w)?.k, 'run'); const play = (v: World, n: number): void => { for (let i = 0; i < n; i++) { labStep(v); const x = pending(v.us!, v); if (x && v.day - x.d >= 4) run(v, { c: 'choose', opt: x.opts[0][0] }); } }, load = (x: World): World => { const v = JSON.parse(JSON.stringify(x)) as World; usLoad(v); return v; };
  const a = load(w); play(a, 60); play(w, 60); assert.ok(JSON.stringify(a) === JSON.stringify(w), 'a függő döntéssel mentett világ eltér'); assert.ok(raceById(w.us!, car(w).race!)); run(w, { c: 'effort', eff: [3, 1, 1, 0] }); assert.deepEqual(car(w).eff, [0.6, 0.2, 0.2, 0]); const b = load(w); play(b, 280); play(w, 280); assert.ok(JSON.stringify(b) === JSON.stringify(w), 'a kampány közben mentett világ eltér'); ok(w); assert.ok((me(w).wc ?? 0) > 0);
  // a teljes pálya egy pillanatfelvétele a nevezés napján
  if (done?.mid) { const x = done.mid, y = load(x); go(x, 45); go(y, 45); assert.ok(JSON.stringify(x) === JSON.stringify(y), 'a nevezés napján mentett világ eltér'); }
});

test('a parancsnapló visszajátszása ugyanazt a világot adja', () => {
  const log: [number, UsCommand][] = [], w = world('k2'), do1 = (c: UsCommand): void => { if (usExec(w, c) === null) log.push([w.day, c]); }; do1({ ...START, st: MI, party: D, lv: 'S' }); assert.equal(rungOf(me(w).of), 'L');
  for (let i = 0; i < 500; i++) { labStep(w); const x = pending(w.us!, w); if (x) do1({ c: 'choose', opt: x.opts[i % x.opts.length][0], ref: x.ref }); if (i % 95 === 10) do1({ c: 'sponsor', dom: i % 12, dir: i % 2 ? 1 : -1 }); if (i === 100) do1({ c: 'effort', eff: [0, 2, 1, 1] }); if (i === 30) do1({ c: 'current', cu: w.us!.par[0].cur.find((c) => c.end === undefined && c.id !== me(w).cu)!.id }); }
  ok(w); assert.ok(log.length > 5); assert.ok(car(w).log.some((x) => x.t.startsWith('Tagállami törvényjavaslat')) || car(w).log.some((x) => x.t.startsWith('Saját törvényjavaslat')), 'a törvényhozó nem szavazott');
  const v = world('k2'); let k = 0; const play = (): void => { while (k < log.length && log[k][0] === v.day) run(v, log[k++][1]); }; play(); while (v.day < w.day) { labStep(v); play(); } assert.equal(k, log.length); assert.ok(JSON.stringify(v.us) === JSON.stringify(w.us) && JSON.stringify(v.player) === JSON.stringify(w.player), 'a visszajátszott világ eltér');
});

test('vereség és visszatérés: ugyanaz a személy, a vereség a pályáján marad; visszavonulás után újabb indulás', () => {
  const w = world('k1'); run(w, { ...START, st: PA, party: R, of: 'CC:5-1' }); const pid = car(w).p, city = 'M:5'; assert.equal(canRun(w, city).ok, true, canRun(w, city).why); refuse(w, { c: 'run', of: 'G:PA' }, /14 hónappal|korlát/); refuse(w, { c: 'run', of: 'SL:TX-0' }, /másik tagállam/); refuse(w, { c: 'run', of: 'J:0' }, /kinevezés/);
  run(w, { c: 'run', of: city }); ok(w); assert.equal(raceOf(w.us!, city)!.me, 1); refuse(w, { c: 'run', of: city }, /Már jelölt/); go(w, 320); ok(w); assert.equal(me(w).of === city, false, 'a párt alapértéke mellett a győzelem nem várható'); assert.ok(stations(w.us!, pid).some((s) => (s[1] === 'D' || s[1] === 'P') && s[2] === city)); assert.ok((me(w).l ?? 0) >= 1); assert.equal(car(w).race, undefined);
  run(w, { c: 'retire' }); ok(w); assert.ok(me(w).out !== undefined); refuse(w, { c: 'sponsor', dom: 0, dir: -1 }, /visszavonult/); go(w, 60);
  const of = startOptions(w, PA).filter((x) => x.k === 'run' && x.of !== city).map((x) => x.of).find((x) => canRun(w, x).ok); assert.ok(of, 'nincs nyitott nevezés'); run(w, { c: 'run', of }); assert.equal(me(w).out, undefined); assert.equal(car(w).p, pid); ok(w); run(w, { c: 'withdraw' }); refuse(w, { c: 'withdraw' }, /Nincs futó/); go(w, 35); ok(w);
});

test('a mezőny egyetlen jelöltjeként kiszálló játékos helyére a rendes jelöltforrásból lép más', () => {
  const w = world('k1'); run(w, { ...START, st: PA, party: D, of: 'CC:5-0' }); const r = raceById(w.us!, car(w).race!)!; r.c = r.c.filter((x) => x.p === car(w).p); run(w, { c: 'withdraw' }); const L = r.c.filter((x) => x.out === undefined); assert.equal(L.length, 1); assert.ok(L[0].p !== car(w).p && !isReal(L[0].p)); ok(w); go(w, 330); ok(w); assert.equal(me(w).of, undefined, 'a nem induló tag megbízatása a választással véget ér');
});

test('az előválasztás kiesettjeként visszavonuló játékos nem marad a verseny élő jelöltje', () => {
  const w = world('k1'); run(w, { ...START, st: PA, party: D, of: 'CC:5-1' }); run(w, { c: 'run', of: 'M:5' }); const r = raceOf(w.us!, 'M:5')!, pid = car(w).p; for (const c of r.c) if (c.p === pid) c.q = -1; while (r.stg === 'field') labStep(w); const x = r.c.find((c) => c.p === pid)!; assert.equal(x.w, undefined, 'a leggyengébb jelölt a próbában kiesik'); go(w, 1); assert.equal(car(w).race, undefined); refuse(w, { c: 'withdraw' }, /alulmaradt/); run(w, { c: 'retire' }); assert.ok(x.out !== undefined); go(w, 3); ok(w);
});

test('pártváltás, áramlat, pártalapítás: a hely pártja a személlyel változik; jelöltként nem lehetséges', () => {
  const w = world('k2'), us = w.us!, x = startOptions(w, MI).find((o) => o.k === 'seat' && o.of.startsWith('SL:') && o.p === D)!; run(w, { ...START, st: MI, party: D, of: x.of }); const seat = (): string => chamber(us, MI, 'L')!.p[parseOffice(x.of).i], ch = (id: string): string => us.par.find((p) => p.id === id)!.ch; assert.equal(seat(), ch(D));
  refuse(w, { c: 'current', cu: 'zz' }, /áramlat/); refuse(w, { c: 'switch', party: D }, /Már ennek/); refuse(w, { c: 'switch', party: 'nincs' }, /nem működik/); refuse(w, { c: 'found', name: realNames()[3] }, /valós közszereplő/); run(w, { c: 'switch', party: R }); ok(w); assert.equal(seat(), ch(R)); assert.ok(me(w).cu); go(w, 32); ok(w);
  run(w, { c: 'found', name: 'Szabad Tavak Pártja' }); ok(w); const id = me(w).p; assert.match(id, /^USA-u/); assert.equal(seat(), ch(id)); assert.equal(us.par.find((p) => p.id === id)!.s, 'STP'); assert.ok(stations(us, car(w).p).filter((s) => s[1] === 'W').length === 2); run(w, { c: 'switch', party: '' }); assert.equal(seat(), '_'); go(w, 40); ok(w);
  const day = nextRegular(w, 'SL:MI-0', w.day); while (w.day < day - 280) labStep(w); if (car(w).race) refuse(w, { c: 'switch', party: D }, /jelöltség/);
});

test('a játékos a kitalált személyek rendje szerint halhat meg; utána új szereplővel lehet kezdeni', () => {
  const w = world('k1'), p = create(w, { st: PA, party: D, key: 'CC:5-0@oreg', b: 1927, home: placeCol('cty')[5] })!; run(w, { ...START, st: PA, party: D, pid: p.id, of: 'CC:5-3' }); refuse(w, { ...START, st: PA, party: D }, /Már fut/); const end = w.day + 25 * 365; while (w.day < end && !car(w).end) labStep(w); assert.ok(car(w).end, 'száz év fölött évi 30–40%-os halálozás mellett 25 év alatt nem következett be');
  ok(w); assert.ok(person(w.us!, p.id)!.dead !== undefined); assert.equal(pending(w.us!, w), undefined); assert.notEqual(holder(w.us!, 'CC:5-3')?.h, p.id); refuse(w, { c: 'run', of: 'M:5' }, /lezárult/); run(w, { ...START, st: PA, party: D, b: 1990 }); ok(w); assert.notEqual(car(w).p, p.id); go(w, 40); ok(w);
});

test('a játékos kormányzó dönt: tagállami törvény aláírása vagy vétója, szenátori kinevezés a megüresedett helyre, csak kitalált jelölttel', () => {
  const w = done?.gov; assert.ok(w, 'a teljes pálya kormányzói pillanatfelvétele hiányzik'); const us = w.us!, st = parseOffice(me(w).of!).st, s = us.fed.sen.find((x) => x.st === st && x.h && !isReal(x.h)); let signs = 0, named = 0; const pol = us.st[st].pol.slice();
  if (s) {
    const of = OF.sen(st, s.cl); vacate(w, of, 'resign', { why: ['próba, 1 hely'] }); assert.equal(holder(us, of)!.h, ''); let x: UsChoice | undefined; for (let i = 0; i < 40 && !x; i++) { labStep(w); x = [car(w).pend, ...(car(w).more ?? [])].find((q) => q?.k === 'nom'); if (holder(us, of)!.h) break; } assert.ok(x, 'a kormányzó nem kapott lehetőséget a kinevezésre'); assert.ok(x.opts.length >= 2);
    run(w, { c: 'choose', opt: x.opts[0][0], ref: x.ref }); const h = holder(us, of)!; assert.equal(h.by, 'app'); assert.ok(!isReal(h.h)); if (x.opts[0][0] !== 'new') assert.equal(h.h, x.opts[0][0]); ok(w, 'szenátori kinevezés');
  }
  // megüresedett tagállami tisztség, amelyre a kormányzó nevez ki: a hivatal a játékos döntésére vár; válasz nélkül a határidő napján a szokásos rend dönt
  for (const k of ['AG', 'SS', 'LG'] as const) {
    const of = OF.st(k, st), h0 = holder(us, of); if (!h0?.h || isReal(h0.h)) continue; for (const pick of [true, false]) { vacate(w, of, 'resign', { why: ['próba, 1 hely'] }); labStep(w); const due = us.x?.['elect-state']?.gv?.[of]; if (due === undefined) { assert.ok(holder(us, of)!.h, of); break; } ok(w, 'kinevezésre váró tisztség'); let x: UsChoice | undefined; for (let i = 0; i < 12 && !x; i++) { x = [car(w).pend, ...(car(w).more ?? [])].find((q) => q?.k === 'nom' && q.ref.startsWith(`n:${of}@`)); if (!x) labStep(w); } assert.ok(x, of); named++;
      if (pick) { run(w, { c: 'choose', opt: x.opts[0][0], ref: x.ref }); const h = holder(us, of)!; assert.ok(h.h && !isReal(h.h)); if (x.opts[0][0] !== 'new') assert.equal(h.h, x.opts[0][0]); labStep(w); assert.equal(us.x?.['elect-state']?.gv?.[of], undefined); } else { while (w.day < due) labStep(w); assert.ok(holder(us, of)!.h, 'a határidő után a hivatal nem töltötte be a tisztséget'); } ok(w, of); }
  }
  for (let i = 0; i < 500 && signs < 2; i++) { labStep(w); for (let x = pending(us, w); x; x = pending(us, w)) { if (x.k === 'sign') { signs++; const before = us.st[st].pol[x.dom!]; run(w, { c: 'choose', opt: signs === 1 ? 'yes' : 'no' }); if (signs === 1) assert.notEqual(us.st[st].pol[x.dom!], before, 'az aláírt törvény nem hatott'); } else run(w, { c: 'choose', opt: x.def }); } }
  ok(w); assert.ok(named > 0, 'nem volt kormányzói kinevezéssel betöltendő tisztség'); assert.ok(signs > 0 || us.st[st].leg.length === 0, 'a kormányzó elé nem került törvény'); assert.notDeepEqual(us.st[st].pol, pol);
});

test('játékos nélküli világban a modul nem hagy nyomot, és minden tisztségfajtának van magyar megnevezése', () => {
  const w = world('k1'); go(w, 40); assert.equal(w.player, null); assert.equal(canRun(w, 'G:PA').ok, false); assert.equal(pending(w.us!, w), undefined); for (const x of ['P', 'VP', 'C:DOS', 'J:0', 'H:PA-1', 'S:PA-1', 'D:PR', 'G:PA', 'G:DC', 'LG:PA', 'AG:PA', 'SS:PA', 'TR:PA', 'AU:PA', 'SP:CA', 'SU:PA-0', 'SL:PA-0', 'M:5', 'CC:5-0', 'SB:20-0', 'CB:2247-0', 'CE:2247', 'SH:2251', 'DA:2251']) assert.ok(officeHu(x).length > 4, x);
});

test('beírt név: valós személy neve semmilyen szórendben, címmel, utótaggal, kezdőbetűvel nem adható; a kitalált név igen', () => {
  const w = world('k1'), us = w.us!, q = { ...START, st: PA, party: D }; for (const h of [us.fed.pres.h, us.fed.vp.h, us.fed.lead.spk, holder(us, 'G:CA')!.h, holder(us, 'S:OH-3')!.h]) {
    assert.ok(isReal(h)); const L = nameOf(us, h).split(' '), a = L[0], b = L[L.length - 1]; for (const n of [`${a} ${b}`, `${b} ${a}`, `${b}, ${a}`, `${a} ${b} ifj.`, `ifj. ${b} ${a}`, `Dr. ${b} ${a}`, `Elnök ${a} ${b}`, `${a} ${b} úr`, `${b} Elek ${a}`, `${b.toUpperCase()} ${a.toLowerCase()}`, `${a[0]}. ${b}`, b, `${b} ${a}né`]) assert.ok(badPlayerName(n), n);
  }
  const t = nameOf(us, us.fed.pres.h).split(' '); refuse(w, { ...q, name: `${t[1]} ${t[0]}` }, /valós közszereplő/); refuse(w, { ...q, name: `${t[0][0]}. ${t[1]}` }, /teljes név/); refuse(w, { ...q, name: 'Т ест Elek' }, /latin betű/);
  for (const n of realNames().filter((_, i) => i % 40 === 0)) { const L = n.split(/\s+/), x = `${L[L.length - 1]} ${L.slice(0, -1).join(' ')}`; assert.ok(badPlayerName(x), x); }
  for (const n of ['Teszt Elek', 'Kovács Anna Mária', 'Kiss-Nagy Éva', 'Szabó Ödönné']) assert.equal(badPlayerName(n), null, n); for (const p of Object.values(us.ppl.a)) assert.equal(badPlayerName(p.n), null, p.n);
});

test('nevezési határidő: előválasztás nélküli tisztségnél a követett versenybe is csak a határidőig lehet belépni', () => {
  const w = world('k1'), of = 'CC:104-0', st = placeCol('st')[104], q = { ...START, st, party: D, of, as: 'run' } as const, day = nextRegular(w, of, w.day); assert.equal(raceRules(w, of).prim, 'none');
  const early = world('k1'); run(early, q); const c = raceOf(early.us!, of)!.c.find((x) => x.p === car(early).p)!; assert.equal(c.w, 1); assert.equal(startOptions(early, st).find((x) => x.k === 'run' && x.of === of)?.note, 'a nevezés nyitva áll');
  open(w, of, day, { force: 1 }); while (w.day < day - 46) labStep(w); assert.equal(raceOf(w.us!, of)!.stg, 'gen'); const v = JSON.parse(JSON.stringify(w)) as World; run(v, q); ok(v); go(w, 2); for (const left of [44, 10, 1]) { while (w.day < day - left) labStep(w); refuse(w, q, /határidő lejárt/); assert.equal(startOptions(w, st).find((x) => x.k === 'run' && x.of === of)?.note, 'a nevezés most nem lehetséges'); }
  go(early, day - early.day + 3); ok(early); assert.ok(car(early).log.some((x) => /^(Megnyerte a|Alulmaradt a) választás/.test(x.t)), 'a jelölt eredménye hiányzik');
});

test('betelt versenytár: az indulás indokkal elmarad, a világ változatlan', () => {
  const w = world('k1'), us = w.us!; run(w, { ...START, st: PA, party: D, of: 'CC:5-0' }); outer: for (let i = 0; i < 3000; i++) for (const x of [`M:${i}`, `CC:${i}-0`, `CC:${i}-1`, `CC:${i}-2`]) { if (us.el.races.length >= CAPS.races) break outer; if (placeCol('st')[i] === PA || !exists(us, x) || officeKind(w, x) !== 'el' || raceOf(us, x)) continue; const d = nextRegular(w, x, w.day); if (d > w.day) open(w, x, d, { force: 1 }); }
  assert.equal(us.el.races.length, CAPS.races); ok(w); let n = 0; for (const o of startOptions(w, PA)) if (o.k === 'run' && o.of !== 'P' && o.note === 'a nevezés nyitva áll' && !raceOf(us, o.of) && kindOf(o.of) !== 'SL') { const e = canRun(w, o.of); if (/versenyek száma/.test(e.why)) { n++; refuse(w, { c: 'run', of: o.of }, /versenyek száma elérte a korlátot/); } } assert.ok(n > 0, 'egyetlen indulás sem ütközött a korlátba');
});

test('hivatalba lépésre váró megválasztott: indulás, visszavonulás, pártváltás és pártalapítás nyom nélkül elutasítva', () => {
  const w = world('k1'), us = w.us!; go(w, 400); const seats = Array.from({ length: chamber(us, PA, 'L')!.n }, (_, i): [OfficeKey, number] => [OF.leg(PA, 'L', i), lean(w, unitFor(OF.leg(PA, 'L', i)))]).sort((a, b) => b[1] - a[1]); let of = '';
  for (const [x] of seats) { const v = usExec(w, { ...START, lv: 'S', st: PA, party: D, of: x, as: 'run' }); if (v === null) { of = x; break; } } assert.ok(of); const c = raceOf(us, of)!.c.find((x) => x.p === car(w).p)!; c.q = 1; c.m = 2; // a próba tárgya a várakozás: a legerősebb jelölt nyer
  while (w.day < 21700 && !us.nx.some((e) => e.h === car(w).p)) labStep(w); assert.ok(us.nx.some((e) => e.h === car(w).p), 'a jelölt nem nyert'); ok(w);
  for (const [x, re] of [[{ c: 'retire' }, /várva/], [{ c: 'run', of: 'M:5' }, /hivatalba lépésre vár/], [{ c: 'switch', party: R }, /várakozás/], [{ c: 'found', name: 'Próba Kör' }, /várakozás/], [{ c: 'withdraw' }, /Nincs futó/]] as [UsCommand, RegExp][]) refuse(w, x, re);
  while (me(w).of !== of && w.day < 21800) labStep(w); assert.equal(me(w).of, of); ok(w); run(w, { c: 'retire' }); ok(w);
});

test('okafogyott ügy: a kiváltó parancs leveszi a listáról, az elutasított döntés pedig nem ír az állapotba', () => {
  const w = world('k1'); run(w, { ...START, st: PA, party: D, of: 'CC:5-0' }); const x = pending(w.us!, w)!; assert.equal(x.k, 'run'); const v = JSON.parse(JSON.stringify(w)) as World; run(w, { c: 'withdraw' }); assert.equal(pending(w.us!, w), undefined); refuse(w, { c: 'choose', opt: 'yes', ref: x.ref }, /Nincs ilyen/);
  withdraw(v, raceById(v.us!, car(v).race!)!, car(v).p, ['próba, 1 jelölt']); refuse(v, { c: 'choose', opt: 'yes', ref: x.ref }, /okafogyottá/); go(v, 1); assert.equal(all(v).some((q) => q.ref === x.ref), false);
});
const all = (w: World): UsChoice[] => [...(car(w).pend ? [car(w).pend!] : []), ...(car(w).more ?? [])];

test('munkamegosztás: az egyenletes munka semmit nem ad, a kiemelt terület javul, az elhanyagolt romlik, a hatás korlátos', () => {
  const at = (eff: number[], weeks: number): { q: number; wc: number; fame: number; org: number } => { const w = world('k2'); run(w, { ...START, st: PA, party: D, of: 'CC:5-0' }); const q0 = me(w).q; me(w).fame = 0.5; run(w, { c: 'effort', eff }); const f0 = me(w).fame, o0 = w.us!.st[PA].org[D].s; isolate(['career']); try { for (let i = 0; i < weeks; i++) fire('week', w); } finally { isolate(null); } const p = me(w); return { q: p.q - q0, wc: p.wc ?? 0, fame: p.fame - f0, org: w.us!.st[PA].org[D].s - o0 }; };
  assert.deepEqual(at([1, 1, 1, 1], 200), { q: 0, wc: 0, fame: 0, org: 0 }); const field = at([0, 1, 0, 0], 600), none = at([0, 0, 0, 1], 600), fund = at([1, 0, 0, 0], 600); assert.ok(field.q > 0.06 && field.q < 0.13, String(field.q)); assert.ok(field.fame < 0 && field.wc === 0 && field.org < 0); assert.ok(none.q < -0.04 && none.q > -0.1, String(none.q)); assert.ok(none.org > 0); assert.ok(fund.wc > 0.3 && fund.wc <= 0.5, String(fund.wc)); assert.ok(fund.q < 0);
});

test('játékos elnök: a választás előtt nincs eredmény a pályanaplóban, utána egyszer és a valóságnak megfelelően; válasz nélkül hagyott finanszírozási törvény mellett a leállás véget ér', () => {
  const w = world('k2'), us = w.us!; while (!isFict(us.fed.pres.h)) labStep(w); const pid = us.fed.pres.h; run(w, { ...START, lv: 'F', st: PA, party: '', pid }); ok(w); const base = JSON.stringify(w);
  { // leállás: a finanszírozás határnapján a másik tömb kitart; a játékos egyetlen kérdésre sem válaszol
    const v = JSON.parse(base) as World, u = v.us!, b = u.fed.bud, o = u.env.top.find((x) => x !== u.fed.pres.p)!; while (b.until > v.day + 1) labStep(v); u.x!.congress!.fight = { [o]: 3 }; let days = 0, sent = 0; for (let i = 0; i < 160; i++) { labStep(v); ok(v, 'leállás'); if (b.shut) { days++; if (u.fed.msr.some((m) => m.k === 'cr' && m.st === 'pres')) sent++; } else if (days) break; } assert.ok(days > 0, 'nem alakult ki leállás'); assert.ok(sent > 0, 'a törvény nem került a játékos elé'); assert.equal(b.shut, undefined, 'a leállás nem ért véget'); assert.ok(car(v).log.some((x) => /aláírás nélkül hatályba lép/.test(x.t)), 'a pályanapló nem jelzi az aláírás nélküli hatálybalépést');
  }
  { // betelt várólista: üres kormánytagi helyek mellett a napi kezelő nem keres újra jelölteket
    const v = JSON.parse(base) as World; for (const c of v.us!.fed.cab.slice()) if (isFict(c.h)) vacate(v, 'C:' + c.k, 'resign', { why: ['próba, 1 hely'] }); isolate(['career']); try { fire('day', v); assert.equal(all(v).length, 5); const a = JSON.stringify(v.player), t: number[] = []; for (let i = 0; i < 25; i++) { const s = performance.now(); fire('day', v); t.push(performance.now() - s); } assert.equal(JSON.stringify(v.player), a); assert.ok(t.sort((x, y) => x - y)[12] < 1, `a napi kezelő ${t[12].toFixed(2)} ms`); } finally { isolate(null); }
  }
  while (!us.el.nom.some((n) => n.y > ymd(w.day).y && n.stg === 'inv')) labStep(w); run(w, { c: 'run', of: 'P' }); const y = Number(car(w).race!.slice(2)), RES = /elnökválasztást|elnökválasztáson/; while (iso(w.day) < `${y}-10-30`) { labStep(w); assert.ok(!car(w).log.some((x) => RES.test(x.t)), iso(w.day)); }
  assert.equal(car(w).log.filter((x) => /elnökjelöltje lett/.test(x.t)).length, 1); assert.equal(us.fed.pres.h, pid); const seen = new Set<boolean>();
  for (const shift of [1, -1]) { const v = JSON.parse(JSON.stringify(w)) as World; run(v, { c: 'sb-env', party: v.us!.fed.pres.p, shift }); while (iso(v.day) < `${y + 1}-04-01`) labStep(v); ok(v); const L = car(v).log.filter((x) => RES.test(x.t)), won = v.us!.fed.pres.h === pid; seen.add(won); assert.equal(L.length, 1, JSON.stringify(L)); assert.match(L[0].t, won ? /^Megnyerte/ : /^Alulmaradt/); assert.ok(iso(L[0].d) > `${y}-11-10`); }
  assert.equal(seen.size, 2, 'a próba mindkét kimenetelt vizsgálja');
});

test('a saját helyéért előválasztás nélkül induló tag magasabb tisztségért is indulhat: a saját versenyéből kiszáll, a helyére más lép', () => {
  const w = world('k1'); run(w, { ...START, st: PA, party: D, of: 'CC:5-0' }); const own = raceById(w.us!, car(w).race!)!; assert.equal(own.stg, 'gen'); assert.equal(canRun(w, 'M:5').ok, true, canRun(w, 'M:5').why); run(w, { c: 'run', of: 'M:5' }); ok(w);
  assert.equal(own.c.some((x) => x.p === car(w).p && x.out === undefined), false); assert.ok(own.c.some((x) => x.out === undefined)); assert.equal(raceOf(w.us!, 'M:5')!.c.some((x) => x.p === car(w).p), true); go(w, 330); ok(w);
});

test('más tisztségért induló törvényhozó a saját helyét nem tartja meg, ha a másik versenyből kiesik vagy visszalép (a tömeges választás nem választja újra)', () => {
  /* Megépített helyzet, nem a mag pályájának részlete: a tag képviselőházi jelöltként indul, és ha szeptemberig nem esett ki, akkor lép vissza, amikor a saját helyéért már nem nevezhet. Mért előzmény: az előválasztáson
     kiesett tagot a tagállami törvényhozás tömeges választása csendben újraválasztotta a régi helyére. */
  const w = world('k1'), o = startOptions(w, TX).find((x) => x.k === 'seat' && x.of.startsWith('SL:') && (x.p === undefined || x.p === R))!; assert.ok(o, 'nincs átvehető texasi alsóházi hely');
  run(w, { ...START, st: TX, party: R, of: o.of }); const seat = me(w).of!, pid = car(w).p; assert.equal(seat, o.of); assert.equal(ymd(nextRegular(w, seat, w.day)).y, 2028, 'a hely 2028-ban kerül sorra');
  while (w.day < dayOf(2027, 10, 5)) labStep(w); const of = Array.from({ length: 38 }, (_, i) => 'H:TX-' + (i + 1)).find((x) => canRun(w, x).ok); assert.ok(of, 'nincs nyitott képviselőházi nevezés'); run(w, { c: 'run', of });
  while (w.day < dayOf(2028, 9, 20) && car(w).race !== undefined) { labStep(w); if (car(w).pend?.k === 'run' && car(w).pend!.ref.startsWith('r:')) assert.ok(!car(w).pend!.t.includes(officeHu(seat)), 'a saját hely újraválasztási kérdése a másik jelöltség alatt nem tehető fel'); }
  if (car(w).race !== undefined) run(w, { c: 'withdraw' }); assert.equal(raceOf(w.us!, seat), undefined, 'a saját helynek nincs követett versenye');
  while (w.day < dayOf(2029, 2, 1)) labStep(w); ok(w, '2029 februárja');
  assert.notEqual(holder(w.us!, seat)?.h, pid, 'a tag a régi helyén maradt'); assert.notEqual(me(w).of, seat); const S = stations(w.us!, pid).filter((x) => x[2] === seat && ymd(x[0]).y >= 2028); assert.deepEqual(S.map((x) => x[1]), ['T'], 'a régi helyen 2028 után csak a megbízatás vége szerepel, újraválasztás nem'); assert.ok(car(w).log.some((x) => /Véget ért a megbízatása/.test(x.t) && ymd(x.d).y === 2029), 'a pálya naplója rögzíti a megbízatás végét');
});
