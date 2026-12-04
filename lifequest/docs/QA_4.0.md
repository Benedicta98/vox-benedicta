# LifeQuest 4.0 – belső minőségbiztosítási jelentés

Dátum: 2026-12-04 · Verzió: 4.0.0 (versionCode 4) · Ág: `claude/repertoire-tracker-android-omusb2`

Ez a jelentés **őszinte** önértékelés: csak azt pontozza magasra, amit automatizált teszt,
képkockasor, videó vagy kódszintű ellenőrzés alátámaszt. A 4.0 tárgya a mozgás, a fény és a
hang: a Repertoire Tracker 5.0 filmszerű motorja, a LifeQuest saját fogalmaira hangolva. A
műszaki leírás az [EFFECTS_4.0.md](EFFECTS_4.0.md)-ben van.

## Ellenőrzési alap

| Ellenőrzés | Eredmény |
|---|---|
| Domain egységtesztek (tiszta Kotlin) | **58 / 58** sikeres (ebből új: felemelkedési fokozatok, világnyitás, kártya-evolúció küszöbei, finálé-stílusok, képkocka-statisztika) |
| Adatréteg Robolectric-tesztjei | **21 / 21** sikeres |
| App UI-, képernyőkép- és képkockasor-tesztek | **125 / 125** sikeres |
| Ebből a 4.0-s tesztek (`v4/`: szertartások, finálé, élő világok) | **35 / 35** sikeres |
| Rögzített képkockasorok | 16 képsor, 1493 képkocka, 32 ms-os lépésben, mind hiba nélkül renderelve |
| Villanásellenőrzés (WCAG 2.3.1, általános küszöb: `tools/video/flash_audit.py`) | **16 / 16** képsor megfelel. Legrosszabb érték: 1 villanás/s (kártya-evolúció, legendás rang, világnyitás); a megengedett 3. |
| Kihagyhatóság | Világnyitás: „Átugrás”, „Később”, „Belépés” (teszt mind a 10 világban). Finálé: koppintás a végére ugrik, Vissza bezárja (teszt). Szintlépés, kártya, mérföldkő, trófea: koppintás és Vissza; a Vissza soha nem az alatta lévő képernyőt zárja be (teszt: `backClosesTheCeremonyNotTheScreenBeneath`). |
| Egy naplózás, egy történet | A pillanat besorolása (`aLogHasExactlyOneMoment`); fény csak valódi XP-re repül (`lightOnlyFliesWhenXpIsReallyEarned`); egy valódi naplózás eseményei rögzített sorrendben jönnek (`aRealLogTellsItsStoryInOrder`); a szertartás megvárja a kártya pillanatát (`aLevelUpWaitsForTheCardsMoment`). |
| Csökkentett mozgás / Eco | Eco-ban a világnyitás és a finálé azonnal kész képpel jelenik meg, az élő világ fényei állnak (tesztek: `ecoShowsTheNewWorldWithoutTheJourney`, `FinaleTest`, `ecoKeepsTheLightsStill`). |
| Nem manipulál | Az élő világ fénye csak növekvő mértékekből (szint, aktív napok) számol: egy csendes nap nem vesz el semmit (`aDayWithActivityWakesTheWorldAndAQuietDayTakesNothingAway`). |
| Nyelvek | Minden új szöveg angolul és magyarul (`tools/strings/strings_v4.py`); magyar képernyőképek a világnyitásról, a rangról és a fináléról. |
| Videók | 16 MP4 és 5 GIF-előnézet a `docs/media/v4` mappában (11 MB) |
| Release APK | `dist/LifeQuest-4.0.0.apk` (2,6 MB), aláírás érvényes, ugyanaz a kulcs, mint a 3.0.0-é (frissítésként települ). A kiadási build nem nevezi át az osztályokat, így a hibanapló nyomai olvashatók; mellette az R8-leképezés: `dist/LifeQuest-4.0.0-mapping.txt.xz` |

Amit ebben a környezetben nem lehetett ellenőrizni:
- valódi telefonon futtatás, köztük a zsugorított (R8) kiadási build futtatása (a tesztek a
  debug buildet futtatják; a Repertoire Tracker 5.0.2 tanulsága szerint egy hiba csak a
  telefonon derülhet ki, ezért a hibanapló benne van az appban);
- képkockaidő-, akkumulátor- és 120 Hz-mérés eszközön (a mérőeszköz benne van az appban, de
  eredményt csak eszköz ad);
- a hangok meghallgatása valódi hangszórón, a rezgés különböző motorokon;
- a giroszkóp valódi szenzoron;
- TalkBack-végigjárás.

## Ebben a fázisban talált és javított hibák

