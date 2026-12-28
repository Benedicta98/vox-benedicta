# Választási elemző üzemmód

Első működő prototípus. A játéktól elkülönített üzemmód, amely a magyar országgyűlési választások hivatalos
eredményein futtat statisztikai modellt: körzeti eredményt és mandátumszámot számol megadott országos arányokból,
a bizonytalanságot Monte Carlo-szimulációval mutatja meg, és a modellt korábbi választásokon visszaméri.

**Ez nem előrejelzés.** A modell azt mutatja meg, mi következne a megadott feltevésekből; azt nem, hogy mi fog
történni. A program nem tartalmaz közvélemény-kutatási adatot, egyéni választókról semmit nem tud, és csak
összesített, nyilvános, hivatalos adatot használ. Egyik pártot sem részesíti előnyben: minden lista ugyanazon a
számításon megy át, a színek a játék meglévő pártszínei.

**A játék kitalált világa ide nem jut el.** A `src/forecast` modul semmit nem importál a játékból, nem olvas
játékállapotot, és a kezdőlapról úgy nyílik meg, hogy játékvilág nem jön létre. Ezt teszt ellenőrzi (lásd 9. pont).

## 1. Kipróbálás

Felület: `npm run build`, majd a `dist/index.html` megnyitása → a kezdőlapon **Elemző üzemmód**. Hat lap:

| Lap | Mit tartalmaz |
| --- | --- |
| Adatok | a kiinduló választás kiválasztása (2014, 2018, 2022, 2026), a hivatalos adat összefoglalója, ellenőrzés, források |
| Kutatások | kutatások bevitele (CSV vagy JSON, beillesztve vagy fájlból), hibaüzenetek, súlyozott átlag, beírás a feltevések közé |
| Feltevések | országos arányok pártonként, inga típusa, új párt, közös jelöltek és közös lista átszavazási aránnyal, részvétel, levélszavazat, bizonytalanság |
| Eredmény | mandátumsávok (medián, 5–95 %), többség és kétharmad aránya, legnagyobb frakció, listák, a legszorosabb körzetek (vagy mind a 106), a feltevések felsorolása |
| Visszamérés | 2014 → 2018 (két változat) és 2018 → 2022: találatok, mandátumeltérés, körzeti hibák, a tévedések listája, a körzeti eltérés becslése, a sáv ellenőrzése |
| Összehasonlítás | legfeljebb hat változat egymás mellett (párt ±x pont, két párt közös listája, részvétel), mindegyik saját Monte Carlo-eredménnyel |

Parancssor (a `political-simulator` mappából):

```
node tools/forecast.ts adat                      # a betöltött választások és az ellenőrzés
node tools/forecast.ts visszameres [--md]        # visszamérés, kalibráció, a sáv ellenőrzése
node tools/forecast.ts sablon --alap 2026        # üres kutatási táblázat (csak fejléc)
node tools/forecast.ts futtat --alap 2022 --arany FIDESZ=46,EGYSEG=42 --futas 2000 --mag 1
node tools/forecast.ts futtat --alap 2026 --kutatas sajat.csv --sokasag "biztos szavazó pártválasztók" --felezes 14
node tools/forecast.ts futtat --alap 2018 --kozosjelolt MSZP+DK:0.9 --kozoslista LMP+MOMENTUM:0.8 --json
```

Tesztek: `node --test --test-reporter=dot tests/forecast.test.ts` (17 teszt).
Az adatfájlok újraépítése: `NODE_USE_ENV_PROXY=1 node tools/data/hu-elections.mjs <gyorsítótár-mappa> [évek]`.

## 2. Adatok

Minden választási adat a Nemzeti Választási Irodától (NVI) származik, a `tools/data/hu-elections.mjs` tölti le és
alakítja át. Az eredmény: `data/hu/ogy-2014.json`, `ogy-2018.json`, `ogy-2022.json`, `ogy-2026.json`. Lekérdezés napja:
2026-12-28 (a fájlok `retrieved` mezője). Kézzel beírt szám nincs bennük.

| Év | Forrás | Körzeti egyéni szavazat | Körzeti listás szavazat | Országos lista, levél, nemzetiségi | Hivatalos mandátum |
| --- | --- | --- | --- | --- | --- |
| 2014 | feldolgozható adatcsomag (szavazóköri jegyzőkönyvek, CSV) + a 2014-es eredményoldalak | van (a szavazókörök összege) | van | van (a nemzetiségi listák a határszámítás oldaláról) | mandátumösszesítő oldal |
| 2018 | feldolgozható adatcsomag (eredményjegyzőkönyvek és szavazóköri jegyzőkönyvek, CSV) | van | van | van | az országos listás eredményjegyzőkönyv és a győztesek jelölése |
| 2022 | a választási eredményoldal adatfájljai (JSON) + a feldolgozható adatcsomag szavazóköri listás táblája (XLSX) | van | van | van | van |
| 2026 | a választási eredményoldal adatfájljai (JSON) | van | **hiányzik** | van | van |

