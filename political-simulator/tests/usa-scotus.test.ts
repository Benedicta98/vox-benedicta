/**
 * A Legfelsőbb Bíróság (src/usa/scotus.ts): a dokumentált összetétel, a napirend korlátai, testületi szintű döntés valós bírók mellett és szavazatarány csupa kitalált bírónál, az összetétel hatása,
 * távozás csak az ülésszak végén, jelölés és megerősítés, létszám- és megbízatási szabályok, következmények, determinizmus, hosszú futás statisztikái.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, ymd } from '../src/core/calendar.ts';
import { initUs } from '../src/usa/index.ts';
import { labRun } from '../src/usa/lab.ts';
import { validate } from '../src/usa/check.ts';
import { isolate, resetQueue, run } from '../src/usa/hooks.ts';
import { setStrict } from '../src/usa/guard.ts';
import { counted, isReal } from '../src/usa/log.ts';
import { create, isFict, person, realLeaves } from '../src/usa/people.ts';
import { CAPS, type UsCase, type UsMeasure, type UsState } from '../src/usa/types.ts';
import { rngFor } from '../src/usa/util.ts';
import { USPS, stOf } from '../src/usa/office.ts';
import { setRule, stRule } from '../src/usa/rules.ts';
import { seat } from '../src/usa/seats.ts';
import { nextDue } from '../src/usa/calendar.ts';
import { measure } from '../src/usa/congress.ts';
import { BODY_NOTE, bench, judge, lastDecision, petition, rulingOf, trust, vacancies } from '../src/usa/scotus.ts';

setStrict(true);
const A = 'USA-0', B = 'USA-1', GUNS = 6, REPRO = 7;
let BASE = '';
/** Friss világ a dokumentált kezdőnapon. */
function world(): World { if (!BASE) { const w = newGame({ seed: 'usa-scotus', mode: 'observer', country: 'HUN' }); initUs(w); BASE = JSON.stringify(w); } return JSON.parse(BASE) as World; }
/** Az állapot ellenőrzése a Bíróság szabályaival (az ugratott naptárú próbavilágokban a többi modul tételei elmaradnak). */
const ok = (w: World, m = ''): void => assert.deepEqual(validate(w).filter((x) => /^(scotus|core:(json|log|people)|people|seats:person)/.test(x)), [], m);
/** Egy esemény csak a Bíróság kezelőivel (ugratott napon a többi modul lépése értelmetlen volna). */
function only(w: World, ev: Parameters<typeof run>[0], key = ''): void { isolate(['scotus']); try { resetQueue(); run(ev, w, key); } finally { isolate(null); } }
/** Csupa kitalált testület beültetése közvetlenül (a teszt kedvéért; valós bíró csak az ülésszak végén távozhat): az első `nB` helyet a B párt, a többit az A párt elnöke töltötte be. */
function plant(w: World, nB: number, n = 9, born = 1980): void {
  const us = w.us!; for (const j of us.fed.sc.j) { const p = us.ppl.a[j.h]; if (p) { delete p.of; delete p.since; } } us.fed.sc.j = [];
  for (let i = 0; i < n; i++) {
    const by = i < nB ? B : A, C = us.par.find((p) => p.id === by)!.cur, cu = rngFor(us, 'teszt', nB + ':' + i).weighted(C, (c) => c.w)!.id, p = create(w, { st: 4, party: by, cu, b: born, key: `J:${i}@t${nB}` })!;
    p.of = 'J:' + i; p.since = w.day - 900; us.fed.sc.j.push({ h: p.id, by, since: w.day - 900, ...(i === 0 ? { cj: 1 as const } : {}) });
  }
  us.sv++;
}
/** Tagállami szabály elleni próbaügy. */
function edge(w: World, st: string, dom: number, pol: number): Omit<UsCase, 'id' | 'd0' | 'due'> { w.us!.st[stOf(st)].pol[dom] = pol; return { k: 'rights', t: 'próbaügy', from: st, dom, dir: pol > w.us!.fed.pol[dom] ? -1 : 1, ref: `st:${st}:${dom}`, why: ['próba 1'] }; }
/** Az összes napirenden lévő ügy eldöntése ma. */
function decideNow(w: World): void { const us = w.us!, y = ymd(w.day).y; for (const c of us.fed.sc.doc) c.due = w.day; us.el.cal = us.el.cal.filter((e) => e[1] !== 'scterm'); only(w, 'due:scterm', String(y)); }

