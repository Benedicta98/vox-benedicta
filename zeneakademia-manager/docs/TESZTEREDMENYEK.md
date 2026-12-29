# Teszteredmények

Ez a dokumentum azt rögzíti, mit ellenőriztünk a Zeneakadémia Manager 1.0 alapverzióján, milyen eredménnyel, és mit nem. A számok a `vegso` magú futásokból származnak, 2026. december 29-i állapot szerint; a futások determinisztikusak, a lenti parancsokkal bárki megismételheti őket (az állapotkivonatnak egyeznie kell).

## 1. Összefoglaló

| Mit | Eredmény |
|---|---|
| Típusellenőrzés (`npm run check`) | hibátlan |
| Tesztek (`npm test`) | 32 / 32 teljesült, nagyjából 45 másodperc |
| Önálló hosszú futások (10, 25, 50 év; négy kezdőév, két kiemelt intézmény) | 7 futás, mindegyikben 16 / 16 ellenőrzés teljesült |
| Böngészős próba (asztali, táblagép, mobil) | minden képernyő felépül, konzolhiba és vízszintes túlcsordulás nélkül |
| A politikai szimulátor (GPS 2.0) épsége | forrása változatlan; típusellenőrzése hibátlan, helyben (Node 22) 274 / 274 tesztje teljesült; a saját CI-ja Node 24 alatt egy, már korábban is hibás tesztet jelez (lásd az 5. pontot) |
| Környezetfüggetlenség | a zenei szimuláció állapotkivonata Node 22 és Node 24 alatt azonos |

## 2. Tesztek

