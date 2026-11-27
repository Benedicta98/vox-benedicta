# LifeQuest 2.0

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

**2.0 – motivációs motor**

| Neked ajánlva | Flow mód | Jutalom | Felfedezés |
|---|---|---|---|
| ![](docs/screenshots/v2_for_you.jpg) | ![](docs/screenshots/v2_flow.jpg) | ![](docs/screenshots/v2_reward.jpg) | ![](docs/screenshots/v2_discovery.jpg) |

| A világod | Gyűjtemény | Trófeák 2.0 | Saját napló (HU) |
|---|---|---|---|
| ![](docs/screenshots/v2_world.jpg) | ![](docs/screenshots/v2_collection.jpg) | ![](docs/screenshots/v2_trophies.jpg) | ![](docs/screenshots/v2_hu_journal.jpg) |

## Telepítés

A telepíthető APK: [`dist/LifeQuest-2.0.0.apk`](dist/LifeQuest-2.0.0.apk) (Android 8.0+,
kb. 2 MB). Az 1.0 fölé telepíthető: minden küldetés, előzmény és trófea megmarad
(biztonságos adatbázis-migráció 1 → 2). Telefonon nyisd meg a fájlt, és engedélyezd az „ismeretlen forrásból” történő
telepítést. Fiók, internet és előfizetés nem kell; minden adat a készüléken marad.

Az első indításkor a nyolc alap képességág már megvan. A **„Mintavilág betöltése”** gomb
hat hétnyi előzményt tölt be (szokások egy szokáslánccal, napi és heti küldetések, négy
fő küldetés, kitüntetések), hogy minden képernyő azonnal kipróbálható legyen. Saját adatok
előtt a Beállítások → Adatok → „Minden adat törlése” gombbal eltávolítható (előtte
automatikus pillanatkép készül, ami ugyanott visszaállítható).

## Újdonságok a 2.0-ban – motivációs motor

A cél: ne a képernyő előtt tartson, hanem kedvet adjon a valódi tevékenységhez. Az autonómia
(minden választható és kikapcsolható), a kompetencia (látható, valódi fejlődés), a
kapcsolódás (közös élmények, saját „miért”) és a játékosság (felfedezés, meglepetés) a vezérelv.

- **Dinamikus kezdőlap** – minden nap más, valódi kérdés („Mire vagy ma kíváncsi?”), opcionális
  időkeret és a meglévő napi állapot (energia), majd egy véges kártyasor **„Neked ajánlva”**:
  Folytatás, Új felfedezés, Gyors sikerélmény, Közeli mérföldkő, Kedvenc, Fő küldetés lépése,
  Újra felfedezhető. Minden kártya indítható (Flow mód) vagy azonnal kipipálható, és „Most nem”
  gombbal félretehető.
- **Offline, átlátható ajánlómotor** – érdeklődés, visszajelzett öröm, saját célok (ritmus,
  fő küldetés, napszak), elérhető siker és változatosság alapján pontoz; a „Miért ez?” lap
  megmutatja az okokat és a tényezők súlyát. A személyre szabás kikapcsolható, a tanultak
  törölhetők. Sosem az alkalmazás használatának mennyiségét optimalizálja.
- **Felfedezés mód** és **„Lepj meg!”** – rövid ötletek a saját küldetésekből (mini változat,
  valami új, csendes szeglet, fő küldetés lépése, öt perc, következő a szokásláncban, régi
  ismerős); cserélhetők, félretehetők.
- **Flow mód** (a fókuszmód utódja) – eltelt idő, választott időkeret vagy rejtett óra;
  minimális nézet; munka közben semmi sem ugrik fel. Az alkalmazás nem állítja, hogy
  „flow-t érzékel”.
- **Jutalomképernyő** minden Flow-alkalom végén – XP, szint, fejlődő életterületek előtte/utána,
  szokás-mérföldkövek, új kitüntetések; rövid alkalmat sem minősít. Opcionális, nem értékelt
  visszatekintés (címkék, „Mit fedeztél fel?”, „Milyen érzés volt?”). Négy egyenrangú
  választás: **Folytatás, Másik küldetés, Pihenés, Befejezés**.
- **Várakozás (anticipation)** – következő rang, közeli szokás-mérföldkő, szintlépéshez közeli
  terület, feloldható keret/téma, közeli kitüntetések. Nincs visszaszámlálás, semmi sem jár le.
