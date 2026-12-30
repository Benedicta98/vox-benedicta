# Szakmai profilok: a valós oktatók művészeti és pedagógiai álláspontja

Ez a dokumentum azt írja le, hogyan kap a játékban egy valós oktató egyéni, többdimenziós szakmai profilt a nyilvános megnyilvánulásaiból, mi számít dokumentált ténynek, mi modellbecslésnek és mi szimulált változásnak, és hogyan hat a profil a játékra.

A kutatott személyek minden megnyilvánulását – idézettel, szövegkörnyezettel, forrással – és a belőlük számolt értékeket a gépileg előállított [`docs/kutatas/szakmai-profilok.md`](kutatas/szakmai-profilok.md) tartalmazza. A kutatói szabályok: [`tools/research/UTMUTATO.md`](../tools/research/UTMUTATO.md).

## 1. Alapelvek

1. **Három réteg, külön tárolva és külön megjelenítve.**

   | Réteg | Mi ez | Hol él | A felületen |
   |---|---|---|---|
   | **Dokumentált megnyilvánulás** | amit a személy nyilvánosan mondott, írt vagy tett: szó szerinti idézet az eredeti nyelven, dátum, az eredeti szövegkörnyezet, forrás | `data/research/<intézmény>-profilok.json` → `data/research/index.json` | „Dokumentált szakmai megnyilvánulások” doboz; a forrás, az idézet és az ellenőrzöttség lenyitható |
   | **Modellbecslés** | a megnyilvánulásokból rögzített szabállyal számolt érték dimenziónként, szöveges indoklással | az indexben (`profiles[].dims`), a szabály a `tools/research/profil.mjs` fájlban | „Szakmai profil: modellbecslés” rész, minden érték alatt az indoklás és a felhasznált megnyilvánulások |
   | **Szimulált állapot** | az érték, ahová a játék eseményei a kezdőnap óta elmozdították | a mentett világban (`p.ap`) | „szimulált elmozdulás” jelölés; a dokumentált becslés mellett, attól elkülönítve |

2. **Az ismeretlen nem semleges és nem elutasító.** Amelyik dimenzióról nincs dokumentált megnyilvánulás, az a személynél *hiányzik*: nem 50 pont. A játékban az ilyen szereplő a kérdésben nem foglal állást (műfaji szavazáson nem szavaz, műfaji javaslatot nem terjeszt elő), és a szimuláció során sem „tanul meg” véleményt: az ismeretlen ismeretlen marad.
3. **Egyetlen kijelentésből a program nem következtet a teljes értékrendre.** Egy megnyilvánulás legfeljebb három dimenzióhoz rendelhető; egyetlen forrásra támaszkodva az érték a skála közepétől legfeljebb 20 ponttal térhet el; és amit csak egyetlen, nem saját szavú adat támaszt alá (életrajz, tantárgyleírás, egy dokumentált eset), azt az adatlap megmutatja, de a játék döntésben nem használja („gyenge alap”).
4. **Csak szakmai álláspont, csak nyilvános forrásból.** Magánemberi személyiségjegy, világnézet, vallás, magánélet nem kerül a profilba. A valós személyek jellemvonásai a játékban továbbra is semlegesek (minden érték 0,5); a profil nem jellem, hanem nyilvánosan képviselt szakmai felfogás.
5. **Megítélést csak saját szó alapján.** A populáris zene, a filmzene, a közönséghez való viszony és a klasszikus zene elsőbbségének megítélése véleménydimenzió: ezeket csak a személy saját megszólalása (interjú, saját írás, mesterkurzus) alapozhatja meg. Az újságíró összefoglalója vagy más ember állítása csak háttér, pontszám nélkül.
6. **A szimuláció árnyalhat, de nem fordíthat.** A játék során a valós személy szimulált értéke elmozdulhat, de legfeljebb 20 ponttal, és a skála közepén nem léphet át. A dokumentált adat és a belőle számolt becslés soha nem íródik felül.

## 2. Dimenziók

Minden dimenzió 0 és 100 közötti skála; az 50 azt jelenti, hogy a megnyilvánulások egyik irányba sem mutatnak (ez más, mint az ismeretlen).

