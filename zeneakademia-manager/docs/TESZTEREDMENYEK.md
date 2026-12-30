# Teszteredmények

Ez a dokumentum azt rögzíti, mit ellenőriztünk a Zeneakadémia Manager 1.0 alapverzióján, milyen eredménnyel, és mit nem. A számok a `vegso` magú futásokból származnak, 2026. december 30-i állapot szerint; a futások determinisztikusak, a lenti parancsokkal bárki megismételheti őket (az állapotkivonatnak egyeznie kell).

## 1. Összefoglaló

| Mit | Eredmény |
|---|---|
| Típusellenőrzés (`npm run check`) | hibátlan |
| Tesztek (`npm test`) | 60 / 60 teljesült, nagyjából egy perc |
| A kutatási adatok gépi ellenőrzése (`npm run research:check`) | mind a 20 adatfájl hibátlan (16 intézmény; a fájlok közül három a szakmai profiloké): 10 173 adatsor, eltérés és sémahiba nélkül, mindegyik idézete megvan a forrás letöltött szövegében; a belőlük épített index 10 078 adatot tartalmaz |
| Kezdőév-söprés (16 intézmény kiemeltként × 8 kezdőév) | minden világ felépül; vezető nélküli vagy oktató nélküli tanszék nincs |
| Önálló hosszú futások (10, 25, 50 év; négy kezdőév, két kiemelt intézmény) | 7 futás, mindegyikben 18 / 18 ellenőrzés teljesült (a pénzügyi ellenőrzés pontosítása után; lásd a 3.4 pontot) |
| Homokozó és megfigyelő-kapcsoló | a szabályos szimuláció változatlan: a 2026–2036-os és az 1925–1975-ös futás állapotkivonata a bevezetésük után is ugyanaz (`8cb0f4d7bde7e0dd`, `6b6d802d9a3f932c`), mindkettőben 18 / 18 ellenőrzés teljesült |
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
| `tests/sandbox.test.ts` | homokozón kívül a homokozó minden parancsa elutasításra kerül, és a világ nem változik; a homokozó jelzője beavatkozás nélkül nem változtat a szimuláción (400 nap után azonos állapot); mutatók és pénzügyek átírása; szabályok azonnali életbe léptetése és nyitott javaslat eldöntése szavazás nélkül; kinevezés és áthívás, valós személynél a krónika jelzi, hogy nem dokumentált tény, és a személy jellem-, képesség- és profiladatai változatlanok; események indítása, rendkívüli vezetőválasztás; az országkörnyezet csak önálló forrásnál írható; a homokozó-ág az eredeti világot érintetlenül hagyja; a megfigyelő mód be- és kikapcsolása megőrzi a karaktert és a gépi döntés korábbi beállítását; megfigyelő módban a karakter parancsai nem adhatók ki; belépés játék közben mind a hat szerepben, a karakter elengedése, generált szereplő átvétele; valós személy nem vehető át |
| `tests/reform.test.ts` | az IRZ bevezetése a tanterv átalakításával öt év alatt mérhetően növeli a hallgatók kreativitását, és ennek ára van más képességekben; felkészületlen tanár kezében az igényes módszer rosszabbul teljesít |
| `tests/link.test.ts` | önálló módban a környezet a saját modellből jön; összekapcsolva a két világ együtt halad, a környezet a GPS-ből jön, a közös mentés visszatölthető; a környezet képzése nem módosítja a politikai világot; az összekapcsolás az első visszahatásig bitre azonosan hagyja a GPS futását |
| `tests/longrun.test.ts` | tíz év önálló szimuláció 2026-tól (Budapest) és 1945-től (Bécs): minden hosszú futási ellenőrzés teljesül |
| `tests/ui.test.ts` | minden képernyő, fül és részletlap felépül böngésző nélkül, több kezdőévben és szerepben, üres vagy hibás szöveg nélkül (a „Dokumentált előzmények” öt allapja is); a valós személy lapján külön szerepel a dokumentált és a szimulált rész, forrásmegjelöléssel, jellemvonás nélkül; a Homokozó képernyő: szabályos játékban ágat kínál és nincs közvetlen szerkesztés, homokozóban mind a hat füle felépül két intézményben, megfigyelőként és karakterrel; a megfigyelő-kapcsoló felülete (a karakter megmarad, visszatérés, belépés játék közben); valós személy lapján nincs átvételi gomb |
| `tests/profile.test.ts` | a szakmai profilok: a dimenziók és a műfaji kérdések a kutatási eszközben és a játékban azonosak; a számítási szabály (forrás nélkül ismeretlen, korlátok, fél súly, a harmadik fél nem számít, véleményhez saját szó kell, gyenge alap); minden megnyilvánulásnak van forrása, idézete, szövegkörnyezete, minden értéknek indoklása; a valós oktató a dokumentált értékekkel indul, a jelleme semleges, a profil nélküli valós oktatónak nincs álláspontja; egy műfajra szűkített dimenzióból a játék nem következtet másik műfajra; műfaji kérdésben az ismeretlen álláspontú nem szavaz, és nem számít bele az eredménybe; a műfaji javaslatokat ismert álláspontú szenátorok terjesztik elő, 1925-ben nincs könnyűzenei javaslat; a szimulált elmozdulás korlátos, nem fordul át, az ismeretlen ismeretlen marad; a módszer, a tanszék vonala és a szakmai közelség a profilból következik |

## 3. Önálló hosszú futások