Egy adatfájl tartalma: forrás és URL-ek, a szavazás napja, a választókerületi beosztás jele, választópolgárok és
érvényes szavazatok, minden országos lista (belföldi és levélszavazat külön, a listát állító pártok száma), a
nemzetiségi listák, körzetenként a jelölő szervezetek egyéni szavazatai és – ahol van – a listás szavazatok, végül a
hivatalos mandátumok, határszámok és töredékszavazatok.

**Ellenőrzés (teszt is).** A betöltött szavazatokból a mandátumszámítás mind a négy választásnál pontosan a hivatalos
eredményt adja: egyéni, listás és összes mandátum, a kedvezményes kvóta, 2018-tól a töredékszavazatok hivatalos
összege is. A körzetek egyéni szavazatainak összege megegyezik az érvényes szavazatok számával, a körzeti listás
szavazatok összege pártonként az országos belföldi szavazattal.

| Év | Egyéni mandátumok | Listás mandátumok |
| --- | --- | --- |
| 2014 | Fidesz–KDNP 96, MSZP–Együtt–DK–PM–MLP 10 | Fidesz–KDNP 37, MSZP–Együtt–DK–PM–MLP 28, Jobbik 23, LMP 5 |
| 2018 | Fidesz–KDNP 91, MSZP–Párbeszéd 8, DK 3, Jobbik 1, LMP 1, Együtt 1, független 1 | Fidesz–KDNP 42, Jobbik 25, MSZP–Párbeszéd 12, LMP 7, DK 6, nemzetiségi lista (Magyarországi Németek Országos Önkormányzata) 1 |
| 2022 | Fidesz–KDNP 87, DK–Jobbik–Momentum–MSZP–LMP–Párbeszéd 19 | Fidesz–KDNP 48, közös lista 38, Mi Hazánk 6, nemzetiségi lista (MNOÖ) 1 |
| 2026 | Tisza 96, Fidesz–KDNP 10 | Tisza 45, Fidesz–KDNP 42, Mi Hazánk 6 |

**Választókerületi beosztás.** A 2014-es, 2018-as és 2022-es adatban a 106 körzet azonosítója és székhelye azonos
(`oevk-2014`). A 2026-os adatban más (`oevk-2026`): Budapesten 18 helyett 16, Pest vármegyében 12 helyett 14 körzet
van. A jelölések a letöltött adatokból következnek; a beosztást megállapító jogszabályt ebben a munkában nem
nyitottuk meg.

## 3. A modell lépései

1. **Bemenet.** Egy kiinduló választás, és pártonként egy országos arány: a belföldön leadott pártlistás szavazatok
   hányada. A fel nem sorolt listák együtt az „egyéb”: körzetet nem nyerhet, listás mandátumot nem kap.
2. **Körzeti minta.** Minden párt megkapja egy vagy több kiinduló lista körzeti arányát (alapból a sajátját). Ha a
   kiinduló választáshoz van körzeti listás adat (2014, 2018, 2022), a minta a listás szavazat; ha nincs (2026), az
   egyéni jelöltek szavazata. Új párt mintája nincs: minden körzetben az országos arányát kapja.
3. **Inga.** `T` a megadott országos arány, `B` a minta forrásainak országos aránya a kiinduló választáson, `b` a
   körzeti arány.
   - egyenletes: `s = b + (T − B)`;
   - arányos: `s = b · T / B`.
   A negatív érték 0 lesz; ha a pártok körzeti összege meghaladná a 100 százalékot, arányosan visszaosztjuk.
4. **Jelöltek.** A jelölt a körzetben a pártja arányát kapja. Közös egyéni jelöltnél a tagok arányának összegét,
   szorozva az átszavazási aránnyal (a többi szavazó az egyéni szavazástól távol marad).
5. **Mandátumok a valódi szabály szerint.** A körzetet a legtöbb szavazatot kapó jelölt nyeri. Töredékszavazat: a
   vesztes jelöltek szavazatai és a győztesnél a második helyezett szavazata + 1 fölötti rész. A listás szavazathoz
   hozzáadódik a levélszavazat; a küszöb 5, 10, illetve 15 százalék (egy, kettő, három vagy több párt listája), az
   összes érvényes listás szavazathoz mérve. A nemzetiségi kedvezményes mandátum és a 93 listás mandátum kiosztása
   (D’Hondt) a meglévő `hungarian` függvénnyel történik (`src/institutions/electoral.ts`) – ugyanazzal, amely a négy
   választás hivatalos eredményét visszaadja.
