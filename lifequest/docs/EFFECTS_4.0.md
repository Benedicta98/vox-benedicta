# LifeQuest 4.0: mozgás, fény és hang

Ez a dokumentum a LifeQuest 4.0 animációs és vizuális motorjának műszaki leírása. Ugyanaz a
motor, mint a Repertoire Tracker 5.0-ban, de a LifeQuest saját fogalmaira hangolva:
küldetések, szokások, életterületek, fő küldetések és tíz világ. Benne van, mit tud az egyes
effektus, hogyan épül fel a motor, mennyi a teljesítménykeret, és hogyan teszteljük. A
minőségi önértékelés a [QA_4.0.md](QA_4.0.md)-ben van.

A vezérelv: **minden látvány valódi, megélt tevékenységből fakad.** Nincs olyan ünneplés,
amit nem egy valódi naplózás, szokáslánc, szintlépés, trófea vagy befejezett fő küldetés
vált ki. Fókusz közben semmi nem szól. Minden ünneplés átugorható, és mindegyiknek van
csendes, mozgásmentes változata.

## 1. A motor felépítése

| Modul | Fájl | Feladat |
|---|---|---|
| Vizuális keret (`Fx`, `Staging`) | `ui/cosmos/Fx.kt` | A grafikai profilból, a kapcsolókból, a „csökkentett mozgás” beállításból, a rendszer animációs beállításából és az akkumulátorkímélőből számolt tényleges keret. Rajzolás vagy mozgás előtt minden effektus ezt kérdezi. |
| Kozmikus óra | `ui/cosmos/Fx.kt` (`LocalCosmicClock`) | Egyetlen közös idő a háttérmozgáshoz. Csak a rajzoló lambdák olvassák, ezért a mozgás nem okoz újrakomponálást. |
| Ünneplés-központ | `ui/celebration/CelebrationCenter.kt` | Valódi változásokból (`CompletionResult`, `LifeSessionReport`) állít elő eseményeket, rögzített sorrendben. Egy naplózásból csak a legnagyobb történet kap színpadot. |
| Színpad | `ui/celebration/CelebrationHost.kt` | Sorban játssza le az eseményeket, és megvárja a kártya saját pillanatát. Hangot és haptikát egyszerre csak egy esemény ad. Koppintásra, illetve a Vissza gombra az esemény bezárul. |
| Küldetés-mikropillanatok | `ui/quest/QuestMoments.kt`, `feature/quests/QuestComponents.kt` | A küldetéskártya saját animációja a naplózás után. |
| XP-repülés és -szalag | `ui/celebration/XpFlight.kt`, `CelebrationHost.kt` | Fény repül a megnyomott gombtól a „+XP” szalagba. |
| Szintlépés | `ui/celebration/Ascension.kt` | Három fokozat: szint, rang, legendás rang. |
| Kártya-evolúció | `ui/celebration/CardEvolution.kt`, `ui/cards/GyroTilt.kt` | Ritkasági szertartás és giroszkópos dőlés. |
| Világnyitás | `ui/celebration/WorldUnlock.kt` | Hét ütemű, átugorható belépő, mind a tíz világnak saját kapuval. |
| Fő küldetés befejezése | `ui/celebration/QuestFinale.kt`, `domain/engage/Finale.kt` | Nyolc pillanatból álló finálé, az életterület stílusában. |
| Élő világok | `ui/cosmos/WorldLife.kt` | A világ fényei a valódi haladásból gyúlnak ki. |
| Diagramok | `ui/charts/Charts.kt` (`ChartMotion`) | A vonal-, oszlop- és fánkdiagram mozgással jelenik meg. |
| Hang | `util/SoundFx.kt`, `util/Ambience.kt` | Kódból szintetizált, saját hangok, ezért nincs licencgond. Opcionális világhangulat. |
| Haptika | `util/Haptics.kt` | Az eszköz primitívjeiből összeállított rezgésnyelv, tartalékmegoldással. |
| Mérés | `util/perf/FrameMonitor.kt`, `PerfHud.kt`, `RefreshRate.kt`, `domain/perf/FrameStats.kt` | Valódi képkockaidők (FrameMetrics), p50/p95/p99 értékekkel; élő kijelző; 60/120 Hz-es kérés. |
| Összeomlásnapló | `util/CrashLog.kt` | Helyi napló az Android saját kilépési rekordjaival; egyszer jelenik meg. |

Minden időzítést tiszta függvény ír le, és ezek egységtesztekkel ellenőrizhetők. Ilyen
például a `QuestMoments.of`, a `Finale.stage(t)`, a `WorldGate.beat(t)`, a
`ChartMotion.columnShare` és a `WorldLife.lit`. A képernyőn csak a rajzolás olvassa az időt.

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

### 3.1 Küldetés-mikropillanatok (a küldetéskártyán)

