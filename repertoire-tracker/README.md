# Repertoire Tracker 2.0

Natív Android-alkalmazás hangszeres zenészeknek: a repertoár tanulását **ütemről ütemre**
követi, és egy videojáték fejlődési rendszerének élményével teszi láthatóvá a haladást.
A 2.0 egy pszichológiai (önmeghatározás-elmélet) és játéktervezési alapokra épülő
**motivációs motorral** bővül: személyre szabott, offline ajánlásokkal, felfedező és
Flow-gyakorlással, gyakorlás utáni jutalomképernyővel és egy folyamatosan épülő zenei világgal.

> **Ne a képernyő előtt tartsd a zenészt. Hozd meg a kedvét a zenéléshez.**
> Nincs elveszíthető streak, XP-vesztés, kötelező napi teljesítmény, végtelen görgetés,
> lejáró jutalom, szerencsejáték-szerű jutalmazás és manipulatív értesítés.

| Dinamikus kezdőlap | Flow-gyakorlás | Jutalomképernyő | Zenei felfedezés |
|---|---|---|---|
| ![](docs/screenshots/home.jpg) | ![](docs/screenshots/flow.jpg) | ![](docs/screenshots/reward.jpg) | ![](docs/screenshots/discovery.jpg) |

| Zenei világ | Gyűjtemény | Kitüntetések 2.0 | Gyakorlási élmény |
|---|---|---|---|
| ![](docs/screenshots/world.jpg) | ![](docs/screenshots/collection.jpg) | ![](docs/screenshots/trophies.jpg) | ![](docs/screenshots/analytics.jpg) |

| Ütemtérkép | Az eddigi út | Világos téma | Magyar, 360 dp, 130% betű |
|---|---|---|---|
| ![](docs/screenshots/piece.jpg) | ![](docs/screenshots/memories.jpg) | ![](docs/screenshots/home_light.jpg) | ![](docs/screenshots/hu_home.jpg) |

## Telepítés

A telepíthető APK: [`dist/RepertoireTracker-2.0.0.apk`](dist/RepertoireTracker-2.0.0.apk)
(Android 8.0+, kb. 2 MB). Telefonon nyisd meg a fájlt, és engedélyezd az „ismeretlen
forrásból” történő telepítést. Regisztráció, internet és fizetős szolgáltatás nem kell.
Az 1.0 fölé telepítve frissítésként települ: az adatbázis biztonságos migrációval (1 → 2)
megőrzi az összes művet, előzményt, időt és trófeát.

Az első indításkor a **„Minta repertoár betöltése”** gomb egy orgonarepertoárt tölt be
(Bach, Franck, Duruflé, Vierne, Widor) kb. 4 hónapnyi előzménnyel, hogy minden képernyő
kipróbálható legyen. A saját adatok bevitele előtt a Beállítások → Adatok → „Minden adat
törlése” gombbal eltávolítható (előtte automatikus pillanatkép készül).

## Újdonságok a 2.0-ban – motivációs motor

**Pozitív kör** – kíváncsiság → megnyitás → személyre szabott lehetőség → valódi gyakorlás →
gyors rögzítés → azonnali (Flow-módban a végén megjelenő) jutalom → felhalmozott eredmények →
új mérföldkövek → önkéntes visszatérés. Az app sehol nem az alkalmazásban töltött időre optimalizál.

**Dinamikus kezdőlap** – minden nap más kérdés („Ma melyik zenei világot szeretnéd
felfedezni?”), opcionális energia- és időválasztás, majd valódi adatokra épülő ajánlókártyák:
*Folytatás, Új felfedezés, Gyors sikerélmény, Közeli mérföldkő, Kedvenc zenemű,
Stabilizálható szakasz, Újrafelfedezés* (pl. „Már csak 2 ütem választ el az 50%-os
mérföldkőtől”). Minden kártya elutasítható; az „i” gomb megmutatja, miért jelent meg.

**Ajánlómotor (offline)** – a kedvenc szerzők, a gyakran választott és aktív művek, a
haladás, a saját tanulási sebesség, a közeli mérföldkövek, az energia és a rendelkezésre álló
idő, a korábbi elfogadások/elutasítások és a gyakorlás után jelzett élvezet alapján pontoz.
Elsődleges szempontok: érdeklődés, élvezet, saját célok (a mű kategóriája), elérhető
sikerélmény, változatosság – nem a gyakorlás mennyisége. A tényezők súlya megtekinthető, a
személyre szabás kikapcsolható, a tanultak visszaállíthatók. Külső AI-szolgáltatás nincs.