6. **Monte Carlo.** Futásonként két hibaforrás:
   - országos hiba pártonként: szórása `√(h² · 4·T·(1−T) + T·(1−T)/n)`, ahol `h` az országos arány hibája (a
     felhasználó feltevése), `n` a kutatási átlag tényleges mintanagysága (ha kutatásból jön az arány). A zajos
     arányokat 100 százalékra visszaosztjuk – ettől a pártok hibái egymással negatívan korrelálnak;
   - a jelölt arányának körzeti eltérése, három független összetevővel: jelöltállító egységenként országos,
     egység × megye, egység × körzet. Egy egységnyi eltérés egy `x` arányú jelöltnél `2·√(x(1−x))`-szeres (50
     százalékos jelöltnél pontosan ennyi százalékpont, kisebb jelöltnél kevesebb).
7. **Kimenet.** Egységenként a mandátumok eloszlása (medián, 5. és 95. percentilis, egyéni és listás külön), a
   legalább 100 és legalább 133 mandátum aránya (a 199 mandátum több mint fele, illetve kétharmada), a legnagyobb
   frakció aránya, listánként a küszöb elérésének aránya, körzetenként a győzelmi arányok, és a körzetek a
   legbizonytalanabbtól rendezve. Adott magra az eredmény megismételhető (`Rng`, `src/core/rng.ts`).

### Melyik inga mikor

Az automatikus szabály: **arányos**, ha a forrás országos aránya 10 százalék alatti, ha a forráslista több párt
között oszlik meg (szétvált lista), vagy ha a párt aránya a forrás felénél kisebbre, kétszeresénél nagyobbra
változik; különben **egyenletes**. A felületen pártonként felülírható. A szabály a visszamérés eredményét követi – a
lista körzeti arányának hibája (százalékpont) a tényleges körzeti listás eredményhez képest:

| Visszamérés | Lista | egyenletes | arányos | automatikus |
| --- | --- | ---: | ---: | --- |
| 2014 → 2018 | Fidesz–KDNP | 3,30 | 3,26 | egyenletes |
| 2014 → 2018 | Jobbik | 2,41 | 2,29 | egyenletes |
| 2014 → 2018 | MSZP–Párbeszéd (szétvált listából) | 3,46 | 1,69 | arányos |
| 2014 → 2018 | DK (szétvált listából) | 4,05 | 0,97 | arányos |
| 2014 → 2018 | Együtt (szétvált listából) | 4,16 | 0,51 | arányos |
| 2014 → 2018 | LMP (10 % alatt) | 0,84 | 0,95 | arányos |
| 2018 → 2022 | Fidesz–KDNP | 2,75 | 2,64 | egyenletes |
| 2018 → 2022 | DK–Jobbik–Momentum–MSZP–LMP–Párbeszéd | 3,13 | 3,85 | egyenletes |
| 2018 → 2022 | MKKP (10 % alatt) | 0,62 | 0,40 | arányos |

Nagy pártnál a kettő gyakorlatilag egyenértékű; szétvált listánál az arányos egyértelműen jobb (az egyenletes a
közös lista teljes mintáját tolná el); a nagy, összevont listánál az egyenletes a jobb. A 10 százalék alatti
listáknál az arányos inga azért alapértelmezés, mert az egyenletes negatív arányt adhat; az LMP 2018-as esetében a
két érték közel azonos.

## 4. Feltevések – mi kié

| Elem | Alapérték | Jellege | Hol állítható |
| --- | --- | --- | --- |
| Országos arányok | a kiinduló választás belföldi listás arányai | **a felhasználó feltevése** | Feltevések, vagy a kutatási átlagból |
| Az országos arány hibája (`h`) | 2,5 százalékpont egy 50 százalékos pártnál | **a felhasználó feltevése – nem mért adat** (a programban nincs kutatási adatsor, amelyből becsülni lehetne) | Feltevések → Bizonytalanság |
| A kutatások súlyának felezési ideje | 14 nap | **a felhasználó feltevése** | Kutatások |
| Arányosítás 100 százalékra | kikapcsolva | **a felhasználó feltevése** (a bizonytalanok arányosan oszlanak meg) | Kutatások |
| Közös egyéni jelöltek, átszavazási arány | nincs | **a felhasználó feltevése** | Feltevések |
| Közös lista, átszavazási arány | nincs | **a felhasználó feltevése**; a nem követő szavazók az „egyéb” részévé válnak | Feltevések, Összehasonlítás |
| Részvétel (érvényes szavazatok száma) | a kiinduló választásé | **a felhasználó feltevése**; a modell nem tételez fel összefüggést a részvétel és a pártok aránya között, a részvétel csak a levélszavazatok és a nemzetiségi listák súlyát változtatja | Feltevések, Összehasonlítás |
| Levélszavazatok száma | a kiinduló választásé | **a felhasználó feltevése** | Feltevések |
| Futások száma, mag | 2000, „1” | technikai beállítás | Feltevések |
| A jelöltek körzeti eltérése | országos 3,8, megyei 4,2, körzeti 4,4 pont (50 százalékos jelöltnél) | **adatból becsült** (5. pont); átállítva a felhasználó feltevése lesz | Feltevések → Bizonytalanság |
| Az inga típusa | automatikus (lásd fent) | modell, a visszamérésből indokolva | Feltevések, pártonként |
| A levélszavazatok megoszlása a pártok között | a kiinduló választásé | modell | – |
| A nemzetiségi listák szavazatszáma | a kiinduló választásé | modell | – |
| A közös jelölt töredékszavazatainak megosztása | a tagok országos aránya szerint | modell (a valóságban a jelölő szervezetek megállapodása dönt) | – |
| Párt eltolása ±x ponttal | a különbözet a többi párt és az „egyéb” között arányosan oszlik meg | modell | Összehasonlítás |
| A jelölt a pártja listás arányát kapja | – | modell; a jelölt személyéről a modell semmit nem tud | – |