test('összetétel a kezdőnapon: 6–3 a kinevező elnök pártja szerint, valós bírók, üres napirend', () => {
  const w = world(), us = w.us!, b = bench(us);
  assert.deepEqual([b.n, b.lean, b.allFict], [9, 0.3333, false]); assert.ok(us.fed.sc.j.every((j) => isReal(j.h) && j.doc === 1));
  assert.equal(us.fed.sc.doc.length, 0); assert.equal(us.fed.sc.dec.length, 0); assert.deepEqual(vacancies(w), []);
  assert.equal(nextDue(us, 'scterm'), dayOf(2027, 6, 30)); const t = trust(us); assert.ok(t > 0.35 && t < 0.6, 'bizalom ' + t); ok(w);
});

test('napirend: azonos tárgy, korlát, határidő, felfüggesztés', () => {
  const w = world(), us = w.us!, c = petition(w, edge(w, 'TX', GUNS, 0.9))!;
  assert.equal(c.due, dayOf(2027, 6, 30), 'januárban felvett ügy az adott ülésszakban dől el');
  assert.equal(petition(w, edge(w, 'TX', GUNS, 0.9)), null); assert.equal(petition(w, { ...edge(w, 'TX', GUNS, 0.9), k: 'fed', ref: `fs:st:TX:${GUNS}` }), null, 'a hatásköri per ugyanarról a szabályról szól');
  assert.ok(petition(w, { k: 'fed', t: 'hatásköri per', from: 'TX', dom: 5, dir: 1, ref: 'fs:us:5', why: ['próba 1'] })); assert.equal(petition(w, { k: 'reg', t: 'törvény', from: 'US', dom: 5, dir: 1, ref: 'm:x1:0.6', why: ['próba 1'] }), null);
  w.day += 60; const later = petition(w, edge(w, 'CA', GUNS, 0.1))!; assert.equal(later.due, dayOf(2028, 6, 30), 'tavasszal felvett ügy a következő ülésszakra marad');
  const fast = petition(w, { ...edge(w, 'NY', REPRO, 0.1), k: 'elect', due: w.day + 20 })!; assert.equal(fast.due, w.day + 20); assert.ok(us.el.cal.some((e) => e[1] === 'scterm' && e[2] === 'c:' + fast.id));
  for (let i = 0; us.fed.sc.doc.length < CAPS.docket; i++) assert.ok(petition(w, edge(w, USPS[i], REPRO, 0.95)));
  assert.equal(petition(w, edge(w, 'OR', 9, 0.05)), null, 'megtelt napirend'); ok(w);
  assert.throws(() => petition(world(), { ...edge(w, 'OR', 9, 0.05), why: [] }), /ok nélküli/);
  const v = world(); v.us!.on = 0; assert.equal(petition(v, edge(v, 'TX', GUNS, 0.9)), null);
});

test('valós bírók mellett a döntés testületi szintű: nincs szavazatarány, a napló jelzi a modellfeltevést', () => {
  const w = world(), us = w.us!; for (const s of ['TX', 'OK', 'AL', 'ID']) petition(w, edge(w, s, GUNS, 0.9)); for (const s of ['CA', 'NY', 'MA']) petition(w, edge(w, s, GUNS, 0.05));
  const ids = us.fed.sc.doc.map((c) => c.id); decideNow(w); assert.equal(us.fed.sc.doc.length, 0); assert.deepEqual(us.fed.sc.dec.map((d) => d.id), ids);
  for (const d of us.fed.sc.dec) { assert.equal(d.v, undefined); assert.ok(d.why.includes(BODY_NOTE)); const r = rulingOf(us, d.id)!; assert.equal(r.out, d.out); assert.equal(r.fed, d.out); assert.equal(d.out > 0, r.p0 !== r.p1); }
  assert.ok(us.log.e.filter((e) => e.k === 'court.dec').every((e) => !/\d–\d/.test(e.t) && !(e.a ?? []).length));
  assert.equal(lastDecision(us, { ref: `st:MA:${GUNS}` })?.id, ids[6]); assert.equal(lastDecision(us, { k: 'rights' })?.id, ids[6]); assert.equal(lastDecision(us, { k: 'map' }), undefined);
  // azonos tárgy a türelmi időn belül nem kerül vissza
  assert.equal(petition(w, edge(w, 'TX', GUNS, 0.95)), null); w.day += 1100; only(w, 'month'); assert.ok(petition(w, edge(w, 'TX', GUNS, 0.95)) || us.fed.sc.doc.some((c) => c.ref === `st:TX:${GUNS}`));
});