Minden naplózásnak pontosan egy pillanata van (`QuestMoments.of`):

| Pillanat | Mikor | Időtartam | Kép | Haptika / hang |
|---|---|---|---|---|
| Kész | küldetés vagy szokás naplózva | 980 ms | a jelvény felpattan, fényhullám fut át a kártyán, aranypor száll fel | `questDone` / `QUEST_DONE` |
| Lánc | a szokás a hozzá horgonyzott szokás után jött | 1050 ms | fény fut végig a láncon ebbe a szembe | `chainLink` / `CHAIN` |
| Nagy erőfeszítés | kiterjesztett szint vagy 4+ nehézség | 1150 ms | a fény összefut, a jelvény csiszolt kristályként megül | `questGreat` / `QUEST_GREAT` |
| Felemelkedés | az életterület szintet lépett, vagy a szokás mérföldkőhöz ért | 1550 ms | forgó sugarak, fényoszlop, csillagkorona | `questGreat` / `QUEST_GREAT` (a fanfárt az utána jövő szertartás hozza) |

A pillanat közben fény repül a megnyomott gombtól a „+XP” szalagba (legfeljebb 6 fényszem),
de csak akkor, ha valódi XP keletkezett. A szalagon az életterület jelképe felvillan, a
gyors egymás utáni naplózások XP-je összeadódik, és megjelenik az életterület szintsávja.
Hosszabb szünet utáni első naplózásnál „Üdv újra” sor is kerül rá. Eco profilban csak
színátmenet van, csökkentett mozgásnál semmi.

### 3.2 Szertartások és sorrendjük

Egy naplózás eseményei mindig ebben a sorrendben jönnek: XP, fő küldetés fináléja,
szokás-mérföldkő, kártya-evolúció, trófeák, életterület szintje, saját szintlépés, új
világok. A színpad a kártya pillanatának 80%-áig (legalább 700 ms-ig) vár, csak utána
indítja a következőt.

| Szertartás | Időtartam | Kép |
|---|---|---|
| Életterület szintje | 3,4 s | az életterület címere, gyűrűkkel |
| Szokás-mérföldkő | 3,4 s | pecsét |
| Trófea | 3,0 s | talapzat, felszálló trófea |
| Kártya-evolúció | 4,8 s | lásd 3.4 |
| Világnyitás, finálé | a felhasználóig vár | lásd 3.5 és 3.6 |

### 3.3 Szintlépés három fokozatban

| Fokozat | Mikor | Időtartam | Kép |
|---|---|---|---|
| Szint | minden új szint | 3,8 s | gördülő számjegy, fényudvar |
| Rang | új rang (5., 10., 15., 20., 25., 30., 40. szint) | 4,8 s | rangdrágakövek, ellentétesen forgó fény, lökéshullámok |
| Legendás | legendás rang (Mester 50, Úttörő 75, Legendás kalandor 100) | 5,8 s | aranyáradat, napkitörés, csillagkorona, kettős részecskeszórás |

### 3.4 Kártyák ritkaság-evolúciója és dőlése

- Egy küldetéskártya 10, 50, 250 és 1000 teljesítésnél lép magasabb ritkaságra (Ritka,
  Epikus, Legendás, Mitikus). Ilyenkor saját, 4,8 s-os szertartást kap: töltődés, villanás,
  a régi keret szétválik, az új fém körbefut, a jelzőpöttyök kigyúlnak. Ilyenkor a
  szokás ugyanannál a számnál esedékes mérföldköve nem kap külön színpadot. Az első,
  közönséges kártya csendben jelenik meg.
- A gyűjtemény kártyái a telefon döntését követik, csúszó csillogással. Ez beállítás,
  alapból ki van kapcsolva. Alacsony áteresztésű szűrő simítja, és a nyugalmi szögre nulláz
  (`GyroFilter`), így a kártya a mozgásra dől, nem a tartási szögre.

### 3.5 Új világ megnyílása: 7 ütem, 5,8 s

1. sötétedés;
2. a világ jelképe;
3. kapu a világ saját építészetével;
4. áthaladás;
5. felfedés;
6. a világ neve, és hogy mi nyitotta meg (szint vagy trófea);
7. „Belépés” / „Később”.

Mind a tíz világnak saját kapuja van; az Atlantisz, Metropolisz, Égi Palota, Ősi
Civilizáció és Végtelen Univerzum kapuja új. Az egész átugorható: az „Átugrás” gomb
egyenesen a névhez visz. A belépés átállítja a témát. Eco profilban azonnal a kész kép
jelenik meg.

### 3.6 Fő küldetés befejezése: 8 pillanat, 7,3 s, az életterület stílusában

