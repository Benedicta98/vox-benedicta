# LifeQuest 1.0

Gamifikált életvezetési és szokásépítő Android-alkalmazás: a mindennapi fejlődést egy
nyitott világú szerepjáték karakterfejlődéseként jeleníti meg – képességfákkal,
küldetésekkel, szokás-mérföldkövekkel és trófeákkal.

> **Nem a tökéletes nap a cél, hanem a folyamatosan épülő élet.** Nincs elveszíthető
> sorozat (streak), nincs XP-levonás vagy szintvesztés, nincs kötelező napi cél, nincs
> piros „kihagyott nap”, nincs ranglista és nincs mesterséges időnyomás. A mini változat
> teljes értékű előrelépés, és egy hosszabb szünet után a visszatérést ünnepeljük.

| Kezdőlap | Küldetések | Szokás | Fő küldetés |
|---|---|---|---|
| ![](docs/screenshots/home.jpg) | ![](docs/screenshots/quests.jpg) | ![](docs/screenshots/habit.jpg) | ![](docs/screenshots/project.jpg) |

| Képességfa | Statisztika | Trófeák | Szintlépés |
|---|---|---|---|
| ![](docs/screenshots/skill_tree.jpg) | ![](docs/screenshots/stats.jpg) | ![](docs/screenshots/trophies.jpg) | ![](docs/screenshots/level_up.jpg) |

| Világos téma | Magyar, 360 dp, 130% betű |
|---|---|
| ![](docs/screenshots/home_light.jpg) | ![](docs/screenshots/hu_home.jpg) |

## Telepítés

A telepíthető APK: [`dist/LifeQuest-1.0.0.apk`](dist/LifeQuest-1.0.0.apk) (Android 8.0+,
kb. 2 MB). Telefonon nyisd meg a fájlt, és engedélyezd az „ismeretlen forrásból” történő
telepítést. Fiók, internet és előfizetés nem kell; minden adat a készüléken marad.

Az első indításkor a nyolc alap képességág már megvan. A **„Mintavilág betöltése”** gomb
hat hétnyi előzményt tölt be (szokások egy szokáslánccal, napi és heti küldetések, négy
fő küldetés, kitüntetések), hogy minden képernyő azonnal kipróbálható legyen. Saját adatok
előtt a Beállítások → Adatok → „Minden adat törlése” gombbal eltávolítható (előtte
automatikus pillanatkép készül, ami ugyanott visszaállítható).

## Funkciók

**Karakter** – név/becenév, avatar (saját fotó vagy szín), globális szint, rangok
(Kezdő kalandor → Felfedező → Útkereső → … → Legendás kalandor a 100. szinten),
látványos szintlépés opcionális hanggal. A profil kiemeli: a szint kizárólag a
dokumentált aktivitást jelöli, nem az ember értékét.

**Képességfák** – nyolc alapág (Fizikai fejlődés, Zene, Kreativitás, Tudás, Technológia,
Kapcsolatok, Környezet, Regeneráció) a specifikáció szerinti részterületekkel. Minden ág
saját szinttel, XP-vel, színnel, ikonnal, képességfa-térképpel, mérföldkövekkel és heti
grafikonnal rendelkezik. Ágak és részterületek létrehozhatók, átnevezhetők,
átrendezhetők, archiválhatók és törölhetők – a megszerzett XP törléskor sem vész el.

**Küldetések** – egyszeri, ismétlődő, napi lehetőség, heti, szokás és mellékküldetés;
név, leírás, ág/részterület, ikon, XP, becsült idő, mennyiségi cél és mértékegység
(perc, ismétlés, oldal, szó, ütem, pohár, km, darab vagy egyéni), gyakoriság, határidő,
nehézség. Minden küldetésnek **Mini / Normál / Bővített** mérete van: egy koppintás
rögzíti, hosszú nyomás után a valódi mennyiség adható meg (a részleges teljesítés is
teljes értékű). Fókuszmódban a méret menet közben is módosítható.