test('csupa kitalált bíró: tárolt szavazatarány; az összetétel eltolja a döntéseket; a szélső szabály a saját oldalán is sérülékenyebb', () => {
  const share = (nB: number, pol: number): number => { const w = world(); plant(w, nB); assert.equal(bench(w.us!).allFict, true); const c = edge(w, 'TX', REPRO, pol); let g = 0; for (let i = 0; i < 400; i++) { const o = judge(w, { ...c, id: 'sc' + i, d0: w.day, due: w.day }); assert.equal(o.v![0] + o.v![1], 9); if (o.out > 0) g++; } return g / 400; };
  const right = [share(1, 0.72), share(5, 0.72), share(8, 0.72)], left = [share(1, 0.28), share(5, 0.28), share(8, 0.28)];
  assert.ok(right[0] > right[1] + 0.03 && right[1] > right[2] + 0.03, 'jobboldali szabály megsemmisítése: ' + right); assert.ok(left[0] < left[1] - 0.03 && left[1] < left[2] - 0.03, 'baloldali szabály megsemmisítése: ' + left);
  assert.ok(share(8, 0.95) > right[2] + 0.05, 'a szélső szabályt a hozzá közel álló testület is gyakrabban semmisíti meg');
  // szavazategyenlőség: a kérelem elbukik
  const w = world(); plant(w, 4, 8); let ties = 0; const c = edge(w, 'TX', REPRO, 0.6); for (let i = 0; i < 300; i++) { const o = judge(w, { ...c, id: 'sc' + i, d0: w.day, due: w.day }); if (o.v![0] === o.v![1]) { ties++; assert.equal(o.out, -1); } } assert.ok(ties > 0);
  plant(w, 6); petition(w, edge(w, 'TX', REPRO, 0.9)); decideNow(w); const d = w.us!.fed.sc.dec[0]; assert.ok(d.v && d.v[0] + d.v[1] === 9); assert.ok(!d.why.includes(BODY_NOTE)); ok(w);
});

test('a testületi szintű számítás ugyanazt az irányt adja, mint az azonos összetételű kitalált testület', () => {
  const f = world(), r = world(); plant(f, 6); for (const [dom, pol] of [[GUNS, 0.85], [GUNS, 0.15], [REPRO, 0.7]]) {
    const c = edge(f, 'TX', dom, pol); edge(r, 'TX', dom, pol); let a = 0, b = 0; for (let i = 0; i < 500; i++) { const x = { ...c, id: 'sc' + i, d0: f.day, due: f.day }; if (judge(f, x).out > 0) a++; const o = judge(r, x); assert.equal(o.v, undefined); if (o.out > 0) b++; }
    assert.ok(Math.abs(a - b) / 500 < 0.15, `${dom}/${pol}: ${a} és ${b}`);
  }
});

test('precedens: a korábbi azonos tárgyú döntés iránya növeli az azonos irányú döntés esélyét', () => {
  const w = world(); plant(w, 5); const c = edge(w, 'TX', REPRO, 0.7), rate = (): number => { let g = 0; for (let i = 0; i < 600; i++) if (judge(w, { ...c, id: 'sc' + i, d0: w.day, due: w.day }).out > 0) g++; return g / 600; };
  const x = w.us!.x!.scotus!; const none = rate(); x.pr[`rights:${REPRO}`] = [w.day, -1]; const pro = rate(); x.pr[`rights:${REPRO}`] = [w.day, 1]; const con = rate(); assert.ok(pro > none + 0.03 && con < none - 0.03, `${con} < ${none} < ${pro}`);
  x.pr[`rights:${REPRO}`] = [w.day - 365 * 60, -1]; assert.ok(Math.abs(rate() - none) < 0.03, 'a régi precedens elhalványul');
});