1. sötétedés;
2. az út valódi lépései (teljesített küldetések, mérföldkövek) egymás után kigyúlnak;
3. a lépések a küldetés csillagképévé emelkednek;
4. fényhullám, az életterület fanfárjával;
5. az életterület trófeája;
6. az emlékkártya, a trófeával mint pecséttel;
7. a küldetés neve filmes főcímként, és a befejezés dátuma (a számjegyek a helyükre gördülnek);
8. az emlékmű helye a galériában.

| Stílus | Életterületek | Lépések sorrendje | Jelkép | Hang |
|---|---|---|---|---|
| Vitalitás | test, mindennapok | hat szívdobbanás, EKG-vonal, kettős lüktetés | láng | `FINALE_VITALITY` |
| Tudós | tudás, technológia, karrier, pénzügyek | a két végéről a közép felé, szintező fénysugárral | nyitott könyv | `FINALE_SCHOLAR` |
| Otthon | kapcsolatok, környezet, regeneráció, elme | meleg, lassan duzzadó ív | szív | `FINALE_HEARTH` |
| Alkotó | zene, kreativitás | magvas véletlen sorrend | prizma | `FINALE_ARTISAN` |
| Utazó | felfedezés, egyéb | oszloponként, horizontsugárral, szélesvásznú csíkokkal | szélrózsa | `FINALE_VOYAGE` |

Legalább 12, legfeljebb 144 lépéscella látszik: kevés lépésnél kiegészül, sok lépésnél
csoportosul, a mérföldkövek egyenletesen elosztva. Koppintásra a finálé a végére ugrik,
második koppintásra bezárul; a Vissza gomb is bezárja.

### 3.7 Élő világok

A világ fénye (`glow`) csak növekvő mértékekből számol, ezért **egy csendes nap semmit nem
vesz el**: `0,15 + 0,45 × min((szint − 1) / 39, 1) + 0,4 × min(aktív napok / 120, 1)`.
Ebből 2–12 saját fény gyúl ki (`WorldLife.lit`). Ha aznap volt naplózás, a horizont
melegebb, lassan lélegző fénnyel. Minden befejezett fő küldetés saját csillagként marad az
égen (legfeljebb 40, a legújabbak); az elmúlt hét napban befejezettek lassan forgó koronát
kapnak. A csillag helyét a küldetés azonosítója és címe adja, így mindig ugyanott ragyog.

| Világ | Saját fényei |
|---|---|
| Mágikus Akadémia | gyertyák a polcok előtt |
| Éjszakai Obszervatórium | csillagkép íve, összekötő vonalakkal |
| Éteri Királyság | lámpásvirágok az erdő alján |
| Kozmikus Birodalom | bolygók egy pályán |
| Arany Katedrális | vörös fogadalmi mécsesek |
| Elveszett Atlantisz | kagylóban nyíló gyöngyök a tengerfenéken, felszálló fénygyöngyökkel |
| Futurisztikus Metropolisz | jelzőfények a magasvasút mentén, vándorló hullámban villogva |
| Égi Palota | égi lámpások a szigetek körül, saját lélegzetükre lebegve |
| Ősi Civilizáció | tűztálak kőoszlopokon a dűnék mentén |
| Végtelen Univerzum | aranyspirálon egyenként születő csillagok, finom fényszállal összekötve |

A motor a Repertoire Tracker két további jelenetét (kézirat, szent rezonancia) is ismeri, de
LifeQuestben nincs ilyen világ.

### 3.8 Animált adatvizualizáció

| Diagram | Megjelenés (900 ms) |
|---|---|
| Vonal | balról jobbra rajzolódik ki, minden sorozat élén fényes „üstökösfej”; alatta lágy fénysáv, a végén csillag |
| Oszlop | az oszlopok balról jobbra hullámban nőnek ki az alapvonalból; fényes korona, mélyebb talp, izzó sapka |
| Fánk | körbesöpör az óramutató irányába; sötét témában finom fényudvarral |

Mozgás nélkül a diagram azonnal teljes. Új adatnál a megjelenés újraindul.

### 3.9 Hang és haptika

- Minden hang kódból szintetizált. Hangszínek: celeszta, ajakorgona, üveg, réz, vonós
  hangfelület, hárfa, kozmikus zúgás és üstdob, kis termi zengéssel.
- Két külön kapcsolható kategória van, hangerővel: **effektek** (XP, kész, nagy erőfeszítés,
  lánc, kártya, teljesítés) és **fanfárok** (mérföldkő, életterület, szint, rang, legendás,
  ritkaság, trófea, világ, öt finálé). Alapértelmezésben a hang ki van kapcsolva.
- **Fókusz közben semmi nem szól**, sem effekt, sem fanfár, sem világhangulat. A rezgés
  továbbra is visszajelez a koppintásra.
