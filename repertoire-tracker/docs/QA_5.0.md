# Repertoire Tracker 5.0 – belső minőségbiztosítási jelentés

Dátum: 2026-12-03 · Verzió: 5.0.0 (versionCode 5) · Ág: `claude/repertoire-tracker-android-omusb2`

Ez a jelentés **őszinte** önértékelés: csak azt pontozza magasra, amit automatizált teszt,
képkockasor, videó vagy kódszintű ellenőrzés alátámaszt. A 5.0 tárgya a mozgás, a fény és a
hang. A műszaki leírás a [EFFECTS_5.0.md](EFFECTS_5.0.md)-ben van.

## Ellenőrzési alap

| Ellenőrzés | Eredmény |
|---|---|
| Domain egységtesztek (tiszta Kotlin) | **112 / 112** sikeres |
| Adatréteg Robolectric-tesztjei | **41 / 41** sikeres |
| App UI-, képernyőkép- és képkockasor-tesztek | **225 / 225** sikeres |
| Ebből a 5.0-s effektusok tesztjei (`v5/`: alapok, ütem-mikroesemények, ceremóniák, finálé, élő világok) | **48 / 48** sikeres |
| Rögzített képkockasorok | 16 képsor (ebből 15 videó), 1418 képkocka, 32 ms-os lépésben, mind hiba nélkül renderelve |
| Villanásellenőrzés (WCAG 2.3.1, általános küszöb: `tools/video/flash_audit.py`) | **16 / 16** képsor megfelel. Legrosszabb érték: 1 villanás/s (megengedett: 3). |
| Kihagyhatóság | Világnyitás és finálé: átugrás és Vissza (teszt). Szintlépés, kártya, mérföldkő: koppintás és Vissza (teszt: `backClosesTheCeremonyNotTheScreenBeneath`). |
| Csend gyakorlás közben | Az ünneplés a munkamenet végére halasztódik. Effekt, fanfár és világhangulat sem szól (teszt: `CinematicFoundationTest`). |
| Csökkentett mozgás / Eco | Kész állapot repülés és villanás nélkül; Eco-ban a ceremónia azonnal kész képpel jelenik meg (tesztek: `BarMomentsTest`, `CeremoniesTest`, `FinaleTest`). |
| Videók | 15 MP4 és 6 GIF-előnézet a `docs/media/v5` mappában |
| Release APK | `dist/RepertoireTracker-5.0.0.apk`, aláírás érvényes |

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
