/** Népesség, népszámlálás, mandátumelosztás és körzetrajzolás: a rajzolt beosztások törvényi korlátai, a pártos és a semleges rajzolás különbsége, a teljes tízéves folyamat a választásokig. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { dayOf, ymd } from '../src/core/calendar.ts';
import type { World } from '../src/world/types.ts';
import { initUs, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { isolate, note, type Mod } from '../src/usa/hooks.ts';
import * as D from '../src/usa/data.ts';
import { decQ, encQ, getQ } from '../src/usa/cols.ts';
import { OF, stOf } from '../src/usa/office.ts';
import type { UsPlan } from '../src/usa/types.ts';
import { faceMap, overlap, planAt, planErrors } from '../src/usa/plan.ts';
import { congressStart, electionDay, setRule, stRule } from '../src/usa/rules.ts';
import { holder } from '../src/usa/seats.ts';
import { heldBy, runsAt } from '../src/usa/race.ts';
import { cycleOf } from '../src/usa/elect-federal.ts';
import { dexp, dlog } from '../src/core/dmath.ts';
import { POP_TOL, admitUnit, drawPlan, expectedSeats, mapControl, nextCensus, planIssues, popOf, redraw, shareSeats, skew } from '../src/usa/census.ts';

setStrict(true);
/** A választások és a pártélet nélküli, gyors világ: a népesség, a szabályok, a bíróságok és a körzetrajzolás él. */
const LIGHT: Mod[] = ['rules', 'calendar', 'seats', 'people', 'parties', 'voters', 'census', 'start', 'congress', 'executive', 'scotus', 'states', 'check'];
const world = (seed: string, mods: readonly Mod[] | null = LIGHT): World => { isolate(mods); const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); return w; };
const until = (w: World, day: number, each?: (w: World) => void): void => { while (w.day < day) { labStep(w); each?.(w); } };
const mine = (w: World): string[] => validate(w).filter((x) => x.startsWith('census:'));
/** Egy tagállam rajzolt beosztása az országos oszlopokba téve (a többi lap az 1. körzetben). */
function plan(w: World, st: number, n: number, x: { of: string; o2: string; fr: string }): UsPlan {
  const f = D.facesOf('st', st), a = f[0], c = D.faceCount() - a - f.length, size = w.us!.geo.cd.n.slice(); size[st] = n; assert.equal(x.of.length, 2 * f.length); assert.equal(x.o2.length, 2 * f.length); assert.equal(x.fr.length, f.length);
  return { y: 2032, base: 0, n: size, by: {}, of: 'AB'.repeat(a) + x.of + 'AB'.repeat(c), o2: '~~'.repeat(a) + x.o2 + '~~'.repeat(c), fr: 'A'.repeat(a) + x.fr + 'A'.repeat(c) };
}

test('minden tagállamra, több körzettel és kevesebbel is: népességi egyenlőség, összefüggőség, laponként legfeljebb két körzet', () => {
  const w = world('usa-census-draw'), us = w.us!, top = us.env.top, bad: string[] = [];
  for (let st = 0; st < 51; st++) { const n0 = us.geo.cd.n[st]; if (n0 < 1 || us.st[st].k !== 'state') continue;
    [n0, n0 + 1, Math.max(1, n0 - 1), n0 + 3].forEach((n, i) => { const o = [{ pa: '', bias: 0 }, { pa: top[0], bias: 1 }, { pa: top[1], bias: 1 }, { pa: '', bias: 0 }][i], p = plan(w, st, n, drawPlan(w, st, n, { ...o, key: 'teszt' + i })); bad.push(...planIssues(us, p, st, POP_TOL)); }); }
  assert.deepEqual(bad, []);
  // Puerto Rico tagállamként: elnökválasztási alapérték nélkül is rajzolható
  const pr = stOf('PR'); assert.deepEqual(planIssues(us, plan(w, pr, 4, drawPlan(w, pr, 4, { pa: '', bias: 0, key: 'pr' })), pr), []);
  // az ellenőrző valóban jelez: egy áthelyezett lap megbontja az egyenlőséget vagy az összefüggőséget
  const st = stOf('IA'), x = drawPlan(w, st, 4, { pa: '', bias: 0, key: 'k' }), m = faceMap(us, plan(w, st, 4, x), st), k = m.d1.findIndex((d) => d !== m.d1[0]); assert.ok(planIssues(us, plan(w, st, 4, { ...x, of: x.of.slice(0, 2) + x.of.slice(2).replaceAll(x.of.slice(2 * k, 2 * k + 2), x.of.slice(0, 2)) }), st).length > 0);
});

