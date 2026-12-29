# Teszteredmények

Ez a dokumentum azt rögzíti, mit ellenőriztünk a Zeneakadémia Manager 1.0 alapverzióján, milyen eredménnyel, és mit nem. A számok a `vegso` magú futásokból származnak, 2026. december 29-i állapot szerint; a futások determinisztikusak, a lenti parancsokkal bárki megismételheti őket (az állapotkivonatnak egyeznie kell).

## 1. Összefoglaló

| Mit | Eredmény |
|---|---|
| Típusellenőrzés (`npm run check`) | hibátlan |
| Tesztek (`npm test`) | 30 / 30 teljesült, nagyjából 40 másodperc |
| Önálló hosszú futások (10, 25, 50 év; négy kezdőév, két kiemelt intézmény) | 7 futás, mindegyikben 16 / 16 ellenőrzés teljesült |
| Böngészős próba (asztali, táblagép, mobil) | minden képernyő felépül, konzolhiba és vízszintes túlcsordulás nélkül |
| A politikai szimulátor (GPS 2.0) épsége | forrása változatlan; típusellenőrzése hibátlan, 274 / 274 tesztje teljesült |

## 2. Tesztek

| Fájl | Mit ellenőriz |
|---|---|
| `tests/core.test.ts` | azonos magból azonos világ; mentés és betöltés után a futás ugyanúgy folytatódik; az állapot tiszta JSON; mind a nyolc kezdőév felépül és lefut rajta egy tanév; 1970 előtt is zajlanak választások; az 1875-ös világ korhű (csak a már működő intézmények és az akkor létező módszerek) |
| `tests/real.test.ts` | a kezdőnapon a dokumentált vezető áll az intézmény élén, máshol generált szereplő; régi, záró dátum nélküli vezetői adatot a játék nem állít tényként; valós személynek nincs kitalált jelleme, saját álláspontja, iskolája, és egyszer szerepel; a szabályok tizenkét év szimuláció után is érvényesek; a szimuláció nem írja át az adatbázist; a kézi sorok jelöltek |
| `tests/play.test.ts` | megfigyelő mód és a kiemelt intézmény váltása; hallgatói pálya (gyakorlás, tanárválasztás, tanév, diploma); oktatói pálya (saját módszer kidolgozása és használata, vezetői pályázat); rektori pálya (rektori döntés, szenátusi javaslat és szavazás, kinevezés); intézményalapítás |
| `tests/reform.test.ts` | az IRZ bevezetése a tanterv átalakításával öt év alatt mérhetően növeli a hallgatók kreativitását, és ennek ára van más képességekben; felkészületlen tanár kezében az igényes módszer rosszabbul teljesít |
| `tests/link.test.ts` | önálló módban a környezet a saját modellből jön; összekapcsolva a két világ együtt halad, a környezet a GPS-ből jön, a közös mentés visszatölthető; a környezet képzése nem módosítja a politikai világot; az összekapcsolás az első visszahatásig bitre azonosan hagyja a GPS futását |
| `tests/longrun.test.ts` | tíz év önálló szimuláció 2026-tól (Budapest) és 1945-től (Bécs): minden hosszú futási ellenőrzés teljesül |
| `tests/ui.test.ts` | minden képernyő, fül és részletlap felépül böngésző nélkül, több kezdőévben és szerepben, üres vagy hibás szöveg nélkül; a valós személy lapján külön szerepel a dokumentált és a szimulált rész, jellemvonás nélkül |

## 3. Önálló hosszú futások

A `tools/longrun.ts` megfigyelő módban, beavatkozás nélkül futtatja a világot, és tizenhat ellenőrzést végez. Hét futás készült; a teljes jelentések (ötévenkénti tábla, ellenőrzések, a kiemelt intézmény rektorai, iskolái, tanszékei, modellrangsor, a krónika fontosabb eseményei) a [futasok/](futasok/) mappában vannak.

```bash
node tools/longrun.ts --from 2026 --years 10 --seed vegso
node tools/longrun.ts --from 2026 --years 25 --seed vegso
node tools/longrun.ts --from 2026 --years 50 --seed vegso
node tools/longrun.ts --from 1990 --years 25 --seed vegso
node tools/longrun.ts --from 1925 --years 50 --seed vegso
node tools/longrun.ts --from 1875 --years 50 --seed vegso
node tools/longrun.ts --from 2026 --years 25 --seed vegso --focus mdw
```

