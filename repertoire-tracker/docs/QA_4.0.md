# Repertoire Tracker 4.0 – belső minőségbiztosítási jelentés

Dátum: 2026-12-03 · Verzió: 4.0.0 (versionCode 4) · Ág: `claude/repertoire-tracker-android-omusb2`

Ez a jelentés **őszinte** önértékelés: csak azt pontozza magasra, amit automatizált teszt,
képernyőkép vagy kódszintű ellenőrzés alátámaszt. Ahol valódi eszközön végzett mérés
hiányzik, a pontszám ezt tükrözi – a 95-ös célt ezért több kategóriában **még nem** érjük el.

## Ellenőrzési alap

| Ellenőrzés | Eredmény |
|---|---|
| Domain egységtesztek (tiszta Kotlin) | **109 / 109** sikeres |
| Adatréteg Robolectric-tesztjei (Room, migráció 1→2→3, mentés v3, IMSLP-kliens) | **41 / 41** sikeres |
| App UI- és képernyőkép-tesztek (EN, HU 360 dp 130%, világos/sötét, több világ) | **177 / 177** sikeres |
| Funkcionális bizonyíték: a láncolás tiszta ismétlései az ütemtérképre írnak | `ChainingTest.cleanRepetitionsWriteRealProgress` |
| Funkcionális bizonyíték: befejezés → jutalom | `ChainingTest.finishingLeadsToTheReward` |
| Kontraszt ≥ 4,5:1 minden világban, sötét és világos módban | `WorldContrastTest` |
| Halott gomb / TODO / elérhetetlen útvonal keresése | 0 találat (kódszintű audit) |
| Automatikus munkamenet-mentés | 30 s-os szívverés + visszaállítás folyamathalál után (kód és tesztek) |
| Release APK | `dist/RepertoireTracker-4.0.0.apk`, aláírás érvényes |

Nem végzett ellenőrzések (a környezet nem támogatja): valódi telefonon futtatás,
képkocka-idő és indulási idő mérése (Macrobenchmark), TalkBack-végigjárás, hosszú távú
terheléses teszt, valós IMSLP-hálózati teszt CI-ben, áruházi kiadási folyamat.

## Pontozás (100-as skála)

| Kategória | Pont | Alátámasztás | Ami a 95-höz hiányzik |
|---|---|---|---|
| Vizuális minőség | **90** | Egységes design system, 7 világ, legendás kártyák, univerzum LOD-dal, egységes 4.0 képernyők (képernyőképek EN/HU) | Valódi kijelzőn, különböző sűrűségeken nem néztük; 3 ikonnak nincs saját változata |
| Felhasználói élmény | **88** | Egy koppintásos folytatás a kezdőlapon; a láncolás két gombbal; visszatérési pont; folyamattesztek | Valódi zenészekkel végzett használhatósági teszt; a láncolás szakaszát a képernyőn belül nem lehet átméretezni (csak a mű oldalán kijelöléssel) |
| Funkcionalitás | **93** | Minden új képernyő elérhető és tesztelt; valódi adatírás tesztben igazolva | A megosztási Intent és az élő IMSLP-keresés eszközön nincs végponttól végpontig tesztelve |
| Stabilitás | **90** | Zöld tesztkör; migrációk; mentés v3; szívverés és visszaállítás | Nincs összeomlás-jelentés, nincs eszközös tartósteszt |
| Teljesítmény | **80** | Rajzolásra korlátozott kozmikus óra, LOD, gyorsítótárazott köd és kártyaművészet, számítás háttérszálon | Nincs eszközön mért képkocka-, indulási és memóriaadat; az asszisztens minden aktivitásváltozáskor az összes eseményből számol (ezres nagyságrendig rendben, nagyobbra nincs mérés) |
| Motivációs rendszer | **91** | Célok, rekordok, havi/éves összefoglaló, rekord a jutalomképernyőn, csak valódi adatból; nincs büntetés, sürgetés, manipulatív értesítés | Hosszabb távú, valódi felhasználói visszajelzés hiányzik |
| Zenei pedagógiai érték | **91** | Kéthangos átmenet, előrevételezés, átfedő láncolás, növekvő lánc, konszolidációs szabály, karbantartási ismétlés | A „tiszta” ismétlés önbevallás (nincs hangelemzés); a lassú tempó fix 60%-os heurisztika; nincs beépített metronóm |
| Innováció | **93** | Ütemszintű adatokból épülő zenei univerzum, láncolás konszolidációval, magyarázható asszisztens, közösségi formátumú csillagkép-megosztás | – |
| Akadálymentesség | **78** | Kontraszttest, 130%-os betű EN/HU, Nyugodt mód és rendszeranimáció-tisztelet, új vásznak szöveges leírással | Nincs TalkBack-végigjárás; az érintési célpontok mérete nincs automatikusan ellenőrizve; az univerzum vásznának akadálymentes navigációja korlátozott |
| Kereskedelmi termékérettség | **70** | HU/EN, offline működés, mentés és visszaállítás, jogtiszta IMSLP-használat, dokumentáció | Nyilvános debug-kulccsal aláírt build; nincs adatvédelmi nyilatkozat és áruházi anyag; nincs eszközmátrix-teszt; a GitHub-feltöltés jogosultság hiányában nem működik |

**Összegzés:** a funkcionális és tartalmi kategóriák 90 fölött vannak, mérhető bizonyítékkal.
A teljesítmény, az akadálymentesség és a kereskedelmi érettség alacsonyabb, mert ezekhez
valódi eszközös mérés és kiadási infrastruktúra kell, amit ez a környezet nem biztosít.

## A következő iteráció (a 95 felé)

1. Eszközös profilozás (Macrobenchmark: indulás, görgetés az univerzumban, láncolás), és a
   mért szűk keresztmetszetek javítása.
2. TalkBack-végigjárás; az univerzum és a láncolási sáv akadálymentes alternatívája
   (lista nézet ütemállapotokkal), érintési célpontok automatikus ellenőrzése.
3. Szakaszválasztó a láncolás képernyőn; beépített metronóm a lassú lépésekhez.
4. Release-aláírás saját kulccsal, adatvédelmi nyilatkozat, áruházi képek (a megosztási
   képek motorja erre is használható), opcionális összeomlás-jelentés.
5. Használhatósági teszt orgonista és zongorista felhasználókkal.
