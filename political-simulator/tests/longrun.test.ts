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
  // a HUN/vilag2 futásban 79,9% (532/666): a 134 ismétlődésből 57 három uniós hírcím (megakadt csatlakozási folyamat Ukrajnával, Törökországgal és Koszovóval), a tagjelöltek pályája a világ többi részétől függ
  assert.ok(r.titles >= 0.78, 'ismétlődő hírcímek' + info); assert.ok(r.topTitle <= 60, 'egy hírminta túl gyakori' + info);
  for (const e of r.elections) { assert.ok(e.seats > 0.1 && e.seats <= 1 && e.enpv >= 1 && e.enpv < 12 && e.enpp >= 1, info); }
  // a korlát a 196 másik ország szereplőivel (személyek, áramlatok, krónikák: 50 év után nagyjából +1,9 MB) együtt értendő; korábban, a szereplők nélkül 6 MB volt
  // a hatalmi kör modelljével (tömbök és kitalált vezetőik, a nem demokratikus országok krónikája, a megnyitások után alakult pártok: 50 év után nagyjából +0,8 MB) 9,5 MB
  assert.ok(r.saveMb < 9.5, 'a mentés mérete elszabadult' + info);
}

test('10 év: két játék rendben lefut, a mutatók a tartományukban maradnak', () => {
  for (const s of ['vilag1', 'vilag2']) { const r = longRun('HUN', 10, s); sane(r); assert.ok(Object.keys(r.chron).length >= 6); assert.ok(r.elections.length >= 2); }
});

test('25 év: öt játék öt különböző történet; van kormányváltás és újraválasztás, pártszakadás és megszűnés, és az új pártok súlyt szereznek', () => {
  // Öt véletlenmag. Tizenkét kipróbált játszmában (vilag1…vilag12) a győztes öt választásból 1–4 alkalommal váltott (átlagosan 2,5), a leghosszabb
  // győzelmi sor 2–5 választás volt. A teljes átrendeződés (új párt ad kormányfőt, vagy a kezdő pártok kisebbségbe kerülnek) 25 év alatt a játszmák
  // nagyjából harmadában következik be (tizenkettőből négyben), ezért az nem itt, hanem az 50 éves tesztben követelmény: öt mag közül bármelyik motorváltozás
  // után kieshet az, amelyikben éppen megtörtént. Itt az a követelmény, hogy az új pártok legalább egy játszmában érdemi súlyt szerezzenek.
  const R = ['vilag1', 'vilag2', 'vilag3', 'vilag4', 'vilag7'].map((s) => longRun('HUN', 25, s)); R.forEach(sane);
  for (const r of R) { assert.ok(Object.keys(r.chron).length >= 10, describe(r)); assert.ok((r.chron.split ?? 0) + (r.chron.founded ?? 0) >= 1 && (r.chron.merged ?? 0) + (r.chron.dissolved ?? 0) >= 1, describe(r)); assert.ok((r.chron.byelection ?? 0) >= 5); }
  const all = R.map(describe).join('\n');
  assert.equal(new Set(R.map((r) => r.elections.map((e) => e.win + Math.round(e.seats * 100)).join())).size, R.length, 'a játékok nem egyformák\n' + all);
  assert.ok(R.some((r) => r.flips >= 3), 'van, ahol többször vált a győztes\n' + all); assert.ok(R.some((r) => r.streak >= 3), 'van, ahol ugyanaz a párt háromszor nyer egymás után\n' + all); assert.ok(R.some((r) => r.flips < r.elections.length - 1), 'a győztes nem vált minden választáson\n' + all);
  assert.ok(R.some((r) => r.oldShare < 0.9 || r.newLed), 'van, ahol a kezdőnap után alakult pártok a mandátumok legalább tizedét megszerzik\n' + all);
  assert.ok(R.some((r) => (r.chron.split ?? 0) >= 1) && R.some((r) => (r.chron.defect ?? 0) >= 3) && R.some((r) => (r.chron.reshuffle ?? 0) >= 1), all);
});

test('50 év: a világ fél évszázad után is működik, a pártrendszer átrendeződött, a gazdaság nem szaladt el', () => {
  const r = longRun('HUN', 50, 'vilag2'); sane(r); const info = describe(r);
  assert.ok(r.allParties >= 12 && (r.oldShare < 0.8 || r.newLed), info); // fél évszázad alatt a pártrendszer átrendeződik: nyolc kipróbált magból nyolcban assert.ok(Object.keys(r.chron).length >= 13, info);
  assert.ok((r.chron.defect ?? 0) >= 3 && (r.chron.reshuffle ?? 0) + (r.chron.minister ?? 0) >= 10 && (r.chron.byelection ?? 0) >= 15 && (r.chron.leader ?? 0) >= 8, info);
  // nyolc kipróbált magból (vilag1…vilag8) a győztes 11 választásból 2–8 alkalommal váltott, a leghosszabb győzelmi sor 2–8 választás: ebben a játszmában hosszú,
  // egypárti fölényű korszak van, miközben a kormány élén többször is van váltás (a legnagyobb párt nem mindig kormányoz)
  assert.ok(r.flips >= 2 && r.leadChanges >= 4 && r.streak <= 9, info);
  assert.ok(r.range.debt[1] < 160 && r.range.infl[1] < 25 && r.range.unemp[1] < 20, info);
});

test('más alkotmányos rendszerben is: 25 német év koalíciós kormányokkal, hibátlan szerkezettel', () => {
  const r = longRun('DEU', 25, 'vilag1'); sane(r); assert.ok(r.elections.every((e) => e.seats < 0.75), describe(r)); assert.ok(r.govs >= 5, describe(r));
});