A `tools/longrun.ts` megfigyelő módban, beavatkozás nélkül futtatja a világot, és tizennyolc ellenőrzést végez. Hét futás készült; a teljes jelentések (ötévenkénti tábla, ellenőrzések, a kiemelt intézmény rektorai, iskolái, tanszékei, modellrangsor, a krónika fontosabb eseményei) a [futasok/](futasok/) mappában vannak.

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
| Pénzügyi stabilitás | az intézményi évek kevesebb mint negyedében van 5%-nál nagyobb hiány, és egyetlen intézmény adóssága sem éri el az éves kiadás 120%-át; a fizetésképtelenségi eljárás alatt álló magánintézmény (adóssága a kiadás 90%-a fölött, a harmadik év végén megszűnik) külön számít, és az eljárás nem tarthat három évnél tovább |
| A kiemelt intézmény működőképes marad | nem szűnt meg, adóssága kisebb az éves kiadásánál |
| A művészi életpályák változatosak | a pályák normált entrópiája 0,75 fölött, és legalább nyolc pályán van a pályakezdők 3%-ánál több |
| Többféle pályán lehet sikeresnek lenni | legalább hat pályán van sikeres életút |
| Művészeti élet | évente átlagosan ötnél több új mű és egynél több új együttes |
| Nemzetközi mozgás | van hallgatói intézményváltás és oktatói átigazolás |
| Valós személy szimulált szakmai profilja | minden dokumentált profilú valós személynél: a szimulált érték legfeljebb 20 ponttal tér el a dokumentált becsléstől, nem lép át a skála közepén, és ismeretlen dimenzióból nem lett ismert |
| Műfaji kérdésekben a szenátus dönt | az 1975 utánra nyúló futásban van műfaji szavazás; a filmzene és a populáris zene aránya egyetlen intézményben sem haladja meg a 30%-ot, és a korszak szakmai közegében elfogadott arányt 12 százalékpontnál kevesebbel lépi túl |
| Valós személyek szabályai | egyetlen valós személynek sincs nem semleges jellemvonása, saját pedagógiai álláspontja, forrás nélküli szakmai profilja vagy halálesete |

### 3.2 Eredmények

| | 2026–2036 | 2026–2051 | 2026–2076 | 1990–2015 | 1925–1975 | 1875–1925 | 2026–2051, Bécs |
|---|---|---|---|---|---|---|---|
| Teljesült ellenőrzés | 18/18 | 18/18 | 18/18 | 18/18 | 18/18 | 18/18 | 18/18 |
| Kezdés: intézmény / szereplő / valós személy | 16 / 3652 / 629 | 16 / 3652 / 629 | 16 / 3652 / 629 | 16 / 3093 / 661 | 14 / 2233 / 442 | 10 / 777 / 135 | 16 / 3663 / 648 |
| A végén: intézmény / hallgató / oktató (tényleges fő) | 18 / 20482 / 1113 | 17 / 20334 / 1067 | 19 / 19647 / 1041 | 19 / 17651 / 988 | 19 / 11676 / 692 | 13 / 4430 / 276 | 19 / 20546 / 1141 |
| Oktatók: a kezdő karból maradt / a szimulációban végzett | 66% / 19% | 17% / 69% | 0% / 97% | 29% / 56% | 0% / 94% | 0% / 81% | 15% / 70% |
| Az oktatók átlagéletkora a végén | 51,8 | 46,7 | 54,9 | 49,8 | 47,8 | 48,9 | 46,5 |
| Rektorválasztás / rektorváltás / fenntartói felülbírálat | 40 / 24 / 1 | 104 / 65 / 3 | 215 / 129 / 3 | 107 / 59 / 0 | 148 / 77 / 3 | 101 / 51 / 2 | 104 / 61 / 3 |
| Tanszékvezető-váltás / dékánváltás | 96 / 36 | 332 / 138 | 593 / 242 | 314 / 95 | 438 / 147 | 190 / 82 | 314 / 121 |
| Javaslatok: elfogadott / elutasított | 156 / 104 | 381 / 226 | 662 / 439 | 341 / 253 | 440 / 324 | 245 / 141 | 366 / 245 |
| Elfogadási arány | 60% | 63% | 60% | 57% | 58% | 63% | 60% |
| Reformmozgalom / ebből sikeres | 11 / 7 | 17 / 13 | 18 / 13 | 12 / 7 | 11 / 8 | 3 / 1 | 30 / 16 |
| Átlagos elmozdulás / intézmények közti távolság (kezdetben) | 0,02 / 0,13 (0,12) | 0,05 / 0,12 (0,12) | 0,09 / 0,11 (0,12) | 0,04 / 0,11 (0,11) | 0,07 / 0,09 (0,09) | 0,06 / 0,06 (0,07) | 0,05 / 0,12 (0,12) |
| Tanszék: új / összevont / megszüntetett | 12 / 2 / 2 | 22 / 4 / 5 | 33 / 8 / 15 | 23 / 4 / 2 | 20 / 7 / 6 | 12 / 0 / 5 | 25 / 4 / 3 |
| 5%-nál nagyobb hiányú intézményi évek / legnagyobb adósság az éves kiadáshoz | 10% / 15% | 13% / 0% | 13% / 38% | 11% / 8% | 10% / 1% | 15% / 13% | 10% / 42% |
| Intézmény: megszűnt / alakult | 0 / 2 | 2 / 3 | 2 / 5 | 0 / 3 | 0 / 5 | 0 / 3 | 0 / 3 |
| Pályakezdők / a pályák normált entrópiája | 6217 / 0,86 | 15807 / 0,87 | 31671 / 0,87 | 13207 / 0,86 | 22583 / 0,86 | 7736 / 0,87 | 15481 / 0,86 |
| Átlagos siker pályánként (legkisebb–legnagyobb) | 0,47–0,61 | 0,48–0,63 | 0,49–0,64 | 0,46–0,61 | 0,43–0,58 | 0,43–0,53 | 0,51–0,63 |
| Új mű / együttes / verseny | 2445 / 165 / 63 | 6515 / 438 / 158 | 14458 / 790 / 316 | 5199 / 398 / 158 | 6547 / 589 / 317 | 2153 / 324 / 316 | 7220 / 475 / 158 |
| Intézményváltó hallgató / oktatói átigazolás / részképzés / partnerség | 602 / 4 / 1614 / 54 | 1578 / 19 / 4256 / 60 | 3210 / 40 / 8575 / 70 | 1352 / 17 / 3288 / 57 | 833 / 57 / 4749 / 50 | 249 / 26 / 1646 / 37 | 1568 / 27 / 3774 / 72 |
| Dokumentált profilú valós személy / legnagyobb szimulált elmozdulás / szabálysértő érték | 7 / 5 pont / 0 | 7 / 9 pont / 0 | 7 / 9 pont / 0 | 2 / 7 pont / 0 | 0 / 0 pont / 0 | 0 / 0 pont / 0 | 4 / 9 pont / 0 |
| Műfaji szavazás / elfogadva / álláspont híján nem szavazott (eset) | 40 / 21 / 442 | 137 / 66 / 1027 | 272 / 97 / 1052 | 145 / 42 / 821 | 97 / 7 / 315 | 9 / 0 / 3 | 136 / 56 / 1055 |
| Filmzene / populáris zene átlagos aránya a műsorokban (a korszakban elfogadott) | 2,6% / 2,2% (7,6% / 6,6%) | 3,4% / 4,5% (9,1% / 8,1%) | 4,2% / 4,9% (10,0% / 9,0%) | 0,6% / 0,7% (5,5% / 4,5%) | 0,0% / 0,0% (1,8% / 0,9%) | 0,0% / 0,0% (0,0% / 0,0%) | 3,2% / 3,5% (9,1% / 8,1%) |
| Könnyűzenei tanszék / filmzenei tanszék / műfajközi est | 0 / 0 / 74 | 1 / 0 / 242 | 5 / 0 / 499 | 0 / 0 / 128 | 0 / 0 / 13 | 0 / 0 / 0 | 1 / 0 / 256 |
| Valós személy / szabálysértő | 629 / 0 | 629 / 0 | 629 / 0 | 661 / 0 | 442 / 0 | 135 / 0 | 648 / 0 |
| Futásidő / mentés mérete | 5,6 mp / 5,3 MB | 13,2 mp / 6,9 MB | 26,2 mp / 8,5 MB | 10,2 mp / 6,0 MB | 14,6 mp / 5,2 MB | 4,6 mp / 2,4 MB | 13,7 mp / 7,1 MB |
| Állapotkivonat | `8cb0f4d7bde7e0dd` | `69f675c0628e2175` | `5fab3ef22346eb81` | `b30d43f88bb800bf` | `6b6d802d9a3f932c` | `b1da7fb49ea15561` | `23f52b300466ee15` |

