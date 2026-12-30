# Teszteredmények

Ez a dokumentum azt rögzíti, mit ellenőriztünk a Zeneakadémia Manager 1.0 alapverzióján, milyen eredménnyel, és mit nem. A számok a `vegso` magú futásokból származnak, 2026. december 30-i állapot szerint; a futások determinisztikusak, a lenti parancsokkal bárki megismételheti őket (az állapotkivonatnak egyeznie kell).

## 1. Összefoglaló

| Mit | Eredmény |
|---|---|
| Típusellenőrzés (`npm run check`) | hibátlan |
| Tesztek (`npm test`) | 39 / 39 teljesült, nagyjából 35 másodperc |
| A kutatási adatok gépi ellenőrzése (`npm run research:check`) | mind a 16 intézmény fájlja hibátlan: 9856 adat, mindegyik idézete megvan a forrás letöltött szövegében |
| Kezdőév-söprés (16 intézmény kiemeltként × 8 kezdőév) | minden világ felépül; vezető nélküli vagy oktató nélküli tanszék nincs |
| Önálló hosszú futások (10, 25, 50 év; négy kezdőév, két kiemelt intézmény) | 7 futás, mindegyikben 16 / 16 ellenőrzés teljesült |
| Böngészős próba (asztali, táblagép, mobil) | minden képernyő felépül, konzolhiba és vízszintes túlcsordulás nélkül |
| A politikai szimulátor (GPS 2.0) épsége | forrása változatlan; típusellenőrzése hibátlan, helyben (Node 22) 274 / 274 tesztje teljesült; a saját CI-ja Node 24 alatt egy, már korábban is hibás tesztet jelez (lásd az 5. pontot) |
| Környezetfüggetlenség | a zenei szimuláció állapotkivonata Node 22 és Node 24 alatt azonos |

## 2. Tesztek