test('ugyanaz a kulcs ugyanazt a beosztást adja; más kulcs másikat; a rajzolás nem ír az állapotba', () => {
  const w = world('usa-census-key'), a = JSON.stringify(w), st = stOf('OH'), o = { pa: w.us!.env.top[1], bias: 0.8, key: 'a' }, x = drawPlan(w, st, 14, o);
  assert.deepEqual(drawPlan(w, st, 14, o), x); assert.notDeepEqual(drawPlan(w, st, 14, { ...o, key: 'b' }), x); assert.equal(JSON.stringify(w), a);
  assert.deepEqual(drawPlan(JSON.parse(a) as World, st, 14, o), x); assert.throws(() => drawPlan(w, st, 0, o));
});

test('a kiinduló beosztásból a lehető legkevesebb változtatással indul: a körzetek megőrzik a lakosságuk többségét', () => {
  const w = world('usa-census-keep'), us = w.us!; let keep = 0, n = 0;
  for (const id of ['PA', 'WI', 'CO', 'TN', 'MD']) { const st = stOf(id), m = us.geo.cd.n[st], p = plan(w, st, m, drawPlan(w, st, m, { pa: '', bias: 0, key: 'megőriz' })); for (let d = 1; d <= m; d++) { const o = overlap(us, us.geo.nx!.cd, p, st, d); keep += o[0][1]; n++; } }
  assert.ok(keep / n > 0.55, `a régi körzetek legnagyobb része átlagosan ${(keep / n).toFixed(2)}`);
});

test('pártos rajzoló, ellenpárti rajzoló és semleges bizottság ugyanabból az adatból mérhetően eltérő beosztást készít', () => {
  const w = world('usa-census-bias'), us = w.us!, top = us.env.top, S = [0, 0, 0], K = [0, 0, 0]; let order = 0, n = 0;
  for (const id of ['TX', 'FL', 'GA', 'NC', 'OH', 'PA', 'MI', 'IL', 'WI', 'VA', 'NY', 'CA', 'MO', 'AZ', 'IN', 'TN']) { const st = stOf(id), m = us.geo.cd.n[st], s: number[] = [];
    [['', 0], [top[0], 1], [top[1], 1]].forEach(([pa, bias], i) => { const p = plan(w, st, m, drawPlan(w, st, m, { pa: pa as string, bias: bias as number, key: 'pártos' })); s[i] = skew(w, p, st); S[i] += expectedSeats(w, p, st); K[i] += Math.abs(s[i]); }); n++; if (s[1] > s[2] + 0.005) order++; }
  assert.ok(S[1] - S[2] > 8, `várható helyek: ${S.map((x) => x.toFixed(1)).join(' / ')}`); assert.ok(S[1] > S[0] && S[0] > S[2], S.join()); assert.ok(order >= 0.8 * n, `${order}/${n} tagállamban a várt irányú a különbség`);
  assert.ok(K[0] < K[2] && K[0] < K[1] + 0.1, `a semleges térképek torzítása kisebb: ${K.map((x) => x.toFixed(2)).join(' / ')}`);
  // a gyorsított (körzeti rétegből vett) és a lapokból számolt torzítás egyezik
  for (const id of ['TX', 'PA', 'GA']) { const st = stOf(id), p = us.geo.nx!.cd, a = skew(w, p, st), b = skew(w, { ...p, by: {} }, st); assert.equal(p, planAt(us, w.day)); assert.ok(Math.abs(a - b) < 0.01, `${id}: ${a} – ${b}`); }
  assert.equal(skew(w, us.geo.cd, stOf('WY')), 0); assert.equal(skew(w, us.geo.cd, stOf('PR')), 0);
});

