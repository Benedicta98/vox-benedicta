/** Az amerikai mély modell jelölési folyamatai: versenynaptár, küldöttek elosztása, zárt eseménylista, a mezőny szűkülése, konvenció, tagállami előválasztási napok, determinizmus. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { dayOf, weekday, ymd } from '../src/core/calendar.ts';
import type { World } from '../src/world/types.ts';
import { initUs } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { isolate, run, type Mod } from '../src/usa/hooks.ts';
import { setStrict } from '../src/usa/guard.ts';
import { validate } from '../src/usa/check.ts';
import { counted, isReal } from '../src/usa/log.ts';
import { nextDue } from '../src/usa/calendar.ts';
import { congressionalPrimaryDates, nominatingContests } from '../src/usa/data.ts';
import { DC, stOf, USPS } from '../src/usa/office.ts';
import type { UsNomination, UsState } from '../src/usa/types.ts';
import * as N from '../src/usa/primaries.ts';
import * as PE from '../src/usa/people.ts';
import * as PA from '../src/usa/parties.ts';
import * as SE from '../src/usa/seats.ts';
import { incumbentRuns } from '../src/usa/race.ts';
import * as RU from '../src/usa/rules.ts';

setStrict(true);
const D = 'USA-0', R = 'USA-1';
const BASE = newGame({ seed: 'usa-primaries', mode: 'observer', country: 'HUN' });
const fresh = (seed: string): { w: World; us: UsState } => { const w = structuredClone(BASE); w.seed = seed; initUs(w); return { w, us: w.us! }; };
const to = (w: World, day: number, each?: () => void): void => { while (w.day < day) { labStep(w); each?.(); } };
const lite = (w: World, day: number, each: () => void): void => { const us = w.us!; while (w.day < day) { w.day++; if (ymd(w.day).d === 1) run('month', w); while (us.el.cal.length && us.el.cal[0][0] <= w.day) { const c = us.el.cal.shift()!; run(`due:${c[1]}`, w, c[2], c[0]); } if (weekday(w.day) === 0) run('week', w); each(); } };
const sum = (a: readonly number[]): number => a.reduce((s, x) => s + x, 0);
const nomOf = (us: UsState, p: string, y = 2028): UsNomination => { const n = N.nomination(us, p, y); assert.ok(n, `${p} ${y}`); return n; };
const activeOf = (n: UsNomination): UsNomination['c'] => n.c.filter((c) => c.out === undefined);
const HALF = fresh('usa-primaries-a'); to(HALF.w, dayOf(2027, 12, 20)); // közös kiindulás a versenyek előtti próbákhoz
const at27 = (): { w: World; us: UsState } => { const w = JSON.parse(JSON.stringify(HALF.w)) as World; return { w, us: w.us! }; };

test('kezdőnap: mindkét nagy párt folyamata létrejön a 2024-es mintából vetített naptárral', () => {
  const { w, us } = fresh('usa-primaries-0'); assert.deepEqual(validate(w), []); assert.deepEqual(us.el.nom.map((n) => n.pa), [D, R]);
  for (const [p, code] of [[D, 'D'], [R, 'R']] as const) {
    const n = nomOf(us, p), doc = nominatingContests(2024, code); assert.equal(n.stg, 'inv'); assert.equal(n.need, Math.floor(sum(n.cal.map((c) => c[2])) / 2) + 1); assert.equal(new Set(n.cal.map((c) => c[1])).size, 56, 'minden egységnek van versenye');
    for (const [day, st, del, , al] of n.cal) {
      assert.ok('pwm'.includes(al)); assert.ok(del > 0); const r = doc.filter((x) => x.st === st && x.day !== null && x.kind !== 'X' && (x.delegates ?? 0) > 0);
      if (r.length) assert.ok(r.some((x) => ymd(x.day!).m === ymd(day).m && weekday(x.day!) === weekday(day)), `${code} ${USPS[st]}: a nap nem a dokumentált minta szerinti`);
      if (r.length) assert.ok(Math.abs(N.delegates(w, st, p) / sum(r.map((x) => x.delegates!)) - 1) < 0.12, `${code} ${USPS[st]}: a küldöttszám a kezdőnapon a dokumentált körül van`);
    }
    if (code === 'D') assert.ok(n.cal.every((c) => c[4] === 'p'), 'a demokrata elosztás dokumentáltan arányos');
  }
});

test('versenynaptár 2028 és 2048 között: hétköznapok, határidők, konvenciók', () => {
  const { w, us } = fresh('usa-primaries-cal');
  for (let y = 2028; y <= 2048; y += 4) {
    if (y > 2028) { w.day = dayOf(y - 1, 1, 1); us.el.cal = []; us.el.nom = []; run('year', w); }
    const gen = RU.electionDay(y);
    for (const p of [D, R]) {
      const n = nomOf(us, p, y); assert.ok(n.cal[0][0] >= dayOf(y, 1, 1) && n.cal.at(-1)![0] < n.conv && n.conv < gen, `${p} ${y}`); assert.equal(weekday(n.conv), 4); assert.equal(nextDue(us, 'conv', `${y}:${p}`), n.conv);
      for (const c of n.cal) assert.ok(us.el.cal.some((x) => x[0] === c[0] && x[1] === 'pprim' && x[2] === `${y}:${USPS[c[1]]}`));
    }
    const texas = stOf('TX'); assert.equal(weekday(N.primaryDay(w, texas, y, 'pres')), 2); assert.equal(ymd(N.primaryDay(w, texas, y, 'pres')).m, 3); assert.equal(N.primaryDay(w, texas, y + 1, 'pres'), 0);
  }
});

test('küldöttek elosztása: arányos küszöbbel, győztes mindent visz, vegyes', () => {
  assert.deepEqual(N.allot(100, [0.5, 0.3, 0.14, 0.06], 'p', 0.15), [63, 37, 0, 0]);
  assert.deepEqual(N.allot(10, [0.12, 0.11, 0.1, 0.01], 'p', 0.15), [4, 3, 3, 0], 'ha senki nem éri el a küszöböt, az első mínusz 10 pont számít');
  assert.deepEqual(N.allot(40, [0.4, 0.35, 0.25], 'w', 0), [40, 0, 0]); assert.deepEqual(N.allot(40, [0.51, 0.49], 'm', 0.2), [40, 0]); assert.deepEqual(N.allot(40, [0.5, 0.3, 0.2], 'm', 0.2), [20, 12, 8]);
  for (let n = 1; n < 60; n += 7) for (const k of ['p', 'w', 'm']) for (const s of [[1], [0.2, 0.2, 0.2, 0.2, 0.2], [0.34, 0.33, 0.33], [0, 0]]) { const a = N.allot(n, s, k, 0.15); assert.equal(sum(a), n); assert.ok(a.every((x) => x >= 0 && Number.isInteger(x))); }
});

test('a mezőny teljes egészében kitalált, a cikluskorlát szimulált eltörlése után is', () => {
  const { w, us } = fresh('usa-primaries-real'); RU.setRule(w, -1, 'pres.limit', 0, ['próba: a cikluskorlát eltörlése, 1 lépés']);
  assert.ok(isReal(us.fed.pres.h) && isReal(us.fed.vp.h));
  to(w, dayOf(2028, 9, 1), () => { for (const n of us.el.nom) for (const c of n.c) assert.ok(PE.isFict(c.p)); });
  for (const p of [D, R]) { const t = N.ticket(us, p, 2028)!; assert.ok(PE.isFict(t.p) && PE.isFict(t.vp) && t.p !== t.vp); assert.notEqual(PE.stateOf(us, t.p), PE.stateOf(us, t.vp)); assert.ok(PE.ageOf(us, t.p, w.day) >= 35 && PE.ageOf(us, t.vp, w.day) >= 35); assert.equal(N.nomineeOf(us, 'P', p), t.p); assert.equal(N.nomineeOf(us, 'VP', p), t.vp); }
  assert.deepEqual(validate(w), []);
  // valós személy bejegyzése a hibás állapotot is jelzi
  nomOf(us, D).c[0].p = us.fed.pres.h; assert.ok(validate(w).some((e) => e.startsWith('primaries:nom') && /valós személy/.test(e)));
});

test('40 mag: a mezőny az első harmad után szűkül, a többfordulós konvenció ritka, a nagyobb áramlat gyakrabban nyer, de nem mindig', (t) => {
  // a mezőny szűkülése a pártok, a választói modell és a jelölési szabályok dolga: a kihagyott naptárú próbavilágban az intézményi modulok (népszámlálás, Kongresszus, tagállamok) nem futnak
  const ONLY: Mod[] = ['rules', 'calendar', 'seats', 'people', 'parties', 'voters', 'race', 'primaries', 'check']; t.after(() => isolate(null));
  let tot = 0, two = 0, multi = 0, big = 0, small = 0, fav = 0, maj = 0; const enps: number[] = [], size: number[] = [], bad: string[] = [];
  for (let k = 0; k < 40; k++) {
    isolate(null); const { w, us } = fresh('mag' + k); isolate(ONLY); // az állapot teljes, csak a futás szűkül
    const e: Record<string, number> = {}, lead: Record<string, string> = {}, left: Record<string, number> = {};
    // csak a jelölési folyamat lépései (a többi verseny nélkül), hogy a sok mag beleférjen a próba idejébe
    us.el.races = []; us.el.cal = us.el.cal.filter((c) => c[1] === 'pprim' || c[1] === 'conv');
    lite(w, dayOf(2028, 9, 1), () => {
      for (const n of us.el.nom) {
        if (n.stg === 'done' || !n.c.length) continue; const L = activeOf(n); if (w.day === dayOf(2028, 1, 1)) lead[n.pa] = L.slice().sort((a, b) => b.s! - a.s!)[0].p;
        if (n.cal.length === left[n.pa]) continue; left[n.pa] = n.cal.length; const d = sum(n.c.map((c) => c.del)); if (d / (d + sum(n.cal.map((c) => c[2]))) >= 1 / 3) e[n.pa] ??= 1 / sum(L.map((c) => c.s! * c.s!));
      }
    });
    bad.push(...validate(w, 400).filter((e) => /^(primaries|calendar|core:(json|calendar|log|parties|people)|people|parties)/.test(e))); // a jelölési lépések önálló futása: a többi modul napi és évi teendői itt elmaradnak
    for (const n of us.el.nom) {
      const win = n.c.find((c) => c.p === n.nom)!, cur = PA.currents(PA.party(us, n.pa)).sort((a, b) => b.wb - a.wb); tot++; enps.push(e[n.pa]); size.push(n.c.length); if (e[n.pa] < 2) two++; if (n.ball! > 1) multi++; if (win.cu === cur[0].id) big++; if (win.cu === cur.at(-1)!.id) small++; if (lead[n.pa] === n.nom) fav++; if (2 * win.del > sum(n.c.map((c) => c.del))) maj++;
    }
    assert.equal(counted(us, 'nom.open'), 2);
  }
  enps.sort((a, b) => a - b); t.diagnostic(`${tot} küzdelem: effektív szám < 2 a küldöttek harmada után ${two}, medián ${enps[tot >> 1].toFixed(2)}, legnagyobb ${enps[tot - 1].toFixed(2)}; többfordulós ${multi}; küldötttöbbséggel ${maj}; a januári éllovas nyert ${fav}; a legnagyobb áramlat ${big}, a legkisebb ${small}; mezőny ${Math.min(...size)}–${Math.max(...size)}`);
  assert.deepEqual(bad, []); assert.ok(two / tot >= 0.8, `${two}/${tot}`); assert.ok(multi / tot <= 0.05, `${multi}/${tot}`); assert.ok(big > small && big < tot && fav < tot && fav > tot / 3);
});

test('determinizmus: két futás és a félúton végzett JSON-kör azonos; az egy napi versenyek sorrendje közömbös', () => {
  const end = dayOf(2028, 3, 20), a = at27(), b = at27(); to(a.w, end); to(b.w, dayOf(2028, 2, 10)); const c = JSON.parse(JSON.stringify(b.w)) as World; to(c, end); assert.equal(JSON.stringify(c.us), JSON.stringify(a.us));
  // a márciusi nagy versenynap fordított sorrendű kiosztással
  const day = dayOf(2028, 3, 7), x = at27(), y = at27(); to(x.w, day - 1); to(y.w, day - 1); const keys = x.us.el.cal.filter((q) => q[0] === day && q[1] === 'pprim').map((q) => q[2]); assert.ok(keys.length > 10);
  x.w.day = y.w.day = day; for (const k of keys) run('due:pprim', x.w, k, day); for (const k of keys.slice().reverse()) run('due:pprim', y.w, k, day); assert.equal(JSON.stringify(x.us.el.nom), JSON.stringify(y.us.el.nom));
});

test('versenynap: küldöttek összege, győztesek, a kiszálló jelölt küldöttei nem vesznek el, okok a naplóban', () => {
  const { w, us } = at27(), tot = [D, R].map((p) => sum(nomOf(us, p).cal.map((c) => c[2])));
  to(w, dayOf(2028, 7, 1), () => { if (w.day % 9 === 0) assert.deepEqual(validate(w), []); });
  [D, R].forEach((p, i) => { const n = nomOf(us, p); assert.equal(n.stg, 'conv'); assert.equal(sum(n.c.map((c) => c.del)), tot[i]); assert.ok(sum(n.c.map((c) => c.st.length)) >= 56); assert.ok(n.c.some((c) => c.out !== undefined)); });
  const L = us.log.e.filter((e) => e.k === 'nom'); assert.ok(L.length > 8); for (const e of L) assert.ok(e.why.length && e.why.some((s) => /\d/.test(s)));
});

test('konvenció: többség híján több forduló dönt, a vereségek az áramlatok számlálójába kerülnek', () => {
  const { w, us } = at27(), n = nomOf(us, D), p = PA.party(us, D), tot = sum(n.cal.map((c) => c[2])), ids = PA.currents(p).map((c) => c.id); assert.ok(ids.length >= 3);
  to(w, n.conv - 1);
  const three = ids.slice(0, 3).map((cu) => n.c.find((c) => c.cu === cu)).filter((c) => !!c), pick = three.length === 3 ? three : n.c.slice(0, 3);
  for (const c of n.c) { c.del = 0; if (pick.includes(c)) delete c.out; else c.out ??= w.day; } pick.forEach((c, i) => { const a = PE.person(us, c.p)!; delete a.out; delete a.dead; c.cu = ids[i]; c.del = Math.floor(tot / 3); c.s = 0.3333; }); pick[0].del += tot - sum(pick.map((c) => c.del));
  const before = PA.currents(p).map((c) => c.lost ?? 0); labStep(w); assert.equal(n.stg, 'done'); assert.ok(n.ball! > 1, `${n.ball} forduló`); assert.ok(n.why!.some((s) => /forduló döntött/.test(s))); assert.equal(counted(us, 'nom.multi'), 1);
  const win = n.c.find((c) => c.p === n.nom)!; PA.currents(p).forEach((c, i) => { if (c.id !== win.cu && ids.slice(0, 3).includes(c.id)) assert.ok((c.lost ?? 0) > before[i] + 0.9, c.id); }); assert.deepEqual(validate(w), []);
});

test('kieső jelölt és hivatalos jelölt pótlása', () => {
  const { w, us } = at27(), n = nomOf(us, R), c = activeOf(n)[0]; PE.die(w, c.p); labStep(w); assert.notEqual(c.out, undefined); assert.ok(us.log.e.some((e) => e.k === 'nom' && e.a?.includes(c.p) && /kiesett/.test(e.t)));
  to(w, n.conv + 3); const t = N.ticket(us, R, 2028)!; PE.die(w, t.p); labStep(w); const u = N.ticket(us, R, 2028)!; assert.equal(u.p, t.vp); assert.notEqual(u.vp, t.vp); assert.notEqual(u.vp, t.p); assert.deepEqual(validate(w), []);
});

test('a konvenció után a jelöltpár pályaállomást kap', () => {
  const { w, us } = at27(), n = nomOf(us, D); to(w, n.conv + 1); const t = N.ticket(us, D, 2028)!, L = PA.party(us, D);
  for (const pid of [t.p, t.vp]) assert.equal(PE.person(us, pid)!.p, L.id);
  assert.ok(PE.person(us, t.p)!.car.some((s) => s[1] === 'N' && s[2] === 'P')); assert.ok(PE.person(us, t.vp)!.car.some((s) => s[1] === 'N' && s[2] === 'VP'));
});

test('hivatalban lévő kitalált elnök: a rendes szabály szerint indul újra, az alelnöke marad, a cikluskorlát kizárja', (t) => {
  let ran = 0, renom = 0, not = 0;
  for (let k = 0; k < 6; k++) {
    const { w, us } = fresh('usa-primaries-inc' + k), mk = (key: string, st: string): string => PE.create(w, { st: stOf(st), party: R, b: 1972, q: 0.2, key, cu: PA.currents(PA.party(us, R))[0].id })!.id, p = mk('P@2027:a', 'OH'), v = mk('VP@2027:b', 'UT');
    if (k === 5) PE.person(us, p)!.car.push([dayOf(2016, 11, 8), 'E', 'P'], [dayOf(2020, 11, 3), 'R', 'P', 2]);
    // valós elnök ciklus közben nem távolítható el: a próba a kitalált elnököt közvetlenül a kezdőállapotba írja
    us.fed.pres = { h: p, p: R, since: us.d0, until: us.fed.term.until, by: 'el' }; us.fed.vp = { h: v, p: R, since: us.d0, until: us.fed.term.until, by: 'el' }; PE.person(us, p)!.of = 'P'; PE.person(us, v)!.of = 'VP'; us.sv++; assert.equal(SE.holder(us, 'P')!.h, p);
    const runs = incumbentRuns(w, 'P', RU.electionDay(2028)).runs; to(w, dayOf(2027, 10, 1)); const n = nomOf(us, R), c = n.c.find((x) => x.p === p);
    if (k === 5) { assert.equal(c, undefined); continue; } if (!runs) { not++; continue; }
    assert.ok(c?.inc === 1); assert.ok(n.c.length <= 3); assert.ok(!nomOf(us, D).c.some((x) => x.inc)); ran++; to(w, n.conv + 1); if (n.nom === p) { renom++; if (PE.person(us, v)?.out === undefined) assert.equal(n.vp, v); }
  }
  t.diagnostic(`újra indult ${ran}, közülük jelölt lett ${renom}, nem indult ${not}`); assert.ok(ran >= 2 && renom >= ran - 1);
});

test('országos kis párt konvencióval jelöl, előválasztás nélkül', () => {
  const { w, us } = fresh('usa-primaries-kis'), p = us.par.find((x) => x.code === 'L')!; p.eng = 1; for (const s of us.st) if (s.org[p.id]) s.org[p.id].s = Math.max(0.2, s.org[p.id].s); us.el.nom = []; us.el.cal = us.el.cal.filter((c) => c[1] !== 'conv' && c[1] !== 'pprim'); run('year', w);
  const n = nomOf(us, p.id); assert.equal(n.need, 0); assert.equal(n.cal.length, 0); to(w, n.conv); const t = N.ticket(us, p.id, 2028)!; assert.ok(PE.isFict(t.p) && PE.isFict(t.vp) && t.p !== t.vp); assert.equal(PE.partyOf(us, t.p), p.id); assert.deepEqual(validate(w), []);
});

test('tagállami előválasztások a követett versenyekben: a napon eldőlnek, a jelölt lekérdezhető', () => {
  const { w, us } = at27(); to(w, dayOf(2028, 1, 3)); const fight = (): number => sum(PA.live(us).flatMap((p) => p.cur.map((c) => (c.lost ?? 0)))), S = us.el.races.filter((r) => /^(S|G):/.test(r.of) && ymd(r.day).y === 2028); assert.ok(S.length > 30); for (const r of S) assert.equal(N.nomineeOf(us, r.of, D), '');
  const b = fight(); to(w, dayOf(2028, 7, 1)); assert.ok(fight() !== b);
  to(w, dayOf(2028, 10, 10)); let two = 0; for (const r of us.el.races.filter((x) => /^(S|G):/.test(x.of) && ymd(x.day).y === 2028)) { assert.equal(r.stg, 'gen', r.id); for (const p of [D, R]) { const pid = N.nomineeOf(us, r.of, p); if (r.c.some((c) => c.pa === p && c.w === 1 && c.out === undefined)) { two++; assert.ok(r.c.some((c) => c.p === pid && c.pa === p && c.w === 1)); } else assert.equal(pid, ''); } } assert.ok(two > 50, String(two));
  for (const n of us.el.nom) for (const pid of [n.nom!, n.vp!]) assert.ok(!us.el.races.some((r) => r.stg !== 'done' && r.c.some((c) => c.p === pid && c.out === undefined)), 'a jelöltpár tagja más versenyben nem indul'); assert.deepEqual(validate(w), []);
});

test('a játékos belépése: csak a láthatatlan szakaszban, saját pártjában, legalább 35 évesen; magától nem száll ki', () => {
  const { w, us } = at27(), mk = (b: number, key: string, me?: 1): string => PE.create(w, { st: stOf('OH'), party: D, b, key, ...(me ? { me } : {}) })!.id, young = mk(2005, 'x@1'), pl = mk(1980, 'x@2', 1);
  assert.equal(N.enterNomination(w, D, 2028, young), false); assert.equal(N.enterNomination(w, R, 2028, pl), false); assert.equal(N.enterNomination(w, D, 2032, pl), false); assert.equal(N.enterNomination(w, D, 2028, us.fed.pres.h), false);
  assert.equal(N.enterNomination(w, D, 2028, pl), true); assert.equal(N.enterNomination(w, D, 2028, pl), false); const n = nomOf(us, D), c = n.c.find((x) => x.p === pl)!; assert.deepEqual(validate(w), []);
  to(w, dayOf(2028, 4, 20)); assert.equal(c.out, undefined); assert.equal(N.leaveNomination(w, D, 2028, pl), true); assert.notEqual(c.out, undefined); assert.deepEqual(validate(w), []);
});

test('tagállami előválasztási napok és második fordulók a dokumentált napokból; szabályváltozásra áthelyeződnek', () => {
  const { w, us } = fresh('usa-primaries-st');
  for (let st = 0; st < 56; st++) for (const y of [2026, 2028, 2030]) { const d = congressionalPrimaryDates(st, y); if (d.primary !== null) assert.equal(N.primaryDay(w, st, y, 'state'), d.primary, `${USPS[st]} ${y}`); else assert.ok(N.primaryDay(w, st, y, 'state') > 0); const r = N.runoffDay(w, st, y); if (r) assert.ok(r > N.primaryDay(w, st, y, 'state') && r < RU.electionDay(y) + 40, `${USPS[st]} ${y}`); }
  const ga = stOf('GA'), oh = stOf('OH'); assert.ok(N.runoffDay(w, ga, 2028) > 0); assert.equal(N.runoffDay(w, oh, 2028), 0); assert.ok(N.primaryDay(w, DC, 2028, 'state') > 0);
  const old = N.primaryDay(w, oh, 2028, 'state'); assert.ok(us.el.cal.some((c) => c[0] === old && c[1] === 'prim' && c[2] === 'OH')); assert.ok(us.el.cal.some((c) => c[1] === 'prun' && c[2] === 'GA'));
  RU.setRule(w, oh, 'prim.month.pres', 6, ['próba: az előválasztás hónapja 3 → 6']); const now = N.primaryDay(w, oh, 2028, 'state'); assert.equal(ymd(now).m, 6); assert.equal(weekday(now), weekday(old));
  assert.ok(us.el.cal.some((c) => c[0] === now && c[1] === 'prim' && c[2] === 'OH')); assert.ok(!us.el.cal.some((c) => c[0] === old && c[1] === 'prim' && c[2] === 'OH')); assert.deepEqual(validate(w), []);
  RU.setRule(w, -1, 'dnc.alloc', 'w', ['próba: győztes mindent visz, 1 lépés']); assert.ok(nomOf(us, D).cal.every((c) => c[4] === 'w'));
});

test('teljesítmény: heti lépés és a legnagyobb versenynap', (t) => {
  const { w } = at27(); let week = 0, k = 0, big = 0; while (w.day < dayOf(2028, 4, 1)) { labStep(w); }
  const b = at27(); to(b.w, dayOf(2028, 3, 6)); b.w.day++; const t1 = performance.now(); run('due:pprim', b.w, '2028:CA', b.w.day); big = performance.now() - t1;
  const c = at27(); for (; k < 20; k++) { const t0 = performance.now(); run('week', c.w); week += performance.now() - t0; } t.diagnostic(`heti lépés (minden modul) ${(week / k).toFixed(2)} ms, a legnagyobb versenynap ${big.toFixed(1)} ms`); assert.ok(week / k < 6 && big < 150);
});

test('kiürült mezőny: ha az utolsó jelölt is kiesik, egy korábban kiszállt tér vissza, és a jelölés a konvencióig lezajlik', () => {
  const { w, us } = at27(); to(w, dayOf(2028, 3, 20)); const n = nomOf(us, D); assert.ok(n.cal.length > 0 && n.c.some((c) => c.out !== undefined), 'még hátralévő versenyek és már kiszállt jelöltek kellenek');
  for (const c of activeOf(n)) PE.die(w, c.p); to(w, n.cal[0][0]); assert.equal(activeOf(n).length >= 1, true); for (const c of activeOf(n)) assert.equal(PE.person(us, c.p)!.dead, undefined);
  to(w, n.conv); assert.equal(n.stg, 'done'); assert.ok(n.nom && n.vp && n.nom !== n.vp); assert.deepEqual(validate(w), []);
});
