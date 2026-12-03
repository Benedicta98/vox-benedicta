# Repertoire Tracker 5.0: mozgás, fény és hang

Ez a dokumentum a 5.0-s animációs és vizuális motor műszaki leírása. Benne van, mit tud az
egyes effektus, hogyan épül fel a motor, mennyi a teljesítménykeret, és hogyan teszteljük.
Az ügyfélnek szóló összefoglaló a README-ben van, a minőségi önértékelés a
[QA_5.0.md](QA_5.0.md)-ben.

A vezérelv: **minden látvány a zenész valódi munkájából fakad.** Nincs olyan ünneplés, amit
nem egy valódi ütem, átmenet, mű vagy szint vált ki. Gyakorlás közben semmi nem szól, és nem
is vonja el a figyelmet. Minden ünneplés átugorható, és mindegyiknek van csendes,
mozgásmentes változata.

## 1. A motor felépítése

| Modul | Fájl | Feladat |
|---|---|---|
| Vizuális keret (`Fx`, `Staging`) | `ui/cosmos/Fx.kt` | A grafikai profilból, a kapcsolókból, a „csökkentett mozgás” beállításból, a rendszer animációs beállításából és az akkumulátorkímélőből számolt tényleges keret. Rajzolás vagy mozgás előtt minden effektus ezt kérdezi. |
| Kozmikus óra | `ui/cosmos/Fx.kt` (`LocalCosmicClock`) | Egyetlen közös idő a háttérmozgáshoz. Csak a rajzoló lambdák olvassák, ezért a mozgás nem okoz újrakomponálást. |
| Ünneplés-központ | `ui/celebration/CelebrationCenter.kt` | Valódi változásokból (`ChangeResult`, `SessionReport`) állít elő eseményeket. Egy változásból csak a legnagyobb történet kap színpadot. Gyakorlás közben az ünneplés a munkamenet végére halasztódik. |
| Színpad | `ui/celebration/CelebrationHost.kt` | Sorban játssza le az eseményeket. Hangot és haptikát egyszerre csak egy esemény ad. Koppintásra, illetve a Vissza gombra az esemény bezárul. |
| Ütem-mikroesemények | `ui/barmap/BarEvents.kt`, `BarMap.kt` | Az ütemtérkép csempéinek és hídjainak saját animációi, a valódi szintváltozás szerint. |
| Szintlépés | `ui/celebration/Ascension.kt` | Három fokozat: szint, rang, legendás rang. |
| Világnyitás | `ui/celebration/WorldUnlock.kt` | Hét ütemű, átugorható belépő. |
| Mű befejezése | `ui/celebration/PieceFinale.kt` | Nyolc pillanatból álló finálé, a mű korszakának stílusában. |
| Élő világok | `ui/cosmos/WorldLife.kt` | A világ fényei a valódi haladásból gyúlnak ki. |
| Univerzum | `ui/universe/UniverseRenderer.kt` | Zeneszerző-szálak a kijelölt mű körül. |
| Diagramok | `ui/charts/Charts.kt` (`ChartMotion`) | A vonal-, oszlop- és fánkdiagram mozgással jelenik meg. |
| Hang | `util/SoundFx.kt`, `util/Ambience.kt` | Kódból szintetizált, saját hangok, ezért nincs licencgond. Opcionális világhangulat. |
| Haptika | `util/Haptics.kt` | Az eszköz primitívjeiből összeállított rezgésnyelv, tartalékmegoldással. |
| Mérés | `util/perf/FrameMonitor.kt`, `PerfHud.kt`, `RefreshRate.kt`, `domain/perf/FrameStats.kt` | Valódi képkockaidők (FrameMetrics), p50/p95/p99 értékekkel; élő kijelző; 60/120 Hz-es kérés. |

Minden időzítést tiszta függvény ír le, és ezek egységtesztekkel ellenőrizhetők. Ilyen
például a `Finale.stage(t)`, a `WorldGate.beat(t)`, a `ChartMotion.columnShare` és a
`WorldLife.lit`. A képernyőn csak a rajzolás olvassa az időt.

## 2. Grafikai profilok