test('éves népességlépés: a megyék összege a tagállamé, az oszlopok épek, az országos növekedés az előreszámítás nagyságrendjében', () => {
  const w = world('usa-census-pop'), us = w.us!, p0 = us.st.map((u) => u.pop), z = getQ('cty.pg', encQ('cty.pg', [0]), 0); until(w, dayOf(2037, 1, 2)); const p1 = us.st.map((u) => u.pop), sum = (a: number[]): number => a.reduce((x, y, i) => x + (us.st[i].k === 'terr' ? 0 : y), 0);
  const C = D.countyCols(), g = decQ('cty.pg', us.cty.pg), A = new Float64Array(56), B = new Float64Array(56); for (let c = 0; c < g.length; c++) { const q = C.pop25[c] > 0 ? C.pop25[c] : C.pop20[c]; A[C.st[c]] += q; B[C.st[c]] += q * dexp(g[c] - z); }
  for (let s = 0; s < 56; s++) assert.ok(Math.abs(B[s] / A[s] / (p1[s] / p0[s]) - 1) < 0.002, `${us.st[s].id}: megyék ${(B[s] / A[s]).toFixed(4)}, tagállam ${(p1[s] / p0[s]).toFixed(4)}`);
  const pr = D.projCol('pop'), y0 = D.projYears().y0, want = pr[2036 - y0] / pr[2026 - y0], got = sum(p1) / sum(p0); assert.ok(Math.abs(got - want) < 0.02, `tíz év országos növekedése ${got.toFixed(4)}, a hivatalos előreszámítás szerint ${want.toFixed(4)}`);
  assert.ok(popOf(us, stOf('TX')) / p0[stOf('TX')] > 1.03 && popOf(us, stOf('WV')) < p0[stOf('WV')]); assert.equal(popOf(us, stOf('GU')), p0[stOf('GU')]);
  assert.ok(us.loc.city.some((c) => c.pg > 0.05) && us.loc.city.every((c, i) => Math.abs(c.pg - dlog(p1[D.placeCol('st')[i]] / p0[D.placeCol('st')[i]])) < 0.6), 'a városok növekedése a tagállamukéhoz képest korlátos (a tagállamé a vándorlási vonzerőtől függ)'); const t2 = decQ('t2.pg', us.loc.t2.pg); assert.equal(t2.length, D.placeCount() - D.placeTierCount(1)); assert.ok(t2.every((x) => Math.abs(x) < 0.8)); assert.deepEqual(mine(w), []);
});

test('az újrarajzolás szabályai: tiltó alkotmány, bizottság, egyetlen körzet és folyamatban lévő rajzolás esetén nem kezdeményezhető', () => {
  const w = world('usa-census-mid'), us = w.us!; until(w, dayOf(2027, 2, 2)); const why = ['próba: 1'];
  assert.equal(stRule(w, stOf('NY'), 'red.mid'), 'tb'); for (const id of ['NY', 'TN', 'CA', 'WY', 'AZ', 'DC', 'PR']) assert.equal(redraw(w, stOf(id), 'cd', why), false, id);
  assert.equal(redraw(w, stOf('PA'), 'su', why), false); assert.equal(redraw(w, stOf('NE'), 'sl', why), false);
  assert.equal(redraw(w, stOf('OH'), 'cd', why), true); assert.equal(redraw(w, stOf('OH'), 'cd', why), false); assert.equal(us.geo.rd.length, 1); assert.deepEqual(mine(w), []);
  const st = stOf('OH'), ln = us.geo.cd; while (us.geo.rd.length && w.day < dayOf(2027, 12, 30)) labStep(w); assert.equal(us.geo.cd, ln); const nx = us.geo.nx!; assert.equal(nx.cd.y, 2028); assert.equal(nx.from, dayOf(2028, 1, 1)); assert.equal(nx.cd.by[st][2], 2027); assert.deepEqual(planIssues(us, nx.cd, st), []);
  // a többi tagállam beosztása lapról lapra változatlan
  for (const id of ['TX', 'MI', 'DC', 'PR']) assert.deepEqual(faceMap(us, nx.cd, stOf(id)).d1, faceMap(us, ln, stOf(id)).d1); assert.equal(us.st.reduce((s, u) => s + u.hs, 0), 435);
  const e = us.log.e.filter((x) => x.k === 'redist' && x.u === 'OH'); assert.ok(e.length >= 1); assert.ok(e.at(-1)!.why.length >= 2 && e.at(-1)!.fx!.length === 2);
});

