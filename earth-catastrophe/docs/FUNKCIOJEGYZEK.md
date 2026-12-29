# Funkciójegyzék

Állapot: 2026. december 29. Három kategória, szigorúan elválasztva:

- **Kész és tesztelt** – megvan, és automata teszt vagy böngészős végigjátszás igazolja.
- **Kész, részben tesztelt** – megvan és fut, de a jelzett részét nem lehetett ellenőrizni.
- **Fejlesztés alatt / hiányzik** – nincs meg, vagy megvan, de egyszer sem futott.

A mérések és számok: [TESZTEREDMENYEK.md](TESZTEREDMENYEK.md).

## 1. Szimulációs mag

| Funkció | Állapot | Megjegyzés |
| --- | --- | --- |
| Folyamatosan futó világmodell, 1 lépés = 1 óra | Kész és tesztelt | 23 modul közös állapottéren. |
| Determinisztikus futás magból | Kész és tesztelt | Azonos mag → azonos állapotlenyomat; teszt tiltja a nem determinisztikus matematikát. |
| Szimuláció és megjelenítés szétválasztva | Kész és tesztelt | A `sim/` böngésző és Unreal nélkül fut (`npm run sim`). |
| Gyorsított futás | Kész és tesztelt | Egy év kb. 7 s. |
| Verziózott mentés, visszatöltés | Kész és tesztelt | Visszatöltés után bitre azonos folytatás. |
| Visszajátszható idővonal, elágazás, összehasonlítás | Kész és tesztelt | Kulcsképkockák, visszatekerés, elágaztatás, két futás összevetése. |
| Teljesítménymérés | Kész és tesztelt | `npm run bench`, modulonkénti idő. |
| Nyílt exportformátumok | Kész és tesztelt | JSON mentés, CSV, GeoJSON, NDJSON. |
| Modolhatóság | Kész, részben tesztelt | Külső modul betölthető (`--modules`); modkezelő felület nincs. |
| Többjátékos mód | Fejlesztés alatt | Az architektúra felkészült rá (naplózott, determinisztikus parancsok), hálózati kód nincs. |

## 2. A Föld

| Funkció | Állapot | Megjegyzés |
| --- | --- | --- |
| 240 ország, határok | Kész és tesztelt | Natural Earth; mutatók a Világbanktól és a World Factbookból. |
| 1634 város | Kész és tesztelt | A kisebb települések 1°-os rácson, vidéki népességként szerepelnek. |
| Domborzat és óceánfenék | Kész és tesztelt | GMTED2010 és ETOPO1; a rácson tengerszint feletti magasság és mélység. |
| Tektonikus lemezek, 1161 vulkán | Kész és tesztelt | PB2002, Wikidata. |
| 277 folyó, tavak | Kész és tesztelt | Megjelenítve; az árvízmodell vízgyűjtőkkel számol. |
| Éghajlati övek, népességeloszlás | Kész és tesztelt | Rácson; a csapadéknormálok durvák (London például túl csapadékos). |
| 874 repülőtér, 1081 kikötő, 3245 erőmű | Kész és tesztelt | A közlekedés és az energia ezekre épül. |
| Egészségügyi kapacitás | Kész és tesztelt | Országonként (ágyszám, orvosok); egyes kórházak nincsenek. |
| Tartományok | Kész, részben tesztelt | A határvonalak megjelennek, de a tartomány nem szimulációs egység. |
| Út- és vasúthálózat | Hiányzik | Országos kapacitásként szerepel, vonalanként nem. |
| Források és vonatkozási évek dokumentálva | Kész és tesztelt | [ADATFORRASOK.md](ADATFORRASOK.md); a játék beállításai között is olvasható. |
| Geoadat-gyorsítótár | Kész | `tools/geodata/.cache/`; a letöltés nem ismétlődik. |

## 3. Természeti katasztrófák

Mind a 31 eseménytípusnak van kialakulása, tetőzése, lecsengése és helyreállítása, és
mindegyik tovább tud gyűrűzni.

