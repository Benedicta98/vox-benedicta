/**
 * A 4. hullám moduljainak egymástól kért függvényei és a közben talált hibák: a sértett vesztes független indulása, a kiürült mezőny pótlása, a kampánymunka élő hatása, a félidőben lévő versenyek szabályai,
 * a jelöltkeret, az előrehozott finanszírozási határidő, a városi rendeletek kezdeményezése, a választási szabályok eredete.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { iso } from '../src/core/calendar.ts';
import { initUs, usExec, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { run as fire } from '../src/usa/hooks.ts';
import { CAPS, type OfficeKey, type UsCommand, type UsRace } from '../src/usa/types.ts';
import { OF, stOf } from '../src/usa/office.ts';
import { electionDay, fedRule, raceRules, raceRulesBasis, setRule } from '../src/usa/rules.ts';
import { holder, officesOf, seat } from '../src/usa/seats.ts';
import { create, isReal, person, persons } from '../src/usa/people.ts';
import { campaignWork, enter, nominees, open, withdraw } from '../src/usa/race.ts';
import { effectiveDay } from '../src/usa/evolution.ts';
import { hasten } from '../src/usa/congress.ts';
import { found, setPosition } from '../src/usa/parties.ts';
import { ordinanceAt } from '../src/usa/local.ts';
import { placeCol } from '../src/usa/data.ts';

setStrict(true);
const D = 'USA-0', R = 'USA-1', cache = new Map<string, string>();
const world = (seed = 'req'): World => { let s = cache.get(seed); if (!s) { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); cache.set(seed, (s = JSON.stringify(w))); } return JSON.parse(s) as World; };
const ok = (w: World, what = ''): void => assert.deepEqual(validate(w), [], `${iso(w.day)} ${what}`);
const go = (w: World, n: number, each?: () => void): void => { for (let i = 0; i < n; i++) { labStep(w); each?.(); } };
const run = (w: World, c: UsCommand): void => assert.equal(usExec(w, c), null, JSON.stringify(c));
let n = 0;
/** Üresen megnyitott képviselőházi verseny saját kitalált jelöltekkel. */
function rig(w: World, ps: string[], of: OfficeKey = 'H:TX-7'): UsRace { const us = w.us!, r = open(w, of, electionDay(2028), { force: 1 })!; r.c = []; r.open = 1; for (const p of ps) { const x = create(w, { st: r.st, party: p, key: `${of}@req${n++}`, b: 1975 })!; enter(w, r, x.id, p); } void us; return r; }

test('ahol a szabály engedi, az előválasztás vesztese függetlenként indul tovább: egy pártnak egy jelöltje marad, az állapot végig ép', () => {
  const w = world(), us = w.us!; us.st.forEach((_, st) => setRule(w, st, 'sore', 0, ['próba 1'])); let bolts = 0; const seen = new Set<string>();
  go(w, electionDay(2028) + 90 - w.day, () => { for (const r of us.el.races) for (const c of r.c) if (c.pa === '' && c.pr !== undefined && c.w === 1 && !seen.has(r.id + c.p)) { seen.add(r.id + c.p); bolts++; assert.equal(person(us, c.p)!.p, ''); assert.ok(nominees(r).filter((x) => x.pa !== '').length >= 1, r.id); } if (w.day % 15 === 0) ok(w); });
  assert.ok(bolts > 0, 'egyetlen sértett vesztes sem indult tovább'); ok(w);
});

test('a mezőny utolsó jelöltjének visszalépése után a párt mást állít, jelöltállítás közben és a jelölés után is', () => {
  for (const gen of [false, true]) {
    const w = world(), us = w.us!, r = rig(w, [D]), p = r.c[0].p; if (gen) { r.c[0].w = 1; r.stg = 'gen'; } withdraw(w, r, p, ['próba 1']); const L = gen ? nominees(r) : r.c.filter((c) => c.out === undefined); assert.equal(L.length, 1); assert.notEqual(L[0].p, p); assert.equal(L[0].pa, D);
    const q = rig(w, [D, R], 'H:TX-8'); withdraw(w, q, q.c[0].p, ['próba 1']); assert.equal(q.c.filter((c) => c.out === undefined).length, 1, 'maradt jelölt mellett nem jön új'); assert.equal(us.log.bad, 0);
  }
});