**Tanítási módszerek megoszlása az oktatók között a futás végén**

- 2026–2036: Hagyományos mesteriskola 35%, Elméletben megalapozott képzés 27%, Digitálisan támogatott gyakorlás 25%, Historikus előadói gyakorlat 10%, Rögtönzésközpontú műhely 3%, Versenyfelkészítő műhely 1%, Integrált Repertoáralapú Zenetanulás (IRZ) 0%
- 2026–2051: Elméletben megalapozott képzés 32%, Digitálisan támogatott gyakorlás 27%, Hagyományos mesteriskola 24%, Historikus előadói gyakorlat 11%, Rögtönzésközpontú műhely 4%, Versenyfelkészítő műhely 1%, Integrált Repertoáralapú Zenetanulás (IRZ) 0%
- 2026–2076: Elméletben megalapozott képzés 35%, Digitálisan támogatott gyakorlás 33%, Hagyományos mesteriskola 16%, Historikus előadói gyakorlat 10%, Rögtönzésközpontú műhely 5%, Versenyfelkészítő műhely 0%
- 1990–2015: Hagyományos mesteriskola 42%, Elméletben megalapozott képzés 40%, Historikus előadói gyakorlat 9%, Digitálisan támogatott gyakorlás 4%, Rögtönzésközpontú műhely 3%, Versenyfelkészítő műhely 2%
- 1925–1975: Hagyományos mesteriskola 70%, Elméletben megalapozott képzés 29%, Versenyfelkészítő műhely 1%, Rögtönzésközpontú műhely 0%
- 1875–1925: Hagyományos mesteriskola 99%, Elméletben megalapozott képzés 1%
- 2026–2051, Bécs: Elméletben megalapozott képzés 35%, Digitálisan támogatott gyakorlás 28%, Hagyományos mesteriskola 22%, Historikus előadói gyakorlat 11%, Rögtönzésközpontú műhely 3%, Versenyfelkészítő műhely 0%

**A kiemelt intézmény**

- 2026–2036: hallgatók 900 → 959, presztízs 0,72 → 0,72, végzettek minősége 0,69 → 0,63; profil: hagyományőrző mesteriskola → hagyományőrző mesteriskola; legnagyobb elmozdulások: Szelektivitás −4, Technológia −3, Pályakép +3, Alkotás +2
- 2026–2051: hallgatók 900 → 959, presztízs 0,72 → 0,72, végzettek minősége 0,69 → 0,64; profil: hagyományőrző mesteriskola → hagyományőrző mesteriskola; legnagyobb elmozdulások: Alkotás +7, Repertoár +5, Tanítási mód +5, Pályakép +5
- 2026–2076: hallgatók 900 → 918, presztízs 0,72 → 0,61, végzettek minősége 0,69 → 0,63; profil: hagyományőrző mesteriskola → mesteriskola; legnagyobb elmozdulások: Alkotás +14, Tanítási mód +10, Repertoár +7, Pályakép +7
- 1990–2015: hallgatók 573 → 613, presztízs 0,72 → 0,70, végzettek minősége 0,69 → 0,62; profil: hagyományőrző mesteriskola → hagyományőrző mesteriskola; legnagyobb elmozdulások: Technológia +13, Pályakép +7, Nyitottság −5, Szelektivitás −5
- 1925–1975: hallgatók 608 → 646, presztízs 0,72 → 0,64, végzettek minősége 0,69 → 0,65; profil: hagyományőrző szólistaképző mesteriskola → hagyományőrző mesteriskola; legnagyobb elmozdulások: Alkotás +7, Tanítási mód +4, Pályakép +4, Repertoár +4
- 1875–1925: hallgatók 38 → 39, presztízs 0,62 → 0,70, végzettek minősége 0,67 → 0,66; profil: hagyományőrző szólistaképző mesteriskola → hagyományőrző szólistaképző mesteriskola; legnagyobb elmozdulások: Pályakép +11, Alkotás +10, Reformkészség +9, Repertoár +9
- 2026–2051, Bécs: hallgatók 3000 → 3203, presztízs 0,82 → 0,78, végzettek minősége 0,70 → 0,64; profil: hagyományőrző előadóképző iskola → kánonközpontú iskola; legnagyobb elmozdulások: Alkotás +16, Tanítási mód +10, Nyitottság −10, Pályakép +6