Az Eredmény és az Összehasonlítás lap alján a futás tényleges feltevései három csoportban olvashatók: „A te
feltevéseid”, „A modell része”, „Adatból becsült”.

## 5. Visszamérés

A visszamérés a kiinduló választás körzeti mintájából és a vizsgált választás **tényleges** országos listás
eredményéből (arányok, levélszavazatok, nemzetiségi listák) számol körzeti eredményt, és ezt veti össze a hivatalos
végeredménnyel. Az országos arány tehát ismert: ez a körzeti modell hibáját méri, a kutatásokét nem.

### A listák megfeleltetése

- **2014 → 2018.** Fidesz–KDNP, Jobbik, LMP: saját 2014-es listájuk. A 2014-es közös lista (MSZP–Együtt–DK–PM–MLP)
  2018-ra három listára vált szét (MSZP–Párbeszéd, DK, Együtt): mindhárom a közös lista mintáját örökli, arányos
  ingával. A Momentum és az MKKP 2014-ben nem állított listát: mintájuk nincs.
  Két változat készült. *(a)* Minden lista minden körzetben saját jelölttel indul – ez 2018-ban nem így történt;
  a változat azt mutatja, mennyit ront, ha a jelöltállítás szerkezete nem ismert. *(b)* A hivatalos adat szerint az
  MSZP–Párbeszéd és a DK jelöltje egyetlen körzetben sem indult egymás ellen: a két lista közös jelöltet állító
  egység, 100 százalékos átszavazással (feltevés).
- **2018 → 2022.** Fidesz–KDNP és MKKP: saját 2018-as listájuk. A 2022-es közös lista (DK–Jobbik–Momentum–MSZP–
  LMP–Párbeszéd) a 2018-as Jobbik-, MSZP–Párbeszéd-, DK-, LMP- és Momentum-lista együttes mintáját örökli. Az Együtt
  2018-as listáját nem soroltuk ide (a párt a 2022-es lista hivatalos nevében nem szerepel); erre nincs ennél jobb
  megfeleltetés. A Mi Hazánk és a MEMO 2018-ban nem állított listát: mintájuk nincs.
- **2022 → 2026: hiányzik.** A 2026-os beosztás eltér a 2022-estől, a körzetek nem feleltethetők meg egymásnak;
  szavazóköri szintű átszámítás kellene, amely ebben a változatban nincs meg. A 2026-os adat ezért csak kiinduló
  választásként használható, a saját beosztásán.

### Eredmények

| Visszamérés | Eltalált egyéni győztes | Mandátumeltérések összege |
| --- | ---: | ---: |
| 2014 → 2018, megállapodások ismerete nélkül | 91 / 106 | 31 |
| 2014 → 2018, MSZP–Párbeszéd + DK közös jelöltekkel | 91 / 106 | 29 |
| 2018 → 2022 | 97 / 106 | 12 |

Mandátumok (számolt / hivatalos):

| Visszamérés | Jelölő egység | egyéni | listás | összes | eltérés |
| --- | --- | ---: | ---: | ---: | ---: |
| 2018 (b) | Fidesz–KDNP | 106 / 91 | 42 / 42 | 148 / 133 | +15 |
| 2018 (b) | Jobbik | 0 / 1 | 22 / 25 | 22 / 26 | −4 |
| 2018 (b) | MSZP–Párbeszéd + DK | 0 / 11 | 20 / 18 | 20 / 29 | −9 |
| 2018 (b) | LMP | 0 / 1 | 8 / 7 | 8 / 8 | 0 |
| 2018 (b) | Együtt | 0 / 1 | 0 / 0 | 0 / 1 | −1 |
| 2022 | Fidesz–KDNP | 94 / 87 | 46 / 48 | 140 / 135 | +5 |
| 2022 | DK–Jobbik–Momentum–MSZP–LMP–Párbeszéd | 12 / 19 | 39 / 38 | 51 / 57 | −6 |
| 2022 | Mi Hazánk | 0 / 0 | 7 / 6 | 7 / 6 | +1 |