test('a kampánymunka a futó versenyben ugyanannyit ér, mint a nevezéskor, és korlátos; kiesettre és valós személyre nem hat', () => {
  const w = world(), us = w.us!, r = rig(w, [D, R]), c = r.c[0], p = person(us, c.p)!, m0 = c.m, q0 = c.q; campaignWork(r, c.p, { q: 0.1, wc: [0, 0.5] }); assert.ok(Math.abs(c.q - q0 - 0.1) < 1e-9);
  p.q = c.q; p.wc = 0.5; r.c = r.c.filter((x) => x !== c); const again = enter(w, r, c.p, D); assert.ok(Math.abs(again.m - c.m) < 2e-4, `${again.m} és ${c.m}`); assert.ok(c.m > m0); campaignWork(r, c.p, { q: 9 }); assert.equal(again.q, 1); again.out = w.day; const s = JSON.stringify(r); campaignWork(r, c.p, { q: -1 }); assert.equal(JSON.stringify(r), s);
  assert.throws(() => campaignWork(r, us.fed.pres.h, { q: 0.1 }), /kitalált/);
  // a játékos heti munkája a már futó versenyben is látszik, az egyenletes munka viszont semmit sem változtat
  const at = (eff: number[]): number => { const v = world(); go(v, 330); run(v, { c: 'start', lv: 'L', name: 'Teszt Elek', sx: 0, b: 1985, st: stOf('PA'), party: D, as: 'run', of: 'S:PA-3' }); const id = v.player!.us!.p, x = v.us!.el.races.find((q) => q.c.some((k) => k.p === id))!.c.find((k) => k.p === id)!, a = x.q; run(v, { c: 'effort', eff }); for (let i = 0; i < 20; i++) fire('week', v); return x.q - a; };
  const even = at([1, 1, 1, 1]), field = at([0, 1, 0, 0]); assert.equal(even, 0); assert.ok(field > 0.01 && field < 0.11, String(field));
});

test('szövetségi választási szabály nem változik félidőben lévő verseny alatt', () => {
  const w = world(), us = w.us!; w.day = electionDay(2028) - 300; const r = rig(w, [D, R]); w.day = electionDay(2028) + 200; r.day = w.day + 40; r.stg = 'gen'; for (const c of r.c) { c.w = 1; c.pr = 1; } assert.equal(effectiveDay(w, 'house.sys'), r.day + 1); assert.equal(effectiveDay(w, 'cfin'), r.day + 1);
  for (const c of r.c) delete c.pr; assert.equal(effectiveDay(w, 'house.sys'), w.day, 'előválasztás nélküli, még nem szavazott verseny nem számít'); for (const c of r.c) c.pr = 1;
  // az elfogadáskor kitűzött nap után kiírt verseny: a hatálybalépés napján újra megnézi
  (us.x!.evolution!).in.push(['house.sys', 'rcv', w.day, 'próba']); fire('due:rat', w, 'rule:house.sys'); assert.equal(String(fedRule(w, 'house.sys')), 'smd'); const e = us.x!.evolution!.in.find((x) => x[0] === 'house.sys')!; assert.equal(e[2], r.day + 1); assert.ok(us.el.cal.some((c) => c[1] === 'rat' && c[2] === 'rule:house.sys' && c[0] === r.day + 1));
  w.day = r.day + 1; us.el.cal = us.el.cal.filter((c) => c[2] !== 'rule:house.sys'); fire('due:rat', w, 'rule:house.sys'); assert.equal(String(fedRule(w, 'house.sys')), 'rcv');
});

test('sok élő párt mellett a személytár a korlátján belül marad: betelt jelöltkeretnél az esélytelen kis pártok jelöltje elmarad', () => {
  const w = world('req2'), us = w.us!, cap = CAPS.held + CAPS.cand + CAPS.bench + CAPS.retired, alive = (): number => us.par.filter((p) => p.end === undefined).length; let k = 0, top = 0;
  for (let i = 0; i < 365 * 8; i++) {
    // tizenhat párt, mindenütt erős szervezettel: a keret nélkül a tár 2700 fölé nő
    if (i % 30 === 0) { for (; alive() < CAPS.parties; k++) found(w, { n: `Próba ${k} Párt`, s: 'PP' + k, pos: [0.2 + 0.05 * (k % 12), 0.7 - 0.04 * (k % 12), 0.5, 0.5], sty: us.par[0].sty.slice(), why: ['próba 1'] }); for (const p of us.par) if (p.end === undefined && !us.env.top.includes(p.id)) us.st.forEach((u) => { if (u.org[p.id]) u.org[p.id].s = 0.9; }); }
    labStep(w); top = Math.max(top, persons(us).length); if (i % 60 === 0) ok(w, `${alive()} párt`);
  }
  assert.ok(top <= cap, `${top} személy (korlát: ${cap})`); ok(w);
});