### 3.1 Az ellenőrzések és küszöbeik

| Ellenőrzés | Küszöb |
|---|---|
| Generációváltás | a kezdő oktatói karból a végén megmaradt arány 20 év alatti futásnál 85%, 40 év alattinál 50%, afölött 12% alatt |
| Az oktatói kar életkora stabil | az átlagéletkor 40 és 58 év között |
| A kiemelt intézmény létszáma | a kezdő létszám 60 és 160%-a között |
| Rektorválasztások zajlanak | intézményenként ötévente legalább 0,6 választás |
| Tanszékvezetők és dékánok cserélődnek | évente átlagosan egynél több váltás |
| Pedagógiai reformok születnek és el is buknak | évente átlagosan kettőnél több elfogadott változtatás, és van elutasított is |
| Az intézmények profilja elmozdul, de nem olvad egybe | átlagos elmozdulás 0,01 fölött, az intézmények közti szórás 0,05 fölött |
| Több tanítási módszer él egymás mellett | ha a korban legalább két módszer létezik, legalább kettőt az oktatók 3%-ánál többen használnak |
| A tanszéki szerkezet változik | 20 év fölött van alapítás, összevonás vagy megszüntetés |
| Pénzügyi stabilitás | az intézményi évek kevesebb mint negyedében van 5%-nál nagyobb hiány, és egyetlen intézmény adóssága sem éri el az éves kiadás 120%-át |
| A kiemelt intézmény működőképes marad | nem szűnt meg, adóssága kisebb az éves kiadásánál |
| A művészi életpályák változatosak | a pályák normált entrópiája 0,75 fölött, és legalább nyolc pályán van a pályakezdők 3%-ánál több |
| Többféle pályán lehet sikeresnek lenni | legalább hat pályán van sikeres életút |
| Művészeti élet | évente átlagosan ötnél több új mű és egynél több új együttes |
| Nemzetközi mozgás | van hallgatói intézményváltás és oktatói átigazolás |
| Valós személyek szabályai | egyetlen valós személynek sincs nem semleges jellemvonása, saját álláspontja vagy halálesete |

### 3.2 Eredmények

