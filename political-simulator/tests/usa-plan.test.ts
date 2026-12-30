/** Körzetbeosztások és a népszámlálási kezdőállapot: a dokumentált beosztások teljessége, a körzetek átfedése, a mandátumelosztás és a 120. Kongresszus beosztásának hatálybalépése. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { dayOf } from '../src/core/calendar.ts';
import { buildRoot } from '../src/usa/init.ts';
import { initUs, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import * as D from '../src/usa/data.ts';
import { encQ } from '../src/usa/cols.ts';
import { enc2 } from '../src/usa/util.ts';
import { stOf } from '../src/usa/office.ts';
import type { UsPlan } from '../src/usa/types.ts';
import { districtPops, faceMap, overlap, planAt, planErrors } from '../src/usa/plan.ts';
import { apportion, nextCensus, popOf } from '../src/usa/census.ts';

setStrict(true);
const world = (seed = 'usa-plan') => newGame({ seed, mode: 'observer', country: 'HUN' });
const N = Array.from({ length: 56 }, (_, i) => (D.seatsByCensus(2020) ?? [])[i] ?? 0);
const old: UsPlan = { y: 2024, base: 1, n: N, by: {} }, cur: UsPlan = { y: 2026, base: 1, n: N, by: {} };
const w0 = world(); buildRoot(w0); const us = w0.us!;

test('mindkét dokumentált beosztás minden lapot pontosan egy körzethez rendel, a körzetek száma a mandátumok száma', () => {
  for (const p of [old, cur]) {
    let faces = 0;
    for (let st = 0; st < 56; st++) {
      const m = faceMap(us, p, st), n = D.facesOf('st', st).length; faces += n;
      assert.equal(m.d1.length, n); assert.equal(m.d2.length, n); assert.equal(m.f2.length, n);
      assert.ok(m.d1.every((d) => d >= 1 && d <= Math.max(1, N[st])), 'körzetszám: ' + D.stInfo(st).usps);
      if (N[st]) assert.equal(new Set(m.d1).size, N[st], D.stInfo(st).usps);
    }
    assert.equal(faces, D.faceCount());
  }
});

test('a dokumentált beosztások népességi eltérése a 2020-as népszámláláson a várt határon belül van', () => {
  let over: string[] = [], max = 0;
  for (const p of [old, cur]) for (let st = 0; st < 56; st++) {
    if (!N[st]) continue;
    const q = districtPops(us, p, st), a = q.reduce((x, y) => x + y, 0) / q.length;
    assert.equal(q.length, N[st]);
    assert.ok(Math.abs(a * q.length - D.stInfo(st).pop20) < 1, 'a körzetek összege a tagállam népessége');
    max = Math.max(max, ...q.map((x) => Math.abs(x / a - 1)));
    if (planErrors(us, p, st, 0.02).length) over.push(D.stInfo(st).usps + p.y);
  }
  // Kalifornia kivétel: ott a beosztás a fogvatartottak lakcím szerint átszámolt népességét egyensúlyozza ki, a lapok a nyers népszámlálásét tartalmazzák (mért legnagyobb eltérés 2,88%)
  assert.deepEqual(over, ['CA2024', 'CA2026']);
  assert.ok(max < 0.03, String(max));
  over = []; for (const p of [old, cur]) over.push(...planErrors(us, p, stOf('CA'), 0.03)); assert.deepEqual(over, []);
});

test('átfedés: változatlan tagállamban azonosság, újrarajzoltban valódi megoszlás', () => {
  const redrawn = new Set(D.midDecadeMaps().map((m) => m.st)), seen = new Set<number>();
  for (let st = 0; st < 56; st++) for (let d = 1; d <= N[st]; d++) {
    const o = overlap(us, old, cur, st, d); let s = 0; for (const [, x] of o) s += x;
    assert.ok(Math.abs(s - 1) < 1e-9); for (let i = 1; i < o.length; i++) assert.ok(o[i][1] <= o[i - 1][1]);
    if (!redrawn.has(st)) assert.deepEqual(o, [[d, 1]], D.stInfo(st).usps + d); else if (o.length > 1) seen.add(st);
  }
  assert.deepEqual([...seen].sort((a, b) => a - b), [...redrawn].sort((a, b) => a - b));
});

test('szimulált beosztás: megosztott lap, hibák jelzése, gyorsítótár csere után, határok nélküli beosztás', () => {
  const st = stOf('NH'), f = D.facesOf('st', st), n = D.faceCount(), of = new Float64Array(n), o2 = new Float64Array(n), fr = new Float64Array(n), src = faceMap(us, cur, st);
  for (let s = 0; s < 56; s++) { const g = D.facesOf('st', s), m = faceMap(us, cur, s); g.forEach((x, i) => { of[x] = m.d1[i]; }); }
  o2[f[0]] = src.d1[0] === 1 ? 2 : 1; fr[f[0]] = 0.25;
  const two = (a: Float64Array): string => Array.from(a, (x) => (x > 0 ? enc2([x]) : '~~')).join('');
  const p: UsPlan = { y: 2032, base: 0, n: N, by: {}, of: two(of), o2: two(o2), fr: encQ('plan.fr', fr) };
  const m = faceMap(us, p, st); assert.equal(m.d2[0], o2[f[0]]); assert.ok(Math.abs(m.f2[0] - 0.25) < 0.01); assert.equal(m.d2[1], 0);
  assert.deepEqual(Array.from(faceMap(us, p, stOf('CA')).d1), Array.from(faceMap(us, cur, stOf('CA')).d1));
  const o = overlap(us, cur, p, st, src.d1[0]); assert.equal(o.length, 2); assert.ok(Math.abs(o[0][1] + o[1][1] - 1) < 1e-9);
  assert.ok(Math.abs(districtPops(us, p, st).reduce((a, b) => a + b, 0) / D.stInfo(st).pop[5] - 1) < 0.01, 'szimulált beosztásnál a folyó népesség számít');
  of[f[1]] = 0; of[f[2]] = 9; p.of = two(of);
  const e = planErrors(us, p, st, 0.5); assert.ok(e.some((x) => x.includes('nem tartozik')) && e.some((x) => x.includes('nagyobb')), e.join('; '));
  const h: UsPlan = { y: 1994, base: 2, n: N, by: {} };
  assert.equal(faceMap(us, h, st).d1.length, 0); assert.deepEqual(overlap(us, h, cur, st, 2), [[2, 1]]); assert.deepEqual(overlap(us, h, cur, st, 3), []); assert.deepEqual(planErrors(us, h, st, 0.01), []);
});

test('az egyenlő arányok módszere visszaadja a 2020-as dokumentált elosztást', () => {
  const pop = D.apportionmentPop(2020) ?? [], want = D.seatsByCensus(2020) ?? [], idx = pop.map((_, i) => i).filter((i) => pop[i] > 0);
  assert.equal(idx.length, 50);
  const got = apportion(idx.map((i) => pop[i]), 435); assert.equal(got.reduce((a, b) => a + b, 0), 435);
  assert.deepEqual(got, idx.map((i) => want[i]));
  assert.deepEqual(apportion([100, 1, 1], 5), [3, 1, 1]); assert.deepEqual(apportion([100, 50, 0], 3, 0), [2, 1, 0]);
  assert.throws(() => apportion([1, 1, 1], 2));
});

test('a népszámlálási kezdőállapot és a 120. Kongresszus beosztásának hatálybalépése', () => {
  const w = world('usa-plan-lab'); initUs(w); const u = w.us!;
  assert.equal(u.geo.cen, 2020); assert.equal(nextCensus(u), 2030); assert.equal(u.geo.cd.y, 2024); assert.equal(u.geo.nx?.cd.y, 2026);
  assert.equal(planAt(u, dayOf(2025, 12, 31)).y, 2024); assert.equal(planAt(u, u.d0).y, 2026);
  assert.equal(u.st.reduce((s, x) => s + x.ev, 0), 538); assert.equal(u.st.reduce((s, x) => s + x.hs, 0), 435);
  assert.equal(u.st[stOf('DC')].ev, 3); assert.equal(u.st[stOf('DC')].hs, 0); assert.equal(u.st[stOf('PR')].ev, 0);
  assert.equal(popOf(u, stOf('GA')), 11355196); assert.ok(u.st.every((x) => x.pop > 0));
  const keys = (): string[] => u.fed.hou.map((s) => `${s.st}-${s.d}`).sort(), k0 = keys(); assert.equal(k0.length, 435);
  const vv = u.vv; while (w.day < dayOf(2027, 1, 4)) labStep(w, { eco: 'flat' });
  assert.equal(u.geo.cd.y, 2026); assert.equal(u.geo.nx, undefined); assert.ok(u.vv > vv);
  assert.deepEqual(keys(), k0);
  const e = u.log.e.filter((x) => x.k === 'redist'); assert.equal(e.length, 1); assert.equal(e[0].src, 'pend'); assert.ok(e[0].t.includes('9 tagállamban'));
  assert.deepEqual(validate(w).filter((x) => /^(census|rules):/.test(x)), []);
});
