/**
 * A Kongresszus: a dokumentált kezdőállapot és a 120. Kongresszus megalakulása, az ügyek teljes útja (bizottság, két kamara, vitalezárás, elnök, felülbírálás), a szavazatok összevonásának szabálya,
 * a finanszírozási határidő és a leállás vége, az adósságplafon, kinevezések, felelősségre vonás (csak kitalált személy), az intézményi szabályok normaszabálya, a játékos döntései, a túllövés ellenhatása,
 * hosszú távú mutatók, azonosság és mentés, költség. A próbák többsége szerkesztett kamarákon fut, csak a Kongresszus moduljával.
 */
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, iso, ymd } from '../src/core/calendar.ts';
import { Rng } from '../src/core/rng.ts';
import { initUs, usDay, usLoad, usMonth, validate } from '../src/usa/index.ts';
import { MODS, isolate, on, run, type Mod } from '../src/usa/hooks.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { CAPS, UNKNOWN, type UsMeasure, type UsPerson, type UsState } from '../src/usa/types.ts';
import { counted, isReal } from '../src/usa/log.ts';
import { OF } from '../src/usa/office.ts';
import { A64 } from '../src/usa/util.ts';
import { congressStart, fedRule, setRule } from '../src/usa/rules.ts';
import { holder, tallyFed } from '../src/usa/seats.ts';
import { isFict, person } from '../src/usa/people.ts';
import { castPlayer, applyPolicy, decidePres, groups, impeach, inShutdown, majority, measure, overshoot, pivot, propose, publicPos, shutdownDays, signOrVeto, unified, type Proposal } from '../src/usa/congress.ts';
import * as D from '../src/usa/data.ts';

setStrict(true);
const D0 = 'USA-0', R1 = 'USA-1', P2 = [D0, R1] as const;
afterEach(() => isolate(null));
const BASEMODS: Mod[] = ['rules', 'census', 'parties', 'start', 'seats', 'people', 'voters', 'congress', 'calendar'];
/** Az értesítések megfigyelése (`career`: a sorban utolsó, itt nem működő modul nevén). */
const laws: string[] = [], crises: string[] = []; on('law', 'check', (_w, k) => { laws.push(k); }); on('crisis', 'check', (_w, k) => { crises.push(k); });
let PROTO = '';
const fresh = (seed = 'usa-congress'): World => { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); isolate(BASEMODS); initUs(w); return w; };
const copy = (w: World): World => JSON.parse(JSON.stringify(w)) as World;
const pos = (v: readonly number[]): string => v.map((x) => A64[Math.max(0, Math.min(63, Math.round(x * 63)))]).join('');
/** Kitalált személy a megadott áramlat irányával (csak a próbákhoz; a személytár szabályait a people.ts próbái vizsgálják). */
function fake(us: UsState, id: string, of: string, party: string, cu: number, st = 1): UsPerson {
  const P = us.par.find((p) => p.id === party)!, c = P.cur[cu % P.cur.length], p: UsPerson = { id, n: 'Próba Személy', sx: 0, b: 1975, g: 'g'.repeat(7) + pos(c.pos) + 'ggg', st, p: party, cu: c.id, of, since: us.d0, car: [], fame: 0.3, q: 0 }; us.ppl.a[id] = p; return p;
}
interface Mk { h?: number; s?: number; pres?: 0 | 1; vp?: 0 | 1; day?: number }
/** Szerkesztett, csupa kitalált tagú Kongresszus: `h`, `s` a demokrata helyek száma; az elnök és az alelnök kitalált. Csak a Kongresszus modulja lép. */
function made(o: Mk = {}, seed = 'usa-congress'): World {
  if (!PROTO) PROTO = JSON.stringify(fresh()); const w = JSON.parse(PROTO) as World, us = w.us!, f = us.fed; isolate(['congress', 'check']); if (seed !== 'usa-congress') us.seed = seed;
  us.nx = []; us.el.cal = us.el.cal.filter((c) => c[1] === 'fund' || c[1] === 'debt');
  f.hou.forEach((s, i) => { const of = OF.house(s.st, s.d), p = P2[i * 0.6180339 % 1 < 0 || (i * 271) % 435 < (o.h ?? 235) ? 0 : 1]; s.h = fake(us, 'f9' + of, of, p, i, s.st).id; s.p = p; delete s.vac; delete s.doc; });
  f.sen.forEach((s, i) => { const of = OF.sen(s.st, s.cl), p = P2[(i * 37) % 100 < (o.s ?? 52) ? 0 : 1]; s.h = fake(us, 'f9' + of, of, p, i, s.st).id; s.p = p; delete s.vac; delete s.doc; });
  const pr = P2[o.pres ?? 0], vp = P2[o.vp ?? o.pres ?? 0]; f.pres = { h: fake(us, 'f9P', 'P', pr, 1).id, p: pr, since: w.day }; f.vp = { h: fake(us, 'f9VP', 'VP', vp, 1).id, p: vp, since: w.day };
  us.sv++; if (o.day) { w.day = o.day; } run('seated', w, 'B:cong'); return w;
}
const step = (w: World, n = 1): void => { for (let i = 0; i < n; i++) { w.day++; if (ymd(w.day).d === 1) usMonth(w); usDay(w); } };
/** Egy ügy végigvitele (legfeljebb `max` nap). */
function settle(w: World, m: UsMeasure, max = 500): UsMeasure { for (let i = 0; i < max; i++) { const x = measure(w.us!, m.id)!; if (x.st === 'done') return x; step(w); } throw new Error('az ügy nem zárult le: ' + m.st); }
const own = (v: string[]): string[] => v.filter((x) => x.startsWith('congress:') || x.startsWith('core:json') || x.startsWith('core:log'));
const law = (o: Partial<Proposal> = {}): Proposal => ({ k: 'law', t: 'próbajavaslat', by: D0, ch: 'H', dom: 0, to: 0.5, wt: 0.6, why: ['a próba indoka 1'], ...o });
const quiet = (w: World): void => { w.us!.x!.congress!.cd = w.us!.x!.congress!.cd.map(() => 1e9); }; // a napirend nem indít új ügyet

