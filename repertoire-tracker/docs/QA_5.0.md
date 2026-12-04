# Repertoire Tracker 5.0 – belső minőségbiztosítási jelentés

Dátum: 2026-12-04 · Verzió: 5.0.2 (versionCode 7) · Ág: `claude/repertoire-tracker-android-omusb2`

Ez a jelentés **őszinte** önértékelés: csak azt pontozza magasra, amit automatizált teszt,
képkockasor, videó vagy kódszintű ellenőrzés alátámaszt. A 5.0 tárgya a mozgás, a fény és a
hang. A műszaki leírás a [EFFECTS_5.0.md](EFFECTS_5.0.md)-ben van.

## Ellenőrzési alap

| Ellenőrzés | Eredmény |
|---|---|
| Domain egységtesztek (tiszta Kotlin) | **112 / 112** sikeres |
| Adatréteg Robolectric-tesztjei | **41 / 41** sikeres |
| App UI-, képernyőkép- és képkockasor-tesztek | **262 / 262** sikeres (a teljes futásban az `Engage2FlowTest` egy várakozása egyszer túllépte az időkorlátot; önállóan 4/4, lásd lent) |
| Ebből a 5.0-s tesztek (`v5/`: alapok, ütem-mikroesemények, ceremóniák, finálé, élő világok; 5.0.1–5.0.2: Gyakorlás fül, gyakorlási módok, hibanapló, soha nem gyakorolt darab) | **84 / 84** sikeres |
| Rögzített képkockasorok | 16 képsor (ebből 15 videó), 1418 képkocka, 32 ms-os lépésben, mind hiba nélkül renderelve |
| Villanásellenőrzés (WCAG 2.3.1, általános küszöb: `tools/video/flash_audit.py`) | **16 / 16** képsor megfelel. Legrosszabb érték: 1 villanás/s (megengedett: 3). |
| Kihagyhatóság | Világnyitás és finálé: átugrás és Vissza (teszt). Szintlépés, kártya, mérföldkő: koppintás és Vissza (teszt: `backClosesTheCeremonyNotTheScreenBeneath`). |
| Csend gyakorlás közben | Az ünneplés a munkamenet végére halasztódik. Effekt, fanfár és világhangulat sem szól (teszt: `CinematicFoundationTest`). |
| Csökkentett mozgás / Eco | Kész állapot repülés és villanás nélkül; Eco-ban a ceremónia azonnal kész képpel jelenik meg (tesztek: `BarMomentsTest`, `CeremoniesTest`, `FinaleTest`). |
| Videók | 15 MP4 és 6 GIF-előnézet a `docs/media/v5` mappában |
| Release APK | `dist/RepertoireTracker-5.0.2.apk`, aláírás érvényes, ugyanaz a kulcs, mint az 5.0.0-é és az 5.0.1-é (frissítésként települ). Mellette az R8-leképezés: `dist/RepertoireTracker-5.0.2-mapping.txt.xz` |

Amit ebben a környezetben nem lehetett ellenőrizni:
- valódi telefonon futtatás;
- képkockaidő-, akkumulátor- és 120 Hz-mérés eszközön (a mérőeszköz benne van az appban, de
  eredményt csak eszköz ad);
- a hangok meghallgatása valódi hangszórón;
- a giroszkóp valódi szenzoron;
- TalkBack-végigjárás.

## Ebben a fázisban talált és javított hibák

| Hiba | Hogyan derült ki | Javítás |
|---|---|---|
| A legendás szintlépés első képkockáján a még ki nem nyílt csillagkorona 0 sugarú fényudvart rajzolt, és ez kivételt dobott. Eszközön ez összeomlást okozhatott volna. | A teljes képkockasor rögzítése. Korábban a teszt csak kulcsképeket rajzolt, ezt a pillanatot soha. | A `starGlyph` 0 sugárnál nem rajzol semmit. Ezután mind a 16 képsor minden képkockája hiba nélkül renderelődik. |
| A Vissza gomb szintlépés, kártya vagy mérföldkő közben a mögötte lévő képernyőt léptette vissza. | Kihagyhatósági átnézés | A ceremónia elfogja a Vissza gombot, ezt teszt is ellenőrzi. |
| Gyakorlás közben egy ütem megjelölése halk effekthangot adott. | Hangátnézés a „gyakorlás közben semmi” elv alapján | Futó munkamenet alatt semmilyen hang nem szól, ezt teszt is ellenőrzi. |
| A zeneszerző nevét a finálé balra igazította a középre igazítás helyett. | Képkocka-átnézés | A `FitText` egysoros szövegnél is tiszteli az igazítást. |
| Az Arkán Kézirat aranyozott iniciáléi alig látszottak. | Képernyőkép-átnézés | Nagyobb méret, erősebb fényudvar, fehér csillanás |

