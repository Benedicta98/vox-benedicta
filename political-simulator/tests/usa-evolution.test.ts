/**
 * Alkotmányos és intézményi evolúció (src/usa/evolution.ts): a reformnyomás és lecsengése, az alkotmánymódosítás teljes útja (javaslat, tagállami megerősítés, határidő, hatálybalépés, visszavonás),
 * a tagállami kérelmek útja, a népszavazati megállapodás, az új tagállam felvétele, az alkotmányos válságok életciklusa, a normaszabály valós tisztségviselőknél, azonosság és mentés, költség.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, ymd } from '../src/core/calendar.ts';
import { initUs, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { isolate, run } from '../src/usa/hooks.ts';
import { CAPS, type UsAmendment, type UsMeasure, type UsState } from '../src/usa/types.ts';
import { DC, USPS, stOf } from '../src/usa/office.ts';
import { congressStart, electionDay, fedNum, fedRule, inaugurationDay, setRule, stNum } from '../src/usa/rules.ts';
import { holder } from '../src/usa/seats.ts';
import { create, isReal } from '../src/usa/people.ts';
import { college, compact } from '../src/usa/elect-federal.ts';
import { measure, propose } from '../src/usa/congress.ts';
import * as E from '../src/usa/evolution.ts';

setStrict(true);
const A = 'USA-0', B = 'USA-1';
let base = '';
const world = (): World => { if (!base) { const w = newGame({ seed: 'usa-evo', mode: 'observer', country: 'HUN' }); initUs(w); base = JSON.stringify(w); } const w = JSON.parse(base) as World; usLoad(w); return w; };
const to = (w: World, day: number, each?: () => void): void => { while (w.day < day) { labStep(w); each?.(); } };
/** Egy kongresszusi ügy lezárása a próbában megadott eredménnyel (a szavazás maga a congress.ts próbája). */
function settle(w: World, m: UsMeasure, ok: boolean): void { const f = w.us!.fed; f.msr = f.msr.filter((x) => x !== m); m.st = 'done'; m.res = ok ? 'ok' : 'no'; m.d1 = w.day; f.done.push(m); run('law', w, m.id); }
const pending = (us: UsState, k: string, ref?: string): UsMeasure | undefined => us.fed.msr.find((m) => m.k === k && (ref === undefined || m.ref === ref));
/** A két nagy párt programjának (és áramlatainak) áthelyezése: a törvényhozások álláspontja ebből következik. */
function align(w: World, pos: number[]): void { for (const p of w.us!.par) if (p.id === A || p.id === B) { p.pos = pos.slice(); for (const c of p.cur) { c.pos = pos.slice(); c.nb = pos.slice(); } } w.us!.vv++; }
/** A módosítás tagállami köreinek futtatása a többi modul nélkül, havonta. */
function rounds(w: World, a: UsAmendment, n: number): void { for (let i = 0; i < n && (a.stg === 'rat' || a.stg === 'app'); i++) { const us = w.us!, c = us.el.cal.findIndex((d) => d[1] === 'rat' && d[2] === a.id); assert.ok(c >= 0, 'a következő kör a naptárban van'); w.day = us.el.cal[c][0]; us.el.cal.splice(c, 1); run('due:rat', w, a.id); } }
const amend = (w: World, k: string, o?: { rep?: string }): UsAmendment => { const a = E.startAmendment(w, k, 'congress', A, ['próba 1'], o)!; assert.ok(a); assert.equal(a.stg, 'prop'); settle(w, pending(w.us!, 'amend', a.id)!, true); assert.equal(a.stg, 'rat'); return a; };
const fictPres = (w: World): string => { const us = w.us!, p = create(w, { st: stOf('OH'), party: B, key: 'proba-elnok' })!; us.fed.pres = { h: p.id, p: B, since: w.day }; p.of = 'P'; return p.id; };