**A kiemelt intézmény műsorpolitikája**

- 2026–2036: filmzene 2% → 2%, populáris zene 1% → 1%, műfajközi projektek: alkalmi → alkalmi; műfaji javaslatok a megőrzöttek közül: –
- 2026–2051: filmzene 2% → 4%, populáris zene 1% → 5%, műfajközi projektek: alkalmi → alkalmi; műfaji javaslatok a megőrzöttek közül: 2037: Műfajközi projektek támogatása: alkalmi → rendszeres program – elutasítva (2–5, 25 nem szavazott); 2042: Populáris művek (pop, rock, elektronikus zene) aránya: 1% → 3% – elfogadva (4–2, 26 nem szavazott); 2044: Műfajközi projektek támogatása: alkalmi → nincs – elutasítva (1–7, 24 nem szavazott); 2046: Filmzene aránya: 2% → 4% – elfogadva (6–3, 23 nem szavazott); 2047: Populáris művek (pop, rock, elektronikus zene) aránya: 3% → 5% – elfogadva (7–5, 19 nem szavazott)
- 2026–2076: filmzene 2% → 4%, populáris zene 1% → 5%, műfajközi projektek: alkalmi → alkalmi; műfaji javaslatok a megőrzöttek közül: 2058: Populáris művek (pop, rock, elektronikus zene) aránya: 5% → 7% – elutasítva (10–21, 1 nem szavazott); 2059: Műfajközi projektek támogatása: alkalmi → rendszeres program – elutasítva (6–26, 1 nem szavazott); 2063: Populáris művek (pop, rock, elektronikus zene) aránya: 5% → 7% – elutasítva (9–20); 2064: Műfajközi projektek támogatása: alkalmi → rendszeres program – elutasítva (7–26); 2069: Populáris művek (pop, rock, elektronikus zene) aránya: 5% → 3% – elutasítva (8–15); 2073: Műfajközi projektek támogatása: alkalmi → rendszeres program – elutasítva (10–23)
- 1990–2015: filmzene 0% → 0%, populáris zene 0% → 0%, műfajközi projektek: nincs → alkalmi; műfaji javaslatok a megőrzöttek közül: 1998: Populáris művek (pop, rock, elektronikus zene) aránya: 0% → 2% – elutasítva (7–9, 12 nem szavazott); 2001: Műfajközi projektek támogatása: nincs → alkalmi – elfogadva (15–0, 13 nem szavazott); 2006: Populáris művek (pop, rock, elektronikus zene) aránya: 0% → 2% – elutasítva (4–7, 15 nem szavazott); 2008: Filmzene aránya: 0% → 2% – elutasítva (7–8, 14 nem szavazott); 2009: Populáris művek (pop, rock, elektronikus zene) aránya: 0% → 2% – elutasítva (7–8, 12 nem szavazott)
- 1925–1975: filmzene 0% → 0%, populáris zene 0% → 0%, műfajközi projektek: nincs → nincs; műfaji javaslatok a megőrzöttek közül: 1951: Műfajközi projektek támogatása: nincs → alkalmi – elutasítva (3–19, 4 nem szavazott); 1956: Műfajközi projektek támogatása: nincs → alkalmi – elutasítva (5–15, 4 nem szavazott); 1962: Műfajközi projektek támogatása: nincs → alkalmi – elutasítva (3–16, 6 nem szavazott)
- 1875–1925: filmzene 0% → 0%, populáris zene 0% → 0%, műfajközi projektek: nincs → nincs; műfaji javaslatok a megőrzöttek közül: –
- 2026–2051, Bécs: filmzene 2% → 4%, populáris zene 1% → 3%, műfajközi projektek: alkalmi → alkalmi; műfaji javaslatok a megőrzöttek közül: 2031: Műfajközi projektek támogatása: alkalmi → rendszeres program – elutasítva (5–7, 23 nem szavazott); 2034: Filmzene aránya: 2% → 4% – elutasítva (5–6, 22 nem szavazott); 2035: Populáris művek (pop, rock, elektronikus zene) aránya: 1% → 3% – elfogadva (8–3, 22 nem szavazott); 2038: Filmzene aránya: 2% → 4% – elfogadva (8–7, 19 nem szavazott); 2044: Populáris művek (pop, rock, elektronikus zene) aránya: 3% → 5% – elutasítva (9–12, 14 nem szavazott); 2046: Műfajközi projektek támogatása: alkalmi → rendszeres program – elutasítva (6–18, 11 nem szavazott)

**A kiemelt intézmény rektorai a szimulációban**

