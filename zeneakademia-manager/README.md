# Zeneakadémia Manager 1.0

Integrált intézményi szimulátor: önálló életet élő zenei felsőoktatási világ a [Global Political Simulator 2.0](../political-simulator/README.md) motorján. Oktatók, hallgatók, tanszékek, szenátusok és rektorok élnek benne, akik maguk hozzák a döntéseiket: választanak, reformokat fogadnak el és buktatnak meg, pedagógiai iskolákat alakítanak, együtteseket alapítanak, intézményt váltanak. Csatlakozhatsz hallgatóként, oktatóként vagy vezetőként, de megfigyelőként is végignézheted, merre tart a világ.

Külön modul: a politikai szimulátor forrását nem módosítja, csak olvassa. Önállóan is fut, és összekapcsolható a politikai szimulátor világával.

## Futtatás

Node 22.18 vagy újabb kell hozzá. A közös motor a szomszédos `political-simulator` mappából jön, ezért annak függőségeit is telepíteni kell.

```bash
cd political-simulator && npm ci && cd ..
cd zeneakademia-manager && npm ci

npm run build      # dist/index.html (önálló) és dist/kozos.html (összekapcsolt)
npm run dev        # fejlesztői kiszolgáló: http://localhost:5179 (összekapcsolt: /kozos)
npm run check      # típusellenőrzés
npm test           # 60 teszt, nagyjából egy perc
npm run longrun -- --from 2026 --years 50     # önálló hosszú futás, jelentéssel
npm run data       # a kiegészítő adatbázis újraépítése a Wikidatából
npm run research:check -- lfze   # egy kutatási fájl sémájának és idézeteinek ellenőrzése
npm run research:build           # a kutatási index és a lefedettségi jelentés újraépítése
```

A build két, egyenként egyetlen HTML-fájlból álló játékot ad. Hálózat és kiszolgáló nélkül, böngészőben megnyitva futnak; a mentések a böngésző saját tárába (IndexedDB) kerülnek, és fájlba is kivihetők.

| Fájl | Mit tartalmaz | Méret |
|---|---|---|
| `dist/index.html` | önálló változat, a politikai szimuláció kódja nélkül | 6,5 MB |
| `dist/kozos.html` | összekapcsolt változat: a kezdőképernyőn választható, hogy a zenei világ a politikai szimulátor világával közös naptárban induljon | 11,2 MB |

Mindkét fájl beágyazott, homokozóba zárt megjelenítőben is fut (például megosztott weboldalként): külső erőforrást nem tölt be, párbeszédablakot nem nyit. Ha a böngésző tárolója nem érhető el, a mentések a munkamenet memóriájában maradnak; a „Mentés fájlba” ott, ahol a lap maga nem indíthat letöltést, a befogadó felület letöltési szolgáltatását használja (szöveges, `.txt` kiterjesztéssel – a „Betöltés fájlból” ezt is elfogadja); ha a befogadó felület újratölti a lapot, a játék a legutóbbi mentéstől folytatódik.

## Mit tud