| Fájl | Mit ellenőriz |
|---|---|
| `tests/core.test.ts` | azonos magból azonos világ; mentés és betöltés után a futás ugyanúgy folytatódik; az állapot tiszta JSON; mind a nyolc kezdőév felépül és lefut rajta egy tanév; 1970 előtt is zajlanak választások; az 1875-ös világ korhű (csak a már működő intézmények és az akkor létező módszerek); a szenátusban a vezetők mellett választott oktatók és hallgatói küldöttek ülnek, a végzett küldöttek helye betöltődik |
| `tests/real.test.ts` | a kezdőnapon a dokumentált vezető áll az intézmény élén, máshol generált szereplő; régi, záró dátum nélküli vezetői adatot a játék nem állít tényként; valós személynek nincs kitalált jelleme, saját álláspontja, iskolája, és egyszer szerepel; valós személy a kezdőnapon rektoron kívüli tisztséget csak akkor tölt be, ha kutatott forrás dokumentálja (tanszékvezető csak a dokumentált nevén szereplő tanszéken); a szabályok tizenkét év szimuláció után is érvényesek; a szimuláció nem írja át az adatbázist; a Zeneakadémia vezetői sora a forrásrangsor szerint áll össze (lezárt 2013-as megbízás, megbízott vezető, 2025-től új rektor hivatalos forrásból), a napra pontos kezdetű tisztség csak a kezdőnaptól számít, a Wikidata-elem nélküli vezetőről csak a forrásban közölt adat szerepel |
| `tests/research.test.ts` | a kutatási réteg: minden adatnak van forrása URL-lel és a lekérés napjával, a fokozat megfelel a forrásfajtáknak, van érvényességi adat; az érvényességi szabályok (időszak, időponti állapot, nyitott vég korlátja); a kutatott vezetői sor lép a Wikidata-sor helyébe, a kezdőévekben a dokumentált vezető áll az intézmény élén a kor szerinti címmel, a megbízott vezető megbízottként, a kijelölt utód nem; korhű intézménynév és tanszékszerkezet (1965-ben nincs jazz tanszék a Zeneakadémián), a helyettes megnevezése a vezető címéhez igazodik; a kezdő névsorban a valós személyek jelleme semleges, a becsült életkor jelölt, egyik hallgatót fogadó tanszék sem marad oktató nélkül, előkészítő tagozat oktatója és nyugalmazott tanár nem kerül a névsorba; a részadat nem támpont, a vegyes intézmény összlétszáma átszámított és becsültként jelölt, a modell átmegy a támpontokon; mind a tizenhat intézmény hat kezdőévben felépül |
| `tests/play.test.ts` | megfigyelő mód és a kiemelt intézmény váltása; hallgatói pálya (gyakorlás, tanárválasztás, tanév, diploma); oktatói pálya (saját módszer kidolgozása és használata, vezetői pályázat); rektori pálya (rektori döntés, szenátusi javaslat és szavazás, kinevezés); intézményalapítás |
| `tests/reform.test.ts` | az IRZ bevezetése a tanterv átalakításával öt év alatt mérhetően növeli a hallgatók kreativitását, és ennek ára van más képességekben; felkészületlen tanár kezében az igényes módszer rosszabbul teljesít |
| `tests/link.test.ts` | önálló módban a környezet a saját modellből jön; összekapcsolva a két világ együtt halad, a környezet a GPS-ből jön, a közös mentés visszatölthető; a környezet képzése nem módosítja a politikai világot; az összekapcsolás az első visszahatásig bitre azonosan hagyja a GPS futását |
| `tests/longrun.test.ts` | tíz év önálló szimuláció 2026-tól (Budapest) és 1945-től (Bécs): minden hosszú futási ellenőrzés teljesül |
| `tests/ui.test.ts` | minden képernyő, fül és részletlap felépül böngésző nélkül, több kezdőévben és szerepben, üres vagy hibás szöveg nélkül (a „Dokumentált előzmények” öt allapja is); a valós személy lapján külön szerepel a dokumentált és a szimulált rész, forrásmegjelöléssel, jellemvonás nélkül |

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
| Kezdés: intézmény / szereplő / valós személy | 16 / 3652 / 629 | 16 / 3652 / 629 | 16 / 3652 / 629 | 16 / 3093 / 661 | 14 / 2233 / 440 | 10 / 777 / 135 | 16 / 3663 / 648 |
| A végén: intézmény / hallgató / oktató (tényleges fő) | 18 / 20325 / 1103 | 17 / 20430 / 1069 | 19 / 19858 / 1062 | 18 / 17713 / 975 | 18 / 11447 / 679 | 13 / 4326 / 278 | 17 / 20302 / 1131 |
| Oktatók: a kezdő karból maradt / a szimulációban végzett | 66% / 19% | 16% / 71% | 0% / 97% | 29% / 56% | 0% / 93% | 0% / 86% | 16% / 69% |
| Az oktatók átlagéletkora a végén | 51,8 | 46,5 | 54,3 | 49,9 | 47,4 | 47,7 | 47,1 |
| Rektorválasztás / rektorváltás / fenntartói felülbírálat | 40 / 24 / 1 | 105 / 61 / 2 | 216 / 129 / 3 | 105 / 63 / 0 | 141 / 73 / 0 | 104 / 55 / 2 | 103 / 65 / 1 |
| Tanszékvezető-váltás / dékánváltás | 86 / 35 | 313 / 140 | 563 / 232 | 308 / 96 | 413 / 138 | 190 / 78 | 314 / 124 |
| Javaslatok: elfogadott / elutasított | 134 / 66 | 299 / 158 | 553 / 279 | 263 / 167 | 405 / 245 | 282 / 145 | 310 / 133 |
| Elfogadási arány | 67% | 65% | 66% | 61% | 62% | 66% | 70% |
| Reformmozgalom / ebből sikeres | 8 / 3 | 15 / 6 | 18 / 8 | 17 / 9 | 7 / 2 | 2 / 2 | 22 / 11 |
| Átlagos elmozdulás / intézmények közti távolság (kezdetben) | 0,03 / 0,12 (0,12) | 0,05 / 0,11 (0,12) | 0,08 / 0,10 (0,12) | 0,04 / 0,11 (0,11) | 0,05 / 0,08 (0,09) | 0,05 / 0,06 (0,07) | 0,05 / 0,11 (0,12) |
| Tanszék: új / összevont / megszüntetett | 9 / 3 / 1 | 16 / 4 / 2 | 28 / 10 / 11 | 20 / 1 / 1 | 26 / 5 / 7 | 9 / 2 / 5 | 23 / 3 / 0 |
| 5%-nál nagyobb hiányú intézményi évek / legnagyobb adósság az éves kiadáshoz | 12% / 11% | 12% / 0% | 13% / 35% | 9% / 76% | 11% / 2% | 15% / 0% | 12% / 28% |
| Intézmény: megszűnt / alakult | 0 / 2 | 2 / 3 | 2 / 5 | 0 / 2 | 1 / 5 | 1 / 4 | 2 / 3 |
| Pályakezdők / a pályák normált entrópiája | 6181 / 0,86 | 15755 / 0,87 | 31606 / 0,87 | 13168 / 0,87 | 22364 / 0,86 | 7948 / 0,86 | 15493 / 0,87 |
| Átlagos siker pályánként (legkisebb–legnagyobb) | 0,45–0,63 | 0,47–0,64 | 0,48–0,65 | 0,48–0,63 | 0,42–0,58 | 0,42–0,56 | 0,49–0,66 |
| Új mű / együttes / verseny | 2590 / 173 / 63 | 6668 / 430 / 158 | 14678 / 776 / 316 | 5476 / 420 / 158 | 5904 / 576 / 317 | 2249 / 326 / 316 | 7104 / 466 / 158 |
| Intézményváltó hallgató / oktatói átigazolás / részképzés / partnerség | 610 / 7 / 1588 / 55 | 1567 / 22 / 4161 / 60 | 3236 / 45 / 8337 / 68 | 1353 / 11 / 3104 / 53 | 761 / 59 / 5035 / 51 | 262 / 21 / 1607 / 33 | 1594 / 29 / 4391 / 61 |
| Valós személy / szabálysértő | 629 / 0 | 629 / 0 | 629 / 0 | 661 / 0 | 440 / 0 | 135 / 0 | 648 / 0 |
| Futásidő / mentés mérete | 7,2 mp / 5,2 MB | 17,0 mp / 6,7 MB | 33,1 mp / 8,4 MB | 14,1 mp / 5,8 MB | 18,6 mp / 4,9 MB | 6,3 mp / 2,4 MB | 16,9 mp / 6,8 MB |
| Állapotkivonat | `efe02f1872e606f1` | `e6cec126dca0d8dd` | `aa6f2e65e8867ce8` | `b48d8d5c015a50bb` | `4cfae6df277f909d` | `18919c8dadf2d766` | `21f471f47592a0f1` |

