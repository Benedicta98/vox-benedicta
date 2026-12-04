# LifeQuest 4.1 – belső minőségbiztosítási jelentés

Dátum: 2026-12-04 · Verzió: 4.1.0 (versionCode 5) · Ág: `claude/repertoire-tracker-android-omusb2`

Ez a jelentés **őszinte** önértékelés: csak azt pontozza magasra, amit automatizált teszt,
képkockasor, videó vagy kódszintű ellenőrzés alátámaszt. A 4.1 tárgya az **Életuniverzum**: a
Repertoire Tracker AAA-specifikációjának egyetlen pontja, amely a LifeQuest 4.0-ból még
hiányzott (interaktív univerzum). A leírás az [UNIVERSE_4.1.md](UNIVERSE_4.1.md)-ben, a 4.0
mozgás- és fénymotorja az [EFFECTS_4.0.md](EFFECTS_4.0.md)-ben van; a 4.0 jelentése:
[QA_4.0.md](QA_4.0.md).

## Ellenőrzési alap

| Ellenőrzés | Eredmény |
|---|---|
| Domain egységtesztek (tiszta Kotlin) | **58 / 58** sikeres |
| Adatréteg Robolectric-tesztjei | **21 / 21** sikeres |
| App UI-, képernyőkép- és képkockasor-tesztek | **143 / 143** sikeres |
| Ebből a 4.1-es tesztek (`v4/LifeUniverseTest`) | **18 / 18** sikeres: 11 szabályteszt a tiszta elrendezésre és a kamerára, 7 képernyőteszt |
| Rögzített képkockasorok | 18 képsor (ebből 2 új: a nyitány, 100 képkocka; berepülés, 43 képkocka), 32 ms-os lépésben |
| Villanásellenőrzés (WCAG 2.3.1, `tools/video/flash_audit.py`) | **18 / 18** képsor megfelel; az univerzum két képsorában **0** villanás |
| Kezelés egy ujjal | Nagyítógombok és „Az egész univerzum” gomb (teszt: `zoomButtonsDiveInWithoutAPinch`); életterület-csipek; koppintás galaxisra, csillagra, magra |
| Koppintás a valódi helyen | A teszt a kamera saját képletével számolja ki egy csillag képernyőhelyét a berepülés után, oda koppint, és a csillag panelje jelenik meg (`aRealmFliesIntoViewAndAStarOpensItsStory`) |
| Eco / csökkentett mozgás | Nincs nyitány, forgás, lüktetés; az univerzum azonnal teljes fénnyel áll (`ecoShowsTheWholeUniverseAtOnce`) |
| Nem manipulál | Csak növekvő mértékekből számol; egy csendes nap semmit nem vesz el (`theUniverseGrowsWithTheLifeLivedAndNeverShrinksForAQuietDay`) |
| Nyelvek és nagy betű | Minden új szöveg angolul és magyarul; magyar képek 100%-on és **130%-os betűmérettel** (áttekintés, berepülés, csillag, jelmagyarázat) |
| Videók | 18 MP4 és 6 GIF-előnézet a `docs/media/v4` mappában |
| Release APK | `dist/LifeQuest-4.1.0.apk`, aláírás érvényes, ugyanaz a kulcs, mint a korábbiaké (frissítésként települ); R8-leképezés: `dist/LifeQuest-4.1.0-mapping.txt.xz` |

Amit ebben a környezetben nem lehetett ellenőrizni:
- valódi telefonon futtatás és a gesztusok (csippentés, lendítés) kézi kipróbálása; a
  tesztek a koppintást és a gombokat valódi bemenettel, a csippentést a kamera tiszta
  függvényén ellenőrzik;
- képkockaidő eszközön (600 csillag + 1100 porszem a legnagyobb terhelés);
- TalkBack-végigjárás (a vászon szöveges leírást kap, a csipek, gombok és panelek
  felolvashatók, de a csillagok egyenként nem fókuszálhatók).

## Ebben a fázisban talált és javított hibák