test('a térképről döntő erő: egységes pártirányítás, felülbírálható vétó, megosztott kormányzás', () => {
  const w = world('usa-census-control'), us = w.us!, st = stOf('GA'), u = us.st[st], [A, B] = us.env.top, ch = us.par.find((p) => p.id === B)!.ch;
  for (const c of u.leg) { c.ctl = [B]; c.m = { [ch]: Math.ceil(0.6 * c.n) }; } u.off.G.p = B; assert.deepEqual(mapControl(w, st), { p: B, ov: false });
  u.off.G.p = A; assert.equal(mapControl(w, st).p, ''); for (const c of u.leg) c.m = { [ch]: Math.ceil(0.7 * c.n) }; assert.deepEqual(mapControl(w, st), { p: B, ov: true }); u.leg[0].ctl = [A]; assert.equal(mapControl(w, st).p, '');
});

test('bírósági döntés: a megsemmisített térkép helyett a bíróság rajzol, a következő még előkészíthető választásra', () => {
  const w = world('usa-census-court'), us = w.us!, st = stOf('TX'); until(w, dayOf(2027, 6, 1)); const id = 'proba', put = (key: string, out: 1 | -1): void => { us.x!.census!.su[key] = st; us.fed.sc.dec.push({ d: w.day, id: key, k: 'map', t: 'próba', out, why: ['1'], fx: [] }); note(w, 'ruling', key); };
  put('elutasított', -1); assert.equal(us.geo.rd.length, 0); put(id, 1); assert.deepEqual(Object.keys(us.x!.census!.su), []); assert.equal(us.geo.rd.length, 1); assert.equal(us.geo.rd[0].a, 'J');
  until(w, us.geo.rd[0].due); assert.equal(us.geo.rd.length, 0); const p = us.geo.nx!.cd; assert.equal(p.by[st][0], 'J'); assert.equal(p.y, 2028); assert.deepEqual(planIssues(us, p, st), []);
  // a választás évében a már elfogadott térkép helyébe új csak a rá következő választásra léphet
  until(w, dayOf(2028, 3, 1)); const of = us.geo.nx!.cd.of; put('késői', 1); const due = us.geo.rd[0].due; assert.ok(due > dayOf(2029, 1, 3)); until(w, dayOf(2028, 12, 1)); assert.equal(us.geo.nx!.cd.of, of); until(w, due); assert.equal(us.geo.nx!.cd.y, 2030); assert.deepEqual(mine(w), []);
});