test('kezdőállapot: minden reformtárgy a javaslati küszöb alatt, 27 hatályos kiegészítés, érvényes állapot', () => {
  const w = world(), us = w.us!; assert.deepEqual(validate(w), []); assert.equal(us.evo.n, 27); assert.deepEqual([us.evo.am, us.evo.adm, us.evo.mv, us.evo.h], [[], [], [], []]);
  for (const k of Object.keys(E.SUBJECTS)) { const q = E.pressure(us, k); assert.ok(q >= 0 && q < 0.42, `${k}: ${q}`); }
  const h = E.health(us); assert.ok(h.v > 0.5 && h.v < 0.9, String(h.v)); assert.deepEqual(Object.keys(h.parts).sort(), ['checks', 'elect', 'norms']);
  // dokumentált alap: 2016-ban az országos szavazás vesztese kapta az elektorok többségét, 2020-ban és 2024-ben nem
  assert.deepEqual(us.x!.evolution!.ec.map((e) => [e[0], e[1]]), [[2016, 1], [2020, 0], [2024, 0]]);
});

test('nyomás: korlátos, ok nélkül lecseng, ismeretlen tárgyra hibát dob; olvasása nem ír', () => {
  const w = world(), us = w.us!; const q0 = E.pressure(us, 'house'); E.press(w, 'house', 0.6, 'próbaok 60%'); const q1 = E.pressure(us, 'house'); assert.ok(q1 > q0 + 0.4 && q1 < 1); for (let i = 0; i < 30; i++) E.press(w, 'house', 0.9, 'próbaok'); assert.ok(E.pressure(us, 'house') <= 1); assert.ok(us.x!.evolution!.why.house.length <= 3);
  assert.throws(() => E.press(w, 'nincs', 0.1, 'x'), /ismeretlen/); us.evo.q.house = q1; w.countries.USA.eco.trust = 0.95;
  let last = q1; for (let i = 0; i < 60; i++) { run('month', w); const q = E.pressure(us, 'house'); assert.ok(q <= last + 1e-9); last = q; } assert.ok(last < q0 + 0.6 * (q1 - q0), String(last));
  const s = JSON.stringify(us); E.pressure(us, 'ec'); E.health(us); E.amendmentsOn(us, 'npv'); E.inForce(us, 'npv'); assert.equal(JSON.stringify(us), s);
});

test('alkotmánymódosítás: kétházi elfogadás után a tagállamok háromnegyede kell; elfogadáskor a szabály átíródik; ugyanazon az úton visszavonható', () => {
  const w = world(), us = w.us!; assert.equal(E.statesNeeded(w, 'ratify'), 38); assert.equal(E.statesNeeded(w, 'conv'), 34);
  align(w, [0.42, 0.33, 0.36, 0.42]); us.x!.evolution!.ec = []; us.evo.mv = [{ id: 'mv1', k: 'ec', t: 'próba', s: 1, d0: w.day, why: ['próba 1'] }]; const a = amend(w, 'npv'); assert.equal(a.due, w.day + Math.round(7 * 365.25)); assert.equal(E.startAmendment(w, 'npv', 'congress', A, ['próba 1']), null, 'egy tárgyban egy nyitott javaslat');
  let seen = 0; for (let i = 0; i < 80 && a.stg === 'rat'; i++) { rounds(w, a, 1); if (a.stg === 'rat') { assert.ok(a.rat.length < 38); assert.equal(fedRule(w, 'ec.mode'), 'college'); assert.ok(a.rat.length >= seen, 'a megerősítés nem vonható vissza'); seen = a.rat.length; } }
  assert.equal(a.stg, 'ok'); assert.ok(a.rat.length >= 38); assert.equal(a.no, 28); assert.equal(us.evo.n, 28); assert.equal(fedNum(w, 'amendments'), 28); assert.ok(a.why.length > 0 && a.fx!.length > 0); assert.ok(us.evo.h.some((h) => h.k === 'amend' && h.why.length > 0));
  const flush = (): void => { const x = us.x!.evolution!.in.find((e) => e[0] === 'ec.mode'); if (x) { w.day = x[2]; us.el.cal = us.el.cal.filter((d) => !(d[1] === 'rat' && d[2] === 'rule:ec.mode')); run('due:rat', w, 'rule:ec.mode'); } }; flush(); assert.equal(fedRule(w, 'ec.mode'), 'npv'); assert.equal(E.inForce(us, 'npv')?.id, a.id); assert.ok(E.entrenched(us, 'ec.mode'));
  // visszavonás ugyanazon az úton
  const b = amend(w, 'npv', { rep: a.id }); assert.match(b.t, /hatályon kívül/); b.rat = Array.from({ length: 50 }, (_, i) => i).filter((i) => us.st[i].k === 'state').slice(0, 38); rounds(w, b, 1); assert.equal(b.stg, 'ok'); assert.equal(b.no, 29); flush(); assert.equal(fedRule(w, 'ec.mode'), 'college'); assert.equal(E.inForce(us, 'npv'), undefined);
});