- A világhangulat opcionális, mind a tíz világnak saját, illesztés nélküli hurka van. Fókusz
  alatt, az esti levezetés alatt és háttérben elhallgat.
- A haptika az eszköz primitívjeiből áll össze (`questDone`, `chainLink`, `questGreat`,
  `branchUp`, `levelUp(fokozat)`, `cardEvolve`, `questCompleted`, `worldUnlock`); ahol a
  primitív hiányzik, a rendszer saját visszajelzése szól.

## 4. Kihagyhatóság és biztonság

| Elv | Megvalósítás |
|---|---|
| Minden animáció átugorható | Szintlépés, kártya, mérföldkő, trófea: koppintás vagy Vissza bezárja, és a Vissza soha nem az alatta lévő képernyőt zárja be. Világnyitás: „Átugrás” gomb és „Később”. Finálé: koppintásra a végére ugrik, Vissza gombra bezárul. Mikropillanatok és diagramok: nem blokkolnak, nem kell átugrani őket. |
| Nincs villódzás | Minden fényváltás simított görbe (smoothstep vagy easing). A `tools/video/flash_audit.py` minden rögzített képkockasoron ellenőrzi a WCAG 2.3.1 általános villanási küszöbét (≤ 3 villanás másodpercenként); az eredmény a QA-jelentésben van. |
| Csökkentett mozgás | Saját kapcsoló, és a rendszer „animációk ki” beállítását is tiszteli: kész állapot, lágy áttűnés. |
| Eco | Nincs háttérmozgás és részecske, a szertartások egyszerűsítve jelennek meg, 60 Hz. |
| Nem manipulál | Nincs sürgetés, büntetés vagy elveszíthető sorozat. Az élő világ soha nem sötétedik el. |

## 5. Teljesítmény

- **Újrakomponálás nélküli mozgás:** a háttér, a világ fényei, az emlékcsillagok és a
  diagramok fejei csak a rajzolásban olvassák az időt. A köd egyszer renderelt bitkép.
- **Keretek:** a háttérrészecskék száma legfeljebb 96, profil szerint. A finálé legfeljebb
  144 lépéscellát rajzol. Az élő világ legfeljebb 12 saját fényt és 40 emlékcsillagot rajzol,
  és csak akkor számol újra, ha a szint, az aktív napok, a mai nap állapota vagy a fő
  küldetések listája változik. Egy XP-repülés legfeljebb 6 fényszemet indít.
- **Mérés:** a Beállítások → Teljesítmény alatt 15 másodperces mérés indítható (p50, p95, p99,
  akadozás %, ítélet). Opcionális élő kijelző is van.
  - A „Sima” ítélet feltétele: legfeljebb 1% akadozás, és a p95 a képkockakeret 105%-án belül
    marad.

## 6. Tesztek és videók

A 4.0-s effektusokat ezek a tesztosztályok fedik le:

| Osztály | Mit bizonyít |
|---|---|
| `core/domain/.../CinematicDomainTest` | felemelkedési fokozatok, újonnan nyílt világok, kártya-evolúció küszöbei, finálé-stílusok |
| `core/domain/.../perf/FrameStatsTest` | képkocka-statisztika és ítélet |
| `app/.../v4/CeremoniesTest` | mikropillanatok szabályai és képsorai, XP-repülés csak valódi XP-re, szintfokozatok, életterület, pecsét, trófea, kártya-evolúció, giroszkóp-szűrő, a világnyitás 7 üteme mind a 10 világban, átugrás, Vissza, Eco, magyar nyelv |
| `app/.../v4/FinaleTest` | az 5 stílus, lépéssorrend, a 8 pillanat, gördülő dátum, valódi fő küldetés, átugrás, Eco, magyar nyelv |
| `app/.../v4/LivingWorldTest` | a világ fénye a valódi életből, ébrenlét, egy csendes nap nem vesz el semmit, emlékcsillagok, diagram-mozgás, mind a 10 világ képe, Eco |

Videók készítése:

```bash
touch app/build/record_frames                  # minden képkockát kérünk, nem csak a kulcsképeket
./gradlew :app:testDebugUnitTest --tests '*v4.*' -Proborazzi.test.record=true
tools/video/make_videos.sh                     # -> docs/media/v4/*.mp4 (valós idő) és néhány GIF-előnézet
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
- A hangokat a tesztek csak szintézis szintjén ellenőrzik; valódi hangszórón senki nem
  hallgatta meg őket.
- A giroszkópos dőlés szűrőjét egységteszt ellenőrzi; valódi szenzoron nem próbáltuk ki.
- A villanásellenőrzés automatizált közelítés. A vörös villanás szabályát nem modellezi, és a
  látószöget egy tipikus telefonra becsüli.
- A diagramok megjelenését a tesztekben külön állványon néztük, nem minden
  statisztikaképernyőn egyenként.