| Hiba | Hogyan derült ki | Javítás |
|---|---|---|
| A kamera csak az első rajzoláskor méretezte be magát; ha egy gombot rajzolás előtt nyomtak meg, a repülés vár. | A nagyítógomb tesztje (a tesztkörnyezet csak képrögzítéskor rajzol) | A kamera az elrendezési fázisban illeszkedik (`onSizeChanged`), rajzolástól függetlenül. |
| Álló képernyőn az univerzum egy középső sávban lebegett, fölötte és alatta üres égbolt. | Képernyőkép-átnézés | A galaxisgyűrű álló ellipszis (függőleges nyújtás 1,45), az illesztés a szélességet és a cím meg a panel közti magasságot is kitölti. |
| A galaxisok közti szokáslánc egyenesen a magon át futott. | Képernyőkép-átnézés | A szál a gyűrű mentén ível (teszt: a görbe közepe távol marad a magtól). |
| A galaxisok spirálkarjai közelről vastag ecsetvonásnak hatottak. | Képernyőkép-átnézés (berepülés) | A karok fénypontokból állnak, a galaxis saját magjából számolva; a köd gazdagsága a szinttel nő. |
| Közelről a mag fénye elárasztotta a képet. | Képernyőkép (nagyítás) | A mag mérete nagyításkor legfeljebb 1,6-szorosára nő. |
| A lépések nélkül teljesített fő küldetés emlékműve nem jelent meg. | A mintavilág átnézése (a korál) | Az emlékmű a galaxisa peremére kerül (teszt). |
| A csipsor induláskor görgetési animációt indított, ami a teszt görgetésével összeakadt. | Elakadt tesztkör, szálkép | Csak akkor gördül, ha a vásznon választott galaxis csipje nem látszik. |
| 130%-os magyar betűnél az alcím levágódott, a szélső galaxisok neve kilógott, a jelmagyarázat alja a panel alá csúszott. | UX-pontossági átnézés (HU 130%) | Rövidebb alcím („8 galaxis · 15 fénylik”); a galaxisnév a képernyőn belül marad; a jelmagyarázat a cím alatt áramlik, görgethető, és amíg nyitva van, az alsó panel nem látszik. |

## Pontozás (100-as skála)

| Kategória | 4.0 | 4.1 | Alátámasztás | Ami a 95-höz hiányzik |
|---|---|---|---|---|
| Vizuális minőség | 91 | **92** | Az univerzum a 4.0 nyelvén szól (a világ éjszakai színei, `heroFlare`, `BlendMode.Plus` fények), képek és videók dokumentálják. | Valódi kijelzőn, különböző sűrűségeken nem néztük. |
| Animáció és mozgás | 91 | **92** | Darukocsi-repülés, lendítés, nyitány; tiszta, tesztelt ütemezés; 0 villanás. | Eszközön mért simaság (p95). |
| Felhasználói élmény | 89 | **91** | Egy ujjal is teljes; a panel a csillag történetét mondja el és a küldetéshez visz; 130%-os magyar szövegnél sincs levágás. | Valódi felhasználói teszt; a csillagok egyenkénti TalkBack-fókusza. |
| Funkcionalitás | 92 | **93** | Minden pont valódi adatból: teljesítések, szint, fő küldetések, szokásláncok, mai napló. | Kézi gesztusteszt eszközön. |
| Stabilitás | 89 | **89** | Zöld tesztkör (222 teszt). | Eszközös tartósteszt nincs. |
| Teljesítmény | 82 | **82** | Háttérszálon épülő elrendezés, rajzolási fázisban olvasott kamera, egyetlen `drawPoints` a porra és a karokra, látótér-vágás, 600-as keret. | Eszközön mért képkockaidő és akkumulátoradat. |
| Hang és haptika | 85 | **85** | Változatlan. | Valódi hangszóró és rezgőmotor. |
| Akadálymentesség és biztonság | 85 | **86** | Nagyítógombok, jelmagyarázat szóval, 130%-os teszt, villanásmérés, Eco. | TalkBack-végigjárás; a csillagok elérhetősége listaként is. |
| Innováció | 92 | **94** | Az egész élet egyetlen bejárható univerzumként, amely csak nő. | – |
| Kereskedelmi termékérettség | 72 | **72** | Változatlan. | Saját aláírókulcs, áruházi anyagok, adatvédelmi nyilatkozat. |

**Összegzés:** a specifikáció mind a 14 pontjának van megfelelője a LifeQuestben. A 95 alatti
pontszámokat továbbra is a hiányzó eszközös mérés (simaság, akkumulátor, hang) és a kiadási
infrastruktúra tartja vissza.

## A következő iteráció (a 95 felé)

1. Eszközös mérés: az univerzum képkockaideje 600 csillaggal, a Filmszerű és az Eco profillal.
2. A csillagok elérhetősége TalkBackkel: egy felolvasható lista életterületenként, amely
   ugyanoda repít, mint a koppintás.
3. Keresés az univerzumban (küldetésnév → odarepülés).
4. Release-aláírás saját kulccsal, áruházi anyagok a videókból.
