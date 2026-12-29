# Teszteredmények

Ez a dokumentum azt rögzíti, mit ellenőriztünk a Zeneakadémia Manager 1.0 alapverzióján, milyen eredménnyel, és mit nem. A számok a `vegso` magú futásokból származnak, 2026. december 29-i állapot szerint; a futások determinisztikusak, a lenti parancsokkal bárki megismételheti őket (az állapotkivonatnak egyeznie kell).

## 1. Összefoglaló

| Mit | Eredmény |
|---|---|
| Típusellenőrzés (`npm run check`) | hibátlan |
| Tesztek (`npm test`) | 31 / 31 teljesült, nagyjából 45 másodperc |
| Önálló hosszú futások (10, 25, 50 év; négy kezdőév, két kiemelt intézmény) | 7 futás, mindegyikben 16 / 16 ellenőrzés teljesült |
| Böngészős próba (asztali, táblagép, mobil) | minden képernyő felépül, konzolhiba és vízszintes túlcsordulás nélkül |
| A politikai szimulátor (GPS 2.0) épsége | forrása változatlan; típusellenőrzése hibátlan, helyben (Node 22) 274 / 274 tesztje teljesült; a saját CI-ja Node 24 alatt egy, már korábban is hibás tesztet jelez (lásd az 5. pontot) |
| Környezetfüggetlenség | a zenei szimuláció állapotkivonata Node 22 és Node 24 alatt azonos |

## 2. Tesztek

| Fájl | Mit ellenőriz |
|---|---|
| `tests/core.test.ts` | azonos magból azonos világ; mentés és betöltés után a futás ugyanúgy folytatódik; az állapot tiszta JSON; mind a nyolc kezdőév felépül és lefut rajta egy tanév; 1970 előtt is zajlanak választások; az 1875-ös világ korhű (csak a már működő intézmények és az akkor létező módszerek); a szenátusban a vezetők mellett választott oktatók és hallgatói küldöttek ülnek, a végzett küldöttek helye betöltődik |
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
| A végén: intézmény / hallgató / oktató (tényleges fő) | 18 / 19754 / 1081 | 18 / 19570 / 1050 | 20 / 19724 / 1056 | 18 / 19168 / 1029 | 18 / 16070 / 834 | 15 / 10294 / 507 | 18 / 19737 / 1111 |
| Oktatók: a kezdő karból maradt / a szimulációban végzett | 59% / 24% | 22% / 61% | 0% / 97% | 33% / 52% | 0% / 94% | 0% / 85% | 22% / 64% |
| Az oktatók átlagéletkora a végén | 49,1 | 49,1 | 53,5 | 50,7 | 46,9 | 47,9 | 48,5 |
| Rektorválasztás / rektorváltás / fenntartói felülbírálat | 41 / 22 / 1 | 106 / 57 / 2 | 220 / 121 / 2 | 105 / 59 / 1 | 138 / 69 / 2 | 116 / 57 / 1 | 103 / 59 / 0 |
| Tanszékvezető-váltás / dékánváltás | 106 / 20 | 307 / 83 | 605 / 199 | 299 / 87 | 469 / 158 | 307 / 90 | 319 / 96 |
| Javaslatok: elfogadott / elutasított | 158 / 76 | 328 / 162 | 622 / 297 | 357 / 137 | 382 / 270 | 239 / 182 | 332 / 139 |
| Elfogadási arány | 68% | 67% | 68% | 72% | 59% | 57% | 70% |
| Reformmozgalom / ebből sikeres | 14 / 8 | 16 / 9 | 17 / 10 | 18 / 15 | 9 / 6 | 8 / 4 | 15 / 11 |
| Átlagos elmozdulás / intézmények közti távolság (kezdetben) | 0,03 / 0,12 (0,12) | 0,05 / 0,11 (0,12) | 0,09 / 0,10 (0,12) | 0,05 / 0,15 (0,12) | 0,06 / 0,07 (0,09) | 0,04 / 0,06 (0,07) | 0,05 / 0,14 (0,12) |
| Tanszék: új / összevont / megszüntetett | 7 / 1 / 3 | 20 / 3 / 4 | 33 / 8 / 9 | 22 / 4 / 4 | 16 / 1 / 4 | 8 / 1 / 5 | 18 / 3 / 6 |
| 5%-nál nagyobb hiányú intézményi évek / legnagyobb adósság az éves kiadáshoz | 11% / 1% | 12% / 1% | 11% / 30% | 12% / 15% | 10% / 0% | 13% / 0% | 12% / 62% |
| Intézmény: megszűnt / alakult | 0 / 2 | 1 / 3 | 1 / 5 | 1 / 3 | 1 / 5 | 0 / 5 | 1 / 3 |
| Pályakezdők / a pályák normált entrópiája | 5982 / 0,87 | 15289 / 0,87 | 30615 / 0,87 | 14908 / 0,87 | 27975 / 0,87 | 13666 / 0,86 | 15305 / 0,87 |
| Átlagos siker pályánként (legkisebb–legnagyobb) | 0,48–0,64 | 0,49–0,64 | 0,49–0,65 | 0,48–0,63 | 0,43–0,59 | 0,42–0,58 | 0,49–0,65 |
| Új mű / együttes / verseny | 2286 / 187 / 63 | 6152 / 456 / 158 | 13947 / 802 / 316 | 5777 / 424 / 158 | 8010 / 569 / 317 | 3729 / 363 / 316 | 6259 / 426 / 158 |
| Intézményváltó hallgató / oktatói átigazolás / részképzés / partnerség | 602 / 10 / 1608 / 49 | 1459 / 21 / 4156 / 57 | 2979 / 38 / 7805 / 66 | 1491 / 18 / 3743 / 53 | 947 / 67 / 5795 / 52 | 448 / 63 / 2810 / 39 | 1485 / 29 / 4513 / 53 |
| Valós személy / szabálysértő | 391 / 0 | 391 / 0 | 391 / 0 | 646 / 0 | 522 / 0 | 182 / 0 | 403 / 0 |
| Futásidő / mentés mérete | 7,6 mp / 5,2 MB | 18,1 mp / 6,5 MB | 34,5 mp / 8,3 MB | 16,7 mp / 6,3 MB | 28,3 mp / 5,8 MB | 10,8 mp / 3,6 MB | 18,0 mp / 6,6 MB |
| Állapotkivonat | `d5279c4afbf6f4d5` | `501c51d2f002def7` | `2ba1be44f00c15d4` | `e6d7c3960dc1ce3b` | `33963c88a93cb428` | `ce338379a9124dbb` | `314832151938d4c8` |