test('határozatképesség: hat bírónál kevesebb nem dönt, az ügy a következő ülésszakra marad', () => {
  const w = world(), us = w.us!; plant(w, 3, 5); petition(w, edge(w, 'TX', GUNS, 0.9)); w.day = dayOf(2027, 6, 30); us.el.cal = us.el.cal.filter((e) => e[0] > w.day); only(w, 'due:scterm', '2027');
  assert.equal(us.fed.sc.dec.length, 0); assert.equal(us.fed.sc.doc[0].due, dayOf(2028, 6, 30)); assert.ok(us.el.cal.some((e) => e[1] === 'scterm' && e[2] === '2028'));
});

test('új tagállami szavazási szabály: a per a kezdőnapi szabályt állítja vissza; a visszaállítás nem új per tárgya', () => {
  let hit = 0, struck = 0;
  for (let s = 0; s < 12; s++) {
    const w = world(), us = w.us!, st = stOf('GA'); w.day += s * 7; us.st[st].pol[10] = 0.95; const old = stRule(w, st, 'avr'); setRule(w, st, 'avr', Number(old) === 1 ? 0 : 1, ['próba 1']);
    const c = us.fed.sc.doc.find((x) => x.ref?.startsWith('rule:GA:avr')); if (!c) continue; hit++; assert.equal(c.ref, `rule:GA:avr:${old}`); assert.equal(c.dir, Number(old) === 1 ? -1 : 1); decideNow(w);
    const d = us.fed.sc.dec[0]; assert.equal(stRule(w, st, 'avr'), d.out > 0 ? old : 1 - Number(old)); if (d.out > 0) struck++; assert.equal(us.fed.sc.doc.length, 0); ok(w);
  }
  assert.ok(hit >= 2 && hit < 12, `${hit} per 12 szabályváltozásból`); assert.ok(struck <= hit);
});

test('valós bíró csak június 30-án, semlegesen távozhat; kitalált bíró visszavonulása korfüggő', () => {
  // a 12. év utáni ülésszakzáráson (a decisions.md J1 döntése szerint) legalább egy, de nem minden valós bíró távozik: ha az évenkénti esély senkit sem érint, a leghosszabb ideje szolgáló
  const w = world(), us = w.us!, T = us.fed.sc.j.map((j) => j.h); w.day = dayOf(2039, 6, 29); us.el.cal = []; only(w, 'month'); assert.deepEqual(us.fed.sc.j.map((j) => j.h), T);
  w.day++; only(w, 'due:scterm', '2039'); const gone = T.filter((_, i) => !us.fed.sc.j[i].h); assert.ok(gone.length >= 1 && gone.length < 9, `${gone.length} távozó`);
  for (const p of gone) assert.deepEqual(us.ppl.r[p].car.map((s) => s[1]), ['X']); const L = us.log.e.filter((e) => e.k === 'court.seat' || (e.o ?? []).some((o) => o.startsWith('J:'))); assert.ok(L.length >= gone.length && L.every((e) => e.t.startsWith('{p0} távozott hivatalából')));
  const out = (born: number): number => { let n = 0; for (let s = 0; s < 8; s++) { const v = world(); plant(v, 5, 9, born); v.day = dayOf(2030 + s, 6, 30); v.us!.el.cal = []; only(v, 'due:scterm', String(2030 + s)); n += v.us!.fed.sc.j.filter((j) => !j.h).length; } return n; };
  const young = out(1985), old = out(1950); assert.equal(young, 0); assert.ok(old >= 4, 'idős bírók távozása ' + old);
});