| Fájl | Mit ellenőriz |
|---|---|
| `tests/core.test.ts` | azonos magból azonos világ; mentés és betöltés után a futás ugyanúgy folytatódik; az állapot tiszta JSON; mind a nyolc kezdőév felépül és lefut rajta egy tanév; 1970 előtt is zajlanak választások; az 1875-ös világ korhű (csak a már működő intézmények és az akkor létező módszerek); a szenátusban a vezetők mellett választott oktatók és hallgatói küldöttek ülnek, a végzett küldöttek helye betöltődik |
| `tests/real.test.ts` | a kezdőnapon a dokumentált vezető áll az intézmény élén, máshol generált szereplő; régi, záró dátum nélküli vezetői adatot a játék nem állít tényként; valós személynek nincs kitalált jelleme, saját álláspontja, iskolája, és egyszer szerepel; a szabályok tizenkét év szimuláció után is érvényesek; a szimuláció nem írja át az adatbázist; a kézi sorok jelöltek; a Zeneakadémia vezetői sora a kézi forrás szerint áll össze (lezárt 2013-as megbízás, megbízott vezető, 2025-től új rektor), a napra pontos kezdetű tisztség csak a kezdőnaptól számít, a Wikidata-elem nélküli vezetőről csak a forrásban közölt adat szerepel |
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
| Kezdés: intézmény / szereplő / valós személy | 16 / 3528 / 392 | 16 / 3528 / 392 | 16 / 3528 / 392 | 16 / 3437 / 646 | 14 / 2836 / 522 | 10 / 1391 / 182 | 16 / 3601 / 404 |
| A végén: intézmény / hallgató / oktató (tényleges fő) | 18 / 19848 / 1096 | 18 / 19691 / 1056 | 20 / 19628 / 1039 | 18 / 19168 / 1029 | 18 / 15994 / 846 | 15 / 10294 / 507 | 17 / 19706 / 1107 |
| Oktatók: a kezdő karból maradt / a szimulációban végzett | 59% / 24% | 22% / 61% | 0% / 96% | 33% / 52% | 0% / 96% | 0% / 85% | 22% / 62% |
| Az oktatók átlagéletkora a végén | 49,1 | 48,7 | 53,9 | 50,7 | 47,4 | 47,9 | 48,7 |
| Rektorválasztás / rektorváltás / fenntartói felülbírálat | 39 / 19 / 0 | 103 / 57 / 1 | 222 / 124 / 2 | 105 / 59 / 1 | 138 / 70 / 2 | 116 / 57 / 1 | 103 / 60 / 1 |
| Tanszékvezető-váltás / dékánváltás | 120 / 24 | 325 / 91 | 626 / 206 | 299 / 87 | 490 / 157 | 307 / 90 | 322 / 101 |
| Javaslatok: elfogadott / elutasított | 154 / 61 | 326 / 121 | 612 / 243 | 357 / 137 | 405 / 240 | 239 / 182 | 337 / 141 |
| Elfogadási arány | 72% | 73% | 72% | 72% | 63% | 57% | 71% |
| Reformmozgalom / ebből sikeres | 15 / 12 | 21 / 14 | 21 / 14 | 18 / 15 | 11 / 6 | 8 / 4 | 21 / 13 |
| Átlagos elmozdulás / intézmények közti távolság (kezdetben) | 0,02 / 0,12 (0,12) | 0,05 / 0,12 (0,12) | 0,08 / 0,11 (0,12) | 0,05 / 0,15 (0,12) | 0,06 / 0,09 (0,09) | 0,04 / 0,06 (0,07) | 0,05 / 0,12 (0,12) |
| Tanszék: új / összevont / megszüntetett | 9 / 2 / 2 | 22 / 4 / 4 | 37 / 8 / 12 | 22 / 4 / 4 | 17 / 2 / 3 | 8 / 1 / 5 | 26 / 4 / 6 |
| 5%-nál nagyobb hiányú intézményi évek / legnagyobb adósság az éves kiadáshoz | 11% / 0% | 10% / 23% | 12% / 90% | 12% / 15% | 10% / 1% | 13% / 0% | 14% / 1% |
| Intézmény: megszűnt / alakult | 0 / 2 | 1 / 3 | 1 / 5 | 1 / 3 | 1 / 5 | 0 / 5 | 2 / 3 |
| Pályakezdők / a pályák normált entrópiája | 5973 / 0,86 | 15307 / 0,87 | 30757 / 0,87 | 14908 / 0,87 | 28225 / 0,87 | 13666 / 0,86 | 15287 / 0,86 |
| Átlagos siker pályánként (legkisebb–legnagyobb) | 0,47–0,65 | 0,48–0,66 | 0,49–0,64 | 0,48–0,63 | 0,43–0,60 | 0,42–0,58 | 0,49–0,64 |
| Új mű / együttes / verseny | 2200 / 166 / 63 | 6141 / 452 / 158 | 13712 / 817 / 316 | 5777 / 424 / 158 | 7854 / 582 / 317 | 3729 / 363 / 316 | 6395 / 472 / 158 |
| Intézményváltó hallgató / oktatói átigazolás / részképzés / partnerség | 590 / 9 / 1528 / 49 | 1465 / 20 / 4016 / 56 | 3082 / 52 / 7864 / 63 | 1491 / 18 / 3743 / 53 | 943 / 65 / 5804 / 51 | 448 / 63 / 2810 / 39 | 1529 / 24 / 4329 / 51 |
| Valós személy / szabálysértő | 392 / 0 | 392 / 0 | 392 / 0 | 646 / 0 | 522 / 0 | 182 / 0 | 404 / 0 |
| Futásidő / mentés mérete | 6,7 mp / 5,2 MB | 15,1 mp / 6,5 MB | 30,0 mp / 8,2 MB | 15,0 mp / 6,3 MB | 23,4 mp / 6,0 MB | 9,4 mp / 3,6 MB | 15,4 mp / 6,7 MB |
| Állapotkivonat | `735c49e503edcf96` | `c0db356ae2120a35` | `5ef9b48e07c669dd` | `31dc2e185b6faf00` | `533c89d4359e5490` | `b6b510fd0e66565a` | `e1f7c63978103afa` |

**Tanítási módszerek megoszlása az oktatók között a futás végén**