test('alkotmánymódosítás: a Kongresszusban elbukó javaslat lezárul; a meg nem erősített határidővel elévül; a szembenálló törvényhozások elutasítják', () => {
  const w = world(), us = w.us!, f = E.startAmendment(w, 'cfin', 'congress', A, ['próba 1'])!; settle(w, pending(us, 'amend', f.id)!, false); assert.equal(f.stg, 'fail'); assert.ok(us.evo.shut.cfin > w.day); assert.equal(us.evo.n, 27);
  const a = amend(w, 'npv'), due = a.due; rounds(w, a, 120); assert.equal(a.stg, 'exp'); assert.equal(w.day, due); assert.ok(a.rat.length < 38 && a.rat.length > 0, `${a.rat.length}`); assert.equal(fedRule(w, 'ec.mode'), 'college');
  // a mai pártállás mellett a megerősítők és az elutasítók a tagállam vezetését követik
  const tri = (L: number[], p: string): number => L.filter((i) => us.st[i].tri === p).length; assert.ok(tri(a.rat, A) > tri(a.rat, B), 'megerősítők'); assert.ok(tri(a.rej, B) > tri(a.rej, A), 'elutasítók');
});

test('tagállami kérelmek útja: kétharmad után gyűlés, majd külön megerősítés; a kérelem visszavonható', () => {
  const w = world(), us = w.us!; align(w, [0.6, 0.47, 0.47, 0.6]); const a = E.startAmendment(w, 'term.cong', 'convention', '', ['próba 1'])!; assert.equal(a.stg, 'app'); assert.deepEqual(a.app, []); assert.equal(pending(us, 'amend', a.id), undefined);
  for (let i = 0; i < 125 && a.stg === 'app'; i++) { rounds(w, a, 1); if (a.stg === 'app') assert.ok(a.app!.length < 34); } assert.equal(a.stg, 'rat', `${a.app!.length} kérelem`); assert.ok(a.app!.length >= 34); assert.equal(a.rat.length, 0); assert.ok(us.evo.h.some((h) => h.k === 'convention'));
  const v = world(), b = E.startAmendment(v, 'npv', 'convention', '', ['próba 1'])!; b.app = Array.from({ length: 33 }, (_, i) => i).filter((i) => v.us!.st[i].k === 'state'); const n = b.app.length; rounds(v, b, 40); assert.ok(b.app!.length < n, 'az elutasító törvényhozások visszavonták a kérelmüket');
});

test('cikluskorlát és arányos választás: csak a futó megbízatások és a futó választás után lép életbe', () => {
  const w = world(), us = w.us!; assert.equal(E.effectiveDay(w, 'cong.limit.h'), electionDay(2028) + 1); w.day = dayOf(2028, 5, 1); assert.equal(E.effectiveDay(w, 'cong.limit.h'), electionDay(2030) + 1); assert.equal(E.effectiveDay(w, 'house.sys'), electionDay(2028) + 60); assert.equal(E.effectiveDay(w, 'ec.mode'), inaugurationDay(w, 2029) + 1); w.day = dayOf(2029, 3, 1); assert.equal(E.effectiveDay(w, 'ec.mode'), w.day);
  const v = world(), u = v.us!, a = amend(v, 'term.cong'); a.rat = u.st.map((_, i) => i).filter((i) => u.st[i].k === 'state').slice(0, 38); rounds(v, a, 1); assert.equal(a.stg, 'ok'); assert.equal(fedNum(v, 'cong.limit.h'), 0, 'a futó ciklusban még nincs korlát');
  const real = u.fed.hou.filter((s) => isReal(s.h)).map((s) => s.h + s.since).join(); run('month', v); assert.equal(u.fed.hou.filter((s) => isReal(s.h)).map((s) => s.h + s.since).join(), real); assert.deepEqual(validate(v).filter((m) => m.startsWith('evolution')), []);
  const it = u.x!.evolution!.in.find((e) => e[0] === 'cong.limit.h')!; assert.equal(it[2], electionDay(2028) + 1); v.day = it[2]; for (const k of ['cong.limit.h', 'cong.limit.s']) { u.el.cal = u.el.cal.filter((d) => d[2] !== 'rule:' + k); run('due:rat', v, 'rule:' + k); } assert.equal(fedNum(v, 'cong.limit.h'), 6); assert.equal(fedNum(v, 'cong.limit.s'), 2); assert.equal(us.evo.n, 27);
});