**Tanítási módszerek megoszlása az oktatók között a futás végén**

- 2026–2036: Hagyományos mesteriskola 33%, Elméletben megalapozott képzés 29%, Digitálisan támogatott gyakorlás 20%, Historikus előadói gyakorlat 15%, Rögtönzésközpontú műhely 2%, Versenyfelkészítő műhely 1%
- 2026–2051: Elméletben megalapozott képzés 40%, Hagyományos mesteriskola 21%, Digitálisan támogatott gyakorlás 20%, Historikus előadói gyakorlat 16%, Rögtönzésközpontú műhely 2%, Versenyfelkészítő műhely 1%, Integrált Repertoáralapú Zenetanulás (IRZ) 0%
- 2026–2076: Elméletben megalapozott képzés 40%, Digitálisan támogatott gyakorlás 24%, Historikus előadói gyakorlat 19%, Hagyományos mesteriskola 14%, Rögtönzésközpontú műhely 2%, Versenyfelkészítő műhely 0%, Integrált Repertoáralapú Zenetanulás (IRZ) 0%
- 1990–2015: Hagyományos mesteriskola 41%, Elméletben megalapozott képzés 36%, Historikus előadói gyakorlat 18%, Digitálisan támogatott gyakorlás 2%, Versenyfelkészítő műhely 1%, Rögtönzésközpontú műhely 1%
- 1925–1975: Hagyományos mesteriskola 71%, Elméletben megalapozott képzés 28%, Versenyfelkészítő műhely 2%, Rögtönzésközpontú műhely 0%
- 1875–1925: Hagyományos mesteriskola 100%
- 2026–2051, Bécs: Elméletben megalapozott képzés 38%, Hagyományos mesteriskola 23%, Digitálisan támogatott gyakorlás 22%, Historikus előadói gyakorlat 15%, Rögtönzésközpontú műhely 3%, Versenyfelkészítő műhely 1%

