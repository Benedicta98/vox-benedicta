# Látványfejlesztés: a meglévő rendszer felmérése és az építési terv

Készült 2027. január 1-jén, a 94f4929 állapotról. Ez a leírás a „AAA Visual & Experience Upgrade” kérés első lépése:
mi van meg ma a megjelenítésben, honnan kapja az adatait, mi hiányzik, és milyen sorrendben épül meg. A fejlesztés
eredményei a `TESZTEREDMENYEK.md`-be kerülnek; ez a fájl a kiindulást és a döntéseket rögzíti.

## Hogyan készült

Négy párhuzamos, csak olvasó felmérés készült, mindegyik a forráskódot és a valódi oldalt is megnézte böngészőben
(asztali 1440×860, tablet 1024×768, telefon 390×844; világos és sötét téma):

1. 3D-világ és térképek;
2. intézményi jelenetek, tévé, választások;
3. felület, adatlapok, archívum, nyelv;
4. teljesítmény, csomagméret, csomagolás, modulok.

Egy 100 éves megfigyelő futás (Magyarország) is készült megjelenítés nélkül, és a 20, illetve 100 éves világ a valódi
oldalon lett megnyitva. **Korlát:** a gépen szoftveres megjelenítő fut, ezért a képkockaidők csak arányként
használhatók; valódi telefonon, táblagépen és az Android-alkalmazásban semmi nem lett mérve.

## Amit a felmérés talált

### 3D-világ és térképek
- **Három, egymástól független térképmotor van**: a WebGL-földgömb, Magyarország és az Egyesült Államok síktérképe.
  A bolygótól a településig vezető folyamatos kamera ezért nincs; képernyőváltáskor a rajzfelület cserélődik.
- A földgömb felszíne számított, 1440×720 képpontos kép (az Egyenlítőnél kb. 28 km egy képpont). Távolról jó,
  országszint alatt üres, zajos felület.
- A nap a kamerához van kötve, ezért az éjszakai oldal és a városfények gyakorlatilag soha nem látszanak. A légkör
  egyszerű fénykoszorú, a felhőréteg áll.
- Az eseményjelölők és az országokat összekötő ívek kódja megvan a földgömbben, de sehol nincs meghívva.
- A térképrétegek az ország *mai* állapotából színeznek; múltbeli évet egyik sem tud mutatni.
- A világtérképen nincs kormánypárt- vagy ideológiaréteg, nincs szövetség-, háború- és szankcióréteg.
- Az amerikai térkép rétegkezelése (30 mutató, egységenként jelölt adateredet) a legjobb a játékban; ez lesz a minta.

### Intézményi jelenetek, tévé, választások
- Minden 3D-helyszín számított geometria (nincs modellfájl): ülésterem, kormányülés, iroda, pártszékház, tér,
  sajtóterem, stúdió, arckép. Az ülésterem a valódi mandátumszámot és pártonkénti ülésrendet mutatja, de minden
  országban ugyanaz a patkó alakú terem; felsőház, amerikai Kongresszus, csúcstalálkozó, tárgyalás és
  önkormányzati ülés jelenete nincs.
- A Meridián TV tizenkét műsortípust ad a világ állapotából (híradó, rendkívüli adás, választási éjszakák, vita,
  interjú, sajtótájékoztató, elemzés, gazdaság, világ, évkönyv, parlamenti közvetítés). Valós személy egyik
  vizsgált műsorban sem szólalt meg.
- **A részletes amerikai modellnek nincs tévéje, 3D-jelenete és választási éjszakája**, holott ott a leggazdagabb
  az eredményadat.
- A választási eredményoldal álló képernyő; koalíciós lehetőségeket sehol nem számol a játék.

### Felület, adatlapok, archívum, nyelv
- A vizuális azonosság (éjszakai térképasztal és hírstúdió, egyetlen jelzőpiros) egységes; átszabni nem kell.
- A panelekben nincs mozgás, és nincs mozgás-beállítás; a 3D kikapcsolható, de a minőséglistában rejtőzik.
- Minden betűméret képpontban van megadva: a nagyobb alapbetű semmit nem változtat. 200%-os nagyításnál
  1440×860-on a tartalomnak 64 képpont magasság marad.
- Telefonon a tartalom a 844 képpontból kb. 300-at kap; az 1729 vezérlőből 1143 kisebb 40 képpontnál.
- A személyi adatlapok egyenetlenek: az amerikai kártyán állomásonként jelölt pályaív van, a magyar oldal
  szöveglista, külföldi vezetőnek nincs oldala.
- Az archívum hét, többnyire szöveges fül; időcsúszka, visszajátszás és idővonal-összehasonlítás nincs.
  Az idővonal fül csak a legújabb 400 bejegyzést mutatja: 100 év után a 2071 előtti rész ott elérhetetlen.