**Tanítási módszerek megoszlása az oktatók között a futás végén**

- 2026–2036: Hagyományos mesteriskola 31%, Elméletben megalapozott képzés 31%, Digitálisan támogatott gyakorlás 21%, Historikus előadói gyakorlat 15%, Rögtönzésközpontú műhely 1%, Versenyfelkészítő műhely 1%, Integrált Repertoáralapú Zenetanulás (IRZ) 0%
- 2026–2051: Elméletben megalapozott képzés 32%, Hagyományos mesteriskola 26%, Digitálisan támogatott gyakorlás 24%, Historikus előadói gyakorlat 16%, Rögtönzésközpontú műhely 2%, Versenyfelkészítő műhely 1%, Integrált Repertoáralapú Zenetanulás (IRZ) 0%
- 2026–2076: Elméletben megalapozott képzés 38%, Digitálisan támogatott gyakorlás 27%, Historikus előadói gyakorlat 18%, Hagyományos mesteriskola 15%, Rögtönzésközpontú műhely 3%, Integrált Repertoáralapú Zenetanulás (IRZ) 0%, Versenyfelkészítő műhely 0%
- 1990–2015: Hagyományos mesteriskola 40%, Elméletben megalapozott képzés 36%, Historikus előadói gyakorlat 20%, Versenyfelkészítő műhely 3%, Digitálisan támogatott gyakorlás 1%, Rögtönzésközpontú műhely 1%
- 1925–1975: Hagyományos mesteriskola 76%, Elméletben megalapozott képzés 23%, Versenyfelkészítő műhely 1%, Historikus előadói gyakorlat 0%, Rögtönzésközpontú műhely 0%
- 1875–1925: Hagyományos mesteriskola 100%
- 2026–2051, Bécs: Elméletben megalapozott képzés 33%, Hagyományos mesteriskola 24%, Digitálisan támogatott gyakorlás 22%, Historikus előadói gyakorlat 18%, Rögtönzésközpontú műhely 2%, Versenyfelkészítő műhely 1%, Integrált Repertoáralapú Zenetanulás (IRZ) 0%