| | 2026–2036 | 2026–2051 | 2026–2076 | 1990–2015 | 1925–1975 | 1875–1925 | 2026–2051, Bécs |
|---|---|---|---|---|---|---|---|
| Teljesült ellenőrzés | 16/16 | 16/16 | 16/16 | 16/16 | 16/16 | 16/16 | 16/16 |
| Kezdés: intézmény / szereplő / valós személy | 16 / 3528 / 391 | 16 / 3528 / 391 | 16 / 3528 / 391 | 16 / 3437 / 646 | 14 / 2836 / 522 | 10 / 1391 / 182 | 16 / 3601 / 403 |
| A végén: intézmény / hallgató / oktató (tényleges fő) | 18 / 19867 / 1106 | 17 / 19459 / 1024 | 19 / 19367 / 1030 | 19 / 19016 / 1036 | 19 / 16056 / 847 | 15 / 10276 / 512 | 18 / 19640 / 1110 |
| Oktatók: a kezdő karból maradt / a szimulációban végzett | 59% / 25% | 22% / 63% | 0% / 96% | 32% / 54% | 0% / 95% | 0% / 87% | 23% / 62% |
| Az oktatók átlagéletkora a végén | 49,1 | 48,8 | 53,9 | 50,2 | 48,3 | 48,3 | 49,0 |
| Rektorválasztás / rektorváltás / fenntartói felülbírálat | 40 / 20 / 0 | 104 / 54 / 2 | 216 / 114 / 3 | 105 / 61 / 0 | 144 / 67 / 4 | 112 / 57 / 1 | 105 / 60 / 1 |
| Tanszékvezető-váltás / dékánváltás | 117 / 19 | 310 / 93 | 617 / 206 | 287 / 92 | 462 / 138 | 296 / 105 | 325 / 92 |
| Javaslatok: elfogadott / elutasított | 149 / 57 | 305 / 144 | 569 / 274 | 329 / 117 | 403 / 245 | 269 / 145 | 329 / 135 |
| Reformmozgalom / ebből sikeres | 12 / 10 | 18 / 14 | 18 / 14 | 17 / 9 | 11 / 6 | 3 / 1 | 16 / 15 |
| Átlagos elmozdulás / intézmények közti távolság (kezdetben) | 0,02 / 0,12 (0,12) | 0,05 / 0,12 (0,12) | 0,08 / 0,10 (0,12) | 0,04 / 0,15 (0,12) | 0,06 / 0,09 (0,09) | 0,04 / 0,06 (0,07) | 0,05 / 0,13 (0,12) |
| Tanszék: új / összevont / megszüntetett | 9 / 2 / 1 | 20 / 4 / 2 | 33 / 9 / 7 | 17 / 5 / 3 | 15 / 1 / 8 | 9 / 4 / 5 | 20 / 4 / 4 |
| 5%-nál nagyobb hiányú intézményi évek / legnagyobb adósság az éves kiadáshoz | 9% / 9% | 10% / 0% | 11% / 35% | 12% / 27% | 10% / 10% | 13% / 0% | 12% / 34% |
| Intézmény: megszűnt / alakult | 0 / 2 | 2 / 3 | 2 / 5 | 0 / 3 | 0 / 5 | 0 / 5 | 1 / 3 |
| Pályakezdők / a pályák normált entrópiája | 6005 / 0,86 | 15313 / 0,87 | 30513 / 0,87 | 14837 / 0,86 | 28392 / 0,87 | 13529 / 0,87 | 15289 / 0,87 |
| Átlagos siker pályánként (legkisebb–legnagyobb) | 0,45–0,66 | 0,49–0,64 | 0,49–0,64 | 0,48–0,62 | 0,43–0,59 | 0,42–0,57 | 0,47–0,63 |
| Új mű / együttes / verseny | 2221 / 157 / 63 | 6096 / 451 / 158 | 13586 / 831 / 316 | 5863 / 455 / 158 | 7918 / 573 / 317 | 3565 / 418 / 316 | 6105 / 422 / 158 |
| Intézményváltó hallgató / oktatói átigazolás / részképzés / partnerség | 600 / 13 / 1514 / 50 | 1516 / 18 / 3883 / 53 | 3041 / 54 / 7382 / 61 | 1479 / 19 / 2984 / 56 | 883 / 77 / 6124 / 55 | 491 / 55 / 2867 / 43 | 1531 / 26 / 3672 / 53 |
| Valós személy / szabálysértő | 391 / 0 | 391 / 0 | 391 / 0 | 646 / 0 | 522 / 0 | 182 / 0 | 403 / 0 |
| Futásidő / mentés mérete | 11,7 mp / 5,2 MB | 25,1 mp / 6,4 MB | 48,7 mp / 8,0 MB | 24,6 mp / 6,2 MB | 36,9 mp / 6,0 MB | 18,4 mp / 3,5 MB | 29,2 mp / 6,6 MB |
| Állapotkivonat | `f59a648906a8f654` | `d0897af96120a845` | `362c15fb4b7a18f0` | `6a638cdfd59c4ee0` | `55333c43aabba15a` | `de496dfe9bc0bb19` | `7d95e600f46750cd` |

**Tanítási módszerek megoszlása az oktatók között a futás végén**

- 2026–2036: Hagyományos mesteriskola 35%, Elméletben megalapozott képzés 28%, Digitálisan támogatott gyakorlás 19%, Historikus előadói gyakorlat 15%, Rögtönzésközpontú műhely 2%, Versenyfelkészítő műhely 1%
- 2026–2051: Elméletben megalapozott képzés 38%, Hagyományos mesteriskola 25%, Digitálisan támogatott gyakorlás 19%, Historikus előadói gyakorlat 16%, Rögtönzésközpontú műhely 2%, Versenyfelkészítő műhely 1%
- 2026–2076: Elméletben megalapozott képzés 39%, Digitálisan támogatott gyakorlás 24%, Historikus előadói gyakorlat 19%, Hagyományos mesteriskola 15%, Rögtönzésközpontú műhely 3%, Integrált Repertoáralapú Zenetanulás (IRZ) 1%, Versenyfelkészítő műhely 0%
- 1990–2015: Hagyományos mesteriskola 40%, Elméletben megalapozott képzés 38%, Historikus előadói gyakorlat 18%, Versenyfelkészítő műhely 1%, Rögtönzésközpontú műhely 1%, Digitálisan támogatott gyakorlás 1%
- 1925–1975: Hagyományos mesteriskola 69%, Elméletben megalapozott képzés 29%, Versenyfelkészítő műhely 1%, Rögtönzésközpontú műhely 1%, Historikus előadói gyakorlat 0%
- 1875–1925: Hagyományos mesteriskola 100%
- 2026–2051, Bécs: Elméletben megalapozott képzés 41%, Hagyományos mesteriskola 22%, Digitálisan támogatott gyakorlás 19%, Historikus előadói gyakorlat 15%, Rögtönzésközpontú műhely 2%, Versenyfelkészítő műhely 1%, Integrált Repertoáralapú Zenetanulás (IRZ) 0%