| Jel | Dimenzió | 0 felé | 100 felé | Megjegyzés |
|---|---|---|---|---|
| `trad` | Hagyomány és innováció | hagyományőrző | újító | |
| `rep` | Repertoárbeli nyitottság | szűk törzsrepertoár | széles, kortárs és ritkán játszott művek is | |
| `vers` | Specializáció és sokoldalúság | specialista | sokoldalú előadó és alkotó | a „specializáció és alkotói sokoldalúság” kérdése is ide tartozik |
| `techd` | Technikai követelmények | engedékeny | szigorú | |
| `interp` | Interpretációs szabadság | kottahű, kötött | szabad, egyéni | |
| `improv` | A rögtönzés és a komponálás szerepe | mellékes | központi | |
| `hip` | Történetileg informált előadásmód | nem tekinti mércének | elkötelezett híve | |
| `flex` | Pedagógiai rugalmasság | egységes követelmény és módszer | a hallgatóhoz igazított út | |
| `popview` | A klasszikus és a populáris zene viszonya | értékkülönbséget lát | egyenrangúnak tekinti | véleménydimenzió |
| `film` | A filmzene művészeti értéke | alkalmazott zenének tartja | önálló művészetnek tartja | véleménydimenzió |
| `genres` | Nyitottság a jazz, a rock, az elektronikus és a könnyűzene iránt | távolságtartó | nyitott | |
| `cross` | Műfajközi együttműködés | nem támogatja | támogatja, maga is műveli | |
| `popint` | Populáris művek a hangversenyen és az oktatásban | kívül tartaná | beemelné | |
| `aud` | Művészeti autonómia és közönségközpontúság | a művészi mérce az első | a közönség igénye az első | véleménydimenzió |
| `prim` | A klasszikus zene kulturális elsőbbsége | nem vall elsőbbséget | elsőbbséget vall | véleménydimenzió |

A **nyilvánosan megfogalmazott oktatási értékrend** nem számérték: rövid, a megnyilvánulásokra hivatkozó tételek listája (`values`), amely az adatlapon a megnyilvánulások fölött olvasható.

## 3. Megnyilvánulások

Egy megnyilvánulás (`statements[]`) kötelező adatai: a fajtája, a szó szerinti idézet az eredeti nyelven (20–600 karakter), az **eredeti szövegkörnyezet** (hol, kinek, milyen kérdésre vagy vitában hangzott el; ha bírálat, pontosan mit bírál), magyar tartalmi összefoglaló, a forrás, és – ha ismert – a dátum.

| Fajta | Súly | Mire jó |
|---|---|---|
| interjú | 1 | saját szó |
| saját írás | 1 | saját szó |
| előadás, mesterkurzus | 1 | saját szó |
| hivatalos életrajz | 0,5 | az intézmény vagy a személy hivatalos bemutatása |
| tanterv, kurzusleírás | 0,5 | a személy által vezetett tanszék vagy tantárgy leírása |
| dokumentált gyakorlat | 0,5 | amit bizonyíthatóan tett: felvétel, bemutató, műsor, megrendelés |
| harmadik fél | 0 | más ember állítása róla; csak háttér, dimenzióhoz nem rendelhető |

A megnyilvánulást a kutató legfeljebb három dimenzióhoz rendeli, iránnyal és erősséggel (−2, −1, +1, +2). A `tools/research/check.mjs` minden megnyilvánulásnál ellenőrzi, hogy az idézet szó szerint megtalálható a forrás letöltött szövegében, és hogy a forrás szövege a személyt név szerint említi; a hibás sor nem kerül az indexbe.

**A dimenzió arról szóljon, amiről a mondat.** A megnyilvánulás csak ahhoz a dimenzióhoz rendelhető, amelyről közvetlenül szól. A saját előadói mércéről szóló mondat nem a hallgatókkal szembeni követelmény; az istentiszteleti könnyűzenéről szóló vélemény nem a hangversenytermi vagy az oktatási műsorról szól; a feladatként kapott popzenei téma nem a populáris művek műsorba emelése melletti állásfoglalás; az élő elektronikáról mondott elismerés nem a könnyűzene iránti nyitottság. Az ilyen megnyilvánulás háttéradatként szerepel (a szövegkörnyezet megmondja, mire vonatkozik), pontszám nélkül. A kutatás átnézésekor több ilyen besorolást töröltünk; a hiánylista megnevezi őket.