test('valós bírák távozása 40 magon: egy napon legfeljebb egy kényszerű távozás, 2027–2038 között évi 0,35–0,60, 2048. június 30-ig mindenki', (t) => {
  let early = 0, forced = 0, most = 0; const base = world();
  for (let s = 0; s < 40; s++) {
    const w = JSON.parse(JSON.stringify({ ...base, us: { ...base.us!, log: { ...base.us!.log, e: [] } } })) as World, us = w.us!; us.seed = 'biro' + s; const by = us.fed.sc.j.map((j) => ({ h: j.h, since: j.since }));
    for (let y = 2027; y <= 2048; y++) {
      w.day = dayOf(y, 6, 30); us.el.cal = []; const sit = us.fed.sc.j.map((j, i) => ({ of: 'J:' + i, h: j.h, since: j.since })).filter((j) => isReal(j.h)), draw = sit.filter((j) => realLeaves(w, j.h, j.of, w.day)).map((j) => j.h);
      only(w, 'due:scterm', String(y)); const out = sit.filter((j) => us.fed.sc.j[Number(j.of.slice(2))].h !== j.h); if (y <= 2038) early += out.length; most = Math.max(most, out.length);
      if (draw.length || y <= 2038) assert.deepEqual(out.map((j) => j.h), draw, `${s}/${y}`); // a sorsolt távozás
      else if (sit.length) { forced++; assert.equal(out.length, 1); assert.equal(out[0].since, Math.min(...sit.map((j) => j.since)), 'a leghosszabb dokumentált szolgálat dönt'); }
    }
    assert.ok(us.fed.sc.j.every((j) => !isReal(j.h)), `${s}: 2048 után is van valós bíró`); assert.equal(new Set(by.map((j) => j.h)).size, 9); assert.equal(us.log.bad, 0);
  }
  const rate = early / 40 / 12; t.diagnostic(`évi távozás 2027–2038: ${rate.toFixed(3)}; kényszerű távozás ${forced}; egy napon legfeljebb ${most}`); assert.ok(rate >= 0.35 && rate <= 0.6, String(rate)); assert.ok(forced > 20);
});

test('jelölés: mindig kitalált személy; megerősítés után hivatalba lép, elutasítás után új jelölés jön', () => {
  const w = world(), us = w.us!; us.fed.sc.j[4] = { h: '', by: '', since: w.day }; us.sv++; only(w, 'seated', 'J:4'); assert.deepEqual(vacancies(w), [{ of: 'J:4', days: 0, tries: 0 }]);
  w.day = dayOf(2027, 2, 1); only(w, 'month'); const x = us.x!.scotus!, n = x.nm['J:4']; assert.ok(n?.p && isFict(n.p) && n.m); const m = measure(us, n.m!)!; assert.deepEqual([m.k, m.nom!.of, m.nom!.p], ['nom', 'J:4', n.p]); assert.equal(person(us, n.p!)!.p, us.fed.pres.p); ok(w);
  const close = (v: World, id: string, res: UsMeasure['res']): void => { const o = measure(v.us!, id)!; o.st = 'done'; o.res = res; o.d1 = v.day; v.us!.fed.msr = v.us!.fed.msr.filter((q) => q !== o); if (!v.us!.fed.done.includes(o)) v.us!.fed.done.push(o); only(v, 'law', id); };
  const v = JSON.parse(JSON.stringify(w)) as World; w.day += 40; close(w, n.m!, 'ok'); assert.equal(us.fed.sc.j[4].h, n.p); assert.equal(us.fed.sc.j[4].by, us.fed.pres.p); assert.equal(x.nm['J:4'], undefined); assert.equal(bench(us).n, 9); assert.equal(bench(us).allFict, false); ok(w);
  v.day += 40; close(v, n.m!, 'no'); const y = v.us!.x!.scotus!.nm['J:4']; assert.deepEqual([y.p, y.tries], [undefined, 1]); assert.equal(v.us!.fed.sc.j[4].h, ''); only(v, 'month'); assert.equal(v.us!.x!.scotus!.nm['J:4'].p, undefined, 'a következő jelölés várat magára');
  v.day += 95; only(v, 'month'); const z = v.us!.x!.scotus!.nm['J:4']; assert.ok(z.p && z.p !== n.p && z.tries === 1); ok(v);
});