- **Az angol nyelv ma csak címke**: 97 szótári bejegyzés áll szemben kb. 5700 felületi szöveggel, és a motor
  magyar mondatokat ír a mentésbe.

### Teljesítmény, csomagméret, modulok
- Az egyfájlos oldal 11 349 810 bájt, a 16 777 216 bájtos korlátig 5,18 MiB hely van. Ennek 42%-a az amerikai
  modell (adat, kód, képernyők). A teljes 3D-megjelenítő kódja 175 KB: a látvány kódja olcsó, a *képek* drágák.
- **A földgömb a síktérképek mögött is rajzol**, álló óránál is. Kikapcsolva a rejtett munkát a teljes sebesség
  517-ről 2099 szimulált napra nőtt öt másodperc alatt (szoftveres megjelenítőn).
- Az alapértelmezett automatikus mentés megfelezi a teljes sebességű futást (10 év 7,6–8,0 helyett 15,5–16,1 s).
- Minden hónap első napja 65–100 ezredmásodpercre (néha 270-re) megállítja a főszálat; ezt megjelenítési
  munka nem tudja elfedni.
- A minőségszabályzó a szimuláció idejét is képkockaidőnek számolja, ezért indokolatlanul rontja a minőséget;
  az „ultra” fokozat ma azonos a „magas”-sal.
- Elveszett 3D-környezet után (telefonon háttérbe tett alkalmazásnál gyakori) a színpad csak újratöltéssel áll helyre.
- A motor tiszta: egyetlen motorfájl sem hivatkozik a megjelenítő rétegre; a 100 éves futás megjelenítés nélkül megy.
- Az amerikai modell és a fiktív város jól illeszkedik, de nem általános modulrendszeren: jelenet-, térképréteg-
  és csomagnyilvántartás nincs, ezért új modul ma nem tudna saját látványt hozni.
- `file://` alól (Android) a `fetch` nem megy, és fájlból betöltött kép nem lehet WebGL-textúra; külön
  betölthető csomagokhoz ezért saját betöltőréteg kell.

## Ahol a megjelenítés nem a motor adataiból dolgozott

A kérés alapelve, hogy a látvány minden eleme a tényleges szimulációs állapotból táplálkozzon. A felmérés négy
helyet talált, ahol ez nem teljesült:

| Hely | Mi volt a hiba | Állapot |
|---|---|---|
| Parlamenti választási éjszaka (`nightState`) | kitalált számlálási görbe, országos részarányok és „mandátumbecslés”; csak a végállapot a motoré | javítás folyamatban (1. kör) |
| Önkormányzati választási éjszaka (`LocalNight.partial`) | a végeredményhez zajt adott; a 166 nagyobb településen a részállások 1637 mintájából 42-ben hamis vezető | javítás folyamatban (1. kör) |
| A választási éjszaka töltelékmondata | valós pártelnök neve alatt idézetnek látszó kártya, róla szóló mondat | **javítva**, teszt őrzi |
| 3D-alakok | valós politikus neve alatt véletlen haj, szakáll, szemüveg | döntés megvan, javítás a 2. körben |

A választási éjszakák új elve: **bemutató, nem számlálás**. A végeredmény adott; a műsor egységenként (körzet,
régió, település, tagállam) nyitja meg, mindegyiket a valódi végeredményével, a képernyőre kiírt sorrendben.
Nincs „feldolgozottság”, nincs számlálási óra, nincs futó országos részarány; többséget csak akkor hirdet, amikor
a megnyitott egységek végleges mandátumai elérik.

## Amit a motor ma nem őriz meg a múltról

Ezek hiányában a krónika és a térképes visszajátszás „nincs adat” jelzést ad; kitalált vagy két pont közé húzott
érték tényként nem jelenhet meg.

| Adat | Mi van meg | Visszajátszható? |
|---|---|---|
| Rezsimtípus, minden ország | kezdőérték és minden változás | igen, pontosan |
| Demokráciaindex, 10 mutató | évente, 90 sor; dokumentált 1990–2025 | igen; 100 évnél az első kb. 10 év kiesik |
| A játszott ország krónikája, kormányai, pártjai, választásai, havi idősorai | korlát nélkül | igen |
| Külföldi kormányok és választások | országonként 30 sor | részben |
| Körzeti győztesek (játszott ország) | minden választásra | igen |
| Körzeti szavazatarányok | csak a legutóbbi választásokra | részben |
| **Külföldi gazdaság, elégedettség, stabilitás** | **semmi** | nem — ezért készül az éves világrekord |
| Megszűnt külföldi pártok, külföldi vezetőváltások | nem, illetve 8–40 sor | nem |
| Egy személy ideológiai útja | csak a jelenlegi helyzet | nem |
| Határok | nem változnak | — |