**A kiemelt intézmény**

- 2026–2036: hallgatók 839 → 896, presztízs 0.72 → 0.74, végzettek minősége 0.69 → 0.62; profil: hagyományőrző mesteriskola → hagyományőrző mesteriskola; legnagyobb elmozdulások: Alkotás +5, Nyitottság −5, Technológia −4, Pályakép +3
- 2026–2051: hallgatók 839 → 896, presztízs 0.72 → 0.70, végzettek minősége 0.69 → 0.63; profil: hagyományőrző mesteriskola → mesteriskola; legnagyobb elmozdulások: Alkotás +10, Tanítási mód +7, Nyitottság −5, Pályakép +5
- 2026–2076: hallgatók 839 → 896, presztízs 0.72 → 0.64, végzettek minősége 0.69 → 0.63; profil: hagyományőrző mesteriskola → mesteriskola; legnagyobb elmozdulások: Alkotás +16, Tanítási mód +9, Pályakép +5, Szelektivitás −5
- 1990–2015: hallgatók 820 → 877, presztízs 0.72 → 0.72, végzettek minősége 0.69 → 0.69; profil: hagyományőrző mesteriskola → hagyományőrző mesteriskola; legnagyobb elmozdulások: Technológia +13, Alkotás +8, Pályakép +6, Szelektivitás −6
- 1925–1975: hallgatók 659 → 705, presztízs 0.72 → 0.68, végzettek minősége 0.69 → 0.58; profil: hagyományőrző szólistaképző mesteriskola → hagyományőrző mesteriskola; legnagyobb elmozdulások: Szelektivitás −8, Alkotás +5, Repertoár +5, Pályakép +4
- 1875–1925: hallgatók 51 → 52, presztízs 0.62 → 0.78, végzettek minősége 0.67 → 0.74; profil: hagyományőrző szólistaképző mesteriskola → hagyományőrző szólistaképző mesteriskola; legnagyobb elmozdulások: Nyitottság +9, Pályakép +8, Repertoár +7, Alkotás +6
- 2026–2051, Bécs: hallgatók 2993 → 3193, presztízs 0.82 → 0.76, végzettek minősége 0.70 → 0.63; profil: hagyományőrző előadóképző iskola → kánonközpontú iskola; legnagyobb elmozdulások: Nyitottság −11, Szelektivitás +6, Alkotás +6, Technológia −5

**A kiemelt intézmény rektorai a szimulációban**

- 2026–2036: 2029: Lovas Kornél; 2033: Major Sándor
- 2026–2051: 2029: Lovas Kornél; 2033: Major Sándor; 2037: Major Sándor; 2041: Fazekas Balázs; 2045: Fazekas Balázs; 2049: Erdős János
- 2026–2076: 2029: Lovas Kornél; 2033: Major Sándor; 2037: Major Sándor; 2041: Fazekas Balázs; 2045: Fazekas Balázs; 2049: Erdős János; 2053: Erdős János; 2057: Beatrice Chapman; 2061: Beatrice Chapman; 2065: Balla Zoltán; 2069: Balla Zoltán; 2073: Révész Viktor; 2074: Balla Zoltán
- 1990–2015: 1992: Soproni József (valós személy, szimulált megválasztás); 1996: Zámbó-Lengyel Zsolt; 2000: Zámbó-Lengyel Zsolt; 2004: Fazekas Balázs; 2008: Fazekas Balázs; 2012: Perényi Miklós (valós személy, szimulált megválasztás)
- 1925–1975: 1928: Mészáros Ferenc; 1934: Bartók Béla (valós személy, szimulált megválasztás); 1940: Bartók Béla (valós személy, szimulált megválasztás); 1946: Bartók Béla (valós személy, szimulált megválasztás); 1951: Faragó Miklós; 1957: Faragó Miklós; 1963: Dallos Zsuzsanna; 1969: Révész Benedek
- 1875–1925: 1880: Sebők Csenge; 1886: Ács Kornél; 1892: Ács Kornél; 1898: Zsigmond Sára; 1903: Konrad Hartmann; 1909: Konrad Hartmann; 1915: Konrad Hartmann; 1921: Konrad Hartmann
- 2026–2051, Bécs: 2027: Sophie Wagner; 2031: Sebastian Jung; 2035: Sebastian Jung; 2039: Elias Werner; 2043: Elias Werner; 2047: Georg Seidl; 2051: Helena Huber

