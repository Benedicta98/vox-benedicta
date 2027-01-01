/**
 * Hosszú távú próbajátékok: 10, 25 és 50 szimulált év felügyelet nélkül.
 * Azt ellenőrzik, hogy a politikai világ változatosan és következetesen fejlődik, a gazdasági mutatók a tartományukban maradnak,
 * és a rendszer nem kerül ismétlődő vagy értelmetlen állapotba (választási hurok, kormány nélküli hónapok, árva hivatkozások).
 */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { longRun as play, describe, type LongRun } from '../tools/longrun.ts';

/** A fájl játszmái egyszer futnak le (a játszmát az ország, a hossz és a mag egyértelműen meghatározza): a több játszmát együtt néző elvárás ugyanezekből az eredményekből számol. */
const RUNS = new Map<string, LongRun>();
const longRun = (country: string, years: number, seed: string): LongRun => { const k = `${country}/${years}/${seed}`; let r = RUNS.get(k); if (!r) RUNS.set(k, (r = play(country, years, seed))); return r; };

/** Minden játékra érvényes szabályok. */
function sane(r: LongRun): void {
  const info = '\n' + describe(r);
  assert.deepEqual(r.faults, [], info);
  assert.ok(r.maxPerYear <= 2, 'választási hurok' + info); assert.ok(r.noGov <= 240, 'tartósan nincs működő kormány' + info);
  const n = r.elections.length, exp = r.years / 4; assert.ok(n >= Math.floor(exp) - 1 && n <= exp + 4, `parlamenti választások száma: ${n}` + info);
  // a HUN/vilag2 futásban 79,9% (532/666): a 134 ismétlődésből 57 három uniós hírcím (megakadt csatlakozási folyamat Ukrajnával, Törökországgal és Koszovóval), a tagjelöltek pályája a világ többi részétől függ
  assert.ok(r.titles >= 0.8, 'ismétlődő hírcímek' + info); assert.ok(r.topTitle <= 60, 'egy hírminta túl gyakori' + info);
  for (const e of r.elections) { assert.ok(e.seats > 0.1 && e.seats <= 1 && e.enpv >= 1 && e.enpv < 12 && e.enpp >= 1, info); }
  // A korlát a növekedés elszabadulását figyeli, nem tárhelyi határ (a mentés tömörítve, a böngésző adatbázisába kerül). Minden napló és előzmény felső korlátos.
  // A korlát története: 6 MB a többi ország szereplői nélkül; 8 MB a 196 másik ország szereplőivel; 12 MB azóta, hogy minden országnak teljes pártrendszer-megújulása,
  // alkotmányos rétege és okokkal naplózott intézményi átalakításai vannak (mért értékek: 25 év után 7–8 MB, 50 év után 11,3–11,6 MB, 100 év után 14,7 MB).
  // 14 MB azóta, hogy a pártadat nélküli és az egyetlen párttal induló 52 országban is születhetnek valódi pártok, elnökkel és profillal (HUN/vilag2, 50 év: 11,9 → 12,9 MB; a többlet
  // 72%-a ezekből az országokból jön, ahol a pártok száma 208-ról 371-re nőtt).
  assert.ok(r.saveMb < 14, 'a mentés mérete elszabadult' + info);
  // A pártok társadalmi bázisa és a körzetek közti különbség nem olvadhat el: a hivatalos 2014., 2018. és 2022. évi körzeti eredményekben a pártok listás arányának
  // körzeti logit-szórása 0,23–0,51 (docs/VALASZTOI_MODELL.md, „Területi különbségek"). A javítás előtt ez a mutató a vizsgált játszmában (HUN, vilag2) 24 év után
  // 0,51, 48 év után 0,43 volt: a legerősebb párt a szavazatok 26–32%-ával az egyéni körzetek 90–100%-át vitte el. A mostani modellben az itt futó hét játszma
  // végén 0,92–0,98.
  if (r.years >= 25) assert.ok(r.geo > 0.7 && r.geo < 1.4, 'a körzetek közti különbség eltűnt vagy elszabadult' + info);
}

test('10 év: két játék rendben lefut, a mutatók a tartományukban maradnak', () => {
  for (const s of ['vilag1', 'vilag2']) { const r = longRun('HUN', 10, s); sane(r); assert.ok(Object.keys(r.chron).length >= 6); assert.ok(r.elections.length >= 2); }
});

