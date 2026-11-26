# Repertoire Tracker 1.0

Natív Android-alkalmazás hangszeres zenészeknek: a repertoár tanulását **ütemről ütemre**
követi, és egy videojáték fejlődési rendszerének élményével teszi láthatóvá a haladást.

> **A haladást mérjük, nem a szorgalmat.** Nincs elveszíthető streak, nincs XP-büntetés,
> nincs kötelező napi cél és nincs negatív visszajelzés egy kihagyott nap miatt.

| Kezdőlap | Ütemtérkép | Statisztika | Trófeák |
|---|---|---|---|
| ![](docs/screenshots/home.jpg) | ![](docs/screenshots/piece.jpg) | ![](docs/screenshots/stats.jpg) | ![](docs/screenshots/trophies.jpg) |

| Repertoár | Szintlépés | Világos téma | Magyar, 360 dp, 115% betű |
|---|---|---|---|
| ![](docs/screenshots/repertoire.jpg) | ![](docs/screenshots/level_up.jpg) | ![](docs/screenshots/home_light.jpg) | ![](docs/screenshots/hu_home.jpg) |

## Telepítés

A telepíthető APK: [`dist/RepertoireTracker-1.0.0.apk`](dist/RepertoireTracker-1.0.0.apk)
(Android 8.0+, kb. 2 MB). Telefonon nyisd meg a fájlt, és engedélyezd az „ismeretlen
forrásból” történő telepítést. Regisztráció, internet és fizetős szolgáltatás nem kell.

Az első indításkor a **„Minta repertoár betöltése”** gomb egy orgonarepertoárt tölt be
(Bach, Franck, Duruflé, Vierne, Widor) kb. 4 hónapnyi előzménnyel, hogy minden képernyő
kipróbálható legyen. A saját adatok bevitele előtt a Beállítások → Adatok → „Minden adat
törlése” gombbal eltávolítható (előtte automatikus pillanatkép készül).

## Funkciók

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
│                 statisztika, becslés, interleaving-tervező, JSON-mentés, CSV
├── core/data     Android library: Room (entitások, DAO-k), repository-k visszavonással,
│                 gyakorlási időmérő, beállítások, mentés/visszaállítás, borítóképek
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

- **domain** (40 teszt): haladásmotor, XP (nincs ismételt jutalom, többszintű ugrás,
  egyedi értékek), szintgörbe, mérföldkövek, statisztika, becslés, interleaving,
  JSON-mentés kódolása/validálása, CSV-escaping.
- **data** (17 Robolectric-teszt): XP és visszavonás az adatbázison keresztül,
  kitüntetések, időmérő (időarányosítás, szünet, helyreállítás), mentés–visszaállítás
  oda-vissza, automatikus mentés, CSV-export.
- **app** (19 teszt): végponttól végpontig tartó UI-folyamatok (ütemek megjelölése a
  panelről → XP → visszavonás; gyakorlás indítása és befejezése; teljes interleaving-kör),
  valamint képernyőkép-tesztek minden fő képernyőre (angol, magyar, sötét, világos).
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