### 3.3 Mit mutatnak a futások

**Generációváltás.** Tíz év alatt a kezdő oktatói kar 41%-a, huszonöt év alatt 78%-a cserélődik ki, ötven év alatt a teljes kar. Az új oktatók túlnyomó része a szimulációban végzett hallgatóból lesz tanár: ötven év után 96%. A kar átlagéletkora 48 és 54 év között marad. A dokumentált valós személyek aránya az oktatók között a 2026-os futásban 42%-ról tíz év alatt 19%-ra, huszonöt év alatt 2%-ra, harminc év alatt nullára fogy: a világot fokozatosan a generált szereplők veszik át.

**Vezetőválasztások.** Minden futásban minden intézmény élén más áll a végén, mint a kezdőnapon. A rektorválasztások nagyjából felében változik a rektor személye, a többiben a hivatalban lévőt választják újra. Fenntartói felülbírálat ritka (futásonként 0–4), és az alacsony autonómiájú környezetekhez kötődik. Valós személyt is megválaszthat a szenátus (az 1925-ös és az 1990-es futásban előfordul); a jelentés és a felület ezt szimulált megválasztásként jelöli.

**Pedagógiai reformok.** A szenátusok a javaslatok 62–74%-át fogadják el; a többi elbukik. Reformmozgalmak szerveződnek, és nem mind jár sikerrel (az 1925-ös futásban 11-ből 6, az 1875-ösben 3-ból 1). Az intézmények profilja lassan mozdul: ötven év alatt átlagosan 0,08-et a tízdimenziós térben, a Zeneakadémia a 2026-os futásban főként az alkotás (+16 pont) és az integrált tanítási mód (+9 pont) felé. Az intézmények közben nem olvadnak egybe.

**Módszerek.** A módszerek korhűen jelennek meg: 1875 és 1925 között csak a mesteriskola létezik, 1975-re az elméletben megalapozott képzés az oktatók 29%-át adja, a 2026-os futásokban négy módszer él egymás mellett számottevő súllyal. Az IRZ önálló futásban ötven év alatt is 1% körül marad: magától nem terjed el, ahhoz valakinek be kell vezetnie. Hogy a bevezetése mit ér, azt a `tests/reform.test.ts` méri.

**Pénzügyek.** Az intézményi évek 9–13%-ában van 5%-nál nagyobb hiány; megszorítások előfordulnak, és el is múlnak. A legnagyobb adósság egy futásban sem haladta meg az éves kiadás 35%-át. Intézmények megszűnnek (három év fizetésképtelenség után) és újak alakulnak: ötven év alatt 2 megszűnés és 5 alapítás a 2026-os futásban.

**Életpályák.** A pályakezdők tizennégy pályán oszlanak el, a normált entrópia 0,86–0,87. A zenei pályák közül a leggyakoribb a zeneiskolai és középfokú tanári (17–18%); minden negyedik végzett a zenén kívül helyezkedik el. Az átlagos siker pályánként 0,42 és 0,66 között van, vagyis nem csak a szólistapálya számít sikernek: a tanári, a zenekari és a kulturális vezetői pálya átlaga magasabb a szólistáénál.

**Nemzetközi mozgás.** Ötven év alatt háromezer hallgató folytatja más intézményben, hétezer megy részképzésre, 54 oktató igazol át. A partnerségek száma 43 és 61 között mozog.

### 3.4 Amit a futások nem igazolnak, és ami feltűnt