- 2026–2036: 2029: Farkas Gábor (valós személy, szimulált megválasztás); 2033: Baráti Kristóf (valós személy, szimulált megválasztás)
- 2026–2051: 2029: Farkas Gábor (valós személy, szimulált megválasztás); 2033: Baráti Kristóf (valós személy, szimulált megválasztás); 2037: Baráti Kristóf (valós személy, szimulált megválasztás); 2041: Fülei Balázs (valós személy, szimulált megválasztás); 2045: Fülei Balázs (valós személy, szimulált megválasztás); 2049: Füzesi Virág
- 2026–2076: 2029: Farkas Gábor (valós személy, szimulált megválasztás); 2033: Baráti Kristóf (valós személy, szimulált megválasztás); 2037: Baráti Kristóf (valós személy, szimulált megválasztás); 2041: Fülei Balázs (valós személy, szimulált megválasztás); 2045: Fülei Balázs (valós személy, szimulált megválasztás); 2049: Füzesi Virág; 2053: Füzesi Virág; 2057: Jakab Vilmos; 2061: Jakab Vilmos; 2065: Füzesi Virág; 2069: Füzesi Virág; 2073: Dombi Kristóf
- 1990–2015: 1992: Soproni József (valós személy, szimulált megválasztás); 1996: Major Sándor; 2000: Major Sándor; 2004: Major Piroska; 2008: Major Piroska; 2012: Kocsis Dávid
- 1925–1975: 1928: Bencze-Sebők Attila; 1932: Dohnányi Ernő (valós személy, szimulált megválasztás); 1938: Dohnányi Ernő (valós személy, szimulált megválasztás); 1944: Faragó Miklós; 1950: Faragó Miklós; 1956: Faragó Miklós; 1962: Faragó Miklós; 1966: Sárközi Márton; 1972: Sárközi Márton
- 1875–1925: 1880: Sebők Csenge; 1886: id. Ábrányi Kornél (valós személy, szimulált megválasztás); 1892: Robert Volkmann (valós személy, szimulált megválasztás); 1896: Popper Dávid (valós személy, szimulált megválasztás); 1902: Popper Dávid (valós személy, szimulált megválasztás); 1908: Popper Dávid (valós személy, szimulált megválasztás); 1913: Elizabeth Whitfield; 1919: Elizabeth Whitfield; 1925: Elizabeth Whitfield
- 2026–2051, Bécs: 2027: Barbara Strack-Hanisch (valós személy, szimulált megválasztás); 2031: Barbara Strack-Hanisch (valós személy, szimulált megválasztás); 2035: Daniel Haider; 2039: Daniel Haider; 2043: Friederike Kraus; 2047: Simon Kern; 2051: Liisa Hirvonen

### 3.3 Mit mutatnak a futások

**Generációváltás.** Tíz év alatt a kezdő oktatói kar 34%-a, huszonöt év alatt 83%-a cserélődik ki, ötven év alatt a teljes kar. Az új oktatók túlnyomó része a szimulációban végzett hallgatóból lesz tanár: ötven év után 97%. A kar átlagéletkora 46 és 55 év között marad. A 2026-os futásban a kezdőnapon az oktatók 66%-a valós, dokumentált személy; arányuk tíz év alatt 42%-ra, huszonöt év alatt 5%-ra, harmincöt év alatt nullára fogy: a világot fokozatosan a generált szereplők veszik át.

**Vezetőválasztások.** A tízéves futásban 18 intézményből 17, a többi futásban minden intézmény élén más áll a végén, mint a kezdőnapon. A rektorválasztások több mint felében változik a rektor személye, a többiben a hivatalban lévőt választják újra. Fenntartói felülbírálat ritka (futásonként 0–3), és az alacsony autonómiájú környezetekhez kötődik. Valós személyt is megválaszthat a szenátus, és ez mind a hét futásban előfordul: a 2026-os futásban a kezdőnapon hivatalban lévő dokumentált rektort 2029-ben újraválasztják, utána 2048-ig két másik dokumentált oktató követi, 2049-től generált szereplők; az 1925-ös futásban a szenátus 1932-ben és 1938-ban Dohnányi Ernőt választja meg (a valóságban 1934-ben nevezték ki). Ezek szimulált események, nem a történelem visszajátszásai (lásd a 3.4 pontot); a jelentés és a felület minden ilyen esetet szimulált megválasztásként jelöl.

**Pedagógiai reformok.** A szenátusok a javaslatok 57–63%-át fogadják el; a többi elbukik. Az arány alacsonyabb a korábbi futásokénál (61–70%), mert a műfaji javaslatok nagy része elbukik. Reformmozgalmak szerveződnek, és nem mind jár sikerrel (a 2026-os ötvenéves futásban 18-ból 13, az 1925-ösben 11-ből 8). Az intézmények profilja lassan mozdul: ötven év alatt átlagosan 0,09-et a tízdimenziós térben, a Zeneakadémia a 2026-os futásban főként az alkotás (+14 pont) és az integrált tanítási mód (+10 pont) felé. Az intézmények közben nem olvadnak egybe.

**Szakmai profilok.** A dokumentált profilú valós személyek szimulált értéke egyik futásban sem távolodott 9 pontnál messzebb a dokumentált becsléstől (a korlát 20 pont), egyik sem lépett át a skála közepén, és ismeretlen dimenzióból egyszer sem lett ismert. A 2026-os kezdésnél hét ilyen személy van a világban (a Zeneakadémia öt orgonatanára, a Juilliardon Paul Jacobs, a párizsi Conservatoire oktatójaként Fassang László), az 1990-esnél kettő (Lehotka Gábor és Ruppert István), a korábbi kezdőéveknél egy sem.

**Műfaji kérdések.** A műsorpolitikáról a szenátusok döntenek, és a javaslatok többsége elbukik: a 2026-os ötvenéves futásban 272 műfaji szavazásból 97 volt sikeres, az 1925-ösben 97-ből 7, az 1875-ösben 9-ből egy sem. A műsorarányok lassan nőnek, és a korszak szakmai közegében elfogadott szint alatt maradnak: 2076-ra átlagosan 4,2% filmzene és 4,9% populáris zene (az elfogadott szint a modellben 10,0% és 9,0%); 1975-ig és 1925-ig az arány nulla. Ötven év alatt öt intézményben alakul könnyűzenei tanszék, filmzenei egyikben sem; a 2026-os huszonöt éves futásokban egy-egy könnyűzenei tanszék jön létre, az 1990-esben egy sem. A műfajközi estek száma a 2026-os ötvenéves futásban 499. Azokban az években, amikor a szenátusok többsége valós személy, a műfaji kérdésekben kevesen szavaznak: a 2026-os huszonöt éves futásban 1027 esetben maradt távol szenátor ismert álláspont híján, és a Zeneakadémián 2042-ben a populáris arány emeléséről 4–2 arányban döntöttek, miközben 26 szenátor nem szavazott. Ez a szabály szándékos következménye (lásd a 3.4 pontot).