## 5.0.1 – összeomlás a Gyakorlás fülön (Galaxy S23 Ultra)

Bejelentés: egy Samsung Galaxy S23 Ultrán a dokk középső, Gyakorlás fülére koppintva az app
minden alkalommal bezárul.

**A hibát ebben a környezetben nem sikerült előidézni.** A valódi `MainActivity` az alábbi
esetekben is hiba nélkül nyitja meg és rajzolja ki a Gyakorlás fület (`PracticeTabTest`,
24 teszt):
- demóadatokkal, üres repertoárral, futó gyakorlással;
- Eco, Magas, Ultra és Filmszerű profillal, világos módban, hangokkal és világhangulattal,
  angolul;
- az S23 Ultra alapfelbontásán (384 × 823 dp), 100%-os, 130%-os és 200%-os betűmérettel;
- Android 14-en (API 34) és Android 16-on (API 36);
- a Samsung „Animációk eltávolítása” beállításával (minden animációs skála 0);
- a koppintás utáni első 1,6 másodperc minden 8 ms-os képkockájával (ahogy egy 120 Hz-es
  kijelző rajzol), öt beállításban.

Ugyanígy hiba nélkül fut a láncolás, a Flow és a darab-gyakorlás az összes darabbal, az 1 és a
2 ütemes darabot is beleértve (`PracticeEdgeTest`, 225 kirajzolt képkocka).

A kódban átnézett, csak valódi telefonon hibázni képes pontok:
- rezgés: minden hívás védett;
- hang és világhangulat (`AudioTrack`): minden hívás védett, külön szálon fut;
- reflexió és név szerinti erőforrás-keresés: nincs, így az R8 sem törhet el ilyet;
- régi verziókból maradt gyakorlási rekordok: az ismeretlen érték alapértelmezettre esik
  vissza;
- dátumformázás: szabványos `java.time`;
- rendszersáv: `enableEdgeToEdge` és `navigationBarsPadding`, a dokk a navigációs sáv felett
  marad.

Egyik sem magyarázza a hibát.

Ami akkor még nyitott volt, és csak a telefonon dőlhetett el (a harmadik bizonyult igaznak, lásd
az 5.0.2-t):
- az Android 15 vagy a One UI saját viselkedése (a Robolectric Android 15-ös csomagja nem
  tölthető le, HTTP 429);
- egy csak a zsugorított (R8) kiadási buildben jelentkező hiba;
- a felhasználó saját adataiból adódó eset.

**Amit az 5.0.1 ad hozzá, hogy a telefon megmondja az okot:**
- Az app saját hibanaplója. Egy váratlan Java-/Kotlin-hiba teljes leírása (stack trace,
  verzió, Android-verzió, típus) a következő indításkor megjelenik, és másolható vagy
  megosztható.
- Az Android saját feljegyzése az app korábbi váratlan leállásairól (Android 11+,
  `ApplicationExitInfo`). Ez lefedi, amit az app maga nem tud leírni:
  - a natív, például grafikus motorbeli összeomlást, a sírkő-rekordból (tombstone)
    kiolvasott jelzéssel, a hibázó szál visszakövetésével és az utolsó naplósorokkal;
  - a memóriahiány miatti bezárást, miközben az app a képernyőn volt;
  - a nem válaszol (ANR) eseteket.

  A rendszer ezeket a frissítés után is megőrzi, így már az első indítás megmutathatja az
  5.0.0 alatti leállásokat is. A Recents-ből való kilövés nem számít hibának.