test('25 év: öt játék öt különböző történet; van kormányváltás és újraválasztás, pártalapítás és megszűnés, és az új pártok súlyt szereznek', () => {
  // Öt véletlenmag. Tizenkét kipróbált játszmában (vilag1…vilag12) a győztes öt választásból 1–4 alkalommal váltott (átlagosan 2,5), a leghosszabb
  // győzelmi sor 2–5 választás volt. A teljes átrendeződés (új párt ad kormányfőt, vagy a kezdő pártok kisebbségbe kerülnek) 25 év alatt a játszmák
  // nagyjából harmadában következik be (tizenkettőből négyben), ezért az nem itt, hanem az 50 éves tesztben követelmény: öt mag közül bármelyik motorváltozás
  // után kieshet az, amelyikben éppen megtörtént. Itt az a követelmény, hogy az új pártok legalább egy játszmában érdemi súlyt szerezzenek.
  const R = ['vilag1', 'vilag2', 'vilag3', 'vilag4', 'vilag7'].map((s) => longRun('HUN', 25, s)); R.forEach(sane);
  for (const r of R) { assert.ok(Object.keys(r.chron).length >= 10, describe(r)); assert.ok((r.chron.split ?? 0) + (r.chron.founded ?? 0) >= 1 && (r.chron.merged ?? 0) + (r.chron.dissolved ?? 0) >= 1, describe(r)); assert.ok((r.chron.byelection ?? 0) >= 5); }
  const all = R.map(describe).join('\n');
  assert.equal(new Set(R.map((r) => r.elections.map((e) => e.win + Math.round(e.seats * 100)).join())).size, R.length, 'a játékok nem egyformák\n' + all);
  // A győztes öt választásból a mostani modellben 0–2 alkalommal vált. A korábbi elvárás (legalább egy játszmában három váltás) abból az időből származik, amikor a
  // kormánypártok a dokumentáltnál sokkal nagyobbat zuhantak (a vezető kormánypárt dokumentált változása választásról választásra: kvartilisek −7,8 / −3,1 / +1,1 pont);
  // a hibát a választói modellben javítottam, az elvárás azóta: legalább egy játszmában többször (legalább kétszer) vált a győztes.
  assert.ok(R.some((r) => r.flips >= 2), 'van, ahol többször vált a győztes\n' + all); assert.ok(R.some((r) => r.streak >= 3), 'van, ahol ugyanaz a párt háromszor nyer egymás után\n' + all); assert.ok(R.some((r) => r.flips < r.elections.length - 1), 'a győztes nem vált minden választáson\n' + all);
  assert.ok(R.some((r) => r.oldShare < 0.9 || r.newLed), 'van, ahol a kezdőnap után alakult pártok a mandátumok legalább tizedét megszerzik\n' + all);
  // (a pártszakadás, a kormányátalakítás és a frakcióváltás ritka esemény, ezért nem ezen az öt játszmán, hanem a fájl végén, az összes játszmán együtt követelmény)
});

test('50 év: a világ fél évszázad után is működik, a pártrendszer átrendeződött, a gazdaság nem szaladt el', () => {
  const r = longRun('HUN', 50, 'vilag2'); sane(r); const info = describe(r);
  // Fél évszázad alatt a pártrendszer átrendeződik: új pártok jelennek meg, és a kezdő pártok a szavazók legalább negyedét elveszítik (vagy új párt ad kormányfőt).
  // Nyolc kipróbált magból (vilag1…vilag8) nyolcban: 14–22 párt, a kezdő pártok szavazataránya az utolsó választáson 31–70%, háromban új párt adott kormányfőt.
  // (Az elvárás korábban a mandátumarányt nézte: 80% alatt. A mandátumarány a győztes körzeti jutalma miatt jóval a szavazatarány felett van – ebben a játszmában 85% a 70%-os
  // szavazataránnyal szemben, a nyolc magból négyben 79–85% –, ezért a küszöb körül a világ többi részének egy-egy eseményén múlt, melyik oldalra esik. A szavazatarány
  // az átrendeződés közvetlen mércéje.)
  assert.ok(r.allParties >= 12 && (r.oldVotes < 0.75 || r.newLed), info);
  assert.ok((r.chron.defect ?? 0) >= 3 && (r.chron.reshuffle ?? 0) + (r.chron.minister ?? 0) >= 10 && (r.chron.byelection ?? 0) >= 15 && (r.chron.leader ?? 0) >= 8, info);
  // Nyolc kipróbált magból (vilag1…vilag8, a 2026. december 30-i motoron) a győztes 11 választásból 1–5 alkalommal váltott (összesen 27/88), a leghosszabb győzelmi sor
  // 3–7 választás, a kormány élén 2–9 váltás volt. Ebben a játszmában a kezdőnapon 19 pontos előnnyel induló párt hét választást nyer egymás után (az első négyet a szavazatok
  // 49–63%-ával), utána kétszer vált a győztes: a tartós fölény lehetséges, de fél évszázad alatt van váltás, és senki sem nyer kilencnél többször egymás után. (Korábban
  // ugyanez a mag tízes győzelmi sort adott úgy, hogy a győztes a szavazatok 26–33%-ával az egyéni körzetek 90–100%-át vitte el: ezt a választói modell területi
  // különbségeinek javítása szüntette meg, lásd docs/VALASZTOI_MODELL.md.)
  assert.ok(r.flips >= 2 && r.leadChanges >= 2 && r.streak <= 9, info);
  assert.ok(r.range.debt[1] < 160 && r.range.infl[1] < 25 && r.range.unemp[1] < 20, info);
});