test('létszám és megbízatás: a bővítés új helyeket nyit, a szűkítés senkit nem küld el, a határozott idő évente egy kitalált bírót érint', () => {
  const w = world(), us = w.us!; setRule(w, -1, 'scotus.size', 11, ['próba 1']); assert.deepEqual(vacancies(w).map((v) => v.of), ['J:9', 'J:10']);
  w.day += 31; only(w, 'month'); assert.deepEqual(Object.keys(us.x!.scotus!.nm), ['J:9'], 'a helyek egymás után töltődnek be'); const p = us.x!.scotus!.nm['J:9'].p!; seat(w, 'J:9', p, us.fed.pres.p, { by: 'app' }); assert.deepEqual(vacancies(w).map((v) => v.of), ['J:10']); assert.equal(bench(us).n, 10);
  setRule(w, -1, 'scotus.size', 7, ['próba 1']); assert.deepEqual(vacancies(w), []); assert.equal(bench(us).n, 10);
  const v = world(); plant(v, 5); setRule(v, -1, 'sc.term', 18, ['próba 1']); for (const j of v.us!.fed.sc.j) j.since = dayOf(2005, 6, 30); v.us!.fed.sc.j[3].since = dayOf(2001, 6, 30); v.day = dayOf(2027, 6, 30); v.us!.el.cal = []; only(v, 'due:scterm', '2027'); assert.deepEqual(v.us!.fed.sc.j.map((j) => (j.h ? 1 : 0)).join(''), '111011111');
  const r = world(); setRule(r, -1, 'sc.term', 5, ['próba 1']); r.day = dayOf(2028, 6, 30); r.us!.el.cal = []; const q = world(); q.day = r.day; q.us!.el.cal = []; only(r, 'due:scterm', '2028'); only(q, 'due:scterm', '2028'); assert.deepEqual(r.us!.fed.sc.j.map((j) => j.h), q.us!.fed.sc.j.map((j) => j.h), 'valós bíróra a határozott idő nem hat');
});

// ---------------------------------------------------------------- hosszú futás a valódi modulokkal
test('determinizmus: két futás, illetve JSON-körrel megszakított futás azonos', () => {
  const a = world(), b = world(); labRun(a, 1.6); labRun(b, 0.7); const c = JSON.parse(JSON.stringify(b)) as World; while (c.day < a.day) labRun(c, Math.min(0.5, (a.day - c.day) / 365.25)); assert.equal(c.day, a.day); assert.equal(JSON.stringify(c.us!.fed.sc), JSON.stringify(a.us!.fed.sc)); assert.equal(JSON.stringify(c.us!.x!.scotus), JSON.stringify(a.us!.x!.scotus)); 
});

test('32 év: korlátos napirend, valós bíró helyére kitalált, szavazatarány csak kitalált testületnél, kinevezések és döntések aránya', () => {
  const w = world(), us = w.us as UsState; let last = 0, realV = 0, full = 0, months = 0; const T: number[] = [];
  labRun(w, 32, { each: () => {
    const S = us.fed.sc; months++; if (S.j.filter((j) => j.h).length === 9) full++; assert.ok(S.doc.length <= CAPS.docket && S.dec.length <= CAPS.dec); if (S.j.some((j) => isReal(j.h)) && S.dec.some((d) => d.v)) realV++; T.push(trust(us));
    if (months % 12 === 0) { const e = validate(w).filter((x) => x.startsWith('scotus') || x.startsWith('core')); assert.deepEqual(e, []); } last = w.day;
  } });
  assert.ok(last > 0); assert.equal(realV, 0); assert.ok(us.fed.sc.j.every((j) => !isReal(j.h)));
  const app = counted(us, 'sc.app') / 8, dec = counted(us, 'sc.dec') / 32, g = counted(us, 'sc.grant') / Math.max(1, counted(us, 'sc.dec')), n = (k: string): number => counted(us, k);
  const msg = `kinevezés elnöki ciklusonként ${app.toFixed(2)}, döntés évente ${dec.toFixed(1)}, helytadás ${g.toFixed(2)}, tagállami ${n('sc.st.struck')}/${n('sc.st.n')}, szövetségi ${n('sc.us.struck')}/${n('sc.us.n')}, teljes létszám ${(full / months).toFixed(2)}, bizalom ${Math.min(...T).toFixed(2)}–${Math.max(...T).toFixed(2)}`;
  assert.ok(app >= 0.8 && app <= 3, msg); assert.ok(dec >= 1.5 && dec <= 12, msg); assert.ok(g > 0.35 && g < 0.85, msg); assert.ok(n('sc.st.n') > 10 && n('sc.us.n') > 5, msg); assert.ok(full / months > 0.5, msg);
});