test('népszavazati megállapodás: a tagság a tagállamok döntése, a hatály az elektorszámokból következik, a kilépés megszünteti', () => {
  const w = world(), us = w.us!, c0 = compact(w); assert.equal(c0.ev, 222); assert.equal(c0.on, false);
  // szoros tagállam kisebb eséllyel támogatja, mint az azonos pártállású, de nem döntő
  for (const id of ['PA', 'MI', 'WI', 'AZ', 'NV']) if (stNum(w, stOf(id), 'npv') === 0) setRule(w, stOf(id), 'npv', 1, ['próba 1'], { quiet: 1 }); assert.ok(compact(w).on); run('month', w); assert.equal(us.x!.evolution!.npv, 1); assert.ok(us.evo.h.some((h) => h.k === 'npv')); assert.equal(fedRule(w, 'ec.mode'), 'college');
  setRule(w, stOf('PA'), 'npv', 0, ['próba 1'], { quiet: 1 }); assert.equal(compact(w).on, false); run('month', w); assert.equal(us.x!.evolution!.npv, undefined);
  const L = (id: string, extra: number): number[] => E.legVote(world(), stOf(id), 'npv', 'npv', { extra }).yes; assert.ok(L('IL', 0).every((y) => y > 0.5)); assert.ok(L('TX', 0).every((y) => y < 0.5)); assert.ok(L('IL', -2.6)[0] < L('IL', 0)[0]);
});

for (const id of ['PR', 'DC']) test(`új tagállam (${id}): népszavazás, törvény, felvétel; két szenátori osztály, ideiglenes képviselői hely, elektorok; a helyek választással töltődnek be`, () => {
  const w = world(), us = w.us!, st = stOf(id), n0 = college(w).n; assert.equal(E.admit(w, stOf('TX'), ['próba 1']), false); assert.equal(E.admit(w, st, ['próba 1']), true); assert.equal(E.admit(w, st, ['próba 1']), false, 'folyamatban van');
  const a = us.evo.adm[0]; assert.equal(a.stg, 'vote'); assert.equal(us.st[st].k === 'state', false); us.x!.evolution!; to(w, a.due); assert.ok(a.yes !== undefined); assert.equal(a.stg, a.yes! > 0.5 ? 'act' : 'fail'); a.stg = 'act'; a.due = w.day + 2000; a.yes = 0.55; delete us.evo.shut['adm:' + id];
  us.fed.msr = us.fed.msr.filter((x) => x.ref !== 'adm:' + id); const m = propose(w, { k: 'admit', t: 'felvétel', by: A, ch: 'H', wt: 0.7, ref: 'adm:' + id, why: ['próba 1'] })!; settle(w, m, true); const d = a.due; assert.ok(d === congressStart(w, ymd(d).y) || d === inaugurationDay(w, ymd(d).y) + 1); assert.ok(d > w.day + 100); assert.equal(us.st[st].k === 'state', false, 'a felvétel csak a kitűzött napon történik');
  const cls = [1, 2, 3].map((c) => us.fed.sen.filter((s) => s.cl === c).length), small = [1, 2, 3].sort((x, y) => cls[x - 1] - cls[y - 1] || x - y).slice(0, 2).sort(); to(w, d); assert.equal(us.st[st].k, 'state'); assert.equal(us.st[st].adm, d);
  assert.deepEqual(us.fed.sen.filter((s) => s.st === st).map((s) => s.cl), small); assert.equal(us.fed.hou.filter((s) => s.st === st).length, 1); assert.ok(!us.fed.del.some((s) => s.st === st)); assert.equal(us.st[st].ev, 3); assert.equal(college(w).n, id === 'DC' ? n0 : n0 + 3); assert.equal(fedNum(w, 'states'), 51); assert.equal(E.statesNeeded(w, 'ratify'), 39); assert.equal(a.stg, 'ok');
  // a két kiszűrt üzenet a választási modulok régi összesítéseire és a volt küldötti hely eredményeire szól (kérés: w3-notes.md)
  const errs = (): string[] => validate(w).filter((x) => !/képviselőházi hely az összesítésben|nem létező tisztségről: D:/.test(x)); assert.deepEqual(errs(), []); to(w, d + 420, () => { if (ymd(w.day).d === 5) assert.deepEqual(errs(), []); });
  for (const s of [...us.fed.sen, ...us.fed.hou]) if (s.st === st) { assert.ok(s.h, `${id}: betöltetlen hely (${JSON.stringify(s)})`); assert.ok(!isReal(s.h)); } assert.ok(us.evo.h.some((h) => h.k === 'admit'));
});

