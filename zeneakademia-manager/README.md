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
npm test           # 32 teszt, nagyjából 45 másodperc
npm run longrun -- --from 2026 --years 50     # önálló hosszú futás, jelentéssel
npm run data       # a valós adatbázis újraépítése a Wikidatából
```

A build két, egyenként egyetlen HTML-fájlból álló játékot ad. Hálózat és kiszolgáló nélkül, böngészőben megnyitva futnak; a mentések a böngésző saját tárába (IndexedDB) kerülnek, és fájlba is kivihetők.

| Fájl | Mit tartalmaz | Méret |
|---|---|---|
| `dist/index.html` | önálló változat, a politikai szimuláció kódja nélkül | 2,3 MB |
| `dist/kozos.html` | összekapcsolt változat: a kezdőképernyőn választható, hogy a zenei világ a politikai szimulátor világával közös naptárban induljon | 6,9 MB |

## Mit tud

- **Kezdőévek:** 1875, 1907, 1925, 1945, 1965, 1990, 2013, 2026. Minden kezdőévben csak az akkor már működő intézmények szerepelnek, a kor tanítási módszereivel.
- **Intézmények:** tizenhat valós zeneakadémia tizenegy országban (Budapest, Bécs, Salzburg, London, New York, Philadelphia, Boston, Párizs, Moszkva, Lipcse, Berlin, Helsinki, Varsó, Prága, Tokió). A kiemelt intézmény teljes részletességgel fut, a többi mintával; a kiemelt intézmény a kezdőképernyőn választható.
- **Szerepek:** megfigyelő, hallgató, oktató, tanszékvezető, dékán, rektorhelyettes, rektor. Pályázat, kinevezés, szenátusi és rektorválasztás, intézményváltás, saját intézmény alapítása.
- **Szereplők:** minden oktatónak és hallgatónak kilenc képessége, hat jellemvonása, pedagógiai álláspontja, repertoárízlése, kapcsolatai és életpályája van, amely az időben változik.
- **Pedagógiai tér:** tíz dimenzió (repertoár, tanítási mód, tanár és hallgató viszonya, alkotás, pályakép, szelektivitás, nyitottság, technológia, reformkészség, kollegialitás). Az oktatók iskolákba tömörülnek, szövetségeket és reformmozgalmakat alkotnak.
- **Intézményi szerkezet:** rektori vezetés, szenátus, karok és tanszékek, tanulmányi hivatal, gazdasági vezetés, könyvtár és kottatár, hangversenytermek, gyakorlótermek, hangszerpark, digitális infrastruktúra. Tanszék alapítható, összevonható, megszüntethető.
- **Oktatás:** felvételi (ponthatár, súlyok, keretszám, külföldiek aránya), tanterv kilenc területtel és kreditekkel, egyéni óra, vizsgarend, diplomakoncert, mesterkurzus, részképzés. Tanítási módszerek: a hagyományos mesteriskolától az elméletben megalapozott képzésen, a versenyfelkészítő és a rögtönzésközpontú műhelyen, a historikus előadói gyakorlaton és a digitálisan támogatott gyakorláson át az Integrált Repertoáralapú Zenetanulásig (IRZ); saját módszer is kidolgozható és bevezethető.
- **Művészeti élet:** hangversenyek, új művek, együttesek, versenyek, repertoártrendek. Tizennégy pálya (szólista, zenekari muzsikus, kamarazenész, énekművész, zeneszerző, karmester, zenetanár, egyetemi oktató, zenetudós, kulturális vezető, jazz-, nép- és stúdiózenész, közösségi zenész, más pálya), mindegyiken lehet sikeresnek lenni.
- **Pénzügyek:** állami támogatás, tandíj, ösztöndíj, alapítványi vagyon, magántámogatók, koncertbevétel, pályázatok; bérek, hangszerbeszerzés, felújítás, digitális beruházás. Megszorítás, fizetésképtelenség, megszűnés.
- **Környezet:** kormányváltás, oktatáspolitika, kulturális költségvetés, infláció, nemzetközi kapcsolatok, autonómia, kulturális szabadság, demográfia. Önálló módban saját modellből, összekapcsolva a politikai szimulátor világából. A zenei intézmények összesítve visszahatnak az ország kulturális életére, oktatási színvonalára és nemzetközi presztízsére.

## Dokumentált adat és szimulált tartalom

A játék valós intézményekkel és valós, nyilvános adatbázisban (Wikidata) szereplő személyekkel indul, de a kettőt mindenütt külön kezeli.

- **Dokumentált:** születési adat, szakterület, tanulmányok, munkahelyek, tisztségek, díjak, nyilvánosan ismert tanár–tanítvány kapcsolatok. A személyi lapon a „Dokumentált pálya” dobozban, forrásmegjelöléssel.
- **Szimulált:** a kezdőnap utáni minden esemény. Valós személy pályája a kezdőnaptól a szimuláció útját járja, és eltérhet a valóságtól; ez a „A szimulációban” dobozban látszik.
- **Játékértékek:** modellszámok, külön dobozban. Valós személyhez a játék nem rendel jellemvonást, saját pedagógiai álláspontot, botrányt, konfliktust vagy halálesetet; a jellemvonásai semlegesek, a tanszéke vonalán áll, pedagógiai iskolának nem tagja.
- **Hiányzó szereplők:** a nem nyilvános hallgatói adatokat a játék nem gyűjti; a hiányzó oktatókat és hallgatókat generált szereplők pótolják, akikből tanár, tanszékvezető, rektor lehet.

A részletek: [docs/ADATFORRASOK.md](docs/ADATFORRASOK.md).

## Dokumentáció

| Fájl | Tartalom |
|---|---|
| [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md) | a modulok, a világállapot, a léptetés rendje, a modell fő szabályai |
| [docs/INTEGRACIO.md](docs/INTEGRACIO.md) | a közös motor és a két játék közötti integrációs felület |
| [docs/ADATFORRASOK.md](docs/ADATFORRASOK.md) | a valós adatbázis forrásai, mezői, darabszámai, ismert hiányai |
| [docs/TESZTEREDMENYEK.md](docs/TESZTEREDMENYEK.md) | a tesztek és a 10, 25, 50 éves önálló futások eredménye |
| [docs/futasok/](docs/futasok/) | a hosszú futások teljes jelentései |

## Ismert korlátok

- A tanévrend egységes modellnaptár: minden ország intézményei ugyanazt a ritmust követik.
- A kiemelt intézményen kívül a többi intézmény szereplői mintával futnak (egy szereplő több embert képvisel).
- A pénzügyi nagyságrendek, a fizetések és a tandíjak modellértékek, nem az intézmények valós költségvetései.
- A valós adatbázis a Wikidata lefedettségét tükrözi: a régebbi nemzedékek, a szólisták és a zeneszerzők felülreprezentáltak; tanszékvezetői, dékáni megbízatások alig szerepelnek benne. A Zeneakadémia vezetőinek sora megjelölt kézi sorokból áll: forrásuk a magyar Wikipédia szócikkének vezetőlistája, a hivatalos intézménytörténettel nem vetettük össze. A jelenlegi rektornak nincs azonosítható Wikidata-eleme, ezért róla csak a név, a szakterület és a tisztség szerepel (lásd az adatforrások leírását).
- Az összekapcsolt módban a politikai világ megfigyelő módban, magától él: a két játék egyszerre, egy felületről még nem játszható.