- **A kiemelt intézmény létszáma lapos.** A Zeneakadémia létszáma a 2026-os futásokban 896-on áll: a többszörös túljelentkezés miatt mindig a keretszám tölti be, a létszám csak akkor változik, ha a szenátus a keretszámhoz nyúl. Ez a modellben következetes, de egyhangú.
- **A Zeneakadémia presztízse a 2026-os futásban csökken.** Ötven év alatt 0,72-ről 0,64-re, miközben a világátlag nagyjából szinten marad. A végzettek minőségének mutatója több futásban a kezdő értéknél lejjebb áll be (0,69-ről 0,62–0,63-ra); ez részben a kezdőérték kalibrálásából adódik, nem tartós romlásból (az 1990-es futásban nem változik, az 1875-ösben nő). Az okát nem vizsgáltuk ki részletesen.
- **A történelmi futások nem a történelmet játsszák újra.** A kezdőnap dokumentált, utána a szimuláció a saját útját járja: az 1925-ös futásban például a szenátus 1934-ben valós személyt választ rektorrá, ami nem történt meg. A háborúk, a rendszerváltások és a tényleges intézménytörténet eseményei nincsenek beépítve; önálló módban a környezetet egyszerű, korszakonként hangolt modell adja.
- **A korszakok társadalmi korlátait a modell nem képezi le.** A generált hallgatók nemek szerinti megoszlása nem függ a kortól, és vezetővé bárki válhat: az 1875-ös futásban 1880-ban nő áll a Zeneakadémia élén, ami a korban nem volt lehetséges.
- **Valós személyek nem halnak meg a szimulációban.** A játék valós személyhez nem rendel halálesetet; az oktatói pályájuk nyugdíjazással ér véget. Ezért egy valós személy a szimulációban tovább lehet aktív, mint a valóságban.
- **Egyetlen mag.** Minden futás a `vegso` maggal készült (a tesztek más magokkal dolgoznak). Sok maggal végzett, eloszlást mérő sorozat nem készült.
- **A pénzügyi nagyságrendek modellértékek.** A stabilitási ellenőrzés a modell belső egyensúlyát méri, nem a valós költségvetésekhez való hűséget.

## 4. Böngészős próba

A két build (`dist/index.html`, `dist/kozos.html`) Chromiumban, automatizált vezérléssel futott, három méretben: 1440×900 (asztali), 900×1180 (táblagép), 390×844 (mobil), világos és sötét témában.

- Mind a tizenöt képernyő felépül mindhárom méretben, konzolhiba és vízszintes túlcsordulás nélkül; a fülek és a részletlapok (valós és generált személy, tanszék, módszer, javaslat) megnyílnak.
- Megfigyelőként: a „+1 év” 365 napot léptet; a kiemelt intézmény átváltható (Budapestről Bécsre); a mentés megmarad, és újratöltés után ugyanazon a napon folytatódik; háromszoros sebességen három másodperc alatt nagyjából 250 nap telik el.
- Rektorként: a rektori hatáskörű döntés azonnal érvénybe lép; a szenátusi javaslat napirendre kerül, az idő a szavazásnál megáll; az IRZ kísérleti bevezetéséről szóló javaslatot a szenátus elfogadta; a pályanapló vezeti az eseményeket.
- Összekapcsolva: egy év után a két világ naptára egyezik, Magyarország környezetének forrása a politikai szimulátor, a közös mentés működik.

Amit a próba nem fed le: valódi érintőképernyős eszköz, Safari és Firefox, hosszú (több órás) játék egy böngészőfülben, akadálymentességi vizsgálat képernyőolvasóval.

## 5. A politikai szimulátor épsége

A Zeneakadémia Manager külön mappában él, és a politikai szimulátor forrását csak olvassa.

- A `political-simulator/` mappában a munka végén nincs módosított vagy új követett fájl (`git status` üres).
- `npm run check` a politikai szimulátorban: hibátlan.
- `npm test` a politikai szimulátorban: 274 teszt, 274 teljesült, 0 hiba (536 másodperc).
- A `tests/link.test.ts` külön ellenőrzi, hogy az összekapcsolt futásban a politikai világ állapota 90 napon át bitre azonos az önálló futáséval.

## 6. Megismétlés

```bash
cd political-simulator && npm ci && npm run check && npm test
cd ../zeneakademia-manager && npm ci && npm run check && npm test && npm run build
node tools/longrun.ts --from 2026 --years 50 --seed vegso     # az állapotkivonat: 362c15fb4b7a18f0
```