**Zenei felfedezés** – rövid, könnyen elkezdhető lehetőségek: hathangos mozgássejt, egy új
ütem, két ütem összekapcsolása, rövid motívum, megtanult részlet szabad eljátszása, átmenet
stabilizálása, egy pihenő mű rövid meglátogatása. Indítás, csere vagy „most nem”.
**„Lepj meg egy zenei lehetőséggel!”** – egyetlen érdekes, megvalósítható ötlet az aktív repertoárból.

**Flow-gyakorlás** – minimális képernyő: mű, ütemtartomány, nagy koppintható ütemek
hidakkal, gyors „Megtanult / Stabil / Előadásra kész” jelölés, szünet, bármikori befejezés.
Az óra alapból a felhalmozott időt mutatja (választható: hátralévő idő vagy rejtett mérés).
Gyakorlás közben nincs felugró jutalom vagy szintlépés-animáció – minden a végén jelenik meg.
Az app nem állítja, hogy felismeri a pszichológiai flow-állapotot.

**Jutalomképernyő** – minden gyakorlás után RPG-stílusú összegzés animált számlálókkal:
új megtanult és stabilizált ütemek, stabil átmenetek, érintett művek előtte → utána
haladása, XP és szintsáv, mérföldkövek, feloldott kitüntetések, gyakorlási idő. Rövid vagy
eredmény nélküli alkalom után sincs negatív értékelés. Négy egyenrangú választás:
**Folytatás, Másik zenemű, Pihenés, Befejezés**.

**Zenei napló** – művenként: „Miért szeretném megtanulni?”, „Mit szeretek benne?”, „Milyen
élmény játszani?”; gyakorlás után opcionális címkék (élvezetes volt, elmélyültem, kíváncsi
lettem, elégedett vagyok, fárasztó volt, semleges) és jegyzetek („Mit fedeztem fel ma?”),
emlékezetesnek jelölés. Semmit nem pontoz és nem minősít.

**Kapcsolódás** – opcionálisan dokumentálható zenei élmények tanárokkal, zenésztársakkal,
közönséggel (tanóra, közös zenélés, koncert, közönségélmény), művekhez kapcsolva; személyes
**eredménykártya** képként megosztható. Nincs kötelező közösségi funkció vagy verseny.

**Kitüntetések 2.0** – 34 kitüntetés hat kategóriában (technikai fejlődés, repertoárépítés,
fókusz és élmény, visszatérés, művészi mérföldkövek, az út), négy ritkasággal, kategóriánként
egyedi formájú, fényes érmékkel. Rejtett kitüntetések (pl. *Zenei elmerülés, Szabad játék,
Új fejezet, Régi barát*) természetes, változatos zenélés közben oldódnak fel; egyik sem függ
szerencsétől, alkalmazásmegnyitástól vagy képernyőidőtől. Az 1.0 kitüntetései megmaradnak.

**Pozitív várakozás** – a következő rang, a következő feloldható keret/téma és a legközelebbi
kitüntetések haladása – időkorlát és lejárat nélkül.

**Fejlődő zenei világ** – minden mű egy csillagkép: a dokumentált ütemek csillagokat
gyújtanak, a stabil átmenetek hidakká válnak, a befejezett művek emlékművet kapnak.

**Gyűjtemény** – zeneműkártyák (ritkaságuk a valódi haladással nő), szerzői és korszak-
gyűjtemények (a korszakot az app a szerző alapján javasolja), emlékezetes gyakorlások,
koncertélmények, valamint a haladással feloldható kártyakeretek és világtémák. Nincs
fizetős jutalom, loot box vagy véletlenszerű nyeremény.

**Az eddigi út** – időnként visszatekintés: mikor kezdtél el egy művet és mennyit ismertél
akkor, az első teljes műved napja, egykor nehéz, ma stabil szakaszok, a havi növekedés, és
előtte–utána ütemtérkép-összehasonlítás (az eseménynaplóból visszajátszva).

**Gyakorlási élmény (opcionális elemzés)** – önként indított alkalmak, gyakoriság,
megtanult/stabilizált ütemek hetente, felfedezett művek, visszatérések, az alkalmak indulása
(saját választás, javaslat, felfedezés, meghívás), a jelzett élmények eloszlása és a szabad
műválasztás mintázata – minden adat helyben marad.