## Döntések

1. **Semmi kitalált adat.** Ahol a motornak nincs értéke, a felület ezt mondja.
2. **Minden jelenet, műsor és visszajátszás állandó „szimuláció” jelölést kap**; a dokumentált és a szimulált
   adat egységes jelölést kap (dokumentált: folytonos; szimulált: szaggatott és felirat).
3. **Valós személy 3D-ben semleges alak névtáblával**; az adatlapján a licencelt arckép (csak vágva és
   méretezve) vagy monogram áll, generált arc nem. Kitalált szereplőknél marad a generált külső.
4. **A motor működése nem változik.** Egyetlen passzív kiegészítés készül: az éves világrekord (országonként egy
   tömör sor a már kiszámolt értékekből), amely nem húz véletlenszámot és semmire nem hat; a bizonyítás a
   tesztek között lesz.
5. **Az egyfájlos oldal megmarad a méretkorláton belül** (cél: legfeljebb 13,5 MB); a nagy felbontású képek
   külön, opcionálisan betölthető csomagba kerülnek, számított tartalékkal.
6. **Mozgás-beállítás** (automatikus / teljes / kevesebb / kikapcsolva) minden animációra érvényes.
7. **Kétnyelvű szöveg a hívás helyén** (`L(magyar, angol)`): magyarul a kimenet változatlan, így a meglévő
   tesztek érvényben maradnak. A teljes angol fordítás külön, több lépéses munka.
8. A tévé és a 3D-jelenetek nem másolnak létező játékot vagy műsorszolgáltatót.

## Építési terv

**1. kör (párhuzamosan készül):**
- *Földgömb:* dátumot követő napállás, látható éjszakai oldal városfényekkel, légkör, mozgó felhők, jobb felszín,
  valódi műholdképek fogadására kész textúraút.
- *Választás:* a végeredmények fokozatos bemutatása a tévében és az önkormányzati éjszakán; interaktív
  választási központ animált mandátumábrával, térképpel, korábbi választásokkal, koalíciószámolóval.
- *Felület:* hibajavítások, mozgás- és szövegméret-beállítás, külön 3D-kapcsoló, kis képernyő és nagyítás.
- *Világkrónika:* a múlt olvasómodellje, éves világrekord, időcsúszkás krónika, évről évre visszajátszható térkép.
- *Teljesítmény:* mérőeszközök, rejtett rajzolás leállítása, automatikus mentés, minőségszabályzó, elveszett
  3D-környezet helyreállítása.

**2. kör:** tévé (képkivágás, új műsorok, rendkívüli sáv, jelölések); amerikai választási éjszaka; egységes
személyi adatlap és semleges alakok; intézményi jelenetek (valódi szavazást lejátszó ülésterem, kormányülés,
csúcstalálkozó, tárgyalás, önkormányzati ülés, eseményjelenetek).

**3. kör:** élő események a földgömbön; egy kamera a településekig; animált határok és térbeli adatoszlopok;
betölthető csomagok és nagy felbontású földkép; gyorsítósáv külön szálon; modulnyilvántartás
(jelenet, térképréteg, csomag), amelyhez a későbbi modulok kapcsolódhatnak.

**Végig, több lépésben:** teljes angol lokalizáció (előbb a felület, utána a motor mondatai).

Minden csomag után: tesztek, böngészős ellenőrzés három méretben és két témában, frissített kipróbálható oldal.

## Amit a felmérés nem tudott ellenőrizni

- Valódi grafikus kártya, telefon, táblagép és az Android-alkalmazás: képkockasebesség, memória, akkumulátor.
- Képernyőolvasó, színtévesztő-szimuláció.
- Az Unreal-oldal: itt csak a kész műsorok exportja ellenőrizhető (a négy tárolt minta bájtra újra előállt).
- A 100 éves futás az amerikai modellel böngészőben.

## Ismert motorhiba a látványcsomagon kívül

A felmérés kimutatta, a vezető saját méréssel megerősítette: a Node 22 és a Chromium 159 beépített `exp`, `log`,
nem négyzetes hatvány, `sin`, `tanh` és `cbrt` függvénye nem ad bitre azonos eredményt. A motor saját
megvalósítást használ (`core/dmath.ts`), de tíz motorfájlban maradt beépített hívás, ezért **ugyanaz a mag
böngészőben és Node-ban hosszabb távon eltérő világot adhat**. A javítás minden mag történetét megváltoztatja
(új rögzített világok, a rezsimkalibráció újramérése), ezért külön motorfeladat, nem része a látványcsomagnak.
Következmény addig: a játékból készített műsorexport a játék saját állapotával egyezik, a Node-eszközzel
ugyanabból a magból készített nem feltétlenül.