**A kiemelt intézmény**

- 2026–2036: hallgatók 839 → 896, presztízs 0,72 → 0,75, végzettek minősége 0,69 → 0,62; profil: hagyományőrző mesteriskola → hagyományőrző mesteriskola; legnagyobb elmozdulások: Alkotás +5, Pályakép +3, Technológia −3, Tanítási mód +2
- 2026–2051: hallgatók 839 → 896, presztízs 0,72 → 0,68, végzettek minősége 0,69 → 0,62; profil: hagyományőrző mesteriskola → mesteriskola; legnagyobb elmozdulások: Alkotás +10, Pályakép +6, Tanítási mód +5, Technológia −4
- 2026–2076: hallgatók 839 → 896, presztízs 0,72 → 0,65, végzettek minősége 0,69 → 0,61; profil: hagyományőrző mesteriskola → kánonközpontú iskola; legnagyobb elmozdulások: Alkotás +14, Tanítási mód +8, Szelektivitás −5, Pályakép +4
- 1990–2015: hallgatók 820 → 877, presztízs 0,72 → 0,75, végzettek minősége 0,69 → 0,61; profil: hagyományőrző mesteriskola → hagyományőrző mesteriskola; legnagyobb elmozdulások: Technológia +12, Alkotás +6, Tanítási mód +4, Pályakép +3
- 1925–1975: hallgatók 659 → 659, presztízs 0,72 → 0,67, végzettek minősége 0,69 → 0,65; profil: hagyományőrző szólistaképző mesteriskola → hagyományőrző mesteriskola; legnagyobb elmozdulások: Alkotás +9, Tanítási mód +5, Pályakép +5, Repertoár +5
- 1875–1925: hallgatók 51 → 52, presztízs 0,62 → 0,73, végzettek minősége 0,67 → 0,74; profil: hagyományőrző szólistaképző mesteriskola → hagyományőrző szólistaképző mesteriskola; legnagyobb elmozdulások: Repertoár +9, Tanár és hallgató +6, Pályakép +4, Reformkészség +4
- 2026–2051, Bécs: hallgatók 2993 → 3193, presztízs 0,82 → 0,78, végzettek minősége 0,70 → 0,63; profil: hagyományőrző előadóképző iskola → kánonközpontú iskola; legnagyobb elmozdulások: Alkotás +7, Tanítási mód +5, Pályakép +5, Szelektivitás −4

**A kiemelt intézmény rektorai a szimulációban**

- 2026–2036: 2029: Lovas Kornél; 2033: Tóth Lívia
- 2026–2051: 2029: Lovas Kornél; 2033: Tóth Lívia; 2037: Fazekas Balázs; 2041: Fazekas Balázs; 2045: Rónai Sándor; 2049: Rónai Sándor
- 2026–2076: 2029: Lovas Kornél; 2033: Tóth Lívia; 2037: Fazekas Balázs; 2041: Fazekas Balázs; 2045: Rónai Sándor; 2049: Rónai Sándor; 2053: Kocsis Dávid; 2057: Vámos Dóra; 2061: Vámos Dóra; 2065: Ács Géza; 2069: Ács Géza; 2073: Bozsik Lilla
- 1990–2015: 1992: Soproni József (valós személy, szimulált megválasztás); 1996: Major Sándor; 2000: Major Sándor; 2004: Fazekas Balázs; 2008: Fazekas Balázs; 2012: Kocsis Dávid
- 1925–1975: 1928: Mészáros Ferenc; 1934: Kocsis Dávid; 1940: Kocsis Dávid; 1946: Kocsis Dávid; 1952: Kocsis Dávid; 1956: Faragó Miklós; 1962: Faragó Miklós; 1966: Major Rezső; 1972: Vadász Dezső
- 1875–1925: 1880: Sebők Csenge; 1886: Ács Kornél; 1892: Somogyi Bálint; 1898: Somogyi Bálint; 1904: Somogyi Bálint; 1909: Popper Dávid (valós személy, szimulált megválasztás); 1913: Gergely Péter; 1919: Kerekes Margit; 1925: Kerekes Margit
- 2026–2051, Bécs: 2027: Sophie Wagner; 2031: Sebastian Jung; 2035: Sebastian Jung; 2039: Hildegard Hofer; 2043: Hildegard Hofer; 2047: Moritz Götz; 2051: Moritz Götz