- 2026–2036: Hagyományos mesteriskola 36%, Elméletben megalapozott képzés 28%, Digitálisan támogatott gyakorlás 19%, Historikus előadói gyakorlat 15%, Rögtönzésközpontú műhely 2%, Versenyfelkészítő műhely 1%, Integrált Repertoáralapú Zenetanulás (IRZ) 0%
- 2026–2051: Elméletben megalapozott képzés 38%, Hagyományos mesteriskola 23%, Digitálisan támogatott gyakorlás 19%, Historikus előadói gyakorlat 17%, Rögtönzésközpontú műhely 3%, Versenyfelkészítő műhely 1%, Integrált Repertoáralapú Zenetanulás (IRZ) 0%
- 2026–2076: Elméletben megalapozott képzés 41%, Digitálisan támogatott gyakorlás 21%, Historikus előadói gyakorlat 18%, Hagyományos mesteriskola 17%, Rögtönzésközpontú műhely 3%, Versenyfelkészítő műhely 0%
- 1990–2015: Hagyományos mesteriskola 41%, Elméletben megalapozott képzés 36%, Historikus előadói gyakorlat 18%, Digitálisan támogatott gyakorlás 2%, Versenyfelkészítő műhely 1%, Rögtönzésközpontú műhely 1%
- 1925–1975: Hagyományos mesteriskola 70%, Elméletben megalapozott képzés 25%, Versenyfelkészítő műhely 4%, Rögtönzésközpontú műhely 0%, Historikus előadói gyakorlat 0%
- 1875–1925: Hagyományos mesteriskola 100%
- 2026–2051, Bécs: Elméletben megalapozott képzés 39%, Digitálisan támogatott gyakorlás 22%, Hagyományos mesteriskola 21%, Historikus előadói gyakorlat 15%, Rögtönzésközpontú műhely 2%, Versenyfelkészítő műhely 1%, Integrált Repertoáralapú Zenetanulás (IRZ) 0%

**A kiemelt intézmény**

- 2026–2036: hallgatók 839 → 896, presztízs 0,72 → 0,74, végzettek minősége 0,69 → 0,70; profil: hagyományőrző mesteriskola → hagyományőrző mesteriskola; legnagyobb elmozdulások: Technológia −3, Pályakép +3, Alkotás +2, Nyitottság −2
- 2026–2051: hallgatók 839 → 896, presztízs 0,72 → 0,71, végzettek minősége 0,69 → 0,69; profil: hagyományőrző mesteriskola → mesteriskola; legnagyobb elmozdulások: Alkotás +8, Tanítási mód +5, Pályakép +4, Nyitottság −2
- 2026–2076: hallgatók 839 → 896, presztízs 0,72 → 0,71, végzettek minősége 0,69 → 0,76; profil: hagyományőrző mesteriskola → mesteriskola; legnagyobb elmozdulások: Alkotás +15, Tanítási mód +9, Nyitottság −4, Repertoár +2
- 1990–2015: hallgatók 820 → 877, presztízs 0,72 → 0,75, végzettek minősége 0,69 → 0,61; profil: hagyományőrző mesteriskola → hagyományőrző mesteriskola; legnagyobb elmozdulások: Technológia +12, Alkotás +6, Tanítási mód +4, Pályakép +3
- 1925–1975: hallgatók 659 → 705, presztízs 0,72 → 0,74, végzettek minősége 0,69 → 0,74; profil: hagyományőrző szólistaképző mesteriskola → hagyományőrző szólistaképző mesteriskola; legnagyobb elmozdulások: Alkotás +9, Szelektivitás −5, Tanítási mód +5, Tanár és hallgató +4
- 1875–1925: hallgatók 51 → 52, presztízs 0,62 → 0,73, végzettek minősége 0,67 → 0,74; profil: hagyományőrző szólistaképző mesteriskola → hagyományőrző szólistaképző mesteriskola; legnagyobb elmozdulások: Repertoár +9, Tanár és hallgató +6, Pályakép +4, Reformkészség +4
- 2026–2051, Bécs: hallgatók 2993 → 3193, presztízs 0,82 → 0,79, végzettek minősége 0,70 → 0,64; profil: hagyományőrző előadóképző iskola → kánonközpontú iskola; legnagyobb elmozdulások: Alkotás +10, Tanítási mód +7, Nyitottság −6, Pályakép +3

**A kiemelt intézmény rektorai a szimulációban**