**Szokásépítő** – gyakoriság (naponta, hetente N-szer, kiválasztott napokon, N naponta,
szabadon), napszak, emlékeztető, kiváltó esemény, **szokáslánc** („melyik szokás után”,
körmentesen ellenőrizve, láncként megjelenítve), jutalom, megjegyzés. A
szokásfejlődési térkép kumulatív mérföldkövei (1, 3, 5, 10, 25, 50, 100, 250, 500, 1000)
nem igényelnek egymást követő napokat. A szokás állapotát (Új → Rutinszerű) mindig a
felhasználó választja, sosem az app.

**XP** – alapértékek: mini 5, normál 15, bővített 30, projekt-mérföldkő 100, fő küldetés
teljesítése 250; mennyiség alapú XP (pl. 0,05 XP/szó, felső korláttal), nehézségi bónusz.
Minden érték testreszabható; a változás csak az új bejegyzésekre hat. Minden bejegyzés
eltárolja az XP összetételét (átláthatóan megjelenik), és egyszerre jóváíródik a
globális szinthez, az ághoz, a részterülethez és a szokáshoz/projekthez. Véletlen
dupla rögzítésnél az app szelíden rákérdez; egyszeri jutalmak (mérföldkő, projekt,
import) adatbázis-szinten is csak egyszer számíthatók. XP soha nem vonódik le; a hibás
bejegyzés kézi javítása (visszavonás) az egyetlen kivétel.

**Visszatérés** – ha egy szokás vagy terület egy ideig (7 nap, fő küldetésnél 14 nap)
pihent, a következő rögzítés pozitív üzenetet kap („Újra úton vagy!”), büntetés nélkül.

**Kezdőlap** – karakterfej, opcionális napi állapot (kevés/normál/sok energia, kreatív,
pihenős), „Mit csináljak most?” és Gyorsrögzítés, a mai kalandtérkép (minden ág egy régió,
a mai tevékenységek fényes pontok), mai összesítő, elérhető küldetések, fő küldetések és
a ma teljesítettek. Rögzítés után 5 másodpercig egy érintéssel visszavonható.

**„Mit csináljak most?”** – teljesen helyi ajánló: a rendelkezésre álló idő, az energia,
a napszak, a szokások ritmusa, az aktív fő küldetések és a rég látogatott területek
alapján javasol – mindig csak meghívásként, indoklással.

**Fókusz és váltogatott mód** – időmérő szünettel, mennyiségkövetéssel; a váltogatott mód
testreszabható lépéseket és szüneteket forgat, és a lépés végén csak felajánlja a váltást.
A futó alkalom az app újraindítását is túléli.

**Fő küldetések** – százalék (mennyiségi célból, részfeladatokból, mérföldkövekből vagy
kézi értékből), tetszőleges sorrendű részfeladatok, mérföldkövek, borítókép, jegyzetek,
állapot (aktív, szünetel, befejezett, archivált). A befejezettek a trófeagalériába kerülnek.

**Kitüntetések** – 18 beépített kitüntetés öt ritkasággal (Hétköznapi, Ritka, Epikus,
Legendás, Mitikus), haladással és feloldási dátummal, valamint **saját kitüntetések**
(feltétel: tevékenységszám, egy küldetés/szokás, terület szintje vagy XP-je, összes XP,
aktív napok, vagy kézi megjelölés).

**Statisztika** – összes XP, teljesítések, idő, aktív napok, szokásismétlések; napi/heti/
havi/éves XP-oszlopdiagram, kumulatív görbe, radar a területekről, 26 hetes hőtérkép,
eloszlás, szokás-mérföldkövek, fő küldetések – minden grafikon táblázatos nézettel is.
A csendes napok semlegesen jelennek meg. Napló nézet minden bejegyzéssel.

