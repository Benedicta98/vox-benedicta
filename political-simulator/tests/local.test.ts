/** Önkormányzati választási szabályok: a hivatalos 2024-es eredmények újraszámolása és az adatok következetessége. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { LOCAL, ROWS, COUNTIES, GROUPS, blocOf, isMixed, ring, center, indexOf } from '../src/local/data.ts';
import { councilShape, countySeats, compSeats, countyListSeats, capitalListSeats, capitalRule, localElectionDay, threshold, highestAverages, topN } from '../src/local/rules.ts';
import { iso, parseDay } from '../src/core/calendar.ts';

test('helyi adatok: 3177 település, a mandátumszámok és a testületek összege egyezik a hivatalos létszámmal', () => {
  assert.equal(ROWS.length, 3177); assert.equal(ROWS.filter((r) => r.k === 1).length, 23); assert.equal(ROWS.filter((r) => r.k === 2).length, 25); assert.equal(COUNTIES.length, 20); assert.equal(ROWS.filter(isMixed).length, 166);
  let mayors = 0, short = 0;
  for (const r of ROWS) {
    assert.equal(r.s[0], r.s[1] + r.s[2] || r.s[0]); assert.ok(r.v > 0 && r.p !== undefined && r.p > 0 && r.a !== undefined, r.n);
    const seats = r.b.reduce((a, x) => a + x[1], 0); assert.ok(seats <= r.s[0], `${r.n}: ${seats} > ${r.s[0]}`); if (seats < r.s[0]) short++;
    if (r.pm) { mayors++; assert.ok(r.pm[2] > 0 && r.pm[2] <= r.pm[3] && r.pm[3] <= r.pm[4] && r.pm[4] <= r.v, `${r.n}: polgármesteri szavazatok`); assert.ok(GROUPS[r.pm[1]]); if (r.pm[7] !== undefined) assert.ok(r.pm[7] <= r.pm[2]); assert.ok(!/[A-ZÁÉÍÓÖŐÚÜŰ]{3}/.test(r.pm[0].replace(/^Dr\. /, '')), `név: ${r.pm[0]}`); }
    if (isMixed(r)) { assert.equal(r.w!.length, r.s[1], r.n); assert.equal(r.x!.reduce((a, x) => a + x[2], 0), r.s[2], `${r.n}: kompenzációs mandátumok`); for (const w of r.w!) if (w) { assert.ok(w.c[0][1] >= (w.c[1]?.[1] ?? 0)); assert.ok(w.c.reduce((a, x) => a + x[1], 0) <= w.v); } }
    if (r.l) assert.ok(r.l.reduce((a, x) => a + x[1], 0) <= r.lv!, r.n);
    assert.ok(ring(indexOf(r.m, r.t)).length >= 6); const [lon, lat] = center(indexOf(r.m, r.t)); assert.ok(lon > 16 && lon < 23 && lat > 45.7 && lat < 48.6, r.n);
  }
  assert.equal(mayors, 3159); assert.ok(short < 60, `betöltetlen testületi hely ${short} településen`);
  // köztudott, a hivatalos eredménnyel egyező ellenőrző pontok
  assert.equal(LOCAL.bp.c[0][0], 'Karácsony Gergely'); assert.equal(LOCAL.bp.c[0][2], 371538); assert.equal(LOCAL.bp.c[1][2], 371245);
  const deb = ROWS.find((r) => r.n === 'Debrecen')!, sze = ROWS.find((r) => r.n === 'Szeged')!; assert.equal(blocOf(deb.pm![1]), 'FIDESZ'); assert.equal(sze.pm![0], 'Dr. Botka László');
});
test('kompenzációs listák: mind a 166 vegyes rendszerű településen a hivatalos kiosztás jön ki a töredékszavazatokból', () => {
  let ties = 0, n = 0;
  for (const r of ROWS.filter(isMixed)) { const x = r.x!, res = compSeats(x.map((l) => ({ votes: l[1], orgs: l[3] })), r.s[2]); n++; if (res.tie) { ties++; continue; } assert.deepEqual(res.seats, x.map((l) => l[2]), `${r.n}: ${JSON.stringify(x)}`); }
  assert.equal(n, 166); assert.ok(ties <= 3, `holtverseny: ${ties}`);
});
test('vármegyei közgyűlések és a fővárosi lista: a hivatalos mandátumok d\'Hondt-módszerrel, küszöbbel', () => {
  for (const c of COUNTIES) { const l = c.l.map((x) => ({ votes: x[1], orgs: x[3] })), res = c.m === '01' ? capitalListSeats(l) : countyListSeats(l, c.s); assert.ok(!res.tie, c.n); assert.deepEqual(res.seats, c.l.map((x) => x[2]), c.n); assert.equal(res.seats.reduce((a, x) => a + x, 0), c.s); }
  assert.equal(COUNTIES.find((c) => c.m === '01')!.s, 32); assert.equal(COUNTIES.find((c) => c.m === '14')!.s, 46);
});
test('testületi létszám a lakosságszámból: a törvény lépcsői; a KSH-népességgel a küszöbök közelében térhet el', () => {
  assert.deepEqual(councilShape(100), { size: 2, wards: 0, comp: 0 }); assert.deepEqual(councilShape(101), { size: 4, wards: 0, comp: 0 }); assert.deepEqual(councilShape(1000), { size: 4, wards: 0, comp: 0 }); assert.deepEqual(councilShape(5001), { size: 8, wards: 0, comp: 0 }); assert.deepEqual(councilShape(10001), { size: 11, wards: 8, comp: 3 });
  assert.deepEqual(councilShape(25001), { size: 14, wards: 10, comp: 4 }); assert.deepEqual(councilShape(75001), { size: 20, wards: 14, comp: 6 }); assert.deepEqual(councilShape(135000), { size: 24, wards: 17, comp: 7 }); assert.deepEqual(councilShape(200000), { size: 34, wards: 24, comp: 10 });
  const STEPS = [100, 1000, 5000, 10000, 25000, 50000, 75000, 100000, 110000, 120000, 125000, 130000, 140000, 150000, 160000, 170000, 175000, 180000, 190000, 200000]; let off = 0;
  for (const r of ROWS) { const s = councilShape(r.p!); if (s.size === r.s[0] && s.wards === r.s[1]) continue; off++; assert.ok(STEPS.some((t) => Math.abs(r.p! - t) / t < 0.22 || Math.abs(r.p! - t) <= 45), `${r.n}: ${r.p} lakos, hivatalos ${r.s}, számított ${JSON.stringify(s)}`); }
  assert.ok(off / ROWS.length < 0.05, `eltérés: ${off}`);
  const pop: Record<string, number> = {}; for (const r of ROWS) pop[r.m] = (pop[r.m] ?? 0) + r.p!;
  let exact = 0; for (const c of COUNTIES) if (c.m !== '01') { const k = countySeats(pop[c.m]); assert.ok(Math.abs(k - c.s) <= 1, `${c.n}: ${k} / ${c.s}`); if (k === c.s) exact++; } assert.ok(exact >= 11);
  assert.equal(countySeats(365000), 18); assert.equal(countySeats(640000), 28); assert.equal(countySeats(1340000), 46); assert.equal(countySeats(180000), 15);
});
test('szabályok időben: a főváros 2014–2019 között polgármesterekből, 2024-től listáról; a választás napja', () => {
  assert.equal(capitalRule(parseDay('2019-10-13')), 'mayors'); assert.equal(capitalRule(parseDay('2014-10-12')), 'mayors'); assert.equal(capitalRule(parseDay('2024-06-09')), 'list'); assert.equal(capitalRule(parseDay('2029-06-10')), 'list'); assert.equal(capitalRule(parseDay('2010-10-03')), 'list');
  assert.equal(iso(localElectionDay(2014)!), '2014-10-12'); assert.equal(iso(localElectionDay(2019)!), '2019-10-13'); assert.equal(iso(localElectionDay(2024)!), '2024-06-09'); assert.equal(iso(localElectionDay(2029)!), '2029-06-10'); assert.equal(localElectionDay(2026), null);
  assert.equal(threshold(1), 0.05); assert.equal(threshold(2), 0.1); assert.equal(threshold(4), 0.15);
  assert.deepEqual(highestAverages([100, 80, 30, 20], 8, (k) => k + 1).seats, [4, 3, 1, 0]); assert.deepEqual(highestAverages([340000, 280000, 160000, 60000, 15000], 7, (k) => k + 1).seats, [3, 3, 1, 0, 0]);
  assert.deepEqual(topN([5, 9, 9, 1], 2), [1, 2]); assert.deepEqual(compSeats([{ votes: 96 }, { votes: 4 }], 3).seats, [3, 0]); assert.deepEqual(compSeats([{ votes: 90, orgs: 2 }, { votes: 9, orgs: 2 }, { votes: 1 }], 3).passed, [true, false, false]);
});