| Hiba | Hogyan derült ki | Javítás |
|---|---|---|
| A finálé egysoros küldetésnevet balra igazított a középre igazítás helyett. | Képkocka-átnézés | A cím teljes szélességű, középre igazító dobozban ül; a szöveg maga nem nyúlik ki. |
| A kártya-evolúció kulcsképei túl korán készültek, a felfedés nem látszott rajtuk. | Képkocka-átnézés | A kulcsképek a valódi ütemekhez (töltődés, villanás, felfedés, kész) igazodnak. |
| Az Égi Palota felhői kemény szélű foltként látszottak. | Képernyőkép-átnézés | Sugárirányú színátmenet, puha szél. |
| A Végtelen Univerzum galaxisának fényudvara elveszett a csillagok között. | Képernyőkép-átnézés | Nagyobb fényudvar-pöttyök. |
| A Metropolisz élő jelzőfényei túl aprók voltak, a Végtelen Univerzum spirálcsillagai pedig nem álltak össze alakzattá. | Képernyőkép-átnézés (élő világok) | Nagyobb, felfelé sugárzó jelzőfények; a spirálcsillagokat halvány fényszál köti össze. |
| Egy teszt üres eseménylistát kapott, mert a duplikáció-védelem nem rögzítette a második naplózást. | A teszt maga | A teszt kényszerített naplózással és a naplózás eredményének ellenőrzésével fut. Az appban ez a védelem a helyes viselkedés. |
| A képkockás futásban egy tiszta szabályteszt után a következő teszt elbukott: az app indulásakor háttérben induló alapadat-feltöltés túlélte a saját tesztjét, és a következő teszt már lebontott környezetében dobott kivételt. A rendes futásban az időzítés miatt nem jött elő. | A képkockasorok rögzítése (lassabb futás) | Az app indulási munkája elérhető feladat (`LifeQuestApp.startup`), és minden 4.0-s teszt az elején megvárja (`TestSupport.awaitStartup`), így a munka mindig a saját tesztjében ér véget. Az appban ez a munka eddig is helyesen futott. |
| A képernyőképek nem íródtak ki, mert a Roborazzi alapból csak összehasonlít. | Hiányzó képek | A rögzítés a `-Proborazzi.test.record=true` kapcsolóval fut, ezt a leírás is rögzíti. |

## Pontozás (100-as skála)

| Kategória | Pont | Alátámasztás | Ami a 95-höz hiányzik |
|---|---|---|---|
| Vizuális minőség | **91** | 10 világ saját élő fényekkel és saját világkapuval. Öt életterület-stílusú finálé. Háromfokú szintlépés, címer, pecsét, trófea, kártya-evolúció. Képek és videók dokumentálják. | Valódi kijelzőn, különböző sűrűségeken nem néztük. A `BlendMode.Plus` fényei és az elmosás eszközön kissé másképp nézhetnek ki. |
| Animáció és mozgás | **91** | Minden ütemezés tiszta, tesztelt függvény. 32 ms-os képkockasorok bizonyítják az ütemeket. Lágy görbék, nincs villódzás (mérés). Egy naplózásra egy történet, rögzített sorrendben. | Eszközön mért simaság (p95, akadozás) hiányzik. A videók szoftveres renderelésből készültek. |
| Felhasználói élmény | **89** | Minden szertartás átugorható. A Vissza gomb következetes. Fókusz közben csend. Eco és csökkentett mozgás mellett is teljes az információ. A világ soha nem sötétedik el. | Valódi felhasználókkal végzett használhatósági teszt; a szertartások hosszának finomhangolása visszajelzés alapján. |
| Funkcionalitás | **92** | Minden effektust valódi adat vált ki (naplózás, szokáslánc, XP, rang, teljesítésszám, a fő küldetés valódi lépései és dátuma, aktív napok). Végponttól végpontig teszt: naplózás → pillanat → szertartások sorrendje. | A haptika és a hang eszközös próbája hiányzik. |
| Stabilitás | **89** | Zöld tesztkör (204 teszt). Minden rögzített képkocka hiba nélkül renderelődik. Hibanapló az Android saját kilépési rekordjaival. | Eszközös tartósteszt nincs. |
| Teljesítmény | **82** | A mozgás csak rajzolásban olvassa az időt (nincs újrakomponálás). Profilonkénti keretek: részecskék, fény, mélységélesség, 60/120 Hz. Az élő világ csak valódi változásra számol újra. Az appban van képkockamérő. | Nincs eszközön mért képkockaidő, akkumulátor- és hőadat. A Filmszerű profil gyengébb telefonon nincs kimérve. |
| Hang és haptika | **85** | Saját, kódból szintetizált hangpaletta. Életterületenként más finálé-fanfár. Két kategória, hangerő. Világhangulat mind a tíz világhoz. Eszközprimitívekből épülő rezgésnyelv. | Senki nem hallgatta meg valódi hangszórón; a rezgést sem próbáltuk különböző telefonokon. |
| Akadálymentesség és biztonság | **85** | Villanásmérés minden képsoron. Csökkentett mozgás, és a rendszer animációs beállításának tisztelete. Eco. Koppintással és Vissza gombbal bezárható szertartások. A finálé szöveges akadálymentes leírása. | TalkBack-végigjárás nincs. A vörös villanás szabályát az eszköz nem modellezi. |
| Innováció | **92** | A fő küldetés valódi lépéseiből születő, életterület-hű finálé. A megélt élettel együtt éledő, soha nem sötétedő világok. Fény, amely a megnyomott gombtól repül a szalagba. | – |
| Kereskedelmi termékérettség | **72** | HU/EN, offline működés, dokumentált effektusmotor, videók | Nyilvános debug-kulccsal aláírt build. Nincs áruházi anyag és adatvédelmi nyilatkozat. A GitHub-feltöltés jogosultság hiányában nem működik. |

**Összegzés:** a 4.0 minden pontja működik, tesztelt, és képen, illetve videón is látható. A
pontszámokat a hiányzó eszközös mérés tartja 95 alatt (teljesítmény, hang, akadálymentesség),
és a kiadási infrastruktúra (aláírás, áruház).

## A következő iteráció (a 95 felé)

1. Eszközös mérés mind az öt profillal (Macrobenchmark + a beépített mérő): finálé,
   világnyitás, élő világ. A Filmszerű profil kerete gyengébb telefonhoz igazítva.
2. Hang és haptika finomhangolása valódi eszközön, több hangszóróval és rezgőmotorral.
3. TalkBack-végigjárás a szertartásokon. A diagramok adatai felolvasható táblázatként.
4. Egy „rövid szertartások” kapcsoló, a szertartások hossza valódi visszajelzés alapján.
5. Release-aláírás saját kulccsal, áruházi anyagok a videókból.