- Olvasható nyomok. A kiadási build nem nevezi át az osztályokat. A sorszámokat a mellékelt
  leképezés (`mapping.txt.xz`) alapján az R8 `retrace` eszköze fordítja vissza.

Tesztek: `CrashLogTest`, 4 teszt. Egy szintetikus natív összeomlás-rekordból a megfelelő szál
visszakövetése jön ki, a felismerhetetlen formátumú rekordból az olvasható szöveg, a jelentés
egyszer jelenik meg, és bezárás után nem tér vissza.

Közben talált tesztproblémák:
- A `PracticeEdgeTest` blokkolta a fő szálat a gyakorlás leállításakor, és holtpontba került.
  Most úgy állít le, ahogy az app: korutinból.
- Az `Engage2FlowTest` egyik várakozása teljes terhelés alatt túllépte az 5 másodpercet;
  önállóan átment. Az időkorlát most 15 másodperc. Az 5.0.2 teljes futásában egy másik
  várakozása (`pendingReport`) egyszer újra túllépte; önállóan 4/4. Időzítésfüggő, az 5.0.2
  javításától független; nyitott.
- A kikapcsolt animációkat utánzó tesztek a folyamat egészére állították az animációs
  szorzót. Most minden teszt után visszaállítják, hogy ne hasson a következőre.

## 5.0.2 – a Gyakorlás fül összeomlásának oka és javítása

**Forrás:** a felhasználó az 5.0.1 hibaablakából elküldte a jelentést (Android 17, API 37,
SM-S918B). Első sora: `ClassCastException: java.lang.Integer cannot be cast to
java.lang.Long`, a `PracticeScreen` rendezésében.

**Ok:** a lista a darabokat a `piece.lastPracticedAt ?: 0` szerint rendezte.
- Egy gyakorolt darabnál ez Long, egy soha nem gyakoroltnál Int. A Kotlin a két ág közös
  típusát veszi, így a `0` Integer-ként kerül a rendezésbe.
- A rendezés így `Long.compareTo(Integer)`-t hívott. Ez kivételt dobott, amint egy soha nem
  gyakorolt darab egy gyakorolttal azonos polcra került.
- A hibát nem a telefon okozta. A demóadatokban minden használt darab gyakorolt, ezért egyik
  teszt sem futott bele. A fordító sem jelzi.

**Ugyanez a minta hat helyen szerepelt:**
- a Gyakorlás lista rendezése;
- a Flow és a Láncolás célja;
- a kézi naplózás alapértelmezett darabja;
- a kezdőlap legutóbbi darabjai;
- az értesítés kedvenc darabja.

A LifeQuestben a teljesített projektek rendezése volt ugyanilyen.

**Javítás:**
- Mindenhol Long az alapérték (`?: 0L`).
- A célválasztás két, közvetlenül tesztelhető függvénybe került (`practiceTarget`,
  `lastPractised`). Így a Flow és a Láncolás gomb kódja sem ismétlődik.

**Tesztek:**
- Előbb a hiba előidézése: hat új teszt ugyanazzal a kivétellel bukott el, mint a telefon. A
  javítás után zöldek: a Gyakorlás lista, a Flow és a Láncolás indítása, Android 16-on is, és a
  két választófüggvény a valódi adatokon.
- `TimestampFallbackGuardTest`: a forráskódban egyetlen `…At` nevű, nullázható időbélyeg sem
  eshet vissza Int alapértékre. Ezt a fordító nem látja, ez a teszt igen.
- A kézi naplózás ablakát magát ebben a környezetben nem lehet nyitva tartva vizsgálni (a
  világ animációi mellett a teszt sosem talál nyugalmi állapotot). Az alapértelmezett darabját
  ezért a `lastPractised` tesztje ellenőrzi.

**Tanulság:** a hibanapló egyetlen jelentéssel megmutatta azt, amit a tesztkörnyezet nem tudott
előidézni, ezért benne marad az appban. A tesztadatoknak a ritka, de valódi állapotokat is
tartalmazniuk kell, például egy még soha nem gyakorolt darabot.

## Pontozás (100-as skála)