- **Achievement Engine 2.0** – 32 beépített kitüntetés hat kategóriában (Szokások, Világ,
  Fókusz, Visszatérés, Kapcsolódás, Utazás), kategóriánként egyedi érem-formával és ritkasági
  kerettel; rejtett kitüntetések („Megállt az idő”, „Új fejezet”, „Újrafelfedezés”,
  „Összekapcsolt rituálé”, „Kapcsolódás”), amelyek természetes, változatos élet közben
  bukkannak fel. Az 1.0-s kulcsok változatlanok, a feloldott trófeák megmaradnak.
- **Fejlődő világ** – minden életterület egy csillagkép: a küldetések csillagai a teljesítésektől
  fényesednek, a szint tágítja a fényt, a befejezett fő küldetések emlékművet emelnek.
- **Gyűjtemény** – küldetéskártyák, amelyek csak valódi teljesítéstől lesznek ritkábbak
  (1/10/50/250/1000 alkalom), terület-gyűjtemények, befejezett fő küldetések, valamint
  szinttel/kitüntetéssel feloldható keretek és világtémák. Nincs véletlen, vásárlás, lejárat.
- **Emlékek** – időnként visszatekintés valós előzményekből: egy szokás útja, „ezen a napon”,
  első fő küldetés, egy hónap fejlődése, egy terület előtte/utána, újra felvett szokás.
- **Saját napló** – küldetésenként és fő küldetésenként: miért fontos, mit szeretek benne,
  milyen élményt ad; visszatekintések; **Közös élmények** (együtt, mentor/óra, közösség, ünnep).
- **Élmény-elemzés** (helyi, kikapcsolható) – honnan indulnak a tevékenységek, milyen érzés
  volt, területenkénti választások. Képernyőidőt, megnyitásokat, értesítés-kattintást nem mér.
- **Értesítések** – alapból kikapcsolva; heti keret (1–7), egyenletes elosztás, csendes órák,
  felfedezési ötlet típus; csak ha aznap még nincs rögzítés.
- **Karakterkártya megosztása** képként (csak saját fejlődés, összehasonlítás nélkül).
- **Prémium vizuálok** – érem-fényjáték, csillagképek, jutalom-animációk, világtémák; minden
  animáció és hang kikapcsolható.

Szándékosan **nincs**: végtelen görgetés, büntető sorozat, XP-vesztés, kötelező napi feladat,
FOMO, lejáró jutalom, szerencsejáték-szerű jutalom, mesterségesen késleltetett jutalom,
manipulatív értesítés, képernyőidő-maximalizálás. Minden új adat bekerül a JSON-mentésbe
(v2, az 1.0-s mentések továbbra is beolvashatók) és CSV-be exportálható („Saját napló”).

## Funkciók (1.0-tól)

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

- **domain** (46 teszt; a 2.0 motor: ajánlás, felfedezés, Achievement 2.0 metrikák,
  jutalomösszegzés, emlékek, gyűjtemény, várakozás, analitika, csendes órák, mentés v2): XP-számítás (méretek, mennyiség, korlát, nehézség), szintgörbék
  és rangok, szokás-ütemezés és -mérföldkövek, szokásláncok és körfigyelés,
  duplikáció-védelem, projekt-haladás, kitüntetések, ajánló, statisztika, mentés és
  Repertoire Tracker-import.
- **data** (19 Robolectric-teszt; köztük valódi 1.0-s adatbázis migrálása a 2.0-s sémára,
  indítási forrás, élmények → kitüntetés és visszavonás, napló, reflexiók, visszajelzés,
  mentés–visszaállítás az új adatokkal): alapadatok, XP-routing az ághoz/részterülethez/szokáshoz,
  szokás-mérföldkövek, dupla rögzítés kezelése, részleges teljesítés, küldetés módosítása
  az előzmények megőrzésével, visszavonás, törlés XP-vesztés nélkül, visszatérés, egyszeri
  projektjutalmak, import-duplikáció, mentés–visszaállítás oda-vissza, újraindítás utáni
  adatmegmaradás, fókuszidő elszámolása.
- **app** (79 teszt; 2.0: Flow-alkalom → jutalomképernyő → reflexió, Folytatás/Pihenés,
  ajánlás félretétele és tanulás, „Lepj meg!”, rejtett kitüntetések, napló és kedvenc,
  értesítési szabályok, karakterkártya, valamint 32 új képernyőkép angolul és magyarul): UI-folyamatok (méretgomb → XP → szelíd rákérdezés ismétlésnél;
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