test('kezdőállapot: a 119. Kongresszus dokumentált vezetői, bizottságai, a költségvetés és az adósságplafon', () => {
  const w = fresh(), us = w.us!, F = us.fed, lead = (k: string): string => 'r' + D.fedPersonKey(D.fedLeaderRows(119, k)[0]);
  assert.deepEqual(F.cong, { no: 119, from: dayOf(2025, 1, 3) }); assert.deepEqual([F.ctl.h, F.ctl.s], [[R1], [R1]]); assert.ok(unified(us));
  for (const k of ['spk', 'hmaj', 'hwh', 'hmin', 'smaj', 'smin', 'swh', 'ppt']) { assert.equal(F.lead[k], lead(k), k); assert.equal(us.x!.congress!.lead[k].s, 'doc'); }
  const ag = F.com.find((c) => c.k === 'AG00')!; assert.deepEqual(ag.r, [29, 25]); assert.ok(ag.chair && isReal(ag.chair)); assert.equal(F.com.length, D.fedCommittees().filter((c) => c.type <= 1).length);
  assert.equal(F.pol.length, 12); assert.equal(F.bud.fy, 2027); assert.equal(F.bud.stt, 'cr'); assert.equal(iso(F.bud.until), '2027-03-19'); assert.ok(F.bud.rev > 0.15 && F.bud.out > F.bud.rev && F.bud.debt > 1.1 && F.bud.debt < F.bud.lim);
  assert.ok(F.bud.dl > w.day && F.bud.dl < w.day + 800); assert.equal(shutdownDays(us, 2026), D.fundingGaps().filter((g) => g.fy === 2026).reduce((a, g) => a + g.days, 0)); assert.deepEqual(own(validate(w)), []);
});

test('2027. január 3.: a 120. Kongresszus a dokumentált összetétellel alakul meg; a bejelentett vezetők vetítésként, az ideiglenes szenátusi elnök ismeretlen', () => {
  const w = fresh(), us = w.us!, F = us.fed; isolate(BASEMODS); step(w, 2); assert.equal(iso(w.day), '2027-01-03'); assert.equal(F.cong.no, 120); assert.deepEqual([F.ctl.h, F.ctl.s], [[D0], [D0]]);
  const h = tallyFed(us, 'H'), H0 = D.houseSeats(120); assert.equal(h.seats[D0], H0.filter((s) => s.party === 'D' && s.gi >= 0).length);
  for (const k of ['hmaj', 'hwh', 'hmin', 'smaj', 'swh', 'smin']) { assert.equal(F.lead[k], 'r' + D.fedPersonKey(D.fedLeaderRows(120, k)[0]), k); assert.equal(us.x!.congress!.lead[k].s, 'pend'); }
  const nominee = D.fedLeadership(120).filter((l) => l.key === 'spk' && l.status === 2).map((l) => 'r' + D.fedPersonKey(l.row)); assert.ok(nominee.includes(F.lead.spk)); assert.equal(holder(us, F.hou.map((s) => OF.house(s.st, s.d)).find((of) => holder(us, of)!.h === F.lead.spk)!)!.p, D0);
  assert.equal(F.lead.ppt, UNKNOWN); const e = us.log.e.filter((x) => x.k === 'cong.org' && x.d === w.day); assert.ok(e.length >= 2 && e.every((x) => !x.a)); const s = e.find((x) => x.t.startsWith('Házelnök-választás'))!; assert.equal(s.src, 'pend'); assert.ok(!/dokumentált/.test(s.t) && /egy, pártok szerinti forduló/.test(s.t));
  for (const c of F.com) { assert.ok(!c.chair || isFict(c.chair), c.k); assert.ok(c.r[0] >= c.r[1]); } assert.deepEqual(validate(w), []);
});