| Csoport | Típusok | Állapot |
| --- | --- | --- |
| Földtani | földrengés, utórengés, vulkánkitörés, szökőár, földcsuszamlás, talajsüllyedés | Kész és tesztelt |
| Légköri | trópusi ciklon, tornádó, zivatar, villámcsapás, hőhullám, hideghullám, hóvihar, aszály, erdőtűz, árvíz, hosszú távú éghajlatváltozás | Kész és tesztelt |
| Kozmikus | meteorbecsapódás, napvihar, geomágneses zavar, nagy csillagászati esemény | Kész és tesztelt |
| Infrastrukturális | áramszünet, távközlési kiesés, közlekedési zavar, vízellátási válság, ipari baleset, ellátásilánc-szakadás | Kész és tesztelt |
| Társadalmi következmény | egészségügyi túlterhelés, élelmiszerválság, gazdasági válság, humanitárius válság | Kész és tesztelt |

**Ismert pontatlanság:** a nagy földrengések áldozatszáma közepes jövedelmű országokban túl
alacsony, a legszegényebbekben túl magas; a Katrina-típusú viharok áldozatszáma alacsony, a
Pinatubo-típusú kitöréseké magas. A részletes táblázat a teszteredmények között van.

## 4. Járványok

| Funkció | Állapot | Megjegyzés |
| --- | --- | --- |
| Elvont SEIR-modell országonként, két korcsoporttal | Kész és tesztelt | Népességhez, egészségügyhöz és mobilitáshoz kötve. |
| Hat kitalált kórokozóprofil | Kész és tesztelt | Szezonális, világjárvány, súlyos világjárvány, helyi vírusos, helyi bakteriális, víz útján terjedő. Csak játékmechanikai jellemzők. |
| Hullámok, gyengülő immunitás, szezonalitás | Kész és tesztelt | |
| Kórházi terhelés, kapacitáshiány | Kész és tesztelt | A túlterhelés növeli a halálozást. |
| Viselkedésváltozás, megelőző intézkedések | Kész és tesztelt | |
| Oltási és kezelési programok, nemzetközi együttműködés | Kész és tesztelt | |
| Gazdasági és társadalmi következmények | Kész és tesztelt | |
| Animált járványtérkép | Kész, részben tesztelt | A réteg megjelenik; az országok közötti terjedési ívek csak teszthelyzetben látszottak. |

## 5. Láncreakciók

Kész és tesztelt. Példa a tesztekből: szumátrai földrengés → szökőár → kikötők és erőművek
kiesése → áramszünet → kórházi túlterhelés → humanitárius válság. A láncolat minden eleme a
szimuláció állapotából következik, nincs előre megírva.

## 6. Játékmódok

| Mód | Állapot | Megjegyzés |
| --- | --- | --- |
| Homokozó | Kész és tesztelt | Bármely esemény elhelyezhető a földgömbön, paraméterezve. |
| Válságkezelés | Kész és tesztelt | Ország, város vagy nemzetközi szervezet szerepében; 5 forgatókönyv. |
| Megfigyelő | Kész és tesztelt | |
| Történelmi forgatókönyvek | Kész és tesztelt | 10 elvont rekonstrukció, változatokkal. |
| Alternatív történelem | Kész és tesztelt | 5 forgatókönyv (például Tambora ma, Carrington-esemény ma). |

## 7. Megjelenítés

| Funkció | Állapot | Megjegyzés |
| --- | --- | --- |
| Forgatható, nagyítható 3D földgömb | Kész, részben tesztelt | Csak szoftveres megjelenítővel próbáltam. 300 km alatt a felszín életlen (a felvétel kb. 10 km/képpont). |
| Tíz térképréteg | Kész, részben tesztelt | Természetes, politikai, időjárás, földtan, járvány, népesség, infrastruktúra, egészségügy, gazdaság, veszély. |
| Események a földgömbön | Kész, részben tesztelt | Pályák, előrejelzési kúpok, hullámfrontok, fenyegetett városok. A globális események közül csak a nap- és geomágneses vihar látszik. |
| Helyi filmes nézet hat kamerával | Kész, részben tesztelt | Műhold, légi, utca, radar, híradó, szabad kamera. A domborzat, a város, a tenger és az időjárás a szimuláció adataiból, eljárásosan épül fel; földrengés, szökőár, árvíz, vihar, ciklon, kitörés, erdőtűz, becsapódás és tornádó látványa. Szoftveres megjelenítővel, a legalacsonyabb minőségi fokozaton próbálva; a közepes és magas fokozat hiba nélkül lefordul, de csak négy képen néztem meg. A kitelepítési forgalom, a menekülttáborok és a hőremegés kódja megvan, képen nem igazoltam. Közelről a fák és az autók egyszerű formák. |
| Váltás egy kattintással a két nézet között | Kész és tesztelt | |
| Asztali és telefonos elrendezés | Kész, részben tesztelt | 1440×900 és 412×915; valódi telefonon nem próbáltam. |
| Unreal Engine: végső filmes megjelenítés | **Megírva, egyszer sem futott** | Projekt, C++ hídbővítmény, Python jelenetépítő, két mintajelenet-leíró. Nincs lefordítva, nincs megnyitva, renderelt kép nem készült. |
| Automata képi ellenőrzés | Kész, részben tesztelt | Képernyőképet készítő és viselkedést ellenőrző szkriptek; képpontos összehasonlítás nincs. |