**Időbeli változás.** Ha egy személy különböző időpontokban eltérően nyilatkozott, mindkét megnyilvánulás bekerül a dátumával, és a dimenzió indoklása megnevezi az eltérést (például Paul Jacobs 2006-os és 2014-es megszólalásai a populáris kultúráról). A számítás minden megnyilvánulást azonos súllyal vesz figyelembe, az időpontjuktól függetlenül (lásd a korlátokat).

## 4. A modellbecslés szabálya

Egy dimenzió értéke (`tools/research/profil.mjs`, `dimValue`):

```
érték = 50 + 10 × Σ (súly × erősség), a korláton belül
```

- **Korlát a független kiadók száma szerint:** egy kiadó: 30–70; két kiadó: 20–80; három vagy több: 10–90. Akárhány és akármilyen erős megnyilvánulás van, a becslés nem léphet túl ezen.
- **Véleménydimenziónál** (`popview`, `film`, `aud`, `prim`) csak a saját szavú megnyilvánulás számít.
- **Ha nincs számításba vehető megnyilvánulás, nincs érték:** a dimenzió ismeretlen.
- **Megalapozottság:** a játék akkor használja a dimenziót döntésben, ha legalább egy saját szavú megnyilvánulás vagy legalább két megnyilvánulás támasztja alá. Különben az érték „gyenge alapú”: látható, de a szereplő a játékban ebben a dimenzióban ismeretlen álláspontúnak számít.
- **Szűkítés egy műfaji kérdésre:** a „nyitottság a jazz, a rock, az elektronikus és a könnyűzene iránt” összevont dimenzió. Ha valakinek a megnyilvánulásai csak az egyik műfajról szólnak, a kutató megjelöli, melyik műfaji kérdésben használhatja a játék az értéket (`only`). Paul Jacobs például a populáris zenéről nyilatkozott, a jazzről nem: a dimenzió nála csak a populáris zenei kérdésben számít, a jazzről a játékban nincs ismert álláspontja.
- **Fokozat:** egy megnyilvánulás · egy forrás, több megnyilvánulás · két forrás · több forrás.
- Minden értékhez kötelező a szöveges **indoklás** (`why`): mire támaszkodik, mi árnyalja, mi gyengíti.

A becslés a nyilvános megnyilvánulások összegzése. Nem a személy önjellemzése és nem értékítélet; a besorolás (melyik mondat melyik dimenzióhoz, milyen erősséggel tartozik) a kutató mérlegelése, ezért minden besorolás visszakereshető és vitatható.

## 5. Hogyan hat a profil a játékra