test('előrehozott finanszírozási határidő: a rendes eljárás indul, leállás csak megállapodás híján', () => {
  let shut = 0; for (const s of ['req', 'req3', 'req4']) { const w = world(s), b = w.us!.fed.bud; go(w, 60); w.mode = 'sandbox'; if (b.shut || b.until <= w.day + 14) continue; assert.equal(hasten(w, w.day + 3), false); assert.equal(hasten(w, b.until + 1), false); run(w, { c: 'sb-event', k: 'shutdown' }); assert.equal(b.until, w.day + 14); ok(w); assert.match(usExec(w, { c: 'sb-event', k: 'shutdown' }) ?? '', /14 napon belül/); let seen = false; go(w, 30, () => { ok(w); seen ||= b.shut !== undefined; }); assert.ok(seen || b.until > w.day); if (seen) shut++; } assert.ok(shut < 3, 'az előrehozott határidő önmagában leállást okoz');
});

test('a polgármester rendeletet kezdeményezhet: a tanács szavaz, a lépés korlátos, a pártok iránya egyetlen függvénnyel helyezhető át', () => {
  const w = world(), us = w.us!, i = us.loc.city.findIndex((c, k) => k > 20 && !c.al && !isReal(c.m.h) && !isReal(c.cs.p) && placeCol('st')[k] === stOf('CA')); run(w, { c: 'start', lv: 'L', name: 'Teszt Elek', sx: 0, b: 1985, st: stOf('CA'), party: D, as: 'seat', of: `CC:${i}-0` }); const pid = w.player!.us!.p;
  assert.match(usExec(w, { c: 'stance', dom: 1, to: 0.3 }) ?? '', /polgármestere/); seat(w, OF.mayor(i), pid, holder(us, OF.mayor(i))!.p, { by: 'el' }); go(w, 1); assert.match(usExec(w, { c: 'stance', dom: 7, to: 0.3 }) ?? '', /rendeletek területei/);
  let moved = 0; for (const [d, to] of [[1, 0], [1, 1], [2, 0]] as const) { const a = ordinanceAt(us, i, d, ''), e = usExec(w, { c: 'stance', dom: d, to }); if (e !== null) { assert.match(e, /nem mozdítható/); continue; } const b = ordinanceAt(us, i, d, ''); assert.ok(Math.abs(b - a) <= 0.0601); if (b !== a) { moved++; assert.ok(us.log.e.some((x) => x.k === 'lo.ord' && x.d === w.day)); } assert.match(usExec(w, { c: 'stance', dom: d, to }) ?? '', /nap múlva/); go(w, 91); ok(w); }
  assert.ok(moved > 0, 'egyetlen kezdeményezés sem ment át'); const p = us.par[0], was = p.cur.map((c) => c.pos[0]), x0 = p.pos[0]; setPosition(w, p.id, [x0 - 0.05, ...p.pos.slice(1)]); p.cur.forEach((c, k) => { if (c.end === undefined) assert.ok(Math.abs(c.pos[0] - Math.max(0, was[k] - 0.05)) < 2e-4); }); assert.throws(() => setPosition(w, 'nincs', [0, 0, 0, 0]), /nem élő párt/);
});

test('a választási szabályok eredete minden tisztségfajtára kiszámolható, és a reform a szimuláció eredménye', () => {
  const w = world(), us = w.us!; for (const k of ['P', 'S', 'H', 'G', 'LG', 'AG', 'SS', 'M'] as const) for (const of of [...officesOf(us, k).slice(0, 60), 'SU:PA-0', 'SL:NE-3', 'CC:5-0', 'CE:9', 'CB:9-1', 'SB:4-0']) assert.deepEqual(Object.keys(raceRulesBasis(w, of)).sort(), Object.keys(raceRules(w, of)).sort(), of);
  setRule(w, -1, 'house.sys', 'rcv', ['próba 1']); assert.equal(raceRulesBasis(w, 'H:TX-7').gen, 'sim');
});