**A kiemelt intézmény**

- 2026–2036: hallgatók 900 → 959, presztízs 0,72 → 0,74, végzettek minősége 0,69 → 0,69; profil: hagyományőrző mesteriskola → hagyományőrző mesteriskola; legnagyobb elmozdulások: Tanítási mód +5, Alkotás +4, Pályakép +3, Technológia −3
- 2026–2051: hallgatók 900 → 959, presztízs 0,72 → 0,71, végzettek minősége 0,69 → 0,61; profil: hagyományőrző mesteriskola → mesteriskola; legnagyobb elmozdulások: Alkotás +9, Tanítási mód +7, Szelektivitás −5, Repertoár +5
- 2026–2076: hallgatók 900 → 959, presztízs 0,72 → 0,66, végzettek minősége 0,69 → 0,68; profil: hagyományőrző mesteriskola → mesteriskola; legnagyobb elmozdulások: Alkotás +16, Tanítási mód +13, Repertoár +6, Szelektivitás −5
- 1990–2015: hallgatók 573 → 613, presztízs 0,72 → 0,73, végzettek minősége 0,69 → 0,63; profil: hagyományőrző mesteriskola → hagyományőrző mesteriskola; legnagyobb elmozdulások: Technológia +13, Alkotás +10, Pályakép +7, Tanítási mód +6
- 1925–1975: hallgatók 608 → 649, presztízs 0,72 → 0,61, végzettek minősége 0,69 → 0,57; profil: hagyományőrző szólistaképző mesteriskola → hagyományőrző mesteriskola; legnagyobb elmozdulások: Szelektivitás −7, Pályakép +5, Nyitottság +5, Repertoár +4
- 1875–1925: hallgatók 38 → 41, presztízs 0,62 → 0,77, végzettek minősége 0,67 → 0,67; profil: hagyományőrző szólistaképző mesteriskola → hagyományőrző szólistaképző mesteriskola; legnagyobb elmozdulások: Alkotás +11, Repertoár +8, Pályakép +6, Kollegialitás −6
- 2026–2051, Bécs: hallgatók 3000 → 3203, presztízs 0,82 → 0,81, végzettek minősége 0,70 → 0,64; profil: hagyományőrző kánonközpontú iskola → kánonközpontú iskola; legnagyobb elmozdulások: Alkotás +13, Nyitottság −10, Tanítási mód +8, Pályakép +4

**A kiemelt intézmény rektorai a szimulációban**