test('új tagállam ideiglenes helye, majd részvétele az elosztásban; a Ház létszámának változása új elosztást hoz', () => {
  const w = world('usa-census-admit'), us = w.us!, st = stOf('PR'); until(w, dayOf(2027, 3, 1)); admitUnit(w, st); us.st[st].k = 'state'; assert.equal(us.fed.hou.length, 436); assert.equal(us.st[st].ev, 3); assert.equal(us.geo.cd.n[st], 1); assert.deepEqual(mine(w), []);
  const got = shareSeats(w); assert.equal(got.reduce((a, b) => a + b, 0), 435); assert.equal(got[st], 4); assert.ok(got.every((n, i) => (us.st[i].k === 'state' ? n >= 1 : n === 0)));
  setRule(w, -1, 'house.size', 500, ['próba: 1']); until(w, dayOf(2027, 12, 31)); const p = us.geo.nx!.cd; assert.equal(p.y, 2028); assert.equal(p.n.reduce((a, b) => a + b, 0), 500); assert.equal(us.geo.rd.length, 0);
  const bad: string[] = []; us.st.forEach((u, i) => { if (u.k === 'state' && p.by[i]?.[2] === 2027) bad.push(...planIssues(us, p, i)); }); assert.deepEqual(bad, []); until(w, dayOf(2029, 1, 4)); assert.equal(us.fed.hou.length, 500); assert.equal(us.st[st].hs, p.n[st]); assert.equal(us.st[st].ev, p.n[st] + 2); assert.deepEqual(mine(w), []);
});

test('a teljes évtizedes folyamat költsége: az éves lépés és egy népszámlálás minden rajzolása a kereten belül', () => {
  const w = world('usa-census-cost'); until(w, dayOf(2031, 1, 5)); const cpu = (): number => { const c = process.cpuUsage(); return (c.user + c.system) / 1000; }, one = (): number => {
    const c = structuredClone(w); c.us!.el.cal = c.us!.el.cal.filter((d) => d[1] === 'apport' || d[1] === 'redist'); isolate(['census', 'check']); const a = performance.now(), b = cpu(); while (c.day < dayOf(2031, 12, 30)) labStep(c, { eco: 'flat' }); const t = Math.min(performance.now() - a, cpu() - b); assert.equal(c.us!.geo.nx!.cd.n.reduce((x, y) => x + y, 0), 435); return t; };
  one(); const t = Math.min(one(), one()); isolate(LIGHT); assert.ok(t < 900, `egy évtized rajzolásai ${t.toFixed(0)} ms (keret: 600 ms bemelegedve, terhelt gépen másfélszeres türéssel)`);
});

test('a folyamat közben mentett és visszatöltött világ azonosan folytatódik', () => {
  const w = world('usa-census-json'); until(w, dayOf(2031, 5, 10)); assert.ok(w.us!.geo.rd.length > 20); assert.ok(w.us!.geo.nx); assert.deepEqual(mine(w), []); const c = JSON.parse(JSON.stringify(w)) as World; until(w, dayOf(2032, 1, 3)); until(c, dayOf(2032, 1, 3)); assert.equal(JSON.stringify(c.us), JSON.stringify(w.us)); assert.deepEqual(mine(w), []);
});