**Meghívások** – opcionális, ritka és szelíd értesítések (alapból kikapcsolva): heti
legfeljebb 1–7, választott időpontban, csendes időszakkal, típusonként kapcsolható; nem
érkezik olyan napon, amikor már gyakoroltál, és sosem sürget.

**Megjelenés 2.0** – világtémák (Éjfél, Sarki fény, Ametiszt, Parázs, Erdő), kártyakeretek,
prémium érmék, opcionális hanghatások; minden animáció és hang kikapcsolható. A magyar
feliratok sosem törnek szó közben és nem csonkulnak: szükség esetén kissé kisebbek lesznek,
a gombok és csempék pedig egymás alá rendeződnek.

## Funkciók (1.0-tól)

**Repertoár** – szerző, cím, tétel, ütemszám, céltempó, nehézség (1–5), borítókép,
megjegyzések, kategória (aktívan tanult / stabilizálás alatt / koncertre kész / fenntartott /
később), tanulás kezdete. Szerkesztés, archiválás, törlés, keresés, szűrés, rendezés.

**Interaktív ütemtérkép** – minden ütem egy számozott mező egy „pályán” (kottasor vagy
kanyargó ösvény elrendezés). Állapotok: szürke (nem gyakorolt), kék (tanulás alatt), sárga
(megtanult), zöld (stabil), lila (előadásra kész), színen kívül ikonnal is megkülönböztetve.
Koppintásos többes kijelölés, hosszú nyomás + húzás tartományhoz (automatikus görgetéssel),
pontos tartomány (pl. 24–32), **+1 / +2 / +4 / +8** gombok (a kijelölés előre lép), összes,
„szint fel”, többszintű visszavonás. Tetszőleges sorrendben tanulható. Állapotváltáskor
színátmenet, „pop”, fénygyűrű és szikrák (kikapcsolható).

**Átmenetek (bridging)** – két szomszédos ütem kapcsolata külön jelölhető (nincs kötve /
kötés alatt / stabil), az összekötő elemek színe mutatja; külön százalék; kikapcsolható.

**Gamifikáció** – XP csak akkor jár, amikor egy ütem *először* ér el egy állapotot
(alapértékek: tanulás 2, megtanult 10, stabil 15, stabil átmenet 5, előadásra kész 20 –
mind állítható). Az XP a „valaha elért legjobb állapotból” számolódik, így újrajelöléssel
nem lehet XP-t gyűjteni, a visszavonás viszont pontosan visszaveszi. Globális szint
látványos szintlépés-animációval (a szint csak a dokumentált haladást jelöli). Művenkénti
mérföldkövek (10/25/50/75/90/100%) és repertoárszintű kitüntetések (első megtanult mű,
100/500/1000 ütem, 10 teljes mű, első teljesen stabil mű, stb.). A teljesen megtanult
művek gyűjthető, megfordítható trófeakártyákként kerülnek a galériába (megtanult → stabil →
előadásra kész fokozat).

**Kezdőlap** – szint és XP, összes megtanult ütem, mai és elmúlt 7 napi haladás, a
repertoár összesített haladása (megtanult / stabil / előadásra kész / átmenet külön),
„folytasd, ahol abbahagytad”, aktív művek kártyái (gyűrű, miniatűr ütemtérkép, következő
mérföldkő, gyakorlás indítása), következő mérföldkövek.

**Váltogatott gyakorlás (interleaving)** – művek és blokkonkénti ütemszám kiválasztása,
ütem- vagy időalapú váltás, opcionális visszaellenőrző blokkok a megtanult szakaszokból.
A blokk végén az app javasolja a következő művet, de a váltásról mindig a felhasználó dönt.

**Időmérő és statisztika** – opcionális időmérő (háttérben is pontos, folyamat-leállás után
helyreáll), utólagos időrögzítés. Napi / heti / havi nézet: gyakorlási idő, új megtanult és
stabilizált ütemek, stabil átmenetek, tanulási sebesség (ütem/óra). Interaktív grafikonok
(húzással olvasható értékek, táblázatos nézet): kumulatív haladás, tanulási sebesség,
megtanult vs. stabilizált, gyakorlási idő eloszlása, művenkénti haladás. A hátralévő
gyakorlási idő becslése a saját, időben súlyozott tanulási sebességből számol.

**Adatok** – offline-first Room adatbázis, automatikus helyi pillanatképek (12 óránként,
az utolsó 10 megmarad), JSON-mentés és -visszaállítás (visszaállítás előtt biztonsági
pillanatkép), CSV-export (repertoár, gyakorlási napló, haladási napló), Android Auto Backup.