## 8. Meridián hírcsatorna

| Funkció | Állapot | Megjegyzés |
| --- | --- | --- |
| Hírek a szimuláció eseményeiből | Kész és tesztelt | Teszt igazolja, hogy a szöveg minden száma a szimulációból származik. |
| Műsortípusok | Kész és tesztelt | Rendkívüli hír, frissítés, időjárás-jelentés, élő térképes közvetítés, járványügyi tájékoztató, válságsajtótájékoztató, stúdióbeszélgetés, helyszíni tudósítás, napi és heti összefoglaló. |
| „Fiktív szimuláció” jelzés minden adáson | Kész és tesztelt | |
| Magyar és angol nyelv | Kész és tesztelt | |
| Felolvasás | Kész, nem tesztelt | A böngésző beépített beszédszintézisével; fej nélküli böngészőben nem hallgatható meg. |
| Stúdiókép | Kész, részben tesztelt | Rajzolt műsorvezető és térkép a böngészőben; 3D-s Unreal-stúdió nincs. |

## 9. Kezelőfelület

Mind a 17 panel megnyílik és frissül (böngészős végigjátszás, hiba nélkül): katasztrófa-
eszköztár, válságkezelés, események, térképrétegek, időjárás, földtan, járványhelyzet,
népesség és gazdaság, infrastruktúra, részletező, idővonal, híradó, eseményarchívum,
összehasonlítás, asszisztens, forgatókönyvek, beállítások.

| Funkció | Állapot | Megjegyzés |
| --- | --- | --- |
| Mentés a böngészőben | Kész, részben tesztelt | A böngésző tárolójába; ahol ez nem érhető el, szöveges mentés másolható ki és tölthető vissza. |

## 10. Asszisztens

Kész és tesztelt, magyarul és angolul: adatok értelmezése, események összefoglalása,
válságkezelési lehetőségek, odanavigálás, forgatókönyv betöltése, grafikon és jelentés,
futások összehasonlítása. Szabályalapú értelmező, nem nyelvi modell: a szimuláció adataiból
válaszol, szabad beszélgetésre nem képes.

## 11. Kapcsolat a Global Political Simulatorral

| Funkció | Állapot | Megjegyzés |
| --- | --- | --- |
| Közös mag (véletlen, matematika, naptár, országok) | Kész és tesztelt | A politikai szimulátor forrásából generálva, tartalomlenyomattal ellenőrizve. |
| Politikai állapot hatása a katasztrófákra | Kész és tesztelt | Kormányzás, bizalom, stabilitás, háború. |
| Katasztrófák visszahatása a politikára | Kész és tesztelt (ezen az oldalon) | A sokkok kiszámolva és átadható formában. |
| Illesztőmodul a politikai szimulátorban | **Hiányzik** | Azt a projektet nem módosíthatom; a beépítés a te döntésed. |

## 12. Amihez tőled kell valami

1. **Unreal Engine 5 egy gépen.** Ha csatolsz egy gépet, amelyen fut, a projektet le tudom
   fordítani, ki tudom javítani, és el tudom készíteni az első renderelt jelenetet.
2. **Jóváhagyás a politikai szimulátor illesztőmoduljához**, ha a két játékot ténylegesen
   össze akarod kötni.
3. **Próba valódi telefonon és valódi videokártyán** – ezt csak te tudod megtenni.