| Terület | Mi történik | Hol |
|---|---|---|
| **Pedagógiai álláspont** | A valós oktató a tanszéke vonalán áll, a profilja ismert dimenziói mentén eltérítve: repertoár ← `rep`; hallgatói autonómia ← `flex`, `interp`; alkotás ← `improv`; szélesség ← `vers`; szelektivitás ← `techd`; reformkészség ← `trad`. Az eltérítés a skála közepétől mért távolsággal arányos. | `src/sim/adims.ts` (`apToPos`), `src/sim/core.ts` (`posOf`) |
| **Tantervi javaslatok, reformok támogatása** | A szavazat a javaslat iránya és a szavazó álláspontja közti viszonyból adódik: a dokumentáltan újító, széles repertoárt képviselő oktató máshogy szavaz, mint a tanszéke átlaga. Valós szenátor akkor terjeszt elő maga is javaslatot, ha a profiljából legalább három dimenzió megalapozott. | `src/sim/gov.ts` (`stance`, `aiProposals`) |
| **Tanszéki döntések** | A tanszék vonalát a megalapozott profilú valós tagok is húzzák; a tanszéki módszerválasztásnál a `hip` dimenzió külön is számít. | `src/sim/staff.ts` (`driftPositions`), `gov.ts` |
| **Tanítási módszer** | Valós oktató módszere a tanszéke többségi gyakorlata. Egyetlen kivétel: akinek a `hip` értéke legalább 70, annak a módszere a historikus előadói gyakorlat (modellbesorolás). Más módszert a program valós személyhez nem rendel; abból, hogy valaki hangversenyen rögtönöz, nem következik rögtönzésközpontú tanítás. | `staff.ts` (`docMethod`) |
| **Szakmai együttműködés** | Két oktató szakmai viszonyát a profiljuk közelsége is alakítja (a mindkettőjüknél ismert dimenziókon). Két valós személy között a játék továbbra sem tárol viszonyt. A műfajközi esteket az kezdeményezi, akinek a műfajközi munkáról ismert, támogató álláspontja van. | `adims.ts` (`affinity`), `staff.ts` (`relations`), `arts.ts` (`crossProject`) |
| **Repertoárválasztás** | A valós oktató repertoárja a dokumentált profil szerint tolódik el: `hip` → régizene; `rep` → 20. századi és kortárs zene; `genres`, `cross` → jazz, népzene. | `adims.ts` (`tasteWith`) |
| **Hangversenyprogramok** | Az intézmény műsorszerkezete: a szenátus által megszabott filmzenei és populáris arány, a maradék az oktatók repertoárja szerint. | `arts.ts` (`progOf`), a „Művészeti élet” képernyő |
| **Műsorpolitika** | Új szabálykör (`pol.rep`): a populáris művek aránya, a filmzene aránya, a műfajközi projektek támogatása. A szenátus dönt róla. | `gov.ts` (`rep` javaslatfajta) |
| **Szakok alapítása** | Könnyűzenei Tanszék (könnyűzene szak, 1990-től) és Film- és Médiazene Tanszék (filmzene szak, 1995-től) kizárólag elfogadott szenátusi javaslattal jön létre. | `gov.ts` (`aiGenre`, `dept.new`), `dims.ts` |
| **Szenátusi szavazás műfaji kérdésben** | A szavazó a kérdéshez tartozó dimenziók szerint dönt (lásd 5.1). Akinek nincs ismert álláspontja, nem szavaz. | `gov.ts` (`genreTopic`, `stance`, `decide`) |
| **Elégedettség** | Az oktató elégedetlenebb, ha az intézmény műsorpolitikája messze van attól, amit az ismert álláspontja szerint helyesnek tartana. Akinek nincs ismert álláspontja, annál nincs hatás. | `staff.ts` (`genreGap`) |
| **Közönség és megítélés** | A nagyobb filmzenei és populáris arány több közönséget hoz; ha meghaladja a korszak szakmai közegében elfogadott arányt, az intézmény szakmai megítélése romlik. | `finance.ts`, `intl.ts`, `adims.ts` (`eraShare`, `overShare`) |

### 5.1 Műfaji kérdések és a „nem szavaz” szabály

| Kérdés | Milyen javaslat | Kinek van ismert álláspontja | Mi árnyalja |
|---|---|---|---|
| populáris zene | a populáris művek aránya a műsorokban; könnyűzenei tanszék | akinél a `popint` vagy a `popview` megalapozott | `genres`, `prim` (fordítva), `aud` |
| filmzene | a filmzene aránya; filmzenei tanszék | akinél a `film` vagy a `popint` megalapozott | `aud` |
| műfajközi munka | a műfajközi projektek támogatása | akinél a `cross` megalapozott | `genres`, `vers` |
| jazz | jazz tanszék alapítása | akinél a `genres` vagy a `cross` megalapozott | `improv` |
| régizene | régizene tanszék, historikus módszer | akinél a `hip` megalapozott | `rep` |

- **A populáris zenei, a filmzenei és a műfajközi kérdésben az, akinek nincs ismert álláspontja, nem szavaz.** Nem számít sem igennek, sem nemnek, sem tartózkodásnak; a szükséges támogatás alapjába (a szavazók harmada) sem számít bele. A szavazás eredménye és a javaslat lapja név szerint felsorolja a nem szavazókat.
- A jazz és a régizene esetében (ezek régebb óta része az akadémiai képzésnek) az ismeretlen álláspontú szenátor a javaslat többi szempontja szerint szavaz, a műfaji szempont nála kimarad.
- **Profil nélküli valós oktató** (akiről nem készült kutatás) minden műfaji kérdésben ismeretlen álláspontú. A generált oktatóknak és a hallgatói küldötteknek mindig van álláspontjuk.
- Következmény: ahol a szenátus többsége valós személy (például a Zeneakadémia 2026-os kezdésekor), ott a műfaji kérdésekről kezdetben kevesen döntenek. Ez szándékos: a program nem ad véleményt annak a szájába, akinek a véleménye nem ismert.

### 5.2 Minden hatás szimulált

A valós személy szavazata, javaslata, módszere és együttműködése a játékban **szimulált esemény**, amely a dokumentált profilból következik – nem a valós személy tényleges döntése. A javaslatok indoklása semleges leírás (melyik irányba mozdulna az intézmény, mennyibe kerül); a program valós személynek nem ad kitalált idézetet.