A nemzetiségi kedvezményes mandátumot a modell mindkét évben eltalálta (1 / 1). A 2018-as független egyéni győztes a
modellen kívül esik: független jelölt a modellben nem nyerhet.

A jelöltek körzeti arányának hibája (átlagos négyzetes eltérés gyöke, százalékpont; azokban a körzetekben, ahol az
egységnek volt jelöltje):

| Visszamérés | Jelölő egység | körzet | hiba | átlagos eltérés |
| --- | --- | ---: | ---: | ---: |
| 2018 (b) | Fidesz–KDNP | 106 | 3,45 | +0,38 |
| 2018 (b) | Jobbik | 106 | 6,74 | +3,38 |
| 2018 (b) | MSZP–Párbeszéd + DK | 98 | 9,54 | +0,98 |
| 2018 (b) | LMP | 100 | 6,74 | −1,10 |
| 2018 (a) | MSZP–Párbeszéd külön | 55 | 13,63 | +8,78 |
| 2018 (a) | DK külön | 43 | 15,14 | +9,97 |
| 2022 | Fidesz–KDNP | 106 | 2,73 | +0,13 |
| 2022 | DK–Jobbik–Momentum–MSZP–LMP–Párbeszéd | 106 | 3,89 | +0,71 |
| 2022 | Mi Hazánk | 102 | 1,65 | −0,18 |

### Mit mond ez

- **2022-ben a modell használható pontosságú:** a két nagy jelölt arányát 2,7, illetve 3,9 pontos hibával adja
  vissza, a 106 körzetből 97-ben eltalálja a győztest, a Fidesz–KDNP mandátumszámát 5-tel túl-, a közös listáét
  6-tal alulbecsli.
- **A kilenc 2022-es tévedésből nyolc budapesti, és mind ugyanabba az irányba mutat** (a modell Fidesz–KDNP-győzelmet
  számolt 0,5–6,2 pontos előnnyel, a körzetet a közös lista jelöltje nyerte). A modell a megyei eltérést véletlennek
  tekinti, egy tartós területi irányt nem ismer.
- **2018-ban a modell rosszul teljesít:** mind a 106 körzetet a Fidesz–KDNP-nek adja, a valóságban 91-et nyert. Mind a
  15 tévedés olyan körzet, amelyet más jelölt nyert, 12 budapesti; a számolt előny ezekben 4–25 pont volt. A hivatalos
  adatban 2018-ban 109 jelölt mellett 0 szavazat áll (a szavazás előtt kiesett), és az egyéni jelöltek aránya sok
  helyen messze eltért pártjuk listás arányától (a Jobbik jelöltjei átlagosan 3,4 ponttal kaptak többet a
  számoltnál, az MSZP–Párbeszéd és a DK külön számolt jelöltjei 9–10 ponttal). A modell a jelöltek kiesését és a
  listától eltérő egyéni szavazást nem ismeri. Az MSZP–DK közös jelöltállítás megadása ezen alig segít (29 a 31
  helyett).
- **Következtetés:** a körzeti modell akkor megbízhatóbb, ha a jelöltállítás szerkezete megegyezik a listákéval (2022:
  egy közös lista, egy közös jelölt). Ha a szavazók az egyéni és a listás szavazatot tömegesen másként adják le, a
  modell hibája a becsült sávnál nagyobb lehet.

### A körzeti eltérés becslése

A két legerősebb számolt jelölt közötti különbség hibáját szabványosítjuk (a 3. pont 6. lépése szerinti egységben),
majd visszamérésenként felbontjuk: az átlag az országos összetevő, a megyék közötti és a megyén belüli szórás a
megyei és a körzeti összetevő (egyszempontos véletlenhatás-modell, momentumbecslés). Kimaradnak azok a körzetek,
ahol a két legerősebb számolt egység valamelyikének nem volt jelöltje (2018-ban 6 körzet). Az alkalmazott érték a két
visszamérés négyzetes közepe. Értékek százalékpontban, 50 százalékos jelöltre:

| Visszamérés | körzet | átlag (országos) | megyék között | megyén belül |
| --- | ---: | ---: | ---: | ---: |
| 2014 → 2018 (b) | 100 | −5,35 | 5,68 | 4,59 |
| 2018 → 2022 | 106 | 0,37 | 1,61 | 4,20 |
| **Alkalmazott érték** | 206 | **3,79** | **4,18** | **4,40** |