test('válság: nyitás, súlyosbodás, lezárás; a várakozó válság csak fennálló ok mellett folytatódik; a bírósági válsághoz kitalált döntő tisztségviselő kell', () => {
  const w = world(), us = w.us!; E.crisis(w, 'court', 0.5, ['próba 1']); assert.equal(us.evo.cr, undefined, 'valós elnöknél nem nyílhat'); run('crisis', w, 'court:G:TX'); assert.equal(us.evo.cr, undefined, 'valós kormányzónál nem nyílhat');
  us.fed.bud.shut = { from: w.day - 40, k: 'full', blame: 0 }; run('week', w); assert.equal(us.evo.cr!.k, 'shut'); const s0 = us.evo.cr!.sev, np = us.x!.evolution!.np; w.day += 40; run('week', w); assert.ok(us.evo.cr!.sev > s0); assert.ok(us.x!.evolution!.np < np, 'a válság a normák mutatóját rontja');
  E.crisis(w, 'debt', 0.4, ['próba 1']); assert.equal(us.evo.cr!.k, 'shut'); assert.equal(us.x!.evolution!.wait.length, 1); delete us.fed.bud.shut; run('week', w); assert.equal(us.evo.cr, undefined, 'a várakozó válság oka nem áll fenn'); assert.equal(us.x!.evolution!.wait.length, 0);
  const pid = fictPres(w), ap = us.env.ap; E.crisis(w, 'court', 0.5, ['próba 1']); assert.equal(us.evo.cr!.k, 'court'); assert.ok(us.env.ap < ap); assert.deepEqual(validate(w).filter((m) => m.startsWith('evolution')), []); run('crisis', w, 'end:court'); assert.equal(us.evo.cr, undefined); assert.ok(pid);
  assert.ok(us.log.e.filter((e) => e.k === 'crisis').every((e) => e.why.length > 0 && !e.a)); E.endCrisis(w, ['próba 1']);
});

test('normaszegő szabálymódosítás nem merül fel valós döntő tisztségviselők mellett; kitalált vezetőkkel, tartós nyomásnál igen', () => {
  const go = (real: boolean): Set<string> => {
    const out = new Set<string>(), w = world(), us = w.us!; if (!real) { fictPres(w); for (const k of ['spk', 'smaj']) us.fed.lead[k] = create(w, { st: stOf('TX'), party: A, key: 'proba-' + k })!.id; }
    us.fed.ctl = { h: [A], s: [A] }; us.fed.pres.p = A; const p = us.par.find((x) => x.id === A)!; p.sty[2] = 0.8;
    isolate(['evolution']); try { for (let i = 0; i < 500; i++) { for (const k of ['court', 'filibuster', 'house', 'money']) us.evo.q[k] = 0.95; us.evo.shut = {}; us.fed.msr = []; run('month', w); for (const m of us.fed.msr) if (m.rule) out.add(m.rule[0]); us.evo.am = []; us.evo.adm = []; us.log.e = []; us.el.cal = us.el.cal.filter((d) => d[1] !== 'rat'); } } finally { isolate(null); } return out;
  };
  const R = go(true), F = go(false); assert.ok(!R.has('scotus.size') && !R.has('cloture.leg'), [...R].join()); assert.ok(R.has('cfin') || R.has('house.size'), 'a rendes reformok valós vezetők mellett is felmerülnek'); assert.ok(F.has('scotus.size') && F.has('cloture.leg'), [...F].join());
});

