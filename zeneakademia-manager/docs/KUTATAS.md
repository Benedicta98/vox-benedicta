# Többforrású kutatás és forrásellenőrzés

Ez a dokumentum azt írja le, hogyan gyűjti, ellenőrzi és használja a Zeneakadémia Manager a valós intézményekre vonatkozó dokumentált adatokat. A számok a `data/research/index.json` állapotát tükrözik; az intézményenkénti részletes lefedettséget és a kutatás által meg nem talált adatok teljes listáját a gépileg előállított [`docs/kutatas/lefedettseg.md`](kutatas/lefedettseg.md) tartalmazza.

A kutatás napja: **2026-12-29**.

## 1. Alapelv

A játék dokumentált adatainak elsődleges rétege a **többforrású kutatási réteg**: intézményenként kézzel összeállított, forrásolt adatállomány (`data/research/<intézmény>.json`), amely elsősorban az intézmények hivatalos lapjaira és dokumentumaira épül. A Wikidata ennek csak kiegészítője: ott ad adatot, ahol a kutatás nem talált forrást (főleg a történeti tanárok és növendékek pályaadatainál).

A játék háromféle tartalmat különít el, az adatokban és a felületen is:

| Réteg | Mi tartozik ide | Hol él | A felületen |
|---|---|---|---|
| **Dokumentált tény** | amit nyilvános forrás állít: név, tisztség, időszak, szervezeti egység, létszám, képzés, esemény | `data/research/*.json`, `data/people/*.json`, `data/inst/*.json` | „dokumentált” jelölés, alatta a forrás, a lekérés napja, a szó szerinti idézet és az ellenőrzöttség foka |
| **Becsült modellérték** | amit a program dokumentált adatból szabály szerint számít: kezdőlétszám a támpontok között, a kar és a tanszéki részesedés, a születési év nélküli személy életkora, a képességértékek | a forráskódban (`src/sim/`, `src/data/research.ts`), szabályként | „modell”, „becsült”, „átszámítva” jelölés, a szabály magyarázatával |
| **Szimulált esemény** | minden, ami a kezdőnap után történik: választások, kinevezések, reformok, pályák | a mentett világállapotban | „szimulált” jelölés; a krónika minden bejegyzése ilyen |

Valós személyhez a játék csak dokumentált szakmai adatot köt (név, tisztség, szakterület, időszak), és – ahol kutatás készült róla – a nyilvános szakmai megnyilvánulásaiból számolt **szakmai profilt** (lásd 6.6 és [`SZAKMAI-PROFILOK.md`](SZAKMAI-PROFILOK.md)). Jellemvonást, forrás nélküli pedagógiai vagy művészeti nézetet, botrányt, személyes kapcsolatot nem rendel hozzájuk: a jellemértékeik semlegesek, a nem dokumentált álláspontjuk ismeretlen (nem semleges és nem elutasító), a képességértékeik átlátható szabályból adódó modellértékek.

## 2. Források és rangsoruk

### 2.1 Forrásfajták

| Fajta (`kind`) | Mi ez | Darab |
|---|---|---|
| `official` | az intézmény hivatalos honlapja: vezetőségi és szervezeti lapok, tanszéki és oktatói névsorok, intézménytörténet, képzési leírások, közlemények | 1087 |
| `official-doc` | az intézmény hivatalos dokumentuma: éves jelentés, évkönyv, szervezeti ábra, alapszabály, szenátusi és választási jegyzőkönyv, felvételi szabályzat | 35 |
| `register` | nemzeti vagy nemzetközi felsőoktatási nyilvántartás (NCES College Navigator / IPEDS, AEC tagjegyzék) | 10 |
| `government` | kormányzati közlés (kinevezési rendelet a hivatalos lapban) | 2 |
| `press` | megbízható sajtó (Telex, Eduline, Infostart) | 10 |
| `encyclopedia` | lexikon (a Wikipédia magyar, angol, német, francia, orosz, lengyel, cseh, finn és japán kiadása; köztük 124 életrajzi szócikk a Royal Academy of Music tanárairól) | 283 |
| `other` | egyéb (a Wikidata egy-egy állítása, forrásként megnevezve) | 10 |