**Módszerek.** A módszerek korhűen jelennek meg: 1925-ig szinte csak a mesteriskola létezik (99%), 1975-re az elméletben megalapozott képzés az oktatók 29%-át adja, a 2026-os futásokban négy módszer él egymás mellett számottevő súllyal. A historikus előadói gyakorlat aránya 9–11% (a korábbi futásokban 15–20% volt): valós oktató ezt a módszert most csak dokumentált elkötelezettség alapján kapja meg. Az IRZ önálló futásban ötven év alatt is 1% alatt marad: magától nem terjed el, ahhoz valakinek be kell vezetnie. Hogy a bevezetése mit ér, azt a `tests/reform.test.ts` méri.

**Pénzügyek.** Az intézményi évek 10–15%-ában van 5%-nál nagyobb hiány; megszorítások előfordulnak, és el is múlnak. A fizetésképtelenségi eljárás alatt álló magánintézményeket nem számítva a legnagyobb adósság öt futásban nem haladta meg az éves kiadás 15%-át; a 2026-os ötvenéves futásban 38%, a bécsi futásban 42% volt (a küszöb 120%). Két futás végén áll egy-egy generált magánintézmény fizetésképtelenségi eljárás alatt: az 1990-es futásban az eljárás második évében, az éves kiadás 124%-ának megfelelő adóssággal, a bécsi futásban az első évében, 107%-kal. Intézmények megszűnnek (három év fizetésképtelenség után) és újak alakulnak: ötven év alatt 2 megszűnés és 5 alapítás a 2026-os futásban.

**Életpályák.** A pályakezdők tizennégy pályán oszlanak el, a normált entrópia 0,86–0,87. A zenei pályák közül a leggyakoribb a zeneiskolai és középfokú tanári (17–18%); minden negyedik végzett a zenén kívül helyezkedik el. Az átlagos siker pályánként 0,43 és 0,64 között van, vagyis nem csak a szólistapálya számít sikernek: a tanári, a zenekari és a kulturális vezetői pálya átlaga minden futásban magasabb a szólistáénál.

**Nemzetközi mozgás.** Ötven év alatt a 2026-os futásban mintegy 3200 hallgató folytatja más intézményben, több mint nyolcezer megy részképzésre, 40 oktató igazol át. A partnerségek száma a futások végén 37 és 72 között van.

### 3.4 Amit a futások nem igazolnak, és ami feltűnt

- **A pénzügyi ellenőrzést pontosítani kellett.** A szakmai profilok bevezetése utáni első futtatáskor az 1990-es futásban a pénzügyi ellenőrzés elbukott: a futás utolsó napján egy generált, 18 hallgatós magánintézmény éppen a hároméves fizetésképtelenségi eljárás második évében állt, az adóssága az éves kiadás 124%-a volt, a küszöb pedig 120%. Az ok nem a profilrendszer: az ellenőrzés régi megfogalmazása ellentmondott a modell saját szabályának, amely szerint a magánintézmény a kiadás 90%-át meghaladó adóssággal három évig még működik, és csak utána szűnik meg – a korábbi futásokban egyszerűen nem esett ilyen intézmény a futás utolsó évére. Az ellenőrzés most az eljárás alatt álló magánintézményeket külön számolja (a jelentés név szerint, az adósságukkal együtt kiírja őket), a 120%-os küszöb a többi intézményre vonatkozik, és új feltétel, hogy az eljárás nem tarthat három évnél tovább. A régi megfogalmazással az 1990-es futás 17/18-at mutatna.
- **Műfaji kérdésben kevesen döntenek, amíg a szenátus többsége valós személy.** Akinek nincs dokumentált álláspontja, nem szavaz, és a szükséges támogatás alapjába sem számít bele. A Zeneakadémia 2026-os szenátusában ezért egy műfaji javaslatról a huszonhat-harminc tagból jellemzően hat-kilenc szavaz, a többiek távol maradnak. Ez a „ne adjunk véleményt annak a szájába, akinek a véleménye nem ismert” elv ára; az eredmény nem a valós szenátus várható döntését mutatja.
- **A műfaji modell feltevéseken áll.** A korszakban elfogadott műsorarány, a közönségre és a presztízsre gyakorolt hatás és a nemzedéki hatás a modell egy helyen rögzített feltevései (`src/sim/adims.ts`, leírva: [SZAKMAI-PROFILOK.md](SZAKMAI-PROFILOK.md) 8. pont), nem mért adatok. Filmzenei tanszék egyetlen futásban sem működik a végén; hogy ez a paraméterek következménye-e, nem vizsgáltuk.
- **A kiemelt intézmény létszáma lapos.** A Zeneakadémia létszáma a 2026-os futásokban 918–959: a többszörös túljelentkezés miatt mindig a keretszám tölti be, a létszám csak akkor változik, ha a szenátus a keretszámhoz nyúl. Történelmi kezdőévnél ez különösen szembetűnő: az 1875-ös futásban a dokumentált 38 fős kezdőlétszám ötven év alatt 39-re nő, miközben az intézmény a valóságban a sokszorosára nőtt. A felvehető létszám magától nem követi a korszak növekedését; ez a modell ismert hiányossága.
- **A kiemelt intézmény mutatói érzékenyek a kezdőállapotra.** A kezdő névsor és a szabályok minden bővítése után ugyanazzal a maggal más pályát fut be a kiemelt intézmény: a Zeneakadémia presztízse az ötvenéves futásban az első adatbázissal 0,72-ről 0,71-re, a kutatási réteggel 0,66-ra, a szakmai profilok bevezetése után 0,61-re változott; a végzettek minőségének mutatója 0,76, 0,68, illetve 0,63 lett. A világátlag presztízse közben 0,74–0,78. Egyetlen futásból ezért egy-egy intézmény hosszú távú irányára nem lehet következtetni. A végzettek minőségének mutatója hat futásban csökken (0,04–0,07-tel), egyben lényegében nem változik; az okát nem vizsgáltuk ki részletesen.
- **A történelmi futások nem a történelmet játsszák újra.** A kezdőnap dokumentált, utána a szimuláció a saját útját járja: az 1875-ös futásban például a szenátus 1886-ban, 1892-ben, 1896-ban, 1902-ben és 1908-ban olyan valós személyt választ az intézmény élére, aki a forrás szerint nem volt a vezetője. A háborúk, a rendszerváltások és a tényleges intézménytörténet eseményei nincsenek beépítve; önálló módban a környezetet egyszerű, korszakonként hangolt modell adja.
- **A korszakok társadalmi korlátait a modell nem képezi le.** A generált hallgatók nemek szerinti megoszlása nem függ a kortól, és vezetővé bárki válhat: az 1875-ös futásban 1880-ban és 1913-tól nő áll a Zeneakadémia élén, ami a korban nem volt lehetséges.
- **Valós személyek nem halnak meg a szimulációban.** A játék valós személyhez nem rendel halálesetet; az oktatói pályájuk nyugdíjazással ér véget. Ezért egy valós személy a szimulációban tovább lehet aktív, mint a valóságban: az 1875-ös futásban a szenátus 1892-ben Robert Volkmannt választja az intézmény élére, holott a valóságban akkor már nem élt.
- **A valós személyek profilja nem korhű.** Egy személy profilja az összes megtalált megnyilvánulásából készül, az időpontjuktól függetlenül; aki a kezdőévben még pályája elején járt, az is a későbbi megszólalásaira épülő profillal szerepel.
- **Egyetlen mag.** Minden futás a `vegso` maggal készült (a tesztek más magokkal dolgoznak). Sok maggal végzett, eloszlást mérő sorozat nem készült.
- **A pénzügyi nagyságrendek modellértékek.** A stabilitási ellenőrzés a modell belső egyensúlyát méri, nem a valós költségvetésekhez való hűséget.

