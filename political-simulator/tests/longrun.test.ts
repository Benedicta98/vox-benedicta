/**
 * Hosszú távú próbajátékok: 10, 25 és 50 szimulált év felügyelet nélkül.
 * Azt ellenőrzik, hogy a politikai világ változatosan és következetesen fejlődik, a gazdasági mutatók a tartományukban maradnak,
 * és a rendszer nem kerül ismétlődő vagy értelmetlen állapotba (választási hurok, kormány nélküli hónapok, árva hivatkozások).
 */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { longRun, describe, type LongRun } from '../tools/longrun.ts';

/** Minden játékra érvényes szabályok. */
function sane(r: LongRun): void {
  const info = '\n' + describe(r);
  assert.deepEqual(r.faults, [], info);
  assert.ok(r.maxPerYear <= 2, 'választási hurok' + info); assert.ok(r.noGov <= 240, 'tartósan nincs működő kormány' + info);
  const n = r.elections.length, exp = r.years / 4; assert.ok(n >= Math.floor(exp) - 1 && n <= exp + 4, `parlamenti választások száma: ${n}` + info);
  assert.ok(r.titles >= 0.8, 'ismétlődő hírcímek' + info); assert.ok(r.topTitle <= 60, 'egy hírminta túl gyakori' + info);
  for (const e of r.elections) { assert.ok(e.seats > 0.1 && e.seats <= 1 && e.enpv >= 1 && e.enpv < 12 && e.enpp >= 1, info); }
  assert.ok(r.saveMb < 6, 'a mentés mérete elszabadult' + info);
}

test('10 év: két játék rendben lefut, a mutatók a tartományukban maradnak', () => {
  for (const s of ['vilag1', 'vilag2']) { const r = longRun('HUN', 10, s); sane(r); assert.ok(Object.keys(r.chron).length >= 6); assert.ok(r.elections.length >= 2); }
});

test('25 év: négy játék négy különböző történet; van kormányváltás és újraválasztás, pártszakadás és megszűnés, és a pártrendszer át is alakulhat', () => {
  const R = ['vilag1', 'vilag2', 'vilag3', 'vilag4'].map((s) => longRun('HUN', 25, s)); R.forEach(sane);
  for (const r of R) { assert.ok(Object.keys(r.chron).length >= 10, describe(r)); assert.ok((r.chron.split ?? 0) + (r.chron.founded ?? 0) >= 1 && (r.chron.merged ?? 0) + (r.chron.dissolved ?? 0) >= 1, describe(r)); assert.ok((r.chron.byelection ?? 0) >= 5); }
  const all = R.map(describe).join('\n');
  assert.equal(new Set(R.map((r) => r.elections.map((e) => e.win + Math.round(e.seats * 100)).join())).size, R.length, 'a játékok nem egyformák\n' + all);
  assert.ok(R.some((r) => r.flips >= 3), 'van, ahol többször vált a győztes\n' + all); assert.ok(R.some((r) => r.streak >= 2), 'van, ahol a kormányt újraválasztják\n' + all);
  assert.ok(R.some((r) => r.oldShare < 0.5 || r.newLed), 'van, ahol a kezdő pártok kisebbségbe kerülnek, vagy új párt ad kormányfőt\n' + all);
  assert.ok(R.some((r) => (r.chron.split ?? 0) >= 1) && R.some((r) => (r.chron.defect ?? 0) >= 3) && R.some((r) => (r.chron.reshuffle ?? 0) >= 1), all);
});

test('50 év: a világ fél évszázad után is működik, a pártrendszer átrendeződött, a gazdaság nem szaladt el', () => {
  const r = longRun('HUN', 50, 'vilag2'); sane(r); const info = describe(r);
  assert.ok(r.allParties >= 12 && r.oldShare < 0.95, info); assert.ok(Object.keys(r.chron).length >= 13, info);
  assert.ok((r.chron.defect ?? 0) >= 3 && (r.chron.reshuffle ?? 0) + (r.chron.minister ?? 0) >= 10 && (r.chron.byelection ?? 0) >= 15 && (r.chron.leader ?? 0) >= 8, info);
  assert.ok(r.flips >= 4 && r.streak <= 9, info);
  assert.ok(r.range.debt[1] < 160 && r.range.infl[1] < 25 && r.range.unemp[1] < 20, info);
});

test('más alkotmányos rendszerben is: 25 német év koalíciós kormányokkal, hibátlan szerkezettel', () => {
  const r = longRun('DEU', 25, 'vilag1'); sane(r); assert.ok(r.elections.every((e) => e.seats < 0.75), describe(r)); assert.ok(r.govs >= 5, describe(r));
});