- 2026–2036: 2029: Farkas Gábor (valós személy, szimulált megválasztás); 2033: Tóth Lívia
- 2026–2051: 2029: Farkas Gábor (valós személy, szimulált megválasztás); 2033: Tóth Lívia; 2037: Kocsis Dávid; 2041: Kocsis Dávid; 2045: Fazekas Balázs; 2049: Kocsis Dávid
- 2026–2076: 2033: Tóth Lívia; 2037: Kocsis Dávid; 2041: Kocsis Dávid; 2045: Fazekas Balázs; 2049: Kocsis Dávid; 2052: Tordai Lilla; 2056: Tordai Lilla; 2060: Hidas Ernő; 2064: Hidas Ernő; 2068: Tordai Lilla; 2071: Hidas Ernő; 2075: Hidas Ernő
- 1990–2015: 1992: Soproni József (valós személy, szimulált megválasztás); 1996: Major Sándor; 2000: Major Sándor; 2004: Fazekas Balázs; 2008: Fazekas Balázs; 2012: Kocsis Dávid
- 1925–1975: 1928: Mészáros Ferenc; 1934: Dohnányi Ernő (valós személy, szimulált megválasztás); 1940: Dohnányi Ernő (valós személy, szimulált megválasztás); 1946: Faragó Miklós; 1952: Faragó Miklós; 1958: Faragó Miklós; 1964: Sebők Lőrinc; 1970: Sebők Lőrinc
- 1875–1925: 1880: Sebők Csenge; 1886: Ács Kornél; 1892: Somogyi Bálint; 1898: Somogyi Bálint; 1904: Somogyi Bálint; 1909: Popper Dávid (valós személy, szimulált megválasztás); 1913: Gergely Péter; 1919: Kerekes Margit; 1925: Kerekes Margit
- 2026–2051, Bécs: 2027: Sophie Wagner; 2031: Sebastian Jung; 2035: Sebastian Jung; 2039: Johannes Reiter; 2043: Johannes Reiter; 2047: Moritz Götz; 2051: Moritz Götz

### 3.3 Mit mutatnak a futások

**Generációváltás.** Tíz év alatt a kezdő oktatói kar 41%-a, huszonöt év alatt 78%-a cserélődik ki, ötven év alatt a teljes kar. Az új oktatók túlnyomó része a szimulációban végzett hallgatóból lesz tanár: ötven év után 96%. A kar átlagéletkora 47 és 54 év között marad. A dokumentált valós személyek aránya az oktatók között a 2026-os futásban 42%-ról tíz év alatt 20%-ra, huszonöt év alatt 3%-ra, harmincöt év alatt nullára fogy: a világot fokozatosan a generált szereplők veszik át.

**Vezetőválasztások.** Minden futásban minden intézmény élén más áll a végén, mint a kezdőnapon. A rektorválasztások nagyjából felében változik a rektor személye, a többiben a hivatalban lévőt választják újra. Fenntartói felülbírálat ritka (futásonként 0–2), és az alacsony autonómiájú környezetekhez kötődik. Valós személyt is megválaszthat a szenátus, és ez négy kezdőévnél elő is fordul: a 2026-os futásban a kezdőnapon hivatalban lévő dokumentált rektort 2029-ben újraválasztják, 2033-ban már generált szereplő követi; az 1925-ös futásban a szenátus 1934-ben Dohnányi Ernőt választja meg. Ez utóbbi év egybeesik a valós kinevezés évével, de a futásban szimulált esemény, nem a történelem visszajátszása. A jelentés és a felület minden ilyen esetet szimulált megválasztásként jelöl.

**Pedagógiai reformok.** A szenátusok a javaslatok 57–73%-át fogadják el; a többi elbukik. Reformmozgalmak szerveződnek, és nem mind jár sikerrel (a 2026-os ötvenéves futásban 21-ből 14, az 1875-ösben 8-ból 4). Az intézmények profilja lassan mozdul: ötven év alatt átlagosan 0,08-at a tízdimenziós térben, a Zeneakadémia a 2026-os futásban főként az alkotás (+15 pont) és az integrált tanítási mód (+9 pont) felé. Az intézmények közben nem olvadnak egybe.