## 4. Böngészős próba

A két build (`dist/index.html`, `dist/kozos.html`) Chromiumban, automatizált vezérléssel futott, három méretben: 1440×900 (asztali), 900×1180 (táblagép), 390×844 (mobil), világos és sötét témában.

- Mind a tizenhat képernyő felépül mindhárom méretben, konzolhiba és vízszintes túlcsordulás nélkül; a fülek és a részletlapok (valós és generált személy, tanszék, módszer, javaslat) megnyílnak.
- Megfigyelőként: a „+1 év” 365 napot léptet; a kiemelt intézmény átváltható (Budapestről Bécsre); a mentés megmarad, és újratöltés után ugyanazon a napon folytatódik; háromszoros sebességen három másodperc alatt nagyjából 250 nap telik el.
- Rektorként: a rektori hatáskörű döntés azonnal érvénybe lép; a szenátusi javaslat napirendre kerül, az idő a szavazásnál megáll; az IRZ kísérleti bevezetéséről szóló javaslatot a szenátus elfogadta; a pályanapló vezeti az eseményeket.
- Összekapcsolva: egy év után a két világ naptára egyezik, Magyarország környezetének forrása a politikai szimulátor, a közös mentés működik.
- A kutatási réteg felülete (öt forgatókönyv: Zeneakadémia 2026 és 1907, Bécs 2026, Moszkva 1925, Juilliard 2026 mobilon): a „Dokumentált előzmények” mind az öt allapja felépül; a forrássor megnyitható, és mutatja a forrás címét, kiadóját, a lekérés napját, a forrás keltét és a szó szerinti idézetet; a személyi lapon a kutatott sorok alatt forrás és ellenőrzöttségi fokozat áll, a nem latin betűs forrásból való névnél a forrás eredeti írásmódja is; a számadatoknál látszik, melyik a kezdőlétszám támpontja, melyik részadat, melyik számított összeg és melyik átszámított becslés. A kezdőnapon a kor szerinti intézménynév és vezetői cím jelenik meg (1907: Országos Magyar Királyi Zeneakadémia, igazgató; Moszkva 1925: igazgató; Juilliard: elnök). Egy év léptetés után mindegyik forgatókönyvben van vezető, nincs vezető nélküli tanszék, konzolhiba nincs; mobilon nincs vízszintes túlcsordulás.
- A szakmai profilok felülete (a végső builden, Zeneakadémia 2026 és 2013, Juilliard 2026): a valós oktató lapján három, külön feliratozott rész áll – „Dokumentált megnyilvánulások” (típus, dátum, magyar összefoglaló, szó szerinti idézet eredeti nyelven, szövegkörnyezet, megnyitható forrás), „Modellbecslés” (dimenziónként az érték, az alapja, az indoklás; a forrás nélküli dimenziónál „ismeretlen”, a gyenge alapúnál „gyenge alap”, az egy műfajra szűkítettnél a szűkítés) és „Szimulált állapot” (a dokumentált becslés és a szimulált érték egymás mellett, valamint az, hogy a személy a játékban melyik műfaji kérdésben foglal állást). Paul Jacobs, Olivier Latry, Szabó Balázs, Pálúr János és Fassang László lapja felépül; az archívum „Szakmai profilok” lapja mind a tizenhárom személyt mutatja. Három év léptetés után a Zeneakadémia öt profilos oktatójánál a legnagyobb szimulált elmozdulás 1 pont, és ismeretlen dimenzióból egy sem lett ismert.
- Műfaji szavazás rektorként (Zeneakadémia, 2026): a populáris és a filmzenei műsorarány emeléséről szóló két javaslatot a szenátus 6–0 arányban elfogadta, miközben 20 szenátor ismert álláspont híján nem szavazott; a szavazás lapja a nem szavazókat név szerint, külön sorban mutatja. A műsorpolitika a „Művészeti élet” képernyőn látszik, a korszakban elfogadott aránnyal együtt.
- A profilos lapok és az archívum mobilon (390×844) és táblagépen (900×1180) vízszintes túlcsordulás nélkül jelennek meg; az összekapcsolt buildben (`kozos.html`) a profil ugyanúgy megjelenik. A korábbi általános próba (megfigyelő, rektor, mentés, összekapcsolt futás) a végső builden megismételve hibátlan.
- Beágyazott megjelenítő: mindkét build elindul homokozóba zárt keretben, szigorú tartalombiztonsági szabály mellett (külső betöltés és `eval` nélkül), böngészőtároló nélkül is – asztali és mobil szélességben, az összekapcsolt mód is; mind a tizenöt képernyő felépül, konzolhiba és vízszintes túlcsordulás nélkül, a mentés a munkamenet memóriájába kerül. A befogadó felület szolgáltatásainak utánzatával a fájlba mentés szöveges fájlt ad át, újratöltés után a játék a legutóbbi mentés napjától folytatódik, kilépés után a kezdőképernyő jön; ha a befogadó felület nem válaszol, a játék három másodperc múlva magától indul.
- Homokozó és megfigyelő-kapcsoló (a végső builden, mindkét változatban, 1440, 900 és 390 képpont szélességben): mind a tizenhat képernyő és a Homokozó képernyő hat füle felépül, konzolhiba és vízszintes túlcsordulás nélkül. Homokozóként indított játékban: a presztízs átállítása azonnal látszik; az egyszeri támogatás megemeli a pénzkészletet; Paul Jacobs név szerinti kereséssel áthívható, majd a Homokozó képernyőn rektorrá nevezhető ki, és a krónika mindkét bejegyzésnél kiírja, hogy ez a játékos beavatkozása, nem dokumentált tény; bekapcsolt közvetlen szerkesztéssel a Pénzügyek és a Tantervek képernyő űrlapja szavazás nélkül, azonnal módosít, más intézményben is; a sáv „Kikapcsolom” gombja kikapcsolja; az események és a rendkívüli vezetőválasztás elindulnak; az országkörnyezet átírható. Megfigyelő-kapcsoló: megfigyelőként a szem ikon a belépés űrlapjához visz, dékánként be lehet lépni; a szem ikonnal a karakter gépi irányítás alá kerül, a kiemelt intézmény áthelyezhető, egy év megfigyelés után a kikapcsolás visszaad a karakterhez és az intézményéhez, a gépi döntés korábbi beállításával; a karakter elengedhető, generált szereplő átvehető, valós személy lapján nincs átvételi gomb. Mentés és betöltés után a világ homokozó marad, a mentések listája jelöli. Szabályos játékban a homokozó parancsa elutasításra kerül; az ág új azonosítót kap, az eredeti mentés nem homokozó. Összekapcsolva: homokozó indítható és ág nyitható, az intézményi beavatkozás működik, az országkörnyezet átírását a játék elutasítja, a két világ együtt fut tovább.
- A beágyazott megjelenítő próbája (zárt keret, szigorú tartalombiztonsági szabály, tároló nélkül) a megfigyelő-kapcsolóval, a homokozó-ággal és a Homokozó képernyő hat fülével kiegészítve mindkét builden, asztali és mobil szélességben hibátlan.