## 6. A szimulált elmozdulás

- Évente egyszer minden oktató profilja kissé elmozdul a tanszéki társak (ismert) átlaga felé.
- **Valós személy:** évi fogékonysága kicsi (a különbség 1,2%-a), és a szimulált érték
  - legfeljebb **20 ponttal** térhet el a dokumentált becsléstől;
  - **nem léphet át a skála közepén** (aki dokumentáltan nyitott, az a játékban nem válik elutasítóvá, és fordítva);
  - **ismeretlen dimenzióban ismeretlen marad.**
- **Generált szereplő:** fogékonysága a jelleméből adódik (az együttműködő, kevésbé hagyománykövető oktató gyorsabban közeledik a társaihoz), korlát nélkül.
- Az adatlap az elmozdulást dimenziónként, „szimulált elmozdulás” jelöléssel mutatja, a dokumentált becslés sávján vékony vonallal. A dokumentált megnyilvánulások és a belőlük számolt becslés a kutatási adatbázisban van, a mentett játék csak a szimulált állapotot tárolja.
- Régi mentés betöltésekor a hiányzó műsorpolitika és profil pótlódik, a meglévő nem íródik felül.

## 7. Generált szereplők

A generált oktatók profilja a jellemvonásaikból, a pedagógiai álláspontjukból, a repertoárjukból és a születési évükből képzett érték (`genAp`), szereplőnként ismételhető kis eltéréssel. A modell feltevése szerint a később született nemzedék nyitottabb a populáris műfajokra és a filmzenére. A hallgatói küldöttek nézete az elvárásaikból adódik. Ezek teljes egészében generált játékértékek, az adatlapon a „Játékértékek (modell)” dobozban, „Szakmai profil (generált)” címmel.

## 8. Modellfeltevések

Az alábbiak nem dokumentált tények, hanem a játék átlátható, a forráskódban egy helyen rögzített feltevései (`src/sim/adims.ts`):

| Feltevés | Érték |
|---|---|
| A filmzene elfogadott aránya az akadémiai műsorokban | 1935-ig 0; 1980: 2%; 2020: 6%; 2060: 10% (közte egyenletesen) |
| A populáris zene elfogadott aránya | 1962-ig 0; 1990: 2%; 2020: 5%; 2060: 9% |
| A műsorpolitika kiinduló értéke | filmzene 2% (2005-től), populáris zene 1% (2015-től), műfajközi projektek: alkalmi (1995-től); korábban nulla |
| Mekkora arányt tart helyesnek valaki | a kérdésről vallott nézete 30 pont alatt 0, fölötte fokozatosan nő, legfeljebb 25% |
| Műsorarány felső határa | 30% |
| Presztízsveszteség | az elfogadott arányt 2 százalékpontnál jobban meghaladó rész után |
| Közönség | a filmzenei arány 1,2-szeres, a populáris arány 1-szeres szorzóval növeli a keresletet |
| Új könnyűzenei vagy filmzenei tanszék előterjesztése | a műfaj már legalább 4%-ban jelen van a műsorban, és az előterjesztő nézete 68 pont fölötti |

## 9. Korlátok

- **A profil nem korhű.** Egy személy profilja az összes megtalált megnyilvánulásából készül, az időpontjuktól függetlenül. Olivier Latry például 1995 és 2024 között bármely kezdőévben ugyanazzal a (jórészt 2018 utáni megszólalásaira épülő) profillal szerepel. Az időbeli változást a megnyilvánulások dátuma és az indoklás rögzíti, de a számítás nem súlyozza.
- **A besorolás mérlegelés.** Hogy egy mondat melyik dimenzióhoz és milyen erősséggel tartozik, azt kutató döntötte el; a szabály csak az összegzést teszi gépiessé. Ezért áll minden érték mellett az idézet, a szövegkörnyezet és az indoklás.
- **A szélső érték nem szélsőséges álláspontot jelent.** A 10 vagy a 90 pont azt mutatja, hogy több független forrásban sok, azonos irányú megnyilvánulás van – a korlátot több mérsékelt jelzés összege is eléri.
- **A hiány a forrásokról szól, nem a személyről.** Az „ismeretlen” azt jelenti, hogy az elérhető forrásokban nem találtunk megnyilvánulást. Több releváns forrás nem volt elérhető (lásd a profilonkénti hiánylistát).
- **Magyar összefoglaló, nem fordítás.** Az idézet az eredeti nyelven áll; a magyar szöveg a kutató tartalmi összefoglalója.
- **A Zeneakadémián nincs „Orgona Tanszék” nevű szervezeti egység.** A források szerint az orgonaoktatás 1882 óta tanszakként, ma a Billentyűs és Akkordikus Hangszerek Tanszékének Orgona Tanszéki Csoportjaként működik; az egyházzenész orgonisták az Egyházzene Tanszéken tanítanak. A kutatás mindkét kört feldolgozta.