### 3.3 Mit mutatnak a futások

**Generációváltás.** Tíz év alatt a kezdő oktatói kar 41%-a, huszonöt év alatt 78%-a cserélődik ki, ötven év alatt a teljes kar. Az új oktatók túlnyomó része a szimulációban végzett hallgatóból lesz tanár: ötven év után 97%. A kar átlagéletkora 47 és 54 év között marad. A dokumentált valós személyek aránya az oktatók között a 2026-os futásban 42%-ról tíz év alatt 19%-ra, huszonöt év alatt 3%-ra, harmincöt év alatt nullára fogy: a világot fokozatosan a generált szereplők veszik át.

**Vezetőválasztások.** Minden futásban minden intézmény élén más áll a végén, mint a kezdőnapon. A rektorválasztások nagyjából felében változik a rektor személye, a többiben a hivatalban lévőt választják újra. Fenntartói felülbírálat ritka (futásonként 0–2), és az alacsony autonómiájú környezetekhez kötődik. Valós személyt is megválaszthat a szenátus (az 1990-es és az 1875-ös futásban előfordul); a jelentés és a felület ezt szimulált megválasztásként jelöli.

**Pedagógiai reformok.** A szenátusok a javaslatok 57–72%-át fogadják el; a többi elbukik. Reformmozgalmak szerveződnek, és nem mind jár sikerrel (a 2026-os ötvenéves futásban 17-ből 10, az 1875-ösben 8-ból 4). Az intézmények profilja lassan mozdul: ötven év alatt átlagosan 0,09-et a tízdimenziós térben, a Zeneakadémia a 2026-os futásban főként az alkotás (+14 pont) és az integrált tanítási mód (+8 pont) felé. Az intézmények közben nem olvadnak egybe.

**Módszerek.** A módszerek korhűen jelennek meg: 1875 és 1925 között csak a mesteriskola létezik, 1975-re az elméletben megalapozott képzés az oktatók 28%-át adja, a 2026-os futásokban négy módszer él egymás mellett számottevő súllyal. Az IRZ önálló futásban ötven év alatt is 1% alatt marad: magától nem terjed el, ahhoz valakinek be kell vezetnie. Hogy a bevezetése mit ér, azt a `tests/reform.test.ts` méri.

**Pénzügyek.** Az intézményi évek 10–13%-ában van 5%-nál nagyobb hiány; megszorítások előfordulnak, és el is múlnak. A legnagyobb adósság hat futásban nem haladta meg az éves kiadás 30%-át; a bécsi kiemelésű futásban egy intézményé elérte a 62%-ot (a küszöb 120%). Intézmények megszűnnek (három év fizetésképtelenség után) és újak alakulnak: ötven év alatt 1 megszűnés és 5 alapítás a 2026-os futásban.

**Életpályák.** A pályakezdők tizennégy pályán oszlanak el, a normált entrópia 0,86–0,87. A zenei pályák közül a leggyakoribb a zeneiskolai és középfokú tanári (17–18%); minden negyedik végzett a zenén kívül helyezkedik el. Az átlagos siker pályánként 0,42 és 0,65 között van, vagyis nem csak a szólistapálya számít sikernek: a tanári, a zenekari és a kulturális vezetői pálya átlaga minden futásban magasabb a szólistáénál.

**Nemzetközi mozgás.** Ötven év alatt közel háromezer hallgató folytatja más intézményben, közel nyolcezer megy részképzésre, 38 oktató igazol át. A partnerségek száma a futások végén 39 és 66 között van.

### 3.4 Amit a futások nem igazolnak, és ami feltűnt