Amit a próba nem fed le: valódi érintőképernyős eszköz, Safari és Firefox, hosszú (több órás) játék egy böngészőfülben, akadálymentességi vizsgálat képernyőolvasóval.

## 5. A politikai szimulátor épsége

A Zeneakadémia Manager külön mappában él, és a politikai szimulátor forrását csak olvassa.

- A `political-simulator/` mappában a munka végén nincs módosított vagy új követett fájl (`git status` üres); a mappa tartalma azonos a `claude/gps-2-0` ág beolvasztott állapotával (`b497be7`).
- `npm run check` a politikai szimulátorban: hibátlan.
- `npm test` a politikai szimulátorban, helyben, Node 22 alatt, a szakmai profilok elkészülte után megismételve: 274 teszt, 274 teljesült, 0 hiba (264 másodperc).
- A `tests/link.test.ts` külön ellenőrzi, hogy az összekapcsolt futásban a politikai világ állapota 90 napon át bitre azonos az önálló futáséval.

**Ismert, a Zeneakadémia Managertől független hiba a politikai szimulátor folyamatos integrációjában.** A GitHubon a politikai szimulátor saját munkafolyamata Node 24 alatt fut, és ott egy teszt elbukik (273 / 274): a `tests/longrun.test.ts` huszonöt éves esete, „van, ahol többször vált a győztes” üzenettel. Ugyanez a teszt a politikai szimulátor saját ágán (`claude/gps-2-0`) már a beolvasztott állapotnál (`b497be7`) is elbukott, és a munkafolyamat az azt megelőző két változatnál is hibát jelzett; a hiba tehát a Zeneakadémia Manager előtt keletkezett. Helyben megismételhető: ugyanaz a teszt Node 22.24 alatt teljesül, Node 24.24 alatt elbukik, tehát a politikai szimuláció e futása a Node változatától függően másként alakul. A politikai szimulátor forrásához nem nyúltunk, ezért a hibát nem javítottuk. Lehetséges ok, megerősítés nélkül: a `src/polity/regime.ts` egy helyen a motor saját, platformfüggetlen logaritmusa helyett a beépített `Math.log` függvényt hívja.

## 5/A. Környezetfüggetlenség

A zenei szimuláció a közös motor platformfüggetlen matematikáját és számformázóját használja; a szimulációs kódban nincs beépített transzcendens függvény és nyelvi beállítástól függő formázás.

| Futás | Node 22.24 | Node 24.24 |
|---|---|---|
| 2026–2036, `vegso` mag | `8cb0f4d7bde7e0dd` | `8cb0f4d7bde7e0dd` |
| 1925–1975, `vegso` mag | `6b6d802d9a3f932c` | `6b6d802d9a3f932c` |

A Zeneakadémia Manager folyamatos integrációja Node 24 alatt fut (típusellenőrzés, tesztek, huszonöt éves önálló futás, build), és zöld. Böngészők közötti összevetés (Chromium, Firefox, Safari) nem készült.

## 6. Megismétlés

```bash
cd political-simulator && npm ci && npm run check && npm test
cd ../zeneakademia-manager && npm ci && npm run check && npm test && npm run build
node tools/longrun.ts --from 2026 --years 50 --seed vegso     # az állapotkivonat: 5fab3ef22346eb81
```