Ez **két választásból** készült becslés: az országos összetevő választásonként egyetlen számon alapul, a megyei
összetevő a két évben több mint háromszoros különbséget mutat. A becslés maga is bizonytalan; a felületen
átállítható.

### A sáv ellenőrzése

A visszamérés tényleges országos arányaival, országos hiba nélkül futtatott Monte Carlo (2000 futás): a hivatalos
mandátumszám a 5–95 százalékos sávba esik-e, és a körzeti győzelmi arányok megfelelnek-e a tényleges gyakoriságnak.

| Visszamérés | A szórás forrása | Jelölő egység | hivatalos | sáv (5 % – medián – 95 %) | a sávban |
| --- | --- | --- | ---: | --- | --- |
| 2018 → 2022 | mindkét visszamérés | Fidesz–KDNP | 135 | 119 – 136 – 151 | igen |
| 2018 → 2022 | mindkét visszamérés | közös lista | 57 | 41 – 55 – 72 | igen |
| 2018 → 2022 | mindkét visszamérés | Mi Hazánk | 6 | 5 – 7 – 8 | igen |
| 2018 → 2022 | csak 2014 → 2018 (keresztellenőrzés) | Fidesz–KDNP | 135 | 111 – 135 – 153 | igen |
| 2018 → 2022 | csak 2014 → 2018 (keresztellenőrzés) | közös lista | 57 | 39 – 56 – 80 | igen |
| 2014 → 2018 (b) | mindkét visszamérés | Fidesz–KDNP | 133 | 137 – 147 – 152 | **nem** |
| 2014 → 2018 (b) | mindkét visszamérés | MSZP–Párbeszéd + DK | 29 | 17 – 20 – 26 | **nem** |
| 2014 → 2018 (b) | mindkét visszamérés | Jobbik | 26 | 19 – 23 – 29 | igen |
| 2014 → 2018 (b) | csak 2018 → 2022 (keresztellenőrzés) | Fidesz–KDNP | 133 | 146 – 148 – 149 | **nem** |

A körzeti győzelmi arányok megbízhatósága (az esélyes jelölt győzelmi aránya szerint csoportosítva):

| Visszamérés | 50–70 % | 70–90 % | 90–100 % |
| --- | --- | --- | --- |
| 2018 → 2022 | 23 körzet, átlag 58 %, nyert 15 (65 %) | 15 körzet, átlag 81 %, nyert 14 (93 %) | 68 körzet, átlag 98 %, nyert 68 (100 %) |
| 2014 → 2018 (b) | 1 körzet, átlag 65 %, nyert 0 | 5 körzet, átlag 86 %, nyert 4 (80 %) | 100 körzet, átlag 98 %, nyert 87 (87 %) |

**Őszintén:** 2022-re a sáv fedi a hivatalos eredményt, és a győzelmi arányok nagyjából megfelelnek a tényleges
gyakoriságnak (a modell itt inkább óvatos). 2018-ra a sáv **nem** fedi a hivatalos eredményt, még úgy sem, hogy a
szórás becslésében a 2018-as hibák is benne vannak: a 98 százalékos győzelmi arányú körzetek 13 százalékát más
nyerte. A sáv tehát a modell saját feltevései melletti bizonytalanságot mutatja; a jelöltállítás és az egyéni szavazás
szerkezeti változását nem tartalmazza. Két visszamérés kevés ahhoz, hogy a sáv megbízhatóságáról általános állítást
tegyünk.

## 6. Kutatások

A program **nem tartalmaz valós kutatási adatot** (ebben a munkában nem volt olyan elérhető, hivatkozható forrás,
amelyből be lehetett volna tölteni). A kutatásokat a felhasználó viszi be; a tesztekben szereplő számok kitalált
tesztadatok, és ezt a nevük is jelzi.

- CSV: fejléc `datum;intezet;minta;sokasag;<pártazonosítók>`, soronként egy kutatás, az arányok százalékban
  (tizedesvessző megengedett; elválasztó pontosvessző, tabulátor vagy vessző). Üres cella: a kutatás azt a pártot nem
  mérte. `#`-tel kezdődő sor megjegyzés.
- JSON: tömb, elemenként `{ "datum", "intezet", "minta", "sokasag", "partok": { "AZONOSÍTÓ": százalék } }`.
- A pártoszlop neve a forgatókönyv pártjának azonosítója vagy neve; az ismeretlen oszlopra figyelmeztetés érkezik.
- Hibaüzenetek sorszámmal, magyarul: hiányzó kötelező oszlop, hibás vagy nem létező dátum, hiányzó intézet vagy
  sokaság, nem pozitív egész minta, nem szám, 0–100 közön kívüli érték, 100 százalék fölötti összeg, százalék helyett
  tört (1,5 alatti összeg), eltérő mezőszám. A hibás sor kimarad, a többi beolvasódik.