test('többség: egyenlőségnél az alelnök pártja dönt a Szenátusban; a független tag a frakciójánál számít; a sarokpontok rendezettek', () => {
  const a = made({ s: 50, pres: 0 }), b = made({ s: 50, pres: 1 }); assert.deepEqual(majority(a.us!, 'S'), [D0]); assert.deepEqual(majority(b.us!, 'S'), [R1]);
  const w = made({ h: 218, pres: 0 }), us = w.us!; assert.deepEqual(majority(us, 'H'), [D0]); assert.ok(unified(us)); const q = [0.1, 0.34, 0.5, 0.67, 0.9].map((x) => pivot(us, 'H', x)); for (let i = 1; i < q.length; i++) assert.ok(q[i] >= q[i - 1]); assert.ok(q[4] > q[0] + 0.15);
});

test('egy törvény teljes útja: bizottság, Képviselőház, vitalezárás, Szenátus, elnök; a hatás, az ok és az értesítés', () => {
  const w = made({ h: 270, s: 64, pres: 0 }), us = w.us!; quiet(w); laws.length = 0; const q = us.fed.pol[0], m = propose(w, law())!; assert.ok(m); assert.equal(m.st, 'com'); assert.equal(m.side, -1); assert.equal(propose(w, law()), null, 'azonos tárgyú ügy');
  const x = settle(w, m); assert.equal(x.res, 'law'); for (const k of ['hf', 'cl', 'sf']) { const v = Object.values(x.v![k]); assert.equal(v.reduce((a, c) => a + c[0] + c[1], 0), k === 'hf' ? 435 : 100); }
  assert.ok(Object.values(x.v!.cl).reduce((a, c) => a + c[0], 0) >= 60); assert.ok(us.fed.pol[0] < q); assert.ok(laws.includes(m.id)); assert.ok(x.fx!.length && x.why.length); const e = us.log.e.find((z) => z.k === 'law')!; assert.ok(e.why.some((s) => /\d/.test(s)) && e.fx!.length); assert.deepEqual(own(validate(w)), []);
});

test('vitalezárás: hatvan szavazat híján a rendes javaslat elakad, a költségvetési egyeztető eljárásban ugyanaz egyszerű többséggel átmegy', () => {
  let blocked = 0, passed = 0; const n = 6;
  for (let i = 0; i < n; i++) {
    const a = made({ h: 245, s: 53, pres: 0 }, 'cl' + i); quiet(a); const x = settle(a, propose(a, law({ to: 0.52 }))!); if (x.res === 'blocked') { blocked++; const y = Object.values(x.v!.cl).reduce((s, c) => s + c[0], 0); assert.ok(y < 60); assert.ok(x.v!.sf === undefined); }
    const b = made({ h: 245, s: 53, pres: 0 }, 'cl' + i); quiet(b); const z = settle(b, propose(b, law({ to: 0.52, k: 'recon' }))!); if (z.res === 'law') { passed++; assert.ok(z.v!.cl === undefined); }
  }
  assert.ok(blocked >= n - 1, `elakadt: ${blocked}/${n}`); assert.ok(passed >= n - 1, `elfogadva: ${passed}/${n}`);
  const c = made({ h: 245, s: 53, pres: 0 }, 'cl0'); quiet(c); setRule(c, -1, 'cloture.leg', '1/2', ['próba: 1 szabályváltozás']); assert.equal(settle(c, propose(c, law({ to: 0.52 }))!).res, 'law');
});

test('vétó és felülbírálás: az ellenzéki elnök hivatala vétót emel; kétharmaddal a törvény hatályba lép, az elnököt nem terheli az ellenhatás', () => {
  const a = made({ h: 262, s: 62, pres: 1 }, 'v1'); quiet(a); const x = settle(a, propose(a, law({ to: 0.51 }))!); assert.equal(x.res, 'vetoed'); assert.ok(x.v!['ov.h'] || x.v!['ov.s']); assert.equal(a.us!.fed.pol[0], 0.64); assert.ok(a.us!.log.e.some((e) => e.k === 'veto')); assert.equal(signOrVeto(a, { ...x }).sign, false);
  const b = made({ h: 330, s: 78, pres: 1 }, 'v2'); quiet(b); const ap = b.us!.env.apd[6], m = propose(b, law({ to: 0.51 }))!, s = signOrVeto(b, m), z = settle(b, m); assert.equal(z.res, 'law'); if (!s.sign) { assert.ok(z.v!['ov.h'] && z.v!['ov.s']); assert.equal(b.us!.env.apd[6], ap); } assert.ok(b.us!.fed.pol[0] < 0.55);
  const c = made({ h: 262, s: 62, pres: 0 }, 'v3'); assert.equal(signOrVeto(c, propose(c, law({ to: 0.51 }))!).sign, true);
});