| Profil | Háttérrészecskék | Háttérmozgás | Rendezés | Fény / mélységélesség | Részletesség | Képfrissítés |
|---|---|---|---|---|---|---|
| **Eco** (Nyugodt) | 0 | nincs (1 s-os frissítés) | egyszerű | – / – | 0 | 60 Hz-et kér |
| **Kiegyensúlyozott** | 22 | 30 fps | teljes | igen / – | 1 | 60 Hz-et kér |
| **Magas** | 44 | 60 fps | teljes | igen / – | 2 | rendszer szerint |
| **Ultra** | 64 | 120 fps-ig | filmszerű | igen / igen (API 31+) | 3 | 120 Hz-et kér |
| **Filmszerű** | 96 | 120 fps-ig | filmszerű | igen / igen (API 31+) | 3 | 120 Hz-et kér |

A profil csak felső korlát, amit a további beállítások szűkítenek:

- Az animációk, részecskék, parallaxis, fényeffektusok és giroszkóp külön kapcsolhatók.
- **Csökkentett mozgás**, vagy kikapcsolt rendszeranimáció mellett minden ünneplés kész
  állapotban, lágy áttűnéssel jelenik meg. Semmi nem repül, nem zoomol és nem villan.
- Akkumulátorkímélő módban, ha a beállítás engedi, a profil Eco-ra vált, és a 120 Hz-es
  kérés kikapcsol.

Az élő világ részecskeszáma a profil keretén belül mozog, a keret 60 és 100%-a között
(`WorldLife.particles`).

## 3. Effektuskatalógus

### 3.1 Ütem-mikroesemények (ütemtérkép)

| Esemény | Időtartam | Kép | Haptika / hang |
|---|---|---|---|
| Elkezdett ütem | 640 ms | halk gyűrű | rövid koppanás |
| Megtanult ütem | 980 ms | a csempe rugóval felpattan, fényhullám fut át rajta, aranypor száll fel | `barLearned` / celeszta |
| Stabil híd | 1050 ms | fény fut az egyik ütemből a másikba, és felépíti a hidat | `bridge` / üveg |
| Stabil ütem | 1150 ms | a fény összefut, a csempe csiszolt kristályként megül | `barStable` / orgona |
| Előadásra kész | 1550 ms | forgó sugarak, fényoszlop, két gyűrű, szikrák, csillagkorona | `performanceReady` / fanfár |

Egy változáshoz egy hang és egy rezgés tartozik: a legjelentősebb esemény szól. Fény csak
akkor repül a „+XP” szalagba, ha valódi XP keletkezett. Eco profilban csak színátmenet van,
csökkentett mozgásnál semmi.

### 3.2 Szintlépés három fokozatban

| Fokozat | Mikor | Időtartam | Kép |
|---|---|---|---|
| Szint | minden új szint | 3,8 s | gördülő számjegy, fényudvar |
| Rang | új rangfokozat elérése | 4,8 s | rangdrágakövek, ellentétesen forgó fény, lökéshullámok |
| Legendás | belépés egy legendás rangba (pl. 50., 100. szint) | 5,8 s | aranyáradat, napkitörés, csillagkorona, kettős részecskeszórás |

### 3.3 Legendás kártyák és ritkaság-evolúció

- A kártyák holografikus csillogást kapnak, és ujj alatt 3D-ben dőlnek. Ha a beállítás
  engedi, a telefon döntését is követik: alacsony áteresztésű szűrővel, a nyugalmi szögre
  nullázva (`GyroFilter`).
- Ha egy kártya magasabb ritkaságra lép (Közönséges → Ritka → Epikus → Legendás → Mitikus),
  saját, 4,8 s-os szertartást kap: töltődés, villanás, felfedés. Ilyenkor az ugyanabból a
  változásból eredő mérföldkő nem kap külön színpadot.

### 3.4 Új világ megnyílása: 7 ütem, 5,8 s

1. sötétedés;
2. a világ jelképe;
3. kapu a világ saját építészetével;
4. áthaladás;
5. felfedés;
6. a világ neve;
7. „Belépés” / „Később”.

Az egész átugorható: az „Átugrás” gomb egyenesen a névhez visz. A belépés átállítja a témát.
Eco profilban azonnal a kész kép jelenik meg.

### 3.5 Egy mű befejezése: 8 pillanat, 7,3 s, korszakstílusban

A darab akkor ér véget, amikor minden ütem megtanult. A pillanatok:

1. sötétedés;
2. a valódi ütemek egymás után kigyúlnak;
3. csillagképpé emelkednek;
4. fényhullám;
5. trófea, amely pecsétként a kártyára száll;
6. a kártya átalakulása;
7. a zeneszerző neve filmes főcímként, és a befejezés dátuma (a számjegyek a helyükre gördülnek);
8. a mű helye a galériában.