- 2026–2036: 2029: Farkas Gábor (valós személy, szimulált megválasztás); 2033: Kutnyánszky Csaba (valós személy, szimulált megválasztás)
- 2026–2051: 2029: Farkas Gábor (valós személy, szimulált megválasztás); 2033: Kutnyánszky Csaba (valós személy, szimulált megválasztás); 2037: Kutnyánszky Csaba (valós személy, szimulált megválasztás); 2041: Baráti Kristóf (valós személy, szimulált megválasztás); 2045: Baráti Kristóf (valós személy, szimulált megválasztás); 2049: Rohmann Ditta (valós személy, szimulált megválasztás)
- 2026–2076: 2029: Farkas Gábor (valós személy, szimulált megválasztás); 2033: Kutnyánszky Csaba (valós személy, szimulált megválasztás); 2037: Kutnyánszky Csaba (valós személy, szimulált megválasztás); 2041: Baráti Kristóf (valós személy, szimulált megválasztás); 2045: Baráti Kristóf (valós személy, szimulált megválasztás); 2049: Rohmann Ditta (valós személy, szimulált megválasztás); 2053: Oláh Sarolta; 2057: Oláh Sarolta; 2061: Jakab Vilmos; 2065: Oláh Sarolta; 2066: Vass Nóra; 2070: Vass Nóra; 2072: Harmat Dóra
- 1990–2015: 1992: Soproni József (valós személy, szimulált megválasztás); 1996: Major Sándor; 2000: Major Sándor; 2004: Dallos Mihály; 2008: Dallos Mihály; 2012: Harmat-Szűcs Jenő
- 1925–1975: 1928: Bencze-Sebők Attila; 1934: Dohnányi Ernő (valós személy, szimulált megválasztás); 1940: Dohnányi Ernő (valós személy, szimulált megválasztás); 1946: Bartók Béla (valós személy, szimulált megválasztás); 1951: Kocsis Dávid; 1956: Dombi Attila; 1957: Faragó Miklós; 1963: Mészáros Miklós; 1969: Mészáros Miklós
- 1875–1925: 1880: Sebők Csenge; 1886: id. Ábrányi Kornél (valós személy, szimulált megválasztás); 1892: Robert Volkmann (valós személy, szimulált megválasztás); 1896: Somogyi Bálint; 1902: Somogyi Bálint; 1908: Popper Dávid (valós személy, szimulált megválasztás); 1913: Madarász György; 1919: Madarász György; 1924: Tuomas Turunen
- 2026–2051, Bécs: 2027: Barbara Strack-Hanisch (valós személy, szimulált megválasztás); 2031: Barbara Strack-Hanisch (valós személy, szimulált megválasztás); 2035: Daniel Haider; 2039: Daniel Haider; 2043: Anton Sorokow (valós személy, szimulált megválasztás); 2047: Simon Kern; 2051: Laura Albrecht

### 3.3 Mit mutatnak a futások

**Generációváltás.** Tíz év alatt a kezdő oktatói kar 34%-a, huszonöt év alatt 84%-a cserélődik ki, ötven év alatt a teljes kar. Az új oktatók túlnyomó része a szimulációban végzett hallgatóból lesz tanár: ötven év után 97%. A kar átlagéletkora 46 és 54 év között marad. A kutatás bővítése óta a kezdőnapon több a dokumentált személy: a 2026-os futásban az oktatók 66%-a valós, dokumentált személy (a Wikidatára épülő korábbi adatbázissal 42% volt). Arányuk tíz év alatt 43%-ra, huszonöt év alatt 5%-ra, harmincöt év alatt nullára fogy: a világot fokozatosan a generált szereplők veszik át.

**Vezetőválasztások.** Minden futásban minden intézmény élén más áll a végén, mint a kezdőnapon. A rektorválasztások több mint felében változik a rektor személye, a többiben a hivatalban lévőt választják újra. Fenntartói felülbírálat ritka (futásonként 0–3), és az alacsony autonómiájú környezetekhez kötődik. Valós személyt is megválaszthat a szenátus, és ez mind a hét futásban előfordul: a 2026-os futásban a kezdőnapon hivatalban lévő dokumentált rektort 2029-ben újraválasztják, utána 2049-ig három másik dokumentált oktató követi, 2053-tól generált szereplők; az 1925-ös futásban a szenátus 1934-ben Dohnányi Ernőt, 1946-ban Bartók Bélát választja meg. Az 1934-es év egybeesik a valós kinevezés évével, de a futásban szimulált esemény, nem a történelem visszajátszása; az 1946-os választás a valóságban nem történhetett volna meg (lásd a 3.4 pontot). A jelentés és a felület minden ilyen esetet szimulált megválasztásként jelöl.

**Pedagógiai reformok.** A szenátusok a javaslatok 61–70%-át fogadják el; a többi elbukik. Reformmozgalmak szerveződnek, és nem mind jár sikerrel (a 2026-os ötvenéves futásban 18-ból 8, az 1925-ösben 7-ből 2). Az intézmények profilja lassan mozdul: ötven év alatt átlagosan 0,08-at a tízdimenziós térben, a Zeneakadémia a 2026-os futásban főként az alkotás (+16 pont) és az integrált tanítási mód (+13 pont) felé. Az intézmények közben nem olvadnak egybe.