test('szavazatcellák: önálló cella csak legalább öt taggal vagy csupa kitalált taggal; a pici csoport a többiekhez olvad', () => {
  const w = fresh(), us = w.us!; isolate(['congress', 'check']); const all = groups(us, 'S'); assert.equal(Object.values(all).reduce((a, b) => a + b, 0), 100); for (const g of Object.keys(all)) assert.ok(all[g] >= 5, g);
  // három valós szenátor egy frakció nélküli kis csoportban: az `oth` cella nem maradhat háromfős, ezért a legkisebb önálló cella is beleolvad
  const x = copy(w), f = x.us!.fed.sen, g3 = f.filter((s) => s.p === R1 && isReal(s.h)).slice(0, 3); const L = x.us!.par.find((p) => p.id !== D0 && p.id !== R1 && p.end === undefined)!; for (const s of g3) s.p = L.id; x.us!.sv++;
  const m = groups(x.us!, 'S'); assert.equal(m[L.id], undefined, JSON.stringify(m)); assert.equal(Object.values(m).reduce((a, b) => a + b, 0), 100); for (const g of Object.keys(m)) assert.ok(m[g] >= 5, JSON.stringify(m));
  // ugyanez csupa kitalált taggal önálló cella
  const y = made({ s: 52 }), S = y.us!.fed.sen.filter((s) => s.p === R1).slice(0, 3); for (const s of S) { s.p = L.id; y.us!.ppl.a[s.h].p = L.id; } y.us!.sv++; assert.equal(groups(y.us!, 'S')[L.id], 3);
});

test('kinevezés: valós jelölt hibát dob; a megerősített, illetve elutasított jelölés értesítést küld; az elhunyt jelölt ügye megszűnik', () => {
  const w = made({ s: 58, pres: 0 }, 'n1'), us = w.us!; quiet(w); laws.length = 0; const real = us.fed.cab.find((c) => isReal(c.h))!.h, nom = (id: string, of: string, party: string, cu = 1): Proposal => ({ k: 'nom', t: 'jelölés megerősítése', by: party, wt: 0.4, why: ['a hely betöltetlen 1'], nom: { p: fake(us, id, '', party, cu).id, of } });
  assert.throws(() => propose(w, { ...nom('f9n0', 'C:DOS', D0), nom: { p: real, of: 'C:DOS' } }), /valós személy/); assert.throws(() => propose(w, { ...nom('f9n0', 'C:DOS', D0), nom: { p: 'f404', of: 'C:DOS' } }));
  const c = us.fed.cab[0].k, x = settle(w, propose(w, nom('f9n1', 'C:' + c, D0))!); assert.equal(x.res, 'ok'); assert.ok(laws.includes(x.id)); assert.equal(us.fed.cab[0].h !== 'f9n1', true, 'az ültetés az executive.ts dolga');
  const y = propose(w, nom('f9n2', 'J:9', D0))!; assert.ok(y, 'a bővített bíróság helye'); us.ppl.a.f9n2.dead = w.day; assert.equal(settle(w, y).res, 'withdrawn');
  // az ellenzéki Szenátus egy szélső bírójelöltet nagyrészt elutasít, a kabinet tagját nagyrészt megerősíti
  let jNo = 0, cOk = 0; for (let i = 0; i < 6; i++) { const z = made({ s: 42, pres: 0 }, 'n' + i); quiet(z); const mk = (id: string, of: string, cu: number): Proposal => ({ k: 'nom', t: 'jelölés megerősítése', by: D0, wt: 0.4, why: ['1 hely'], nom: { p: fake(z.us!, id, '', D0, cu).id, of } }); if (settle(z, propose(z, mk('f9a', 'J:0', 0))!).res === 'no') jNo++; if (settle(z, propose(z, mk('f9b', 'C:' + c, 2))!).res === 'ok') cOk++; } assert.ok(jNo >= 4, 'elutasítva ' + jNo); assert.ok(cOk >= 3, 'megerősítve ' + cOk);
});

test('a 2027. március 19-i határidő az állapotból dől el: van elfogadott finanszírozás és van leállás is, és a radikálisabb, távolabbi pártok között több a leállás', () => {
  const rate = (rad: number): { lapse: number; ok: number } => { let lapse = 0, ok = 0; for (let i = 0; i < 28; i++) { const w = made({ h: 260, s: 55, pres: 1 }, `f${i}`), us = w.us!; quiet(w); for (const p of us.par.slice(0, 2)) p.sty[2] = rad; while (w.day <= dayOf(2027, 3, 20)) step(w); if (inShutdown(us)) { lapse++; assert.equal(us.fed.bud.stt, 'lapse'); assert.ok(us.log.e.some((e) => e.k === 'shutdown' && e.why.length >= 2)); } else { ok++; assert.ok(us.fed.bud.until > w.day); } assert.deepEqual(own(validate(w)), []); } return { lapse, ok }; };
  const a = rate(0.1), b = rate(0.95); assert.ok(a.ok > 0 && b.lapse > 0 && b.ok > 0, JSON.stringify([a, b])); assert.ok(b.lapse > a.lapse, JSON.stringify([a, b]));
});