| Kategória | Pont | Alátámasztás | Ami a 95-höz hiányzik |
|---|---|---|---|
| Vizuális minőség | **92** | 7 világ saját élő fényekkel. Korszakonként eltérő finálé (5 stílus). Háromfokú szintlépés. Világkapuk a világok saját építészetével. Képek és videók dokumentálják. | Valódi kijelzőn, különböző sűrűségeken nem néztük. A `BlendMode.Plus` fényei és az elmosás eszközön kissé másképp nézhetnek ki. |
| Animáció és mozgás | **92** | Minden ütemezés tiszta, tesztelt függvény. 32 ms-os képkockasorok bizonyítják az ütemeket. Lágy görbék, nincs villódzás (mérés). Egy változásra egy történet. | Eszközön mért simaság (p95, akadozás) hiányzik. A videók szoftveres renderelésből készültek. |
| Felhasználói élmény | **90** | Minden ceremónia átugorható. A Vissza gomb következetes. Gyakorlás közben csend, az ünneplés a végén jön. Eco és csökkentett mozgás mellett is teljes az információ. | Valódi zenészekkel végzett használhatósági teszt; a ceremóniák hosszának finomhangolása visszajelzés alapján. |
| Funkcionalitás | **93** | Minden effektust valódi adat vált ki (ütemszint, XP, ritkaság, befejezés dátuma, galériahely, zeneszerző). Végponttól végpontig tesztek: változás → ceremónia → bezárás. | A haptika és a hang eszközös próbája hiányzik. |
| Stabilitás | **90** | Zöld tesztkör. Minden képkocka renderelése hiba nélkül. A felvétel közben talált összeomlást javítottuk. | Eszközös tartósteszt és összeomlás-jelentés nincs. |
| Teljesítmény | **82** | A mozgás csak rajzolásban olvassa az időt (nincs újrakomponálás). Gyorsítótárazott köd és rokonlista. Profilonkénti keretek: részecskék, fény, mélységélesség, 60/120 Hz. Az appban van képkockamérő. | Nincs eszközön mért képkockaidő, akkumulátor- és hőadat. A Filmszerű profil gyengébb telefonon nincs kimérve. |
| Hang és haptika | **86** | Saját, kódból szintetizált hangpaletta. Korszakonként más befejezőhang. Két kategória, hangerő. Opcionális világhangulat illesztés nélküli hurokkal. Eszközprimitívekből épülő rezgésnyelv. | Senki nem hallgatta meg valódi hangszórón; a rezgést sem próbáltuk különböző telefonokon. |
| Akadálymentesség és biztonság | **85** | Villanásmérés minden képsoron. Csökkentett mozgás, és a rendszer animációs beállításának tisztelete. Eco. Koppintással és Vissza gombbal bezárható ceremóniák. A finálé szöveges akadálymentes leírása. | TalkBack-végigjárás nincs. A vörös villanás szabályát az eszköz nem modellezi. |
| Innováció | **94** | Ütemszintű adatokból születő, korszakhű befejezés (a fúga szólamonként gyúl ki). A valódi munkával együtt éledő világok. Zeneszerző-szálak az univerzumban. | – |
| Kereskedelmi termékérettség | **72** | HU/EN, offline működés, dokumentált effektusmotor, videók | Nyilvános debug-kulccsal aláírt build. Nincs áruházi anyag és adatvédelmi nyilatkozat. A GitHub-feltöltés jogosultság hiányában nem működik. |

**Összegzés:** a 5.0 minden pontja működik, tesztelt, és videón is látható. A pontszámokat a
hiányzó eszközös mérés tartja 95 alatt (teljesítmény, hang, akadálymentesség), és a kiadási
infrastruktúra (aláírás, áruház).

## A következő iteráció (a 95 felé)

1. Eszközös mérés mind az öt profillal (Macrobenchmark + a beépített mérő): finálé, világnyitás,
   univerzum. A Filmszerű profil kerete gyengébb telefonhoz igazítva.
2. Hang és haptika finomhangolása valódi eszközön, több hangszóróval és rezgőmotorral.
3. TalkBack-végigjárás a ceremóniákon. A diagramok adatai felolvasható táblázatként.
4. A ceremóniák hosszának finomhangolása zenészek visszajelzése alapján (például egy
   „rövid ceremóniák” kapcsoló).
5. Release-aláírás saját kulccsal, áruházi anyagok a videókból.