**Módszerek.** A módszerek korhűen jelennek meg: 1875 és 1925 között csak a mesteriskola létezik, 1975-re az elméletben megalapozott képzés az oktatók 23%-át adja, a 2026-os futásokban négy módszer él egymás mellett számottevő súllyal. Az IRZ önálló futásban ötven év alatt is 1% alatt marad: magától nem terjed el, ahhoz valakinek be kell vezetnie. Hogy a bevezetése mit ér, azt a `tests/reform.test.ts` méri.

**Pénzügyek.** Az intézményi évek 9–15%-ában van 5%-nál nagyobb hiány; megszorítások előfordulnak, és el is múlnak. A legnagyobb adósság öt futásban nem haladta meg az éves kiadás 28%-át; a 2026-os ötvenéves futásban egy intézményé 35%, az 1990-es futásban 76% volt (a küszöb 120%). Intézmények megszűnnek (három év fizetésképtelenség után) és újak alakulnak: ötven év alatt 2 megszűnés és 5 alapítás a 2026-os futásban.

**Életpályák.** A pályakezdők tizennégy pályán oszlanak el, a normált entrópia 0,86–0,87. A zenei pályák közül a leggyakoribb a zeneiskolai és középfokú tanári (17–18%); minden negyedik végzett a zenén kívül helyezkedik el. Az átlagos siker pályánként 0,42 és 0,66 között van, vagyis nem csak a szólistapálya számít sikernek: a tanári, a zenekari és a kulturális vezetői pálya átlaga minden futásban magasabb a szólistáénál.

**Nemzetközi mozgás.** Ötven év alatt a 2026-os futásban mintegy 3200 hallgató folytatja más intézményben, több mint nyolcezer megy részképzésre, 45 oktató igazol át. A partnerségek száma a futások végén 33 és 68 között van.

### 3.4 Amit a futások nem igazolnak, és ami feltűnt

- **A kiemelt intézmény létszáma lapos.** A Zeneakadémia létszáma a 2026-os futásokban 959-en áll: a többszörös túljelentkezés miatt mindig a keretszám tölti be, a létszám csak akkor változik, ha a szenátus a keretszámhoz nyúl. Történelmi kezdőévnél ez különösen szembetűnő: az 1875-ös futásban a dokumentált 38 fős kezdőlétszám ötven év alatt 41-re nő, miközben az intézmény a valóságban a sokszorosára nőtt. A felvehető létszám magától nem követi a korszak növekedését; ez a modell ismert hiányossága.
- **A kiemelt intézmény mutatói érzékenyek a kezdőállapotra.** A kezdő névsor minden bővítése után ugyanazzal a maggal más pályát fut be a kiemelt intézmény: a Zeneakadémia presztízse az ötvenéves futásban a korábbi adatbázissal 0,72-ről 0,71-re, a mostanival 0,72-ről 0,66-ra változott; a végzettek minőségének mutatója korábban 0,69-ről 0,76-ra nőtt, most 0,69-ről 0,68-ra módosul. A világátlag presztízse közben 0,77 marad. Egyetlen futásból ezért egy-egy intézmény hosszú távú irányára nem lehet következtetni. A végzettek minőségének mutatója négy futásban csökken (a huszonöt éves 2026-os, az 1990-es, az 1925-ös és a bécsi futásban 0,06–0,12-vel), a többiben lényegében nem változik; az okát nem vizsgáltuk ki részletesen.
- **A történelmi futások nem a történelmet játsszák újra.** A kezdőnap dokumentált, utána a szimuláció a saját útját járja: az 1875-ös futásban például a szenátus 1886-ban, 1892-ben és 1908-ban olyan valós személyt választ az intézmény élére, aki a forrás szerint nem volt a vezetője. A háborúk, a rendszerváltások és a tényleges intézménytörténet eseményei nincsenek beépítve; önálló módban a környezetet egyszerű, korszakonként hangolt modell adja.
- **A korszakok társadalmi korlátait a modell nem képezi le.** A generált hallgatók nemek szerinti megoszlása nem függ a kortól, és vezetővé bárki válhat: az 1875-ös futásban 1880-ban nő áll a Zeneakadémia élén, ami a korban nem volt lehetséges.
- **Valós személyek nem halnak meg a szimulációban.** A játék valós személyhez nem rendel halálesetet; az oktatói pályájuk nyugdíjazással ér véget. Ezért egy valós személy a szimulációban tovább lehet aktív, mint a valóságban: az 1925-ös futásban a szenátus 1946-ban Bartók Bélát, az 1875-ösben 1892-ben Robert Volkmannt választja az intézmény élére, holott a valóságban akkor egyikük sem élt már.
- **Egyetlen mag.** Minden futás a `vegso` maggal készült (a tesztek más magokkal dolgoznak). Sok maggal végzett, eloszlást mérő sorozat nem készült.
- **A pénzügyi nagyságrendek modellértékek.** A stabilitási ellenőrzés a modell belső egyensúlyát méri, nem a valós költségvetésekhez való hűséget.