test('népszámlálás 2030-ban, elosztás, rajzolás 2031-ben, választás 2032-ben a szimulált beosztás szerint, új Ház és elektorszámok 2033-ban', () => {
  const w = world('usa-census-e2e', null), us = w.us!; assert.equal(nextCensus(us), 2030); const bad: string[] = [], sim: string[] = []; let rd = 0, n0 = us.st.map((u) => u.hs);
  const step = (): void => { const t = ymd(w.day), g = us.geo; rd = Math.max(rd, g.rd.length); if (g.nx && g.nx.cd.base === 0) for (const s of Object.keys(g.nx.cd.by)) { const st = Number(s), k = `${g.nx.cd.y}/${s}/${g.nx.cd.by[st].join()}`; if (g.nx.cd.by[st][2] === t.y && !sim.includes(k)) { sim.push(k); bad.push(...planIssues(us, g.nx.cd, st)); } } if (t.d === 1 || (t.m === 11 && t.d < 12)) bad.push(...validate(w)); };
  until(w, dayOf(2030, 4, 2), step); assert.equal(us.geo.cen, 2030); us.st.forEach((u, i) => { if (u.k === 'state') assert.ok(Math.abs(us.geo.cp[i] / u.pop - 1) < 0.01, u.id); }); assert.equal(us.st[0].hsN, undefined);
  until(w, dayOf(2031, 1, 12), step); const N = us.st.map((u) => u.hsN ?? 0); assert.equal(N.reduce((a, b) => a + b, 0), 435); assert.ok(N[stOf('TX')] > n0[stOf('TX')] && N[stOf('CA')] < n0[stOf('CA')], 'a dokumentált növekedés iránya'); us.st.forEach((u, i) => { if (u.k === 'state') { assert.ok(N[i] >= 1); assert.equal(u.evN, N[i] + 2); assert.equal(u.hs, n0[i]); } });
  until(w, dayOf(2032, 1, 2), step); const nx = us.geo.nx!; assert.equal(nx.cd.y, 2032); assert.equal(nx.from, dayOf(2032, 1, 1)); assert.deepEqual(nx.cd.n, N); assert.equal(planAt(us, w.day), nx.cd); assert.ok(rd > 50); assert.ok(us.st.some((u) => u.leg.some((c) => c.ln && c.ln.length > 0)));
  // összevont körzet: minden hivatalban lévő maga dönt az indulásról, és két induló hivatalban lévő találkozása mindig követett verseny
  const E = electionDay(2032); let merged = 0, met = 0; us.st.forEach((_, st) => { for (let d = 1; d <= N[st]; d++) {
    const of = OF.house(st, d), H = heldBy(us, of, E); if (H.length < 2) continue; merged++; const go = H.filter((x) => runsAt(w, x, of, E)).map((x) => holder(us, x)!.h).sort(), r = us.el.races.find((x) => x.of === of && x.sp !== 1);
    if (go.length > 1) { met++; assert.ok(r, `${of}: két induló hivatalban lévő követett verseny nélkül`); } if (r && go.every((x) => !x.startsWith('~'))) assert.deepEqual(r.c.filter((c) => c.inc && c.out === undefined).map((c) => c.p).sort(), go, of); if (r) assert.equal(r.open === 1, go.length === 0, of);
  } }); assert.ok(merged >= 5 && met >= 1, `${merged} összevont körzet, ${met} találkozás`);
  for (const u of us.st) for (const c of u.leg) if (c.ln) { const q = decQ('ch.ln', c.ln); let m = 0; for (const x of q) m += x / q.length; assert.ok(Math.abs(m) < 0.03, `${u.id}/${c.k}: az eltolások átlaga ${m}`); }
  until(w, dayOf(2032, 11, 10), step); const cy = cycleOf(us, 2032)!; assert.equal(Object.values(cy.h!).reduce((a, b) => a + b, 0), 435); assert.equal(Object.values(cy.ev!).reduce((a, b) => a + b, 0), 538); const elect = new Set(us.nx.filter((e) => e.of.startsWith('H:')).map((e) => e.of));
  N.forEach((n, st) => { for (let d = 1; d <= n; d++) if (!elect.has(OF.house(st, d))) assert.ok(us.el.races.some((r) => r.of === OF.house(st, d)), 'nincs megválasztott: ' + OF.house(st, d)); if (n) assert.ok(!elect.has(OF.house(st, n + 1))); });
  until(w, congressStart(w, 2033), step); assert.equal(us.geo.nx, undefined); assert.equal(us.geo.cd.y, 2032); assert.deepEqual(us.st.map((u) => u.hs), N); assert.deepEqual(us.fed.hou.map((s) => `${s.st}-${s.d}`), N.flatMap((n, st) => Array.from({ length: n }, (_, i) => `${st}-${i + 1}`))); us.st.forEach((u, i) => { if (u.k === 'state') assert.equal(u.ev, N[i] + 2); assert.equal(u.hsN, undefined); });
  assert.ok(us.fed.hou.filter((s) => s.h).length > 425); assert.ok(sim.length >= 40); assert.deepEqual(bad, []); assert.deepEqual(planErrors(us, us.geo.cd, stOf('TX'), 0.06), []);
  const L = us.log.e.filter((e) => e.k === 'census'); assert.ok(L.length >= 2 && L.every((e) => e.why.length >= 2 && e.why.every((x) => /\d/.test(x))));
});