test('leállás: a napok számlálása, a felelősség hatása, és engedménnyel, rendes szavazással ér véget', () => {
  let long = 0; for (let i = 0; i < 6; i++) {
    const w = made({ h: 225, s: 53, pres: 0, day: dayOf(2027, 2, 1) }, 'sh' + i), us = w.us!, X = us.x!.congress!; quiet(w); us.fed.msr = []; X.next = 0; us.el.cal = us.el.cal.filter((c) => c[1] !== 'fund'); us.fed.bud.until = w.day; X.fight = { [R1]: 1.5 }; run('due:fund', w, '2027'); assert.ok(inShutdown(us)); assert.deepEqual(us.fed.bud.shut!.from, w.day + 1); const h0 = shutdownDays(us, 2027), d0 = w.day; let n = 0;
    while (inShutdown(us) && n < 400) { step(w); n++; assert.deepEqual(own(validate(w)), []); } assert.ok(n < 400); assert.equal(shutdownDays(us, 2027) - h0, w.day - d0 - 1); if (n > 5) long++; const e = us.log.e.filter((x) => x.k === 'shutdown'); assert.ok(e.some((x) => x.t.startsWith('Engedmény'))); assert.ok(e.at(-1)!.t.startsWith('Véget ért')); assert.ok(us.fed.bud.until > w.day); assert.ok(us.fed.done.some((m) => m.k === 'cr' && m.res === 'law' && m.v!.hf && m.v!.sf)); if (n > 14) assert.ok(us.env.apd[5] < 0);
  } assert.ok(long >= 1);
});

test('adósságplafon: valós kongresszusi vezetésnél nincs átlépés; kitalált, kitartó tömbnél lehetséges, válságértesítéssel, és megállapodással zárul', () => {
  const set = (w: World, hard: number): void => { const us = w.us!, X = us.x!.congress!, b = us.fed.bud; quiet(w); us.fed.msr = []; X.next = 0; us.el.cal = us.el.cal.filter((c) => c[1] !== 'debt'); b.dl = w.day; X.dfight = { [R1]: hard }; run('due:debt', w, '2027'); };
  let breach = 0; for (let i = 0; i < 60 && !breach; i++) { const w = made({ h: 225, s: 53, pres: 0 }, 'db' + i), us = w.us!; crises.length = 0; set(w, 4); if (us.fed.bud.dlc) { breach++; assert.ok(crises.some((k) => k.startsWith('debt:'))); let n = 0; while (us.fed.bud.dlc && n++ < 200) step(w); assert.equal(us.fed.bud.dlc, undefined); assert.ok(crises.includes('end:debt')); assert.ok(us.fed.bud.dl > w.day || us.fed.bud.dl === 0); } else assert.ok(us.fed.bud.dl !== w.day); } assert.ok(breach > 0);
  for (let i = 0; i < 30; i++) { const w = made({ h: 225, s: 53, pres: 0 }, 'db' + i), us = w.us!; us.fed.lead.hmin = 'r' + D.fedPersonKey(D.fedLeaderRows(119, 'hmin')[0]); set(w, 4); assert.equal(us.fed.bud.dlc, undefined); }
});

test('felelősségre vonás: valós személyre hibát dob; kitalált elnöknél a vádemelés és a kétharmados ítélet útja; elmozdítás után a tisztség üres', () => {
  const r = fresh(), us0 = r.us!; isolate(['congress', 'check']); assert.ok(isReal(us0.fed.pres.h)); assert.throws(() => impeach(r, 'P', ['próba 1']), /valós személy/); assert.throws(() => propose(r, { k: 'imp', t: 'próba', by: D0, ref: 'P', wt: 1, why: ['1'] }));
  const w = made({ h: 260, s: 70, pres: 1 }, 'im1'), us = w.us!; quiet(w); us.ppl.a.f9P.sc = 0.95; assert.equal(impeach(w, 'P', ['az ügy súlya 0,95']), true); assert.equal(impeach(w, 'VP', ['próba 1']), false, 'egyszerre egy eljárás'); assert.equal(us.fed.imp!.stg, 'inq'); assert.deepEqual(own(validate(w)), []);
  const id = us.fed.msr.find((m) => m.k === 'imp')!.id, m = settle(w, measure(us, id)!); assert.equal(m.res, 'ok'); assert.equal(us.fed.imp, undefined); assert.equal(us.fed.pres.h, ''); assert.ok(us.log.e.some((e) => e.k === 'imp' && e.why.some((s) => /igen/.test(s))));
  const z = made({ h: 260, s: 52, pres: 1 }, 'im2'); quiet(z); z.us!.ppl.a.f9P.sc = 0.3; impeach(z, 'P', ['az ügy súlya 0,30']); const y = settle(z, z.us!.fed.msr.find((x) => x.k === 'imp')!); assert.equal(y.res, 'failed'); assert.equal(z.us!.fed.pres.h, 'f9P'); assert.equal(z.us!.fed.imp, undefined);
  // kétharmados ellenzéki többség sem mozdít el középsúlyos ügyben: a tömb egy része a felmentésre szavaz
  let out = 0; for (let i = 0; i < 6; i++) { const q = made({ h: 260, s: 71, pres: 1 }, 'im3' + i); quiet(q); q.us!.ppl.a.f9P.sc = 0.4; impeach(q, 'P', ['az ügy súlya 0,40']); settle(q, q.us!.fed.msr.find((x) => x.k === 'imp')!); if (q.us!.fed.pres.h !== 'f9P') out++; } assert.ok(out <= 1, `${out} elmozdítás 6 középsúlyos ügyben`);
});