- **Kezdőévek:** 1875, 1907, 1925, 1945, 1965, 1990, 2013, 2026. Minden kezdőévben csak az akkor már működő intézmények szerepelnek, a kor tanítási módszereivel.
- **Intézmények:** tizenhat valós zeneakadémia tizenegy országban (Budapest, Bécs, Salzburg, London, New York, Philadelphia, Boston, Párizs, Moszkva, Lipcse, Berlin, Helsinki, Varsó, Prága, Tokió). A kiemelt intézmény teljes részletességgel fut, a többi mintával; a kiemelt intézmény a kezdőképernyőn választható.
- **Szerepek:** megfigyelő, hallgató, oktató, tanszékvezető, dékán, rektorhelyettes, rektor. Pályázat, kinevezés, szenátusi és rektorválasztás, intézményváltás, saját intézmény alapítása.
- **Megfigyelő mód bármikor:** a felső sáv szem ikonjával játék közben be- és kikapcsolható. Bekapcsolva a karaktert a gép viszi, és a játékos ott folytatja, ahová közben jutott; a karakter el is engedhető, megfigyelőként pedig bármikor be lehet lépni új szereplővel, vagy át lehet venni egy generált szereplőt.
- **Homokozó:** új játékként vagy futó játékból nyitott ágként (az eredeti állás megmarad). Átírhatók az intézmény mutatói és pénzügyei, szabályok léptethetők életbe szavazás nélkül, vezetők nevezhetők ki választás nélkül, oktatók hívhatók át, események indíthatók, önálló világban az országok környezete is állítható. Minden beavatkozás jelölve kerül a krónikába; valós személy dokumentált adatai és játékértékei a homokozóban sem szerkeszthetők. Részletek: [docs/HOMOKOZO.md](docs/HOMOKOZO.md).
- **Szereplők:** minden oktatónak és hallgatónak kilenc képessége, hat jellemvonása, pedagógiai álláspontja, repertoárízlése, kapcsolatai és életpályája van, amely az időben változik.
- **Szakmai profil:** az oktatók tizenöt dimenziós művészeti és pedagógiai profilja (hagyomány és innováció, repertoárbeli nyitottság, sokoldalúság, technikai követelmények, interpretációs szabadság, rögtönzés és komponálás, historikus előadásmód, pedagógiai rugalmasság; a populáris zene, a filmzene, a jazz, a rock és az elektronikus zene megítélése, műfajközi együttműködés, közönségközpontúság, a klasszikus zene elsőbbsége). A valós oktatóké a nyilvános megnyilvánulásaikból, forrással és indoklással készül; ami nem dokumentált, az ismeretlen. A profil hat a szavazatokra, a javaslatokra, a tanszéki döntésekre, a repertoárra és az együttműködésre.
- **Pedagógiai tér:** tíz dimenzió (repertoár, tanítási mód, tanár és hallgató viszonya, alkotás, pályakép, szelektivitás, nyitottság, technológia, reformkészség, kollegialitás). Az oktatók iskolákba tömörülnek, szövetségeket és reformmozgalmakat alkotnak.
- **Intézményi szerkezet:** rektori vezetés, szenátus, karok és tanszékek, tanulmányi hivatal, gazdasági vezetés, könyvtár és kottatár, hangversenytermek, gyakorlótermek, hangszerpark, digitális infrastruktúra. Tanszék alapítható, összevonható, megszüntethető.
- **Oktatás:** felvételi (ponthatár, súlyok, keretszám, külföldiek aránya), tanterv kilenc területtel és kreditekkel, egyéni óra, vizsgarend, diplomakoncert, mesterkurzus, részképzés. Tanítási módszerek: a hagyományos mesteriskolától az elméletben megalapozott képzésen, a versenyfelkészítő és a rögtönzésközpontú műhelyen, a historikus előadói gyakorlaton és a digitálisan támogatott gyakorláson át az Integrált Repertoáralapú Zenetanulásig (IRZ); saját módszer is kidolgozható és bevezethető.
- **Művészeti élet:** hangversenyek, új művek, együttesek, versenyek, repertoártrendek, műsorpolitika (a filmzene és a populáris művek aránya, műfajközi estek); könnyűzenei és filmzenei szak szenátusi döntéssel alapítható. Tizennégy pálya (szólista, zenekari muzsikus, kamarazenész, énekművész, zeneszerző, karmester, zenetanár, egyetemi oktató, zenetudós, kulturális vezető, jazz-, nép- és stúdiózenész, közösségi zenész, más pálya), mindegyiken lehet sikeresnek lenni.
- **Pénzügyek:** állami támogatás, tandíj, ösztöndíj, alapítványi vagyon, magántámogatók, koncertbevétel, pályázatok; bérek, hangszerbeszerzés, felújítás, digitális beruházás. Megszorítás, fizetésképtelenség, megszűnés.
- **Környezet:** kormányváltás, oktatáspolitika, kulturális költségvetés, infláció, nemzetközi kapcsolatok, autonómia, kulturális szabadság, demográfia. Önálló módban saját modellből, összekapcsolva a politikai szimulátor világából. A zenei intézmények összesítve visszahatnak az ország kulturális életére, oktatási színvonalára és nemzetközi presztízsére.