- Összesítés (modell): `súly = √minta · 0,5^(kor / felezési idő)`, ahol a kor a viszonyítási naptól (alapból a
  legfrissebb kutatás napja) számított napok száma; a párt aránya a súlyozott átlag azokból a kutatásokból, amelyek
  mérték; a tényleges mintanagyság `(Σsúly)² / Σ(súly² / minta)`. A minta négyzetgyöke azért súly, mert a kutatások
  hibája nem csak mintavételi. Sokaság szerint szűrni lehet; eltérő sokaságok keverésére figyelmeztetés érkezik.
- A modell bemenete a belföldi pártlistás szavazatok aránya, ezért a „biztos szavazó pártválasztók” körében mért
  arány felel meg neki. Más bázisú kutatásnál a 100 százalékra arányosítás külön bekapcsolható feltevés.

## 7. Forgatókönyvek összehasonlítása

Az alap a Feltevések lap forgatókönyve; a változatok: egy párt ±x ponttal, két párt közös listája állítható
átszavazási aránnyal, a részvétel szorzója. Minden változat ugyanazzal a bizonytalansági beállítással és ugyanazzal a
maggal fut, így a különbség a feltevésből adódik. A kimenet: mandátummedián és 5–95 százalékos sáv változatonként, a
legalább 100 mandátum aránya, és változatonként a sávdiagram. Parancssorból a `futtat` parancs többszöri hívásával
állítható elő ugyanez (`--kozoslista`, `--kozosjelolt`, `--arany`, `--reszvetel`).

## 8. Fájlok

| Fájl | Tartalom |
| --- | --- |
| `tools/data/hu-elections.mjs` | az NVI-adatok letöltése és ellenőrzése (távoli ZIP részleges olvasása, CSV, XLSX, HTML-táblák, JSON) |
| `data/hu/ogy-2014.json` … `ogy-2026.json` | a négy választás hivatalos adata, forrással |
| `src/forecast/types.ts`, `data.ts` | adattípusok, betöltés |
| `src/forecast/seats.ts` | mandátumszámítás a hivatalos szavazatokból, egyezés a hivatalos eredménnyel |
| `src/forecast/model.ts` | inga, körzeti eredmény, mandátumok, Monte Carlo |
| `src/forecast/backtest.ts` | visszamérés, a körzeti eltérés becslése, a sáv ellenőrzése |
| `src/forecast/polls.ts` | kutatások beolvasása, ellenőrzése, összesítése |
| `src/forecast/scenario.ts` | alapforgatókönyv, eltolás, új párt, közös lista, közös jelöltek, összehasonlítás |
| `src/forecast/names.ts`, `index.ts` | rövid nevek és színek; tájékoztató szöveg, a feltevések felsorolása |
| `src/ui/s-forecast.ts` | a képernyő |
| `tools/forecast.ts` | parancssori eszköz |
| `tests/forecast.test.ts` | 17 teszt |

Meglévő fájlban csak kiegészítés történt: `src/ui/start.ts` (egy import, két sor), `src/ui/style.css` (új szabályok a
fájl végén).

## 9. Elkülönítés a játéktól

- A `src/forecast` fájljai – az átvitt importokkal együtt – csak egymást, a `data/hu/ogy-*.json` fájlokat, a
  `src/institutions/electoral.ts` tiszta mandátumszámítását és a `src/core/rng.ts` véletlenszám-forrását (és annak
  `dmath.ts` segédmodulját) érik el. Teszt vizsgálja az importokat, és azt is, hogy a fájlokban nincs `Math.random`,
  `Date.now`, `World` vagy `rngOf`.
- A képernyő (`src/ui/s-forecast.ts`) csak a felület segédmoduljait és a `src/forecast` modult importálja, az
  alkalmazásból csak a nézetállapotot használja; játékállapotot nem olvas (teszt).
- Az üzemmód megnyitásakor játékvilág nem jön létre (a böngészős próbában ellenőrizve: a megnyitás előtt és után
  sincs világ).
- Az Eredmény, a Visszamérés és az Összehasonlítás lap tetején állandó tájékoztatás áll: statisztikai modell, nem
  előrejelzés; mit jelent a sáv; a lap alján, hogy mely feltevések a felhasználóéi.

## 10. Ami hiányzik, közelítés vagy ellenőrizetlen

**Hiányzik**
- Valós közvélemény-kutatási adat és ebből becsült kutatási hiba: az országos arány hibája ezért feltevés.
- 2022 → 2026 visszamérés (eltérő választókerületi beosztás); a 2026-os körzetenkénti listás szavazat (csak
  településenként érhető el, több ezer fájlban) – a 2026-os kiindulás ezért az egyéni szavazat mintáját használja,
  amellyel visszamérés nem készült.