**Megjelenés** – sötét (alapértelmezett) és világos téma, magyar és angol nyelv
(rendszer szerint vagy kézzel), nagyobb betűméret (115%, 130%), egykezes használatra a
képernyő alján elhelyezett vezérlők, balkezes elrendezés, haptika, animációk és
részecskeeffektek külön kapcsolhatók, tableten oldalsó navigáció.

## Felépítés

```
repertoire-tracker/
├── core/domain   tiszta Kotlin: állapotok, haladásmotor, XP/szint, mérföldkövek,
│                 statisztika, becslés, interleaving-tervező, JSON-mentés, CSV;
│                 engage/: ajánlómotor, felfedezés, kitüntetések 2.0, jutalomösszegzés,
│                 fejlődési emlékek, gyűjtemény, várakozás, élményelemzés
├── core/data     Android library: Room (entitások, DAO-k, 1 → 2 migráció), repository-k
│                 visszavonással, napló/élmények/visszajelzések, gyakorlási időmérő,
│                 beállítások, mentés/visszaállítás (2. formátum), borítóképek
└── app           Jetpack Compose UI: téma, ütemtérkép (Canvas), képernyők, grafikonok,
                  ünneplések, navigáció, kézi DI (AppContainer)
```

- Kotlin 2.2, Jetpack Compose (BOM 2025.10), Material 3 alapokon saját dizájnrendszer,
  Room 2.8, Navigation Compose, kotlinx.serialization; compileSdk 36, minSdk 26.
- Egy mű ütemállapotai tömör számsorként (`"0123…"`) tárolódnak, így több ezer ütemes
  repertoár is gyorsan töltődik és rajzolódik; az ütemtérkép csak a látható sorokat rajzolja.
- Betűtípusok: Manrope és Cinzel (SIL Open Font License, `app/src/main/assets/licenses`).

## Tesztek

```
./gradlew :core:domain:test :core:data:testDebugUnitTest :app:testDebugUnitTest
```

- **domain** (59 teszt): haladásmotor, XP (nincs ismételt jutalom), szintgörbe,
  mérföldkövek, statisztika, becslés, interleaving, mentés/CSV; 2.0: ajánlómotor (pontos
  tartományok, elutasítás/elfogadás tanulása, kikapcsolható személyre szabás, időhöz igazítás,
  energia), felfedezés és „lepj meg”, kitüntetések 2.0 (régi kulcsok változatlanok, rejtett
  kitüntetések), jutalomösszegzés előtte/utána, eseménynapló-visszajátszás és emlékek,
  gyűjtemény és feloldások, elemzés, csendes időszak, 1-es és 2-es mentésformátum.
- **data** (25 Robolectric-teszt): az 1.0-s táblákon túl valódi **1 → 2 migrációs teszt**
  (az 1.0 sémaexportjából épített adatbázis adatai megmaradnak, és a Room sémaellenőrzése
  átmegy), napló, visszajelzések, élmények → kitüntetések, visszatérési jelölők
  visszavonással, felfedező alkalmak → jutalomösszegzés, mentés–visszaállítás a 2.0 adatokkal.
- **app** (50 teszt): UI-folyamatok (ajánlás → Flow → jutalomképernyő → opcionális
  visszajelzés; elutasított ajánlás; „lepj meg” → Flow; kedvenc jelölése; az 1.0 folyamatai),
  a meghívások ritkasági szabályai, valamint képernyőkép-tesztek minden képernyőre angolul,
  világos témában és magyarul 360 dp-n 130%-os betűmérettel.
  Képek rögzítése: `./gradlew :app:recordRoborazziDebug` → `app/build/screenshots/`.

## Build

JDK 17+ és Android SDK (platform 36) kell:

```
./gradlew :app:assembleRelease     # app/build/outputs/apk/release/app-release.apk
```

A release build R8-cal tömörített, és a repóban lévő `keystore/debug.keystore` kulccsal
van aláírva. Ez szándékosan **nem titkos** kulcs: azért van a repóban, hogy bármely gépen
vagy CI-ben készült build frissíteni tudja a már telepített alkalmazást. Play Store-os
terjesztéshez saját, titokban tartott release-kulcs kell.

A szövegek a `tools/strings/strings_table.py` táblából generálódnak
(`tools/strings/update.sh`), így az angol és a magyar változat mindig szinkronban marad.