**Módszerek.** A módszerek korhűen jelennek meg: 1875 és 1925 között csak a mesteriskola létezik, 1975-re az elméletben megalapozott képzés az oktatók 25%-át adja, a 2026-os futásokban négy módszer él egymás mellett számottevő súllyal. Az IRZ önálló futásban ötven év alatt is 1% alatt marad: magától nem terjed el, ahhoz valakinek be kell vezetnie. Hogy a bevezetése mit ér, azt a `tests/reform.test.ts` méri.

**Pénzügyek.** Az intézményi évek 10–14%-ában van 5%-nál nagyobb hiány; megszorítások előfordulnak, és el is múlnak. A legnagyobb adósság hat futásban nem haladta meg az éves kiadás 23%-át; a 2026-os ötvenéves futásban egy intézményé elérte a 90%-ot (a küszöb 120%). Intézmények megszűnnek (három év fizetésképtelenség után) és újak alakulnak: ötven év alatt 1 megszűnés és 5 alapítás a 2026-os futásban.

**Életpályák.** A pályakezdők tizennégy pályán oszlanak el, a normált entrópia 0,86–0,87. A zenei pályák közül a leggyakoribb a zeneiskolai és középfokú tanári (17–18%); minden negyedik végzett a zenén kívül helyezkedik el. Az átlagos siker pályánként 0,42 és 0,66 között van, vagyis nem csak a szólistapálya számít sikernek: a tanári, a zenekari és a kulturális vezetői pálya átlaga minden futásban magasabb a szólistáénál.

**Nemzetközi mozgás.** Ötven év alatt mintegy háromezer hallgató folytatja más intézményben, közel nyolcezer megy részképzésre, 52 oktató igazol át. A partnerségek száma a futások végén 39 és 63 között van.

### 3.4 Amit a futások nem igazolnak, és ami feltűnt

- **A kiemelt intézmény létszáma lapos.** A Zeneakadémia létszáma a 2026-os futásokban 896-on áll: a többszörös túljelentkezés miatt mindig a keretszám tölti be, a létszám csak akkor változik, ha a szenátus a keretszámhoz nyúl. Ez a modellben következetes, de egyhangú.
- **A kiemelt intézmény mutatói érzékenyek a kezdőállapotra.** Amikor az adatbázis javítása után a Zeneakadémia élére a generált szereplő helyett a dokumentált rektor került, ugyanazzal a maggal a presztízs ötvenéves pályája megváltozott (korábban 0,72-ről 0,65-re csökkent, most 0,72-ről 0,71-re), a végzettek minőségének mutatója pedig a korábbi csökkenés (0,69-ről 0,61-re) helyett nőtt (0,69-ről 0,76-ra). A világátlag presztízse közben 0,77-ről 0,74-re változik. Egyetlen futásból ezért egy-egy intézmény hosszú távú irányára nem lehet következtetni. A végzettek minőségének mutatója futásonként eltérő irányba mozdul (az 1990-es és a bécsi futásban csökken, az 1875-ösben és az 1925-ösben nő); az okát nem vizsgáltuk ki részletesen.
- **A történelmi futások nem a történelmet játsszák újra.** A kezdőnap dokumentált, utána a szimuláció a saját útját járja: az 1875-ös futásban például a szenátus 1909-ben olyan valós személyt választ az intézmény élére, aki a forrás szerint nem volt a vezetője. A háborúk, a rendszerváltások és a tényleges intézménytörténet eseményei nincsenek beépítve; önálló módban a környezetet egyszerű, korszakonként hangolt modell adja.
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
| 2026–2036, `vegso` mag | `735c49e503edcf96` | `735c49e503edcf96` |
| 1925–1975, `vegso` mag | `533c89d4359e5490` | `533c89d4359e5490` |

A Zeneakadémia Manager folyamatos integrációja Node 24 alatt fut (típusellenőrzés, tesztek, huszonöt éves önálló futás, build), és zöld. Böngészők közötti összevetés (Chromium, Firefox, Safari) nem készült.

## 6. Megismétlés

```bash
cd political-simulator && npm ci && npm run check && npm test
cd ../zeneakademia-manager && npm ci && npm run check && npm test && npm run build
node tools/longrun.ts --from 2026 --years 50 --seed vegso     # az állapotkivonat: 5ef9b48e07c669dd
```