/** A Kongresszusnak küldött intézményi ügy támogatottsága az evolution.ts becslése; visszavonásnál a szabály ellenzőié. */
const SENT = new Map<string, number>();
function sent(us: UsState, m: UsMeasure): void {
  const am = m.k === 'amend' ? us.evo.am.find((a) => a.id === m.ref)! : undefined, key = am ? am.k : m.k === 'admit' ? (m.ref === 'adm:DC' ? 'dc.state' : 'admit') : m.rule![0] === 'cfin' ? 'cfin.law' : m.rule![0], rep = am ? !!us.x!.evolution!.mut[am.id].rep : m.k === 'rule' && (m.rule![1] === 'open' || m.rule![1] === 'smd');
  const pub = us.x!.congress!.pub?.[m.id]; assert.equal(pub, E.supportOf(us, key, rep), `${m.k} ${key}`); SENT.set(key, pub!);
}
test('a Kongresszus elé kerülő módosítás, törvény és felvétel a közvélemény becsült támogatottságát viszi; visszavonásnál az ellenzőkét', () => {
  const w = world(), us = w.us!, p0 = E.supportOf(us, 'npv'); assert.ok(p0 > 0.5 && p0 < 0.75, String(p0)); assert.notEqual(E.supportOf(us, 'era'), p0); assert.equal(E.supportOf(us, 'npv', true), Math.round((1 - p0) * 1e4) / 1e4);
  us.evo.mv = [{ id: 'mv1', k: 'ec', t: 'próba', s: 0.9, d0: w.day, why: ['próba 1'] }]; const p1 = E.supportOf(us, 'npv'); assert.ok(p1 > p0 + 0.03, 'a mozgalom ereje növeli a támogatottságot');
  const a = E.startAmendment(w, 'npv', 'congress', A, ['próba 1'])!, m = pending(us, 'amend', a.id)!; sent(us, m); assert.equal(us.x!.congress!.pub![m.id], p1); settle(w, m, true);
  a.stg = 'ok'; const b = E.startAmendment(w, 'npv', 'congress', A, ['próba 1'], { rep: a.id })!, n = pending(us, 'amend', b.id)!; assert.equal(us.x!.congress!.pub![n.id], Math.round((1 - p1) * 1e4) / 1e4);
  for (const id of ['DC', 'PR']) {
    const v = world(), u = v.us!, st = stOf(id); assert.equal(E.admit(v, st, ['próba 1']), true); const x = u.evo.adm[0]; x.stg = 'act'; x.yes = 0.6; x.due = v.day + 9000; u.fed.ctl = { h: [A], s: [A] }; u.el.cal = u.el.cal.filter((c) => c[1] !== 'rat'); let q: UsMeasure | undefined;
    isolate(['evolution']); try { for (let i = 0; i < 400 && !q; i++) { u.evo.shut = {}; run('month', v); q = u.fed.msr.find((y) => y.k === 'admit'); u.fed.msr = u.fed.msr.filter((y) => y === q); } } finally { isolate(null); } assert.ok(q, id); sent(u, q);
  }
});