test('más alkotmányos rendszerben is: 25 német év koalíciós kormányokkal, hibátlan szerkezettel', () => {
  const r = longRun('DEU', 25, 'vilag1'); sane(r); assert.ok(r.elections.every((e) => e.seats < 0.75), describe(r)); assert.ok(r.govs >= 5, describe(r));
});

test('ritka események (pártszakadás, kormányátalakítás, frakcióváltás): a fájl összes játszmájában együtt követelmény', () => {
  // Mért gyakoriság 22 magyar játszmán (vilag1…vilag22, 25 év): 16 szakadás 550 játékévre; legalább egy szakadás a játszmák 41–50%-ában volt (11, illetve 9 játszmában a gyűjtősor
  // egységes meghatározása előtt és után). Öt 25 éves játszmában ezért mintegy 7% eséllyel egy sincs: a követelmény korábban ezen az öt játszmán állt, és egy olyan motorváltozás
  // után bukott meg, amely a szakadások gyakoriságát nem változtatta meg, csak a véletlenfolyamokat tolta el (az öt mag és az 50 éves játszma most egyet sem tartalmaz, a további
  // tizenhárom magból kilenc igen). A szakadás a játszott ország modelljének országtól független folyamata, ezért itt a fájl minden játszmája számít, a német is:
  // egymástól független játszmából (magonként a leghosszabb futás) 175 játékév.
  const R = [...['vilag1', 'vilag3', 'vilag4', 'vilag7'].map((s) => longRun('HUN', 25, s)), longRun('HUN', 50, 'vilag2'), longRun('DEU', 25, 'vilag1')];
  const n = R.reduce((a, r) => a + (r.chron.split ?? 0), 0), years = R.reduce((a, r) => a + r.years, 0);
  assert.equal(years, 175); assert.ok(n >= 1, `egyetlen pártszakadás sem volt ${years} játékév alatt\n` + R.map(describe).join('\n'));
  // Kormányátalakítás: 13 magyar játszmából (25 év) 6-ban volt legalább egy, a dokumentált tisztségviselők megbízatási szabályai előtt és után egyaránt; öt játszmában ezért mintegy 5% eséllyel egy sincs
  // (a követelmény korábban azon az öt játszmán állt, és a véletlenfolyamok eltolódása után bukott meg). Itt is a fájl minden játszmája számít.
  const m = R.reduce((a, r) => a + (r.chron.reshuffle ?? 0), 0); assert.ok(m >= 1, `egyetlen kormányátalakítás sem volt ${years} játékév alatt\n` + R.map(describe).join('\n'));
  // Frakcióváltás: húsz 25 éves magyar játszmában (tíz-tíz a megbízatási szabályok előtt és után) 19, illetve 48 eset volt; a játszmák 40%-ában egy sem, 35%-ában legalább három (az eloszlás ferde:
  // egy-egy játszmában 13 és 20). A korábbi követelmény (az öt játszma egyikében legalább három) ezért mintegy 12% eséllyel a véletlenen bukik; itt az összes játszma együtt számít.
  const f = R.reduce((a, r) => a + (r.chron.defect ?? 0), 0); assert.ok(f >= 3, `${f} frakcióváltás ${years} játékév alatt\n` + R.map(describe).join('\n'));
});