| Stílus | Korszak | Ütemek sorrendje | Hang |
|---|---|---|---|
| Barokk fúga | középkor, reneszánsz, barokk | szólamonként, fúgaszerű belépéssel | `PIECE_BAROQUE` |
| Klasszikus | klasszika | a két végéről a közép felé, szimmetrikusan | `PIECE_CLASSICAL` |
| Romantikus | romantika, egyéb | hullámzó, gyorsuló ív | `PIECE_ROMANTIC` |
| Modern | modern | magvas véletlen sorrend | `PIECE_MODERN` |
| Filmzene | kortárs | oszloponként, szélesvásznú csíkokkal | `PIECE_FILM` |

Koppintásra a finálé a végére ugrik, második koppintásra bezárul; a Vissza gomb is bezárja.
Ha a darab gyakorlás közben készül el, a finálé a munkamenet jutalomképernyője után jön.

### 3.6 Élő világok

A világ fénye (`glow`) a valódi haladásból számol: `0,15 + 0,55 × megtanult arány +
0,3 × min(szint / 50, 1)`. Ebből 2–12 saját fény gyúl ki. Ha aznap volt gyakorlás, a horizont
melegebb. Minden befejezett mű saját csillagként marad az égen; az elmúlt hét napban
befejezettek koronát kapnak. Egy kihagyott nap semmit nem vesz el.

| Világ | Saját fényei |
|---|---|
| Égi Archívum | gyertyák a polcok előtt |
| Éjféli Csillagvizsgáló | csillagkép íve, összekötő vonalakkal |
| Elvarázsolt Erdő | lámpásvirágok |
| Kozmikus Szimfónia | bolygók a pályájukon |
| Arkán Kézirat | aranyozott iniciálék a lap sorain |
| Arany Katedrális | vörös fogadalmi mécsesek |
| Szent Rezonancia | szóló orgonasípok, felszálló fénnyel |

### 3.7 Interaktív univerzum

Egy mű kijelölésekor ívelt, szaggatott aranyszálak kötik össze ugyanazon zeneszerző többi
művével, és a szálakon fény vándorol. A zeneszerzőket a vezetéknevük alapján párosítja:
„J. S. Bach” és „Johann Sebastian Bach” ugyanaz. Mozgás nélkül a szálak állóképként
látszanak.

### 3.8 Animált adatvizualizáció

| Diagram | Megjelenés (900 ms) |
|---|---|
| Vonal | balról jobbra rajzolódik ki, minden sorozat élén fényes „üstökösfej” |
| Oszlop | az oszlopok egymás után nőnek ki az alapvonalból |
| Fánk | körbesöpör az óramutató irányába |

Mozgás nélkül a diagram azonnal teljes. Új adatnál a megjelenés újraindul.

### 3.9 Hang és haptika

- Minden hang kódból szintetizált. Hangszínek: celeszta, ajakorgona, üveg, réz, vonós
  hangfelület, hárfa és kozmikus zúgás, kis termi zengéssel.
- Két külön kapcsolható kategória van, hangerővel: **effektek** (egy koppintásra adott
  válaszok) és **fanfárok** (szintlépés, világ, befejezés). Alapértelmezésben a hang ki van
  kapcsolva.
- **Gyakorlás közben semmi nem szól**, amíg fut a munkamenet: sem effekt, sem fanfár, sem
  világhangulat. A rezgés továbbra is visszajelez a koppintásra, az ünneplések pedig a
  munkamenet végén jönnek.
- A világhangulat opcionális, 16 másodperces, illesztés nélküli hurok. Gyakorlóképernyőn és
  háttérben elhallgat.

## 4. Kihagyhatóság és biztonság