test('intézményi szabály: a vitalezárás átírása csak kitalált többségi vezetéssel kerülhet szavazásra; a bíróság létszámát rendes törvény módosítja', () => {
  const p: Proposal = { k: 'rule', t: 'a vita lezárása egyszerű többséggel', by: D0, wt: 0.8, why: ['1 elakadt ügy'], rule: ['cloture.leg', '1/2'], dom: 10, to: 0.2 };
  let ok = 0; for (let i = 0; i < 5; i++) { const a = made({ s: 60, pres: 0 }, 'ru' + i); quiet(a); const m = settle(a, propose(a, p)!); if (m.res === 'ok') { ok++; assert.equal(fedRule(a, 'cloture.leg'), '1/2'); assert.equal(m.v!.hf, undefined); } } assert.ok(ok >= 3, 'elfogadva ' + ok);
  for (let i = 0; i < 5; i++) { const b = made({ s: 60, pres: 0 }, 'ru' + i); quiet(b); const s = D.senateSeats(120).find((x) => x.party === 'D' && x.gi >= 0)!; const h = 'r' + D.realKey(s.gi), x = b.us!.fed.sen.find((z) => z.p === D0 && z.h !== b.us!.fed.lead.smaj)!; x.h = h; b.us!.sv++; b.us!.fed.lead.smaj = h; b.us!.x!.congress!.lead.smaj = { p: D0, s: 'pend', d: b.day }; const m = settle(b, propose(b, p)!); assert.equal(m.res, 'failed'); assert.equal(fedRule(b, 'cloture.leg'), '3/5'); }
  const c = made({ h: 300, s: 70, pres: 0 }, 'ru9'); quiet(c); const x = settle(c, propose(c, { ...p, t: 'a Legfelsőbb Bíróság létszáma', rule: ['scotus.size', 11], wt: 0.9 })!); assert.equal(x.res, 'law'); assert.equal(fedRule(c, 'scotus.size'), 9, 'a törvénnyel adott szabályt a hatálybalépés napján az evolution.ts írja be'); assert.ok(x.v!.hf && x.v!.sf);
});

test('alkotmánymódosítási javaslat: mindkét házban kétharmad kell, elnöki aláírás nem', () => {
  const p: Proposal = { k: 'amend', t: 'próbamódosítás', by: D0, ref: 'am1', wt: 0.7, why: ['1 mozgalom'], dom: 10, to: 0.2 }; const a = made({ h: 330, s: 78, pres: 1 }, 'am1'); quiet(a); const x = settle(a, propose(a, p)!, 800); assert.equal(x.res, 'ok'); assert.ok(x.v!.hf && x.v!.sf && !x.v!['ov.h']); assert.equal(a.us!.fed.pol[10], 0.5, 'a szakpolitika nem változik');
  const b = made({ h: 235, s: 54, pres: 0 }, 'am2'); quiet(b); const y = settle(b, propose(b, p)!, 800); assert.equal(y.res, 'failed'); const v = Object.values(y.v?.hf ?? { x: [0, 1] }).reduce((s, c) => [s[0] + c[0], s[1] + c[1]], [0, 0]); assert.ok(3 * v[0] < 2 * (v[0] + v[1]));
});

test('intézményi kérdés országos támogatottsága: a széles, pártok közti támogatottságú módosítás elérheti a kétharmadot, az 55% körüli pártos nem; a törlés után nem marad nyoma', (t) => {
  // a két ház megosztása a dokumentált 2027-es arányokhoz közeli; ugyanaz a 24 mag mindkét kérdésre
  const go = (pub: number | undefined, dir: Partial<Proposal>): number => { let ok = 0; for (let i = 0; i < 24; i++) { const w = made({ h: 225, s: 48, pres: i % 2 as 0 | 1 }, 'pub' + i); quiet(w); const m = propose(w, { k: 'amend', t: 'próbamódosítás', by: D0, ref: 'am1', wt: 0.8, why: ['1 mozgalom'], ...(pub === undefined ? {} : { pub }), ...dir })!; if (pub !== undefined) assert.equal(w.us!.x!.congress!.pub![m.id], pub); if (settle(w, m, 800).res === 'ok') ok++; assert.equal(w.us!.x!.congress!.pub, undefined); assert.deepEqual(own(validate(w)), []); } return ok; };
  const wide = go(0.78, {}), split = go(0.55, { dom: 10, to: 0.2 }), none = go(undefined, {}); t.diagnostic(`elfogadva 24-ből: 78% támogatottság ${wide}, 55% pártos ${split}, támogatottság megadása nélkül ${none}`); assert.ok(wide >= 6, String(wide)); assert.equal(split, 0); assert.ok(none < wide);
  assert.throws(() => propose(made(), { k: 'amend', t: 'próba', by: D0, ref: 'am2', wt: 0.8, why: ['1'], pub: 1.4 }), /támogatottság/);
});