## 10. Tesztek

A `tests/profile.test.ts` ellenőrzi, hogy

- a dimenziók a kutatási eszközben és a játékban azonosak, a felirataik is;
- a számítási szabály a leírtak szerint működik (forrás nélkül ismeretlen; a korlátok; a fél súly; a harmadik fél nem számít; véleménydimenzióhoz saját szó kell; a gyenge alap);
- minden kutatott megnyilvánulásnak van forrása, idézete és szövegkörnyezete, minden értéknek indoklása, és minden profilban marad ismeretlen dimenzió;
- a valós oktató a világban a dokumentált értékekkel indul, a jellemvonásai semlegesek, a profil nélküli valós oktatónak nincs álláspontja;
- műfaji kérdésben a szavazat a profilból következik, az ismeretlen álláspontú nem szavaz, és nem számít bele az eredménybe;
- a műfaji javaslatokat ismert álláspontú szenátorok terjesztik elő; 1925-ben nincs könnyűzenei javaslat;
- a szimulált elmozdulás korlátos, nem fordul át, az ismeretlen ismeretlen marad, és a kutatási adat nem változik;
- a módszer-hozzárendelés, a pedagógiai térbe vetítés és a szakmai közelség a leírtak szerint működik.

A hosszú futások két új ellenőrzése (`tools/longrun.ts`): a valós személyek szimulált profilja a dokumentált érték közelében marad, és műfaji kérdésekben a szenátus dönt, a műsorarányok a korlátokon belül maradnak.

## 11. Új profil felvétele

1. A forráslapok letöltése: `node tools/research/fetch.mjs <url>`.
2. A megnyilvánulások rögzítése a `data/research/<intézmény>-profilok.json` fájl `profiles` szakaszában (szerkezet és szabályok: `tools/research/UTMUTATO.md`).
3. Ellenőrzés: `node tools/research/check.mjs <intézmény>-profilok`.
4. Fordítás: `node tools/research/build.mjs` – ez készíti el az indexet és a [`docs/kutatas/szakmai-profilok.md`](kutatas/szakmai-profilok.md) jelentést.

## 12. A kutatott személyek (2026. december 30-i állapot)

Elsőként Paul Jacobs (Juilliard School), Olivier Latry (párizsi Conservatoire, 1995–2024) és a Zeneakadémia tizenegy orgonatanára kapott profilt: összesen 13 személy, 207 megnyilvánulás, mindegyik idézete gépileg visszakeresve a forrásában. A teljes anyag – minden idézet, szövegkörnyezet, forráshivatkozás, indoklás és hiány – a [`kutatas/szakmai-profilok.md`](kutatas/szakmai-profilok.md) jelentésben és a játék archívumának „Szakmai profilok” lapján olvasható. Az alábbi tábla összefoglaló; az értékek a megnyilvánulások összegzései, nem a személyek minősítései.