## Dokumentált adat, becsült modellérték, szimulált tartalom

A játék valós intézményekkel és valós, nyilvános forrásokban szereplő személyekkel indul. A dokumentált adatok elsődleges rétege egy **többforrású kutatás**: mind a tizenhat intézményről hivatalos intézményi lapokból és dokumentumokból (vezetőségi és tanszéki lapok, oktatói névsorok, szervezeti ábrák, éves jelentések, kinevezési közlemények), felsőoktatási nyilvántartásokból, sajtóból és lexikonból, tíz nyelven összeállított adatállomány. Minden adat mellett ott a forrás URL-je, a lekérés napja, az érvényességi időszak és egy szó szerinti idézet, amelyet a program visszakeres a letöltött forrásban. A Wikidata kiegészítő réteg: ott ad adatot, ahol a kutatás nem talált forrást.

A játék három réteget különít el, mindenütt jelölve:

- **Dokumentált:** vezetők és tisztségviselők a kor szerinti címükkel, intézménynevek, szervezeti egységek, létszámok, oktatók szakterülettel és beosztással, képzések, dokumentált módszerek és reformok, partnerek; a személyeknél születési adat, tanulmányok, munkahelyek, díjak, tanár–tanítvány kapcsolatok. A személyi lapon a „Dokumentált pálya” dobozban, az archívum „Dokumentált előzmények” lapján, forrással és az ellenőrzöttség fokával (hivatalos forrás, több független forrás, egy forrás).
- **Becsült modellérték:** amit a program dokumentált adatból szabállyal számít: a kezdőlétszám a dokumentált támpontok között, a születési év nélküli személy életkora, a képességek és az ismertség, a tanszékek részesedése. Ide tartozik a valós oktatók **szakmai profilja** is: a nyilvános megnyilvánulásaikból (interjú, saját írás, mesterkurzus, dokumentált gyakorlat) rögzített szabállyal számolt értékek, minden érték mellett az idézettel, a szövegkörnyezettel, a forrással és az indoklással. Amiről nincs dokumentált megnyilvánulás, az ismeretlen marad: nem semleges és nem elutasító. Valós személyhez a játék nem rendel jellemvonást, forrás nélküli álláspontot, botrányt, konfliktust vagy halálesetet.
- **Szimulált:** a kezdőnap utáni minden esemény. Valós személy pályája a kezdőnaptól a szimuláció útját járja, és eltérhet a valóságtól. A szavazatai, a javaslatai és a szakmai profiljának elmozdulása szimulált esemény; az elmozdulást a személyi lap a dokumentált értéktől elkülönítve mutatja, és az a dokumentált álláspontot nem fordíthatja meg.

A kezdőnap korhű: a kezdőévre dokumentált vezető áll az intézmény élén a kor szerinti címmel (igazgató, főigazgató, rektor, elnök, dékán), az intézmény a korabeli nevét viseli, a tanszékek a kezdőévre dokumentált szervezeti egységekből állnak össze, és tisztséget valós személy csak ott tölt be, ahol forrás nevezi meg. Generált szereplő ott szerepel, ahol a kutatás után sem maradt elég dokumentált személy; a nem nyilvános hallgatói adatokat a játék nem gyűjti.

A részletek: [docs/KUTATAS.md](docs/KUTATAS.md) (módszer, forrásrangsor, szabályok, hiányok), [docs/kutatas/lefedettseg.md](docs/kutatas/lefedettseg.md) (intézményenkénti lefedettség), [docs/SZAKMAI-PROFILOK.md](docs/SZAKMAI-PROFILOK.md) (a szakmai profilok rendszere), [docs/ADATFORRASOK.md](docs/ADATFORRASOK.md) (a Wikidata-alapú kiegészítő réteg).