test('a játékos elnökként dönt, tagként a saját szavazatát adja le; a határidő elmulasztásakor a törvény aláírás nélkül lép hatályba', () => {
  const go = (seed: string): { w: World; m: UsMeasure } => { const w = made({ h: 270, s: 64, pres: 0 }, seed); quiet(w); w.us!.ppl.a.f9P.me = 1; const m = propose(w, law())!; for (let i = 0; i < 400 && measure(w.us!, m.id)!.st !== 'pres'; i++) step(w); step(w, 11); return { w, m }; };
  const a = go('me1'); assert.equal(measure(a.w.us!, a.m.id)!.st, 'pres', 'a döntésre vár'); decidePres(a.w, a.m.id, false); assert.equal(measure(a.w.us!, a.m.id)!.st, 'ov'); assert.throws(() => decidePres(a.w, a.m.id, true)); const b = go('me1'); decidePres(b.w, b.m.id, true); assert.equal(measure(b.w.us!, b.m.id)!.res, 'law'); assert.deepEqual(own(validate(b.w)), []);
  const c = go('me1'); assert.equal(settle(c.w, c.m, 30).res, 'law'); assert.equal(c.w.us!.x!.congress!.me, undefined);
  const w = made({ h: 270, s: 64, pres: 0 }, 'me2'); quiet(w); const s = w.us!.fed.hou[7], m = propose(w, law())!; assert.throws(() => castPlayer(w, m.id, true)); person(w.us!, s.h)!.me = 1; w.us!.sv++; castPlayer(w, m.id, false); const x = settle(w, m); assert.ok(Object.values(x.v!.hf).some((c) => c[1] > 0));
});

test('termosztatikus ellenhatás: a közvélemény felé tett lépés ingyenes, a túllövés ára az úttal és a távolsággal nő; bírósági döntés az elnököt nem terheli', () => {
  assert.equal(overshoot(0.7, 0.6, 0.55), 0); assert.equal(overshoot(0.5, 0.5, 0.4), 0); assert.ok(overshoot(0.5, 0.6, 0.5) > 0); assert.ok(overshoot(0.5, 0.7, 0.5) > 3 * overshoot(0.5, 0.6, 0.5)); assert.ok(overshoot(0.6, 0.7, 0.5) > overshoot(0.5, 0.6, 0.5)); assert.ok(Math.abs(overshoot(0.6, 0.4, 0.5) - overshoot(0.5, 0.4, 0.5)) < 1e-9); assert.ok(Math.abs(overshoot(0.4, 0.3, 0.5) - overshoot(0.6, 0.7, 0.5)) < 1e-9);
  const w = made(), us = w.us!, a = us.env.apd[6], pub = publicPos(us, 3); assert.ok(pub > 0.3 && pub < 0.7); us.fed.pol[3] = Math.max(0.5, pub); applyPolicy(w, 3, 0.9, 'eo', ['próba 1']); assert.ok(us.fed.pol[3] <= Math.max(0.5, pub) + 0.0501); const b = us.env.apd[6]; assert.ok(b < a); applyPolicy(w, 3, 0.8, 'court', ['próba 1']); assert.equal(us.env.apd[6], b); assert.equal(us.fed.pol[3], 0.8); assert.throws(() => applyPolicy(w, 12, 0.5, 'law', []));
  // a szabályozás által túlhaladott javaslat okafogyottá válik: nem fordíthatja vissza a benyújtó szándékát
  const z = made({ h: 270, s: 64 }); quiet(z); const m = propose(z, law({ dom: 3, to: 0.48 }))!; applyPolicy(z, 3, 0.4, 'court', ['próba 1']); assert.equal(settle(z, m).res, 'withdrawn'); assert.equal(z.us!.fed.pol[3], 0.4);
  // megsemmisített törvény: az ügy következményei közé bekerül a döntés, a szakpolitika itt nem változik
  const l = made({ h: 270, s: 64 }, 'st1'); quiet(l); const y = settle(l, propose(l, law())!), p0 = l.us!.fed.pol.slice(); assert.equal(y.res, 'law'); l.us!.fed.sc.dec.push({ d: l.day, id: 'c1', k: 'reg', t: 'próba', out: 1, why: ['1'], fx: [] }); (l.us!.x as Record<string, unknown>).scotus = { dc: { c1: { c: { ref: 'm:' + y.id } } } }; run('ruling', l, 'c1'); assert.ok(measure(l.us!, y.id)!.fx!.some((f) => f.includes('megsemmisítette'))); assert.deepEqual(l.us!.fed.pol, p0);
});