**Értesítések** – teljesen opcionálisak és típusonként kapcsolhatók: szokás-emlékeztető,
szelíd napi meghívás (csak ha még nincs rögzítés), aktív fő küldetés, mérföldkő közelében.

**Hozzáférhetőség** – sötét/világos/rendszer téma, 100/115/130% betűméret, balkezes
elrendezés, kapcsolható animációk, részecskék, hangok és rezgés; a színek mellett mindig
ikon vagy felirat is jelöl. A hosszú magyar szavak sosem törnek el szó közben: a feliratok
szükség esetén kicsit kisebbek lesznek, a gombok és csempék pedig egymás alá rendeződnek.

**Adatok** – automatikus helyi pillanatkép 12 óránként (az utolsó 10 megmarad), JSON-mentés
exportálása és visszaállítása (előtte biztonsági pillanatkép), CSV-export (napló,
küldetések, fő küldetések), angol és magyar felület.

## Repertoire Tracker-integráció

A Beállítások → Repertoire Tracker alatt egy Repertoire Tracker JSON-mentés importálható:
a zenei haladás a Zene → Repertoártanulás területen íródik jóvá. Minden változás egyedi
azonosítót kap, így az ismételt import sosem számol duplán. Az adatmodell (külső forrás,
`externalId`) a későbbi közvetlen összekötésre is fel van készítve.

## Felépítés

```
lifequest/
├── core/domain   tiszta Kotlin: modellek, XP-kalkulátor és szintgörbék, rangok,
│                 szokáslogika (ütemezés, mérföldkövek, láncok, visszatérés), duplikáció-
│                 védelem, projekt-haladás, kitüntetések, ajánló, statisztika, JSON-mentés,
│                 CSV, Repertoire Tracker-import, alapértelmezett tartalom
├── core/data     Android library: Room (entitások, DAO-k), LifeRepository (XP-routing,
│                 egyszeri jutalmak, kitüntetések kiértékelése), fókusz-munkamenet,
│                 beállítások, mentés/visszaállítás, képek
└── app           Jetpack Compose UI: téma és saját komponensek, kalandtérkép, képességfa,
                  szokástérkép, grafikonok, ünneplések, értesítések, navigáció, kézi DI
```

- Kotlin 2.2, Jetpack Compose (BOM 2025.10), Room 2.8, Navigation Compose,
  kotlinx.serialization; compileSdk 36, minSdk 26. Teljesen offline.
- Betűtípusok: Manrope és Cinzel (SIL Open Font License, `app/src/main/assets/licenses`).

## Tesztek

```
./gradlew :core:domain:test :core:data:testDebugUnitTest :app:testDebugUnitTest
```

- **domain** (27 teszt): XP-számítás (méretek, mennyiség, korlát, nehézség), szintgörbék
  és rangok, szokás-ütemezés és -mérföldkövek, szokásláncok és körfigyelés,
  duplikáció-védelem, projekt-haladás, kitüntetések, ajánló, statisztika, mentés és
  Repertoire Tracker-import.
- **data** (13 Robolectric-teszt): alapadatok, XP-routing az ághoz/részterülethez/szokáshoz,
  szokás-mérföldkövek, dupla rögzítés kezelése, részleges teljesítés, küldetés módosítása
  az előzmények megőrzésével, visszavonás, törlés XP-vesztés nélkül, visszatérés, egyszeri
  projektjutalmak, import-duplikáció, mentés–visszaállítás oda-vissza, újraindítás utáni
  adatmegmaradás, fókuszidő elszámolása.
- **app** (35 teszt): UI-folyamatok (méretgomb → XP → szelíd rákérdezés ismétlésnél;
  gyorsrögzítés; visszavonás; „Mit csináljak most?”; új szokás a szerkesztőben), valamint
  képernyőkép-tesztek minden képernyőre: angol, világos téma, és magyar 360 dp széles
  kijelzőn 130%-os betűmérettel. Képek: `./gradlew :app:recordRoborazziDebug` →
  `app/build/screenshots/`.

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