## 4. Böngészős próba

A két build (`dist/index.html`, `dist/kozos.html`) Chromiumban, automatizált vezérléssel futott, három méretben: 1440×900 (asztali), 900×1180 (táblagép), 390×844 (mobil), világos és sötét témában.

- Mind a tizenöt képernyő felépül mindhárom méretben, konzolhiba és vízszintes túlcsordulás nélkül; a fülek és a részletlapok (valós és generált személy, tanszék, módszer, javaslat) megnyílnak.
- Megfigyelőként: a „+1 év” 365 napot léptet; a kiemelt intézmény átváltható (Budapestről Bécsre); a mentés megmarad, és újratöltés után ugyanazon a napon folytatódik; háromszoros sebességen három másodperc alatt nagyjából 250 nap telik el.
- Rektorként: a rektori hatáskörű döntés azonnal érvénybe lép; a szenátusi javaslat napirendre kerül, az idő a szavazásnál megáll; az IRZ kísérleti bevezetéséről szóló javaslatot a szenátus elfogadta; a pályanapló vezeti az eseményeket.
- Összekapcsolva: egy év után a két világ naptára egyezik, Magyarország környezetének forrása a politikai szimulátor, a közös mentés működik.
- A kutatási réteg felülete (öt forgatókönyv: Zeneakadémia 2026 és 1907, Bécs 2026, Moszkva 1925, Juilliard 2026 mobilon): a „Dokumentált előzmények” mind az öt allapja felépül; a forrássor megnyitható, és mutatja a forrás címét, kiadóját, a lekérés napját, a forrás keltét és a szó szerinti idézetet; a személyi lapon a kutatott sorok alatt forrás és ellenőrzöttségi fokozat áll, a nem latin betűs forrásból való névnél a forrás eredeti írásmódja is; a számadatoknál látszik, melyik a kezdőlétszám támpontja, melyik részadat, melyik számított összeg és melyik átszámított becslés. A kezdőnapon a kor szerinti intézménynév és vezetői cím jelenik meg (1907: Országos Magyar Királyi Zeneakadémia, igazgató; Moszkva 1925: igazgató; Juilliard: elnök). Egy év léptetés után mindegyik forgatókönyvben van vezető, nincs vezető nélküli tanszék, konzolhiba nincs; mobilon nincs vízszintes túlcsordulás.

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
| 2026–2036, `vegso` mag | `efe02f1872e606f1` | `efe02f1872e606f1` |
| 1925–1975, `vegso` mag | `4cfae6df277f909d` | `4cfae6df277f909d` |

A Zeneakadémia Manager folyamatos integrációja Node 24 alatt fut (típusellenőrzés, tesztek, huszonöt éves önálló futás, build), és zöld. Böngészők közötti összevetés (Chromium, Firefox, Safari) nem készült.

## 6. Megismétlés

```bash
cd political-simulator && npm ci && npm run check && npm test
cd ../zeneakademia-manager && npm ci && npm run check && npm test && npm run build
node tools/longrun.ts --from 2026 --years 50 --seed vegso     # az állapotkivonat: aa6f2e65e8867ce8
```