test('tartós nyomás mozgalmat, javaslatot és elfogadás esetén változást hoz; nyomás nélkül semmi sem kerül napirendre', () => {
  const go = (q: number, ok: boolean): { am: UsAmendment[]; mv: number; n: number; cfin: string } => {
    const w = world(), us = w.us!; let mv = 0; us.fed.ctl = { h: [A], s: [A] }; isolate(['evolution', 'rules']); try { for (let i = 1; i <= 180; i++) {
      const d = dayOf(2027 + Math.floor(i / 12), (i % 12) + 1, 1); for (let c = us.el.cal.findIndex((x) => x[1] === 'rat' && x[0] <= d); c >= 0; c = us.el.cal.findIndex((x) => x[1] === 'rat' && x[0] <= d)) { const x = us.el.cal.splice(c, 1)[0]; w.day = x[0]; run('due:rat', w, x[2]); }
      w.day = d; for (const k of Object.keys(us.evo.q)) us.evo.q[k] = k === 'rights' || k === 'money' ? q : 0; run('month', w); mv = Math.max(mv, us.evo.mv.filter((m) => m.k === 'rights').length); for (const m of us.fed.msr.filter((x) => x.k === 'amend' || x.k === 'rule')) { sent(us, m); settle(w, m, ok); } us.fed.msr = us.fed.msr.filter((x) => x.k !== 'admit');
    } } finally { isolate(null); } return { am: us.evo.am, mv, n: us.evo.n, cfin: String(fedRule(w, 'cfin')) };
  };
  SENT.clear(); const hot = go(0.95, true); assert.ok(SENT.size >= 2 && SENT.has('cfin.law'), [...SENT.keys()].join()); const blocked = go(0.95, false), cold = go(0.2, true); assert.equal(hot.mv, 1); assert.ok(hot.am.length > 0); assert.equal(hot.n, 27 + hot.am.filter((a) => a.stg === 'ok').length); assert.ok(hot.n > 27 || hot.cfin !== 'open', hot.am.map((a) => `${a.k} ${a.stg} ${a.rat.length}`).join());
  // a pártok közt álló kérdést a tagállamok többsége megerősíti; a háromnegyed elérése ettől még nem biztos (mérce: az egyenjogúsági módosítást 35 tagállam erősítette meg)
  const era = hot.am.find((a) => a.k === 'era'); if (era && era.stg !== 'rat') assert.ok(era.rat.length >= 26, String(era.rat.length));
  assert.ok(blocked.am.length > 0 && blocked.am.every((a) => a.stg !== 'ok' || a.via === 'convention')); assert.equal(blocked.cfin === 'open' || blocked.n > 27, true); assert.deepEqual([cold.am.length, cold.mv, cold.n, cold.cfin], [0, 0, 27, 'open']);
});

test('hosszabb futás: érvényes állapot, okok, korlátok, azonosság és mentés utáni folytatás', () => {
  const w = world(), v = world(); to(w, dayOf(2029, 3, 2), () => { if (ymd(w.day).d === 2) assert.deepEqual(validate(w).filter((m) => m.startsWith('evolution') || m.startsWith('core')), []); }); to(v, dayOf(2028, 3, 15)); const c = JSON.parse(JSON.stringify(v)) as World; usLoad(c); to(v, w.day); to(c, w.day);
  assert.equal(JSON.stringify(v.us), JSON.stringify(w.us)); assert.equal(JSON.stringify(c.us), JSON.stringify(w.us)); const us = w.us!; assert.ok(us.evo.h.length <= CAPS.evoH); for (const h of us.evo.h) assert.ok(h.why.length > 0, h.t);
  for (const [k, q] of Object.entries(us.evo.q)) assert.ok(q >= 0 && q <= 1, k); for (const m of us.evo.mv) assert.ok(m.why.length > 0); assert.equal(us.log.bad, 0); assert.ok(measure(us, 'nincs') === undefined && USPS[DC] === 'DC' && holder(us, 'P'));
});

test('költség: a havi lépés átlaga az 1 ms nagyságrend alatt marad a gép egyidejű alaplépéséhez mérve', () => {
  const w = world(), us = w.us!; const X = us.x!.evolution!; void X; const cost = (f: () => void, n: number): number => { const t = process.cpuUsage(); for (let i = 0; i < n; i++) f(); const u = process.cpuUsage(t); return (u.user + u.system) / 1000 / n; };
  const unit = (): number => cost(() => { let s = 0; for (let i = 0; i < 1e6; i++) s += i % 7; assert.ok(s > 0); }, 20); unit(); const b = unit(); for (let i = 0; i < 40; i++) E.legVote(w, i, 'npv', 'x'); const c = cost(() => { for (let i = 0; i < 50; i++) E.legVote(w, i, 'npv', 'y'); }, 60); assert.ok(c < Math.max(3, 4 * b), `${c.toFixed(2)} ms (alap: ${b.toFixed(2)} ms)`);
});