test('hatvan szerkesztett év két magon: egységes kormányzás alatt több törvény születik, a leállások gyakorisága és hossza a dokumentált sávban, a korlátok és az ellenőrzők rendben', (t) => {
  const uni: number[] = [], div: number[] = [], len: number[] = []; let fy = new Set<string>(), yrs = 0, must = 0, msr = 0, cpu = 0;
  for (const seed of ['s1', 's2']) {
    const w = made({ h: 235, s: 54, pres: 1 }, seed), us = w.us!, r = new Rng(seed), end = w.day + Math.round(60 * 365.25); let env = 0, held = 1, from = 0;
    const flip = (s: { h: string; p: string }, p: 0 | 1, i: number): void => { s.p = P2[p]; const a = us.ppl.a[s.h], c = us.par[p].cur[i % us.par[p].cur.length]; a.p = P2[p]; a.cu = c.id; a.g = 'g'.repeat(7) + pos(c.pos) + 'ggg'; };
    const c0 = process.cpuUsage(); while (w.day < end) {
      const y = ymd(w.day + 1), pr = us.fed.pres.p === D0 ? 0 : 1; if (y.m === 1 && y.y % 2 === 1 && w.day + 1 === congressStart(w, y.y)) { env = 0.7 * env + r.n(0, 0.03); const sh = 0.5 + env + (y.y % 4 === 3 ? (pr === 0 ? -0.03 : 0.03) : 0); us.fed.hou.forEach((s, i) => flip(s, (i * 271) % 435 < 435 * sh ? 0 : 1, i)); us.fed.sen.forEach((s, i) => { if (i % 3 === ((y.y - 1) / 2) % 3) flip(s, (i * 37) % 100 < 100 * (0.5 + 1.3 * (sh - 0.5)) ? 0 : 1, i); }); us.sv++; w.day++; run('seated', w, 'B:cong'); w.day--; }
      if (y.m === 1 && y.d === 20 && y.y % 4 === 1) { held++; if (r.f() < (held > 1 ? 0.65 : 0.35)) { held = 0; const p = P2[1 - pr]; us.fed.pres.p = p; us.fed.vp.p = p; const a = us.ppl.a.f9P; a.p = p; a.g = 'g'.repeat(7) + pos(us.par[1 - pr].cur[1].pos) + 'ggg'; } run('seated', w, 'VP'); }
      step(w); us.env.ap = 48; if (inShutdown(us)) from ||= us.fed.bud.shut!.from; else if (from) { len.push(w.day - from); from = 0; } if (y.d === 2 && y.m % 6 === 0) assert.deepEqual(own(validate(w)), []); assert.ok(us.fed.msr.length <= CAPS.msr && us.fed.done.length <= CAPS.done);
    } const c = process.cpuUsage(c0); cpu += (c.user + c.system) / 1000; yrs += 60; for (const s of us.x!.congress!.st.slice(1)) (s[1] ? uni : div).push(s[3]); for (const [y] of us.fed.bud.hist) if (y > 2027) fy.add(seed + y); must += counted(us, 'cong.cr') + counted(us, 'cong.approp') + counted(us, 'cong.debt'); msr += counted(us, 'cong.msr');
  }
  const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length); len.sort((a, b) => a - b); t.diagnostic(`törvény/Kongresszus: egységes ${mean(uni).toFixed(2)} (${uni.length}), megosztott ${mean(div).toFixed(2)} (${div.length}); évente ${((msr + must) / yrs).toFixed(1)} jelentős ügy; leállás a pénzügyi évek ${(100 * fy.size / yrs).toFixed(0)}%-ában, hossza ${JSON.stringify(len)}; ${(cpu / yrs).toFixed(1)} ms/év (ellenőrzéssel)`);
  assert.ok(uni.length > 8 && div.length > 8); assert.ok(mean(uni) > mean(div), `${mean(uni)} – ${mean(div)}`); assert.ok(fy.size / yrs > 0.06 && fy.size / yrs < 0.45, String(fy.size / yrs)); assert.ok(len[len.length >> 1] >= 2 && len[len.length >> 1] <= 30 && len.at(-1)! < 150, JSON.stringify(len)); assert.ok((msr + must) / yrs > 6 && (msr + must) / yrs < 15); assert.ok(cpu / yrs < 150);
});

test('azonosság: két futás egyezik, és a menet közben mentett állapot azonosan folytatódik (a teljes láncon, a 2027. évi megalakulással és a határidővel)', () => {
  isolate(null); const go = (cut: boolean): string => { let w = newGame({ seed: 'usa-congress-det', mode: 'observer', country: 'HUN' }); isolate(MODS.filter((m) => m !== 'link' && m !== 'career' && m !== 'sandbox')); initUs(w); for (let i = 0; i < 300; i++) { labStep(w); if (cut && (i === 40 || i === 170)) { w = copy(w); usLoad(w); } } assert.deepEqual(validate(w).filter((v) => v.startsWith('congress')), []); return JSON.stringify(w.us); };
  const a = go(false); assert.equal(go(false), a); assert.equal(go(true), a);
});