## Dokumentáció

| Fájl | Tartalom |
|---|---|
| [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md) | a modulok, a világállapot, a léptetés rendje, a modell fő szabályai |
| [docs/INTEGRACIO.md](docs/INTEGRACIO.md) | a közös motor és a két játék közötti integrációs felület |
| [docs/HOMOKOZO.md](docs/HOMOKOZO.md) | a homokozó mód és a megfigyelő mód kapcsolója: szabályok, műveletek, korlátok |
| [docs/KUTATAS.md](docs/KUTATAS.md) | a többforrású kutatás: források és rangsoruk, gépi idézetellenőrzés, a dokumentált adatból játékba vezető szabályok, ismert hiányok |
| [docs/kutatas/lefedettseg.md](docs/kutatas/lefedettseg.md) | gépileg előállított lefedettségi jelentés intézményenként: mit talált és mit nem talált a kutatás |
| [docs/SZAKMAI-PROFILOK.md](docs/SZAKMAI-PROFILOK.md) | a valós oktatók szakmai profilja: dimenziók, a három réteg, a számítási szabály, a játékra gyakorolt hatás, korlátok |
| [docs/kutatas/szakmai-profilok.md](docs/kutatas/szakmai-profilok.md) | gépileg előállított jelentés: személyenként minden megnyilvánulás idézettel, szövegkörnyezettel és forrással, a belőlük számolt értékek és az ismeretlen dimenziók |
| [tools/research/UTMUTATO.md](tools/research/UTMUTATO.md) | a kutatási adatfájlok formátuma és a gyűjtés szabályai |
| [docs/ADATFORRASOK.md](docs/ADATFORRASOK.md) | a Wikidata-alapú kiegészítő adatbázis forrásai, mezői, darabszámai, ismert hiányai |
| [docs/TESZTEREDMENYEK.md](docs/TESZTEREDMENYEK.md) | a tesztek és a 10, 25, 50 éves önálló futások eredménye |
| [docs/futasok/](docs/futasok/) | a hosszú futások teljes jelentései |

## Ismert korlátok

- A tanévrend egységes modellnaptár: minden ország intézményei ugyanazt a ritmust követik.
- A kiemelt intézményen kívül a többi intézmény szereplői mintával futnak (egy szereplő több embert képvisel).
- A pénzügyi nagyságrendek, a fizetések és a tandíjak modellértékek, nem az intézmények valós költségvetései.
- A kutatási réteg a 2026. decemberi nyilvános forrásokat tükrözi. A hivatalos lapok a mai oktatókat sorolják fel: a korábbi évtizedek tanári kara a legtöbb intézménynél csak a neves tanárok lexikonbeli felsorolásából és a Wikidatából ismert, ezért a korai kezdőéveknél több a generált oktató. A mai tisztségviselők megbízásának kezdőnapját és az oktatók születési évét a lapok többnyire nem közlik (az életkor ilyenkor jelölt becslés).
- Néhány forrás nem volt elérhető: az archivált weboldalak (web.archive.org), a londoni Royal Academy of Music és a bostoni New England Conservatory hivatalos honlapja, valamint a brit és a német felsőoktatási nyilvántartás (robotellenőrző lapot adnak, amelyet a program nem kerül meg). Ezeknél az intézményeknél az adatok lexikonból és nyilvántartásból valók; a részleteket a [docs/KUTATAS.md](docs/KUTATAS.md) 7. pontja sorolja fel.
- A nem latin betűs (orosz, japán) szervezetiegység-nevekből a játék nem képez tanszéket: Moszkvánál és Tokiónál a tanszékek általános nevűek, a dokumentált egységek az archívumban olvashatók.
- A kar, a tanszékek részesedése a felvételi helyekből és a rektorhelyettesi területek a játék modelljének fogalmai; nem minden valós intézménynek vannak karai.
- Az összekapcsolt módban a politikai világ megfigyelő módban, magától él: a két játék egyszerre, egy felületről még nem játszható.