| Személy | Megnyilvánulás (ebből saját szavú) | Megalapozott dimenziók (érték) | Gyenge alapú (a játék nem használja) | Ismert nézet műfaji kérdésben | Ismeretlen (nem foglal állást) |
|---|---|---|---|---|---|
| Paul Jacobs | 44 (35) | újítás 75, repertoár 90, sokoldalúság 80, technikai követelmény 80, interpretációs szabadság 90, historikus előadásmód 30, rugalmasság 70, pop megítélése 10, műfaji nyitottság 40, közönségközpontúság 30, a klasszikus zene elsőbbsége 90 | rögtönzés | populáris zene 21, régizene 42 | filmzene, műfajközi munka, jazz |
| Olivier Latry | 43 (28) | újítás 70, repertoár 90, sokoldalúság 80, technikai követelmény 80, interpretációs szabadság 80, rögtönzés 85, historikus előadásmód 65, rugalmasság 80, közönségközpontúság 60 | műfaji nyitottság, műfajközi munka, populáris művek beemelése | régizene 70 | populáris zene, filmzene, műfajközi munka, jazz |
| Pálúr János | 16 (7) | repertoár 75, rögtönzés 90, historikus előadásmód 70 | sokoldalúság | régizene 71 | populáris zene, filmzene, műfajközi munka, jazz |
| Szabó Balázs | 17 (5) | újítás 30, repertoár 90, sokoldalúság 60, historikus előadásmód 90 | interpretációs szabadság, műfaji nyitottság | régizene 90 | populáris zene, filmzene, műfajközi munka, jazz |
| Fassang László | 36 (23) | újítás 70, repertoár 85, sokoldalúság 60, interpretációs szabadság 80, rögtönzés 90, historikus előadásmód 70, rugalmasság 70, műfaji nyitottság 90, műfajközi munka 90, közönségközpontúság 70 | – | műfajközi munka 86, jazz 90, régizene 73 | populáris zene, filmzene |
| Ruppert István | 3 (2) | historikus előadásmód 70 | repertoár | régizene 70 | populáris zene, filmzene, műfajközi munka, jazz |
| Pétery Dóra | 12 (4) | újítás 70, repertoár 70, sokoldalúság 75, interpretációs szabadság 60, rögtönzés 65, historikus előadásmód 75, műfaji nyitottság 60 | – | jazz 61, régizene 74 | populáris zene, filmzene, műfajközi munka |
| Horváth Márton Levente | 7 (0) | újítás 65, repertoár 65, rögtönzés 65 | sokoldalúság, műfajközi munka | – | populáris zene, filmzene, műfajközi munka, jazz, régizene |
| Enyedi Pál | 7 (4) | újítás 20, technikai követelmény 70, rögtönzés 70, historikus előadásmód 75 | sokoldalúság | régizene 75 | populáris zene, filmzene, műfajközi munka, jazz |
| Bódiss Tamás | 7 (5) | újítás 45, rögtönzés 40 | sokoldalúság | – | populáris zene, filmzene, műfajközi munka, jazz, régizene |
| Mezei János | 3 (0) | historikus előadásmód 60 | repertoár, sokoldalúság | régizene 60 | populáris zene, filmzene, műfajközi munka, jazz |
| Lehotka Gábor | 7 (5) | technikai követelmény 70, historikus előadásmód 30 | sokoldalúság, rögtönzés | régizene 30 | populáris zene, filmzene, műfajközi munka, jazz |
| Gergely Ferenc | 5 (3) | rögtönzés 75 | repertoár | – | populáris zene, filmzene, műfajközi munka, jazz, régizene |

Megjegyzések:

- **Paul Jacobs.** A populáris zenéről, a klasszikus zene helyéről és a közönséghez való viszonyról saját szavai vannak több interjúból (2005–2015), időbeli változással: 2006-ban a populáris kultúrát a szépségre nézve rombolónak nevezte, és a nyugati műzenét csúcsnak mondta (hozzátéve, hogy ezt egyre többen vitatják); 2014 decemberében úgy fogalmazott, hogy egyáltalán nem ellenzi a populáris zenét, de lényeges dolog hiányzik annak, aki csak a legfrissebb slágereket hallgatja; 2015-ben azt mondta, hogy a populáris kultúrának vannak erősségei, de a hibáit bírálni kell. Bírálata főleg a slágerekre és a háttérzenére irányul. A közönségről kétirányú: bírálja, hogy az orgonisták a közönség helyett a pályatársaiknak játszottak, de elutasítja a népszerűség kiszolgálását. Mindegyik megnyilvánulás szerepel a dátumával és a szövegkörnyezetével; a legerősebb, 2006-os kijelentés későbbi megismétlését nem találtuk. **Ismeretlen:** a filmzene megítélése, a műfajközi együttműködés, a populáris művek műsorba vagy oktatásba emelése, a jazz. A játékban ezért a populáris arány növelése ellen szavaz, a filmzenei, a műfajközi és a jazzel kapcsolatos kérdésekben nem foglal állást.
- **Olivier Latry.** A rögtönzésről, a repertoárról, a történeti hangszerekről és a tanításról bőséges a saját szavú anyag. **Ismeretlen:** a klasszikus és a populáris zene viszonya, a filmzene megítélése, a klasszikus zene elsőbbsége – ezekről az elérhető interjúkban nem nyilatkozott. Egy 1996-os lemez „Pink Panther” című rögtönzése és egy breton népzenei együttesnek írt dallamok dokumentált gyakorlatként szerepelnek, de gyenge alapként: a játék ezekből nem képez álláspontot, így Latry a populáris, a filmzenei, a műfajközi és a jazzel kapcsolatos kérdésekben nem szavaz.
- **A Zeneakadémia orgonatanárai.** A populáris zene megítéléséről, a filmzenéről és a klasszikus zene elsőbbségéről egyiküktől sem találtunk saját kijelentést, ezért ezek mindenkinél ismeretlenek. Fassang Lászlónál a jazz, az elektronika és a műfajközi munka iránti nyitottság több interjúból és dokumentált gyakorlatból megalapozott. Bódiss Tamás 2001-es írása a gyülekezeti könnyűzenéről szól; ebből a program nem von le következtetést a hangversenytermi vagy az oktatási műsorra. Lehotka Gábor (1996) és a tanszak 2019-es közös állásfoglalása a historikus előadásmódról eltérő korszakok eltérő álláspontja; mindkettő szerepel. Méhes Balázsról nem találtunk feldolgozható megnyilvánulást, neki nincs profilja.
- **Kik szerepelnek a játékban.** A profil akkor lép életbe, ha a személy a kezdőévben a dokumentált adatok szerint valamelyik intézmény oktatója. A 2026-os kezdésnél: a Zeneakadémián Pálúr János, Szabó Balázs, Enyedi Pál, Bódiss Tamás és Horváth Márton Levente, a Juilliardon Paul Jacobs, a párizsi Conservatoire-on Fassang László. Olivier Latry az 1995 és 2024 közötti kezdőévekben szerepel; a 2013-as kezdésnél Fassang László és Ruppert István a Zeneakadémián, az 1990-esnél Lehotka Gábor és Ruppert István. Akinek a tanári éveiről a forrás csak a mai névsort adja meg, az a korábbi kezdőévekben nem szerepel oktatóként.

## 13. El nem érhető források

A profilkutatás csak a munkakörnyezetben engedélyezett gazdagépeket érte el; a robotellenőrzést vagy tiltást adó lapokat a program nem kerüli meg. Emiatt több releváns interjú nincs feldolgozva:

| Forrás | Mi történt |
|---|---|
| `www.gramophone.co.uk` | a `gramophone.co.uk` ide irányít át, ez a gazdagép nincs engedélyezve |
| `www.osm.ca` | robotellenőrzés (HTTP 403) |
| `journal.juilliard.edu` (öt cikk) | kiszolgálóhiba (HTTP 522) |
| `interlude.hk` | a letöltött lap nem tartalmazta az interjú szövegét |
| `www.pauljacobsorgan.com`, `www.huffpost.com`, `van-magazine.com`, `cso.org`, `www.ideastream.org`, `theclassicalstation.org`, `clevelandclassical.com`, `slippedisc.com`, `wsj.com` | nincsenek az engedélyezett gazdagépek között (Paul Jacobs) |
| `www.resmusica.com`, `www.franceinfo.fr`, `www.francemusique.fr`, `www.prestomusic.com`, `meettheartist.online`, `limelight-arts.com.au`, `www.rtbf.be` | nincsenek az engedélyezett gazdagépek között (Olivier Latry) |
| `hvg.hu`, `orszagut.com`, `kultura.hu`, `www.parlando.hu`, `www.vg.hu`, `palurjanos.hu`, `koncert.zeneakademia.hu`, `uni.lisztacademy.hu` | nincsenek az engedélyezett gazdagépek között (a Zeneakadémia oktatói) |
| három PDF (`real-phd.mtak.hu`, `mez.egyhazzene.hu`) | meghaladta a letöltő 12 MB-os méretkorlátját: Pétery Dóra és Horváth Márton Levente doktori értekezése, Enyedi Pál egy tanulmánya |

Ezeknek a forrásoknak a feldolgozása módosíthatja a profilokat: több dimenzió válhat ismertté, és a meglévő értékek is elmozdulhatnak. A személyenkénti hiánylista megnevezi, melyik forrás hiányzik.