| Elv | Megvalósítás |
|---|---|
| Minden animáció átugorható | Szintlépés, kártya és mérföldkő: koppintás vagy Vissza bezárja. Világnyitás: „Átugrás” gomb és „Később”. Finálé: koppintásra a végére ugrik, Vissza gombra bezárul. Mikroesemények és diagramok: nem blokkolnak, nem kell átugrani őket. |
| Nincs villódzás | Minden fényváltás simított görbe (smoothstep vagy easing). A `tools/video/flash_audit.py` minden rögzített képkockasoron ellenőrzi a WCAG 2.3.1 általános villanási küszöbét (≤ 3 villanás másodpercenként); az eredmény a QA-jelentésben van. |
| Csökkentett mozgás | Saját kapcsoló, és a rendszer „animációk ki” beállítását is tiszteli: kész állapot, lágy áttűnés. |
| Eco | Nincs háttérmozgás és részecske, a ceremóniák egyszerűsítve jelennek meg, 60 Hz. |
| Nem manipulál | Nincs sürgetés, büntetés vagy elveszíthető sorozat. Az élő világ soha nem sötétedik el. |

## 5. Teljesítmény

- **Újrakomponálás nélküli mozgás:** a háttér, a világ fényei, a csillagok és a diagramok
  fejei csak a rajzolásban olvassák az időt. A köd egyszer renderelt bitkép, amit a rendszer
  gyorsítótáraz.
- **Keretek:** a háttérrészecskék száma legfeljebb 96, profil szerint. A finálé legfeljebb
  144 ütemcellát rajzol (nagy műnél csoportosít). Az élő világ legfeljebb 12 saját fényt és
  40 emlékcsillagot rajzol. A zeneszerző-szálak rokonlistája gyorsítótárazott, így egy
  képkocka nem keres újra az égen.
- **Mérés:** a Beállítások → Teljesítmény alatt 15 másodperces mérés indítható (p50, p95, p99,
  akadozás %, ítélet). Opcionális élő kijelző is van.
  - A „Sima” ítélet feltétele: legfeljebb 1% akadozás, és a p95 a képkockakeret 105%-án belül
    marad.
  - Az utolsó mérés újraindítás után is megmarad.

## 6. Tesztek és videók

A 5.0-s effektusokat öt tesztosztály fedi le (`app/src/test/.../v5/`):

| Osztály | Mit bizonyít |
|---|---|
| `CinematicFoundationTest` | profilok és felbontásuk, képkocka-statisztika, hangkategóriák, csend gyakorlás közben, hurokillesztés |
| `BarMomentsTest` | mikroesemények osztályozása és képsorai, Eco és csökkentett mozgás |
| `CeremoniesTest` | szintfokozatok, kártya-evolúció, a világnyitás 7 üteme minden világban, átugrás |
| `FinaleTest` | korszakstílusok, ütemsorrend, a 8 pillanat, gördülő dátum, valódi ütemek, átugrás, Eco |
| `LivingWorldTest` | a világ fénye a valódi munkából, ébrenlét, emlékcsillagok, zeneszerző-szálak, diagram-mozgás, mind a 7 világ képe |

Videók készítése:

```bash
touch app/build/record_frames                  # minden képkockát kérünk, nem csak a kulcsképeket
./gradlew :app:recordRoborazziDebug --tests '*v5.*'
tools/video/make_videos.sh                     # -> docs/media/v5/*.mp4 (valós idő) és néhány GIF-előnézet
python3 tools/video/flash_audit.py             # villanási küszöb minden képsoron
```

A képkockákat a Robolectric szoftveres renderelője készíti, kézi órával, 32 ms-onként
(31,25 fps). Az időzítés pontos, de ez nem eszközös képernyőfelvétel.

## 7. Korlátok (őszintén)

- **Eszközön nem mértünk.** Valódi telefonon a képkockaidőt, az akkumulátorhasználatot és a
  120 Hz-es működést ebben a környezetben nem lehetett ellenőrizni. A mérőeszköz benne van az
  appban, de eredmény csak eszközön születik.
- A videók szoftveres renderelésből készülnek. Az elmosás (mélységélesség, API 31+) és a
  `BlendMode.Plus` fényei eszközön kissé másképp nézhetnek ki.
- A hangokat a tesztek csak szintézis szintjén ellenőrzik (csúcsérték, hurokillesztés);
  valódi hangszórón senki nem hallgatta meg őket.
- A giroszkópos dőlés szűrőjét egységteszt ellenőrzi; valódi szenzoron nem próbáltuk ki.
- A villanásellenőrzés automatizált közelítés. A vörös villanás szabályát nem modellezi, és a
  látószöget egy tipikus telefonra becsüli.
- Az élő világ és a diagramok a teljes alkalmazásban működnek. A diagramok megjelenését a
  tesztekben külön állványon néztük, nem minden statisztikaképernyőn egyenként.