- 2014 előtti választások (más választási rendszer); időközi választások.
- Térkép: a körzetek listában jelennek meg.
- Független jelölt, visszalépés, körzetenként eltérő jelöltállítás, taktikai szavazás: a modell egyiket sem ismeri.
- A részvétel és a pártok aránya közötti összefüggés: a modell nem tételez fel ilyet.

**Közelítés**
- Egyéni mintánál (2026) ott, ahol a forráslistának nem volt jelöltje, a párt mintája 0.
- A visszamérésben a körzetek érvényes szavazatszáma a kiinduló választásé, az országos változással arányosítva.
- A körzeti eltérés normális eloszlású, egységenként független; a megyék szórása egyforma. A 2022-es budapesti
  tévedések egyirányúsága arra utal, hogy ez a valóságban nem teljesül.
- A rövid pártnevek a hivatalos listanevek rövidítései; a közös listák színe semleges árnyalat.

**Ellenőrizetlen**
- A 2022-es szavazás napját (2022. április 3.) a letöltött fájlok nem közlik külön mezőben: a közzétett napközi
  adatok verziójele (04031909) erre a napra szól, és a játék meglévő adatai is ezt a napot tartalmazzák. A 2014-es,
  2018-as és 2026-os nap a letöltött forrásokban szerepel.
- A választási törvény szövegét ebben a munkában nem nyitottuk meg; a mandátumszámítás helyességét az igazolja, hogy
  a négy választás hivatalos mandátumait és határszámait pontosan visszaadja.

## 11. Források

Minden adat a Nemzeti Választási Iroda honlapjáról származik (lekérdezve: 2026-12-28).

- https://www.valasztas.hu/korabbi-valasztasok-feldolgozhato-adatai – a feldolgozható adatcsomag oldala
- https://static.valasztas.hu/dyn/letoltesek/valasztasi_eredmenyek_1990-2024.zip – ebből: `2014_parlamenti.zip`
  (`Egyéni-szavazás-jkv.csv`, `Listás-szavazás-jkv.csv`, `Levélben-szavazás-jkv.csv`), `2018_parlamenti.zip`
  (`Egyéni_szavazás_erjkv.csv`, `Orsz_listás_erjkv1.csv`, `Levélben_szavazás_jkv.csv`, `Listás_szavazás_szkjkv.csv`),
  `2022_parlamenti.zip` (`Listás_szavazás_szkjkv.xlsx`)
- https://static.valasztas.hu/dyn/pv14/szavossz/hu/l50.html – 2014: a mandátumok összesítése
- https://static.valasztas.hu/dyn/pv14/szavossz/hu/hatar.html – 2014: határszámok, nemzetiségi listák
- https://static.valasztas.hu/dyn/pv14/szavossz/hu/l22.html – 2014: a pártok egyéni és listás szavazatai
- https://vtr.valasztas.hu/ogy2022 és https://vtr.valasztas.hu/ogy2022/data/config.json; adatfájlok:
  `https://vtr.valasztas.hu/ogy2022/data/04022333/ver/{OevkAdatok,EgyeniJeloltek,ListakEsJeloltek}.json`,
  `https://vtr.valasztas.hu/ogy2022/data/04161400/szavossz/{OevkJkv,ListasJkv,HatarszamEredmenye,Patko,SzervezetekEredmenye}.json`
- https://vtr.valasztas.hu/ogy2026 és https://vtr.valasztas.hu/ogy2026/data/config.json; adatfájlok:
  `https://vtr.valasztas.hu/ogy2026/data/04112100/ver/{OevkAdatok,EgyeniJeloltek,ListakEsJeloltek}.json`,
  `https://vtr.valasztas.hu/ogy2026/data/05071600/szavossz/{OevkJkv,ListasJkv,HatarszamEredmenye,Patko,SzervezetekEredmenye}.json`
- https://www.valasztas.hu/ogy2018 – a 2018-as választás oldala (a szavazás napja)

Megnyitott, de adatot nem szolgáltató oldalak (tájékozódás, hivatkozások keresése): a 2014-es és a 2018-as
eredményoldalak további lapjai (`orszlist.html`, `orszjkv.html`, `levjkv.html`, `l21.html`, `jlcskiv.html`,
`oevker.html`, `start.html`, `eredind.html`), https://www.valasztas.hu/ogy2018/mandatumszamitas-eredmenye,
https://www.valasztas.hu/ogy2018/orszagos-listak-eredmenye, https://www.valasztas.hu/orszaggyulesi-valasztasok,
https://www.valasztas.hu/feldolgozhato-adatok, https://www.valasztas.hu/ogy2022, a 2022-es és a 2026-os eredményoldal
további adatfájljai (`LevelJkv`, `DHondtMatrix`, `Szervezetek`, `Jlcs`, `Megyek`) és programfájlja.