Összesen **1437 forrás**, tíz nyelven: angol 402, magyar 360, német 276, francia 123, orosz 87, cseh 56, lengyel 50, finn 47, japán 35, svéd 1. A keresés és az olvasás minden intézménynél az ország nyelvén is történt, nem csak angolul.

A felhasználó által megnevezett forrásfajták közül:

- **felhasználva:** hivatalos intézményi honlapok; oktatói és tanszéki névsorok; szervezeti ábrák és vezetőségi adatlapok; szenátusi, választási és testületi dokumentumok (ahol nyilvánosak: RCM, Chopin Egyetem, párizsi konzervatórium, Tokió); intézménytörténeti lapok és kiadványok; éves jelentések és évkönyvek (mdw és Mozarteum Wissensbilanz, RCM Annual Review, CNSMDP Rapport d'activité, a moszkvai önértékelési jelentés, a Taideyliopisto éves beszámolója, HAMU és AMU výroční zpráva, a tokiói 大学概要); hivatalos kinevezési közlemények (LFZE, mdw, a francia Journal officiel rendeletei, Tokió); oktatói művészéletrajzok a hivatalos lapokon; sajtó (a Zeneakadémia vezetőváltásairól); nemzeti és nemzetközi felsőoktatási adatbázisok (NCES/IPEDS, AEC).
- **nem volt elérhető:** archivált weboldalak (a `web.archive.org` a munkakörnyezet hálózati szabályai szerint nem engedélyezhető gazdagép); szakfolyóiratok és tudományos adatbázisok (nincs engedélyezett gazdagépük); a brit HESA, a német Hochschulkompass és a WHED nyilvántartása (robotellenőrző lapot adnak, lásd 7.1).

### 2.2 Rangsor és ellenőrzöttségi fokozat

Minden adat a forrásai alapján három fokozat egyikét kapja (`v`):

| Fokozat | Jelentése | Darab |
|---|---|---|
| **hiv** – hivatalos forrás | legalább egy forrása hivatalos (intézményi lap vagy dokumentum, nyilvántartás, kormányzati közlés) | 8757 |
| **meg** – több független forrás | hivatalos forrása nincs, de legalább két, egymástól független kiadó állítja | 12 |
| **egy** – egy forrás | egyetlen, nem hivatalos kiadó állítja (jellemzően lexikon) | 1309 |

A függetlenséget a program a kiadó alapján számolja: a Wikipédia különböző nyelvű kiadásai egy kiadónak számítanak, ugyanannak az intézménynek két lapja szintén.

**Elsőbbségi sorrend a játékban:** hivatalos forrás → több független forrás → egy forrás → a korábbi kézi sorok → Wikidata. Ha ugyanarról a tényről (például egy vezetői megbízásról) a kutatási rétegnek és a Wikidatának is van sora, a kutatott sor érvényes, a Wikidata-sor nem jelenik meg mellette.

**Ellentmondó források.** Ha két forrás mást állít, a kutatás a hivatalosabb és frissebb forrást követi, az eltérést pedig a fájl `conflicts` szakaszában rögzíti (mit állít az egyik, mit a másik, melyiket követi az adat és miért). A játék „Források és hiányok” lapja ezeket intézményenként megmutatja. Összesen 220 ilyen eltérés van rögzítve.

### 2.3 Gépi idézetellenőrzés

Minden adathoz tartozik egy **szó szerinti idézet** a forrásból. A `tools/research/check.mjs` minden idézetet visszakeres a forrás letöltött pillanatképének szövegében (szóköz- és írásjel-normalizálás után), és a személyneveket is ellenőrzi. Az adat csak akkor „gépileg ellenőrzött” (`chk`), ha az idézet megvan a pillanatképben. A jelenlegi állományban **mind a 10 078 adat gépileg ellenőrzött** (ebből 207 a szakmai profilok megnyilvánulása); hibás (idézet nélküli, sémahibás) adat nem maradt a fájlokban.

Ez azt igazolja, hogy az adat valóban szerepel a megnevezett forrásban a lekérés napján. Azt nem igazolja, hogy a forrás maga hibátlan: ezért számít a forrás fajtája és a független megerősítés.

### 2.4 Mit tárol a program egy adatról

Minden dokumentált adat mellett ott van:

- a **forrás(ok)**: cím, kiadó, fajta, nyelv, **URL**;
- a **lekérés napja** (`acc`), és ha a lap közli, a **forrás saját kelte** (`date`);
- az **érvényességi időszak**: `from`–`to` (év, hónap vagy nap pontossággal), vagy `asOf` (a lap állapota egy időpontban), a számadatoknál és eseményeknél `year`;
- a **szó szerinti idézet** a forrás nyelvén és, ha kell, magyar nyelvű magyarázó megjegyzés;
- az ellenőrzöttségi fokozat és a független kiadók száma.

A növendékeknél (`alumni`) és néhány névváltozatnál a források nem közölnek időszakot: ezek időszak nélkül, tájékoztató adatként szerepelnek, a játék kezdő névsorába innen senki sem kerül.

## 3. Munkafolyamat és eszközök

```
keresés (több nyelven)  →  tools/research/fetch.mjs  →  .research-cache/ (pillanatkép: nyers lap, szöveg, SHA-256, időpont)
                                   ↓
            data/research/<intézmény>.json  (kézzel összeállított adat + idézet + forrás)
                                   ↓
        tools/research/check.mjs  (séma, idézet-visszakeresés, névellenőrzés)
                                   ↓
        tools/research/build.mjs  →  data/research/index.json  +  docs/kutatas/lefedettseg.md  +  docs/kutatas/szakmai-profilok.md
                                   ↓
                 src/data/research.ts  →  a játék (kezdő világ, felület)
```

| Parancs | Mit csinál |
|---|---|
| `node tools/research/fetch.mjs <url> [--grep minta] [--links]` | letölt egy lapot (HTML vagy PDF), pillanatképet tárol, kiírja a szövegét |
| `npm run research:check -- <fájlazonosító>` | ellenőrzi a fájl sémáját és minden idézetét |
| `npm run research:build` | összeállítja az indexet, a lefedettségi jelentést és a szakmai profilok jelentését; a profilok modellértékeit is ez számolja (`tools/research/profil.mjs`) |

A letöltő általános ügyfélnévvel azonosítja magát, a robotellenőrzést vagy tiltást adó lapokat nem kerüli meg. A pillanatképek (a lapok teljes szövege) nem kerülnek a tárolóba, mert a szövegük másé; a tárolóba az adat, a forrás adatai és a rövid idézet kerül. Emiatt az idézetek újraellenőrzéséhez a lapokat újra le kell tölteni; az index a korábbi ellenőrzés eredményét megőrzi, a tesztek és a CI pillanatképek nélkül is futnak.

A fájlformátum pontos leírása: [`tools/research/UTMUTATO.md`](../tools/research/UTMUTATO.md).

## 4. Mit tartalmaz az adatbázis

Mind a **16 intézményről** készült kutatás. Szakaszok:

| Szakasz | Tartalom | Darab |
|---|---|---|
| `names` | az intézmény hivatalos nevei időszakokkal | lásd a lefedettségi táblát |
| `leaders` | rektorok, igazgatók, elnökök a kor szerinti címükkel, hivatali idővel | |
| `officers` | rektorhelyettesek, dékánok, tanszék- és intézetvezetők, kancellárok | |
| `units` | karok, tanszékek, intézetek (jelenlegi és történeti szerkezet) | |
| `figures` | hallgatói és oktatói létszám, külföldi hallgatók aránya, jelentkezők és felvettek, költségvetés, évhez kötve | |
| `teachers` | oktatók a szakterületükkel, beosztásukkal, tanszékükkel | |
| `alumni` | az intézmény vagy lexikon által név szerint bemutatott neves növendékek | |
| `programs` | képzések, szintek, kreditek, felvételi és tantervi követelmények | |
| `methods` | dokumentált pedagógiai módszerek és intézményi reformok | |
| `history` | alapítás, összevonások, jogállásváltozások, épületek | |
| `partners` | nemzetközi hálózatok, csereprogramok, közös képzések | |
| `profiles` | valós oktatók nyilvános szakmai megnyilvánulásai (idézet, szövegkörnyezet, forrás, dátum), az ezekhez rendelt dimenziók és az indoklás; külön `<intézmény>-profilok.json` részfájlban | 13 személy, 207 megnyilvánulás |
| `gaps` | amit a kutatás keresett, de nem talált | |
| `conflicts` | egymásnak ellentmondó források | |

A darabszámokat intézményenként és szakaszonként a [lefedettségi jelentés](kutatas/lefedettseg.md) első táblázata adja meg.

**Hallgatói adat.** A kutatás nem gyűjt nem nyilvános hallgatói adatot: névsor, tanulmányi nyilvántartás nem kerül be. Növendékként csak az szerepel, akit az intézmény vagy lexikon nyilvánosan, név szerint, neves egykori növendékként mutat be (intézményenként legfeljebb körülbelül negyven fő). A hiányzó hallgatókat a játék generált szereplőkkel pótolja.

## 5. A felület

A dokumentált adatok a **Történelmi archívum → Dokumentált előzmények** lapon olvashatók, hat allapon:

1. **Vezetők és névsor** – a vezetők teljes dokumentált sora és a kezdőév dokumentált oktatói;
2. **Szerkezet és létszám** – névváltozatok, tisztségviselők, szervezeti egységek (jelölve, melyikből lett tanszék a játékban), számadatok (jelölve, melyik a kezdőlétszám támpontja, melyik részadat, melyik átszámított becslés);
3. **Képzés és módszerek** – képzések, dokumentált módszerek és reformok;
4. **Történet és kapcsolatok** – események és partnerek;
5. **Szakmai profilok** – a kutatott oktatók modellbecslése dimenziónként (a gyenge alapú értékek jelölve), az ismeretlen dimenziók felsorolása és minden megnyilvánulás a forrásával;
6. **Források és hiányok** – a teljes forrásjegyzék, a meg nem talált adatok és a forráseltérések.

Minden sor alatt megnyitható a forrás: a lap címe (hivatkozásként), kiadója, fajtája, a lekérés napja, a forrás kelte, az idézet és a megjegyzés. A kezdőév utáni valós adat külön jelölést kap („a kezdőév utáni valós adat”): a szimuláció a kezdőnaptól a saját útját járja.

A személyi adatlap három dobozra oszlik: **Dokumentált pálya** (forrásolt sorok), **A szimulációban** (ami a játékban történt vele), **Játékértékek (modell)**. Akiről profilkutatás készült, annál a dokumentált rész alatt külön doboz mutatja a **dokumentált szakmai megnyilvánulásokat** (idézet, szövegkörnyezet, „a modell így olvassa”, forrás), a modell-dobozban pedig dimenziónként ott a becslés az indoklásával, a gyenge alap és a szimulált elmozdulás jelölésével, valamint az ismeretlen dimenziók listája. Ha a név nem latin betűs forrásból való, az adatlap a forrás eredeti írásmódját is mutatja, és jelzi, ha a latin betűs alak átírás.

Az **Adatok és szabályok** lap összesíti a kutatási réteg számait intézményenként.

## 6. Hogyan lesz a dokumentált adatból játék – modellszabályok

Az alábbi szabályok a program döntései, nem forrásadatok. Ahol a játék ezek alapján mutat valamit, a felület modellértékként jelöli.

### 6.1 Érvényesség a kezdőnapon

| Az adat keltezése | Mikor érvényes |
|---|---|
| kezdet és vég (`from`–`to`) | a két időpont között; napra pontos végnél a kezdőnap számít |
| időponti állapot (`asOf`) | abban az évben és a következőben |
| kezdet és későbbi állapot (`from` + `asOf`) | a kezdettől az állapot utáni évig |
| csak kezdet | vezetőnél a következő dokumentált vezetőig; tisztségviselőnél legfeljebb 4, oktatónál 12, szervezeti egységnél 40 évig |
| csak vég | a vég előtti néhány évben (tisztségviselő és oktató 3, egység 10 év) |
| keltezés nélkül | a kezdőnapon nem érvényes (csak tájékoztató adat) |

A nyitott végű adat korlátja azért kell, mert a „2010-től rektorhelyettes” állítás 2026-ban már nem igazolja a tisztséget.

### 6.2 Vezető, cím, név

- Az intézmény élén a kezdőnapon a **kezdőévre dokumentált vezető** áll, a **kor szerinti címmel** (a Zeneakadémián 1875-től igazgató, 1965-ben főigazgató, 1990-ben már rektor; a Juilliardon 1925-ben igazgató, ma elnök; a londoni akadémiákon igazgató; a Sibelius Akadémián ma dékán).
- A megbízott vezető megbízottként szerepel; a kijelölt, még hivatalba nem lépett utód nem vezető.
- A helyettesek megnevezése a vezető kor szerinti címéhez igazodik: igazgató mellett igazgatóhelyettes, főigazgató mellett főigazgató-helyettes, elnök mellett alelnök, dékán mellett dékánhelyettes, rektor mellett rektorhelyettes.
- A dokumentált vezetőt más intézmény névsora nem viheti el (ha a források ugyanarra az évre máshol oktatóként is említik).
- Az intézmény a **kor szerinti nevét** viseli (Országos Magyar Királyi Zeneakadémia, Liszt Ferenc Zeneművészeti Főiskola stb.).
- Ha a kezdőévre nincs dokumentált vezető, a játék generált vezetőt állít az intézmény élére, és ezt generált szereplőként jelöli.

### 6.3 Tanszékszerkezet

- A játék tanszékei a kezdőnapon a **kezdőévre dokumentált, szakokhoz köthető szervezeti egységek** (tanszék vagy intézet; ha ilyenből nincs legalább három, akkor a karok). A nevük a forrás szerinti név.
- Az egység típusát (billentyűs, vonós, fúvós, ének, karmester, zeneszerzés, zenetudomány, pedagógia, kamarazene, egyházzene, népzene, jazz, régizene) a program a nevéből és a forrás által megadott szakterületekből állapítja meg, több nyelven. Ha a név több profilt nevez meg, az elsőként megnevezett a fő profil.
- Minden szak ahhoz a dokumentált egységhez kerül, amelyik a saját típusában megnevezi. A műfaji egység (jazz, régizene, egyházzene, népzene) csak a saját műfaját viszi, és más szak nem kerül hozzá.
- Amit a dokumentált szerkezet nem fed le, azt a játék általános (sablon)tanszéke viszi, magyar köznévi névvel; ezek nem dokumentáltak, és a felület így is jelöli őket.
- A sablontanszék **nem előzi meg a dokumentált alapítást**: ha a források szerint a jazz tanszék 1990-ben indult, 1965-ben nincs jazz tanszék.
- A felsőoktatás előtti vagy melletti tagozatok (előkészítő, gyakorlóiskola, továbbképzés, tehetséggondozó intézet) nem tanszékek, oktatóik nem kerülnek a névsorba.
- A túl kicsi dokumentált egység a típusa legnagyobb tanszékébe olvad, a neve a befogadóéval együtt szerepel („Woodwinds / Brass / Timpani and Percussion”).
- A **kar** és a tanszék **részesedése a felvételi helyekből** a játék modelljének fogalma; a Zeneakadémiának például a valóságban nincsenek karai. A dékáni tisztséget ezért a kezdőnapon csak ott tölti be valós személy, ahol a forrás dékánt nevez meg; máshol a szimuláció választással tölti be az első hónapokban.
- **Korlát:** a nem latin betűs (cirill, japán) egységnevekből a játék nem képez tanszéket: Moszkvánál és Tokiónál a tanszékek sablonnevűek, az oktatók a szakterületük szerint kerülnek rájuk. A dokumentált egységek az archívumban eredeti írásmóddal olvashatók.

### 6.4 Tisztségviselők és oktatók

- A kezdőnapon **tisztséget valós személy csak akkor tölt be, ha a forrás a kezdőévre dokumentálja**. A rektorhelyettes a címéből kapja a területét (oktatási, művészeti, nemzetközi); a tanszékvezető csak azt a tanszéket vezeti, amelyik a forrás szerinti nevén szerepel a játékban.
- A betöltetlen tisztségeket a szimuláció tölti be az első hónapokban (ez már szimulált esemény).
- A kancellár, a gazdasági és a könyvtári vezető nem oktató: csak az archívumban szerepel.
- A névsor **tanszékenként a hallgatói arányhoz mért keretig** telik meg dokumentált oktatókkal. Erre azért van szükség, mert a források a híres tanszékeket sokkal bővebben dokumentálják; keret nélkül a kevésbé dokumentált tanszékek oktató nélkül maradnának. A keretből kimaradt dokumentált oktató az archívumban olvasható.
- **Generált oktató csak ott szerepel, ahol a kutatás után sem maradt elég dokumentált személy:** a kevésbé dokumentált tanszékeken és a korai kezdőéveknél. A Zeneakadémia 2026-os kezdő névsorában minden oktató dokumentált.
- Akinek a forrás sem tanszékét, sem a játék szakjaihoz köthető szakterületét nem adja meg (például nyelvtanár), nem kerül a névsorba. A nyugalmazott (emeritus) tanár sem.
- Egy valós személy egyszer szerepel a világban.

### 6.5 Létszám

- A kezdőlétszám **támpontja** a zenei képzés dokumentált teljes hallgatói létszáma. Két támpont között a modell egyenes arányú átmenettel számol; az első előtt és az utolsó után növekedési görbével és korszaktényezővel becsül (a zenei felsőoktatás a 20. században sokszorosára nőtt).
- A **részadat** (csak alapképzés, csak egy tagozat vagy program) nem támpont; a kutatás ezeket megjelöli (`part`). Ahol a forrás két részsort közöl, az összegük **számított értékként** (`derived`) külön sorban szerepel, az összeadandók megnevezésével.
- A **több művészeti ágat tanító intézmények** (Bécs, Salzburg, Juilliard, Párizs, Lipcse, Berlin, Helsinki, Prága, Tokió) összlétszáma nem a zenei képzésé. Ezt a program a zenei képzés arányával számítja át (ahol ugyanarra az időszakra a zenei és az összlétszám is dokumentált, a kettő hányadosával; különben a modell becslésével), és **becsült értékként** jelöli.
- A játék teljesítményokokból a kiemelt (játszott) intézményben legfeljebb 900 hallgatót és 230 oktatót szerepeltet név szerint, a többi intézményben kisebb mintát (36–150 hallgatót, 14–64 oktatót); ahol a létszám ennél nagyobb, egy szereplő több embert képvisel. A dokumentált oktatók közül ezért a nem kiemelt intézményekben csak a tisztségviselők és a legmagasabb beosztásúak kerülnek a névsorba, a többiek az archívumban olvashatók.

### 6.6 Valós személyek játékértékei

- **Életkor:** ha a születési év dokumentált, abból számít; ha nem (a mai oktatói névsorok többsége nem közli), a program a beosztásból becsül, és az adatlapon jelöli („az életkor szimulációs feltevés”).
- **Képességek és ismertség:** a dokumentált pályaadatokból (díjak, vezetői tisztségek, tanári évek, dokumentált tanítványok száma, a Wikidata-elem nyelvi kiadásainak száma) átlátható szabállyal számított modellértékek, semleges oktatói alapszintről. Nem a személy értékelései.
- **Jellem:** minden érték semleges (0,5). A valós személy nem tagja és nem vezetője pedagógiai iskolának a játékban.
- **Szakmai profil:** akiről profilkutatás készült (jelenleg Paul Jacobs, Olivier Latry és a Zeneakadémia tizenegy orgonatanára), annak a tizenöt dimenziós művészeti és pedagógiai profilja a nyilvános megnyilvánulásaiból, rögzített szabállyal számolt becslés; minden érték mellett ott az idézet, a szövegkörnyezet, a forrás és az indoklás. A megalapozott dimenziókban a személy a saját profilja szerint tér el a tanszéke vonalától és szavaz; amiről nincs dokumentált megnyilvánulás, abban ismeretlen az álláspontja, és a műfaji kérdésekben nem szavaz. A játék során az érték legfeljebb 20 ponttal mozdulhat el, a skála közepén nem léphet át, és az elmozdulás a dokumentált értéktől elkülönítve jelenik meg. A részletek: [`SZAKMAI-PROFILOK.md`](SZAKMAI-PROFILOK.md); személyenként: [`kutatas/szakmai-profilok.md`](kutatas/szakmai-profilok.md).
- **Akiről nem készült profil:** a tanszéke vonalán áll és aszerint szavaz; műfaji kérdésben ismeretlen álláspontú.
- Valós személyt nem ér generált botrány, konfliktus vagy haláleset, és két valós személy között a játék nem generál személyes viszonyt.

### 6.7 Módszerek, képzések, partnerek

- A dokumentált pedagógiai módszerek és reformok az intézményhez kötve, forrással szerepelnek az archívumban; a játék módszertani rendszere (benne az IRZ) ettől külön, szimulált tartalom.
- A játék két intézménye közötti dokumentált kétoldalú együttműködés a kezdőnapon partnerségként él.

## 7. Ismert hiányok és korlátok

### 7.1 El nem érhető források

| Forrás | Mi történt | Következmény |
|---|---|---|
| `web.archive.org` (archivált lapok) | a munkakörnyezet hálózati szabályai szerint nem engedélyezhető | a megszűnt vagy átírt hivatalos lapok korábbi állapota nem volt olvasható; a történeti adatok az intézménytörténeti lapokra és lexikonra támaszkodnak |
| Royal Academy of Music (`www.ram.ac.uk`) | minden lap robotellenőrzést ad (HTTP 403); a program ezt nem kerüli meg | hivatalos forrásból nincs adat; a vezetők, a történet, a tanszékek és 123 keltezett tanári állás (1822–2020) lexikonból valók: az intézményi szócikkekből és 124 életrajzi szócikkből, „egy forrás” fokozattal |
| New England Conservatory (`necmusic.edu`) | ugyanez | a mai vezetőség, a tanszékvezetők és az oktatói névsor hiányos; a nyilvántartási adatok az NCES-ből valók |
| HESA (brit felsőoktatási statisztika) | robotellenőrzés | a brit intézmények hivatalos statisztikája hiányzik; az RCM adatai a saját éves jelentéséből valók |
| Hochschulkompass, WHED | robotellenőrzés, illetve tiltás | a német intézmények nyilvántartási adatai hiányoznak |
| `apps.lfze.hu` (a Zeneakadémia dokumentumtára) | a kapcsolat megszakadt | a hatályos szervezeti és működési rend, az alapító okirat és a szervezeti ábra PDF-je nem volt letölthető; a szerkezet a honlap szervezeti lapjairól való |
| szakfolyóiratok, tudományos adatbázisok | nincs engedélyezett gazdagépük | ilyen forrás nincs az adatbázisban |
| a profilkutatás egyes forrásai: `www.gramophone.co.uk`, `www.pauljacobsorgan.com`, `www.huffpost.com`, `van-magazine.com`, `cso.org`, `www.resmusica.com`, `www.francemusique.fr`, `www.franceinfo.fr`, `www.rtbf.be`, `limelight-arts.com.au`, `hvg.hu`, `orszagut.com`, `kultura.hu`, `www.parlando.hu`, `palurjanos.hu` és mások | nem szerepelnek a munkakörnyezet engedélyezett gazdagépei között | az ott megjelent interjúk nincsenek feldolgozva; a profilok „hiányok” listája személyenként megnevezi őket |
| `www.osm.ca`, `journal.juilliard.edu` (öt cikk), `interlude.hk` | robotellenőrzés (HTTP 403), kiszolgálóhiba (HTTP 522), illetve a lap nem tartalmazta az interjú szövegét | ezek a cikkek nincsenek feldolgozva |
| három doktori értekezés és tanulmány PDF-je (`real-phd.mtak.hu`, `mez.egyhazzene.hu`) | meghaladta a letöltő 12 MB-os méretkorlátját | Pétery Dóra és Horváth Márton Levente értekezése, valamint Enyedi Pál egy tanulmánya nincs feldolgozva |

### 7.2 Tartalmi hiányok

- **Történeti oktatói névsorok.** A hivatalos lapok a mai oktatókat sorolják fel; a korábbi évtizedek tanári kara a legtöbb intézménynél csak a neves tanárok lexikonbeli felsorolásából és a Wikidatából ismert. A korai kezdőéveknél ezért több a generált oktató.
- **Megbízások kezdete.** A mai rektorhelyettesek, dékánok és tanszékvezetők megbízásának kezdőnapját a lapok többnyire nem közlik: ezek „2026. decemberi állapot” keltezéssel szerepelnek.
- **Születési évek.** A mai oktatók többségénél nem dokumentált (lásd 6.6).
- **Zenei létszám a vegyes intézményeknél.** Több egyetem csak összlétszámot közöl (Mozarteum, Berlin, Juilliard).
- **Hivatalos vezetői lista.** Több intézmény nem közöl teljes, hivatalos vezetői névsort (Lipcse, Curtis, HAMU, NEC): ott a lista részben lexikonból való, egy forrással.
- **Betöltetlen vezetői évek.** Ahol a források két vezető között nem neveznek meg vezetőt (például a Royal Academy of Musicon William Sterndale Bennett 1875. februári halála és az utód 1876-os hivatalba lépése között), ott a kezdőnapon generált vezető áll.
- **Három bostoni vezető neve** (1958–62, 1962–67, 1977–82) csak cirill betűs forrásból ismert; a latin betűs alak átírás, ezt az adatlap jelzi.
- A Wikidata nyitott végű állításai a lekérdezéskori állapotot tükrözik; ezeket a játék csak ott használja, ahol a kutatási réteg nem ad adatot.

A teljes, intézményenkénti hiánylista a [lefedettségi jelentésben](kutatas/lefedettseg.md) és a játék „Források és hiányok” lapján olvasható.

## 8. Tesztek

A `tests/research.test.ts` ellenőrzi, hogy

- minden adatnak van megnevezett forrása URL-lel és a lekérés napjával, a fokozat megfelel a forrásfajtáknak, és van érvényességi adata;
- az érvényességi szabályok (6.1) a leírtak szerint működnek;
- a kutatott vezetői sor lép a Wikidata-sor helyébe, és a kezdőévekben a dokumentált vezető áll az intézmény élén, a kor szerinti címmel;
- az intézménynév és a tanszékszerkezet korhű (1965-ben nincs jazz tanszék a Zeneakadémián);
- a kezdő névsorban a valós személyek jelleme semleges, nincs forrás nélküli pedagógiai álláspontjuk, a becsült életkor jelölve van, a tanszékvezető csak a dokumentált nevén szereplő tanszéket vezeti, és egyik hallgatót fogadó tanszék sem marad oktató nélkül;
- a részadat nem támpont, a vegyes intézmény összlétszáma átszámítva és becsültként szerepel, a modell átmegy a támpontokon;
- mind a 16 intézmény minden vizsgált kezdőévben felépül.

A szakmai profilok szabályait a `tests/profile.test.ts` ellenőrzi (lásd [`SZAKMAI-PROFILOK.md`](SZAKMAI-PROFILOK.md) 10. pont).

A teljes tesztkészlet eredménye: [`docs/TESZTEREDMENYEK.md`](TESZTEREDMENYEK.md).

## 9. Frissítés

1. A forráslap letöltése: `node tools/research/fetch.mjs <url>`.
2. Az adat felvétele vagy módosítása a `data/research/<intézmény>.json` fájlban (vagy egy `<intézmény>-<rész>.json` részfájlban), idézettel.
3. `npm run research:check -- <fájlazonosító>`: hibaüzenet nélkül kell lefutnia.
4. `npm run research:build`: új index, lefedettségi jelentés és szakmai profiljelentés.
5. `npm test`, `npm run build`.

A mentett játékok a kutatási adatbázis változatát is rögzítik; a kezdő világ mindig az akkori adatbázisból épül, a mentés pedig önmagában teljes.