- **A kiemelt intézmény létszáma lapos.** A Zeneakadémia létszáma a 2026-os futásokban 896-on áll: a többszörös túljelentkezés miatt mindig a keretszám tölti be, a létszám csak akkor változik, ha a szenátus a keretszámhoz nyúl. Ez a modellben következetes, de egyhangú.
- **A Zeneakadémia presztízse a 2026-os futásban csökken.** Ötven év alatt 0,72-ről 0,65-re, miközben a világátlag nagyjából szinten marad (0,77-ről 0,75-re). A végzettek minőségének mutatója a legtöbb futásban a kezdőérték alá áll be (0,69-ről 0,61–0,65-re), az 1875-ös futásban nő. Ez arra utal, hogy a kezdőérték a modell egyensúlyához képest magasra van állítva; az okát nem vizsgáltuk ki részletesen.
- **A történelmi futások nem a történelmet játsszák újra.** A kezdőnap dokumentált, utána a szimuláció a saját útját járja: az 1875-ös futásban például a szenátus 1909-ben valós személyt választ az intézmény élére, ami a valóságban nem történt meg. A háborúk, a rendszerváltások és a tényleges intézménytörténet eseményei nincsenek beépítve; önálló módban a környezetet egyszerű, korszakonként hangolt modell adja.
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

- A `political-simulator/` mappában a munka végén nincs módosított vagy új követett fájl (`git status` üres); a mappa tartalma azonos a `claude/gps-2-0` ág beolvasztott állapotával (`b497be7`).
- `npm run check` a politikai szimulátorban: hibátlan.
- `npm test` a politikai szimulátorban, helyben, Node 22.24 alatt: 274 teszt, 274 teljesült, 0 hiba (536 másodperc).
- A `tests/link.test.ts` külön ellenőrzi, hogy az összekapcsolt futásban a politikai világ állapota 90 napon át bitre azonos az önálló futáséval.

**Ismert, a Zeneakadémia Managertől független hiba a politikai szimulátor folyamatos integrációjában.** A GitHubon a politikai szimulátor saját munkafolyamata Node 24 alatt fut, és ott egy teszt elbukik (273 / 274): a `tests/longrun.test.ts` huszonöt éves esete, „van, ahol többször vált a győztes” üzenettel. Ugyanez a teszt a politikai szimulátor saját ágán (`claude/gps-2-0`) már a beolvasztott állapotnál (`b497be7`) is elbukott, és a munkafolyamat az azt megelőző két változatnál is hibát jelzett; a hiba tehát a Zeneakadémia Manager előtt keletkezett. Helyben megismételhető: ugyanaz a teszt Node 22.24 alatt teljesül, Node 24.24 alatt elbukik, tehát a politikai szimuláció e futása a Node változatától függően másként alakul. A politikai szimulátor forrásához nem nyúltunk, ezért a hibát nem javítottuk. Lehetséges ok, megerősítés nélkül: a `src/polity/regime.ts` egy helyen a motor saját, platformfüggetlen logaritmusa helyett a beépített `Math.log` függvényt hívja.

## 5/A. Környezetfüggetlenség

A zenei szimuláció a közös motor platformfüggetlen matematikáját és számformázóját használja; a szimulációs kódban nincs beépített transzcendens függvény és nyelvi beállítástól függő formázás.

| Futás | Node 22.24 | Node 24.24 |
|---|---|---|
| 2026–2036, `vegso` mag | `d5279c4afbf6f4d5` | `d5279c4afbf6f4d5` |
| 1925–1975, `vegso` mag | `33963c88a93cb428` | `33963c88a93cb428` |

A Zeneakadémia Manager folyamatos integrációja Node 24 alatt fut (típusellenőrzés, tesztek, huszonöt éves önálló futás, build), és zöld. Böngészők közötti összevetés (Chromium, Firefox, Safari) nem készült.

## 6. Megismétlés

```bash
cd political-simulator && npm ci && npm run check && npm test
cd ../zeneakademia-manager && npm ci && npm run check && npm test && npm run build
node tools/longrun.ts --from 2026 --years 50 --seed vegso     # az állapotkivonat: 2ba1be44f00c15d4
```
