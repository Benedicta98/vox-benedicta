# Az Egyesült Államok részletes modellje – leírás játékosoknak

> **Szimuláció.** A modell a 2027. január 1-jei dokumentált állapotból indul. Minden, ami ezután történik, kitalált, akkor is, ha valós tisztségviselőt érint. Az eredmények nem előrejelzések.

A részletes modell az Egyesült Államok politikáját három szinten követi: szövetségi, tagállami és helyi szinten. A felépítését az ARCHITEKTURA.md, a teljes méréseket a TESZTEREDMENYEK.md írja le.

## 1. Mi ez, és miben más, mint a többi ország

A játék a legtöbb országot egy általános országmodell szerint lépteti. Az Egyesült Államoknak is van ilyen általános modulja (lásd ORSZAGMODULOK.md); a részletes modell ennek a politikai részét váltja fel, ha bekapcsolod.

| | Általános országmodul | Részletes modell |
|---|---|---|
| Tagállamok | a területi szint nincs szimulálva | 50 tagállam, a főváros és öt terület, saját kormányzattal és szabályokkal |
| Körzetek | becsült földrajz | 435 kongresszusi, 1958 tagállami felsőházi és 4873 alsóházi körzet |
| Helyi szint | nincs | 3235 megye és megyei szintű egység, 4477 település, 876 iskolakörzet |
| Szenátus a kezdőnapon | az alsóházi arányokból becsült | a dokumentált névsor |
| Alelnök, kormányzók, előválasztások, felelősségre vonás | nincs | van |

Az általános motor viszi tovább az ország gazdaságát, a recessziókat, a diplomáciát, a szankciókat és a rezsimbesorolást. A részletes modell a pártok, az elnök, a két ház és a választási naptár adatait adja át neki, így a világ többi része ezekkel számol.

### Bekapcsolás

1. A kezdőlapon válaszd az **Új játszma** pontot, majd a **Játékmód** lépésben egy módot.
2. Az **Ország és kiindulópont** lépésben válaszd ki a játszott országot.
3. Ugyanitt áll az **Egyesült Államok – részletes modell** szakasz. Ha az Egyesült Államokat választottad, a kapcsoló felirata **Részletes modell bekapcsolása**, és alapból be van kapcsolva. Más országnál **Részletes modell a háttérben**, és alapból ki van kapcsolva. Ha a modell nem érhető el, a szakasz kiírja az okát.

**Kezdőnap.** Egyetlen nap támogatott: **2027. január 1.** Magyarországnál ez a „2027. január – az új ciklus” kiindulópont; a többi magyar kiindulópont más napon kezdődik, ezért ott a modell nem kapcsolható be. A többi ország mindig 2027. január 1-jén indul.

### Régi mentések

- **A modell nélkül indított játszma** változatlanul folytatható, de a modellt utólag nem lehet bekapcsolni benne. Ehhez új játszmát kell indítani.
- **A modellel indított játszma** az amerikai adatcsomag azonosítóját is őrzi. Ha a játék időközben másik adatcsomagot kap, a háttérben futó modell leválik, és az országot az általános modell viszi tovább, változatlan választási naptárral; erről üzenetet kapsz. Ha az Egyesült Államok a játszott ország, a mentés ilyenkor nem folytatható, és ezt hibaüzenet közli.

## 2. Játékmódok

| Mód a kezdőképernyőn | Elérhető, ha te játszod az Egyesült Államokat? | Mit tehetsz |
|---|---|---|
| **Valóságalapú** | igen | saját pálya kitalált szereplővel |
| **Homokozó** | igen | saját pálya, és a világ közvetlen átírása |
| **Megfigyelő** | igen | nézheted, ahogy a világ magától halad; beavatkozás nincs |
| **Alternatív történelem** | nem | a modellnek egyetlen dokumentált kezdőállapota van |

### Saját pálya

Az amerikai játszmában a kezdőképernyő karakter- és pártlépése elmarad. A szereplődet indulás után, az amerikai képernyő **Saját pálya** fülén hozod létre négy lépésben: a szereplő (név, nem, 21–74 éves kor), a tagállam, a párt (vagy **Független**) és a kezdőhely. Vagy átveszel egy testületi helyet, amelynek nincs név szerint nyilvántartott betöltője (a testület pártösszetétele ettől nem változik), vagy elindulsz egy olyan tisztségért, amelyre nyitott a nevezés. A nevezés legfeljebb 14 hónappal a választás előtt nyílik, és az előválasztás előtt zárul.

A pálya alatt beállítod a heti munkamegosztást (**Adománygyűjtés**, **Terepmunka**, **Média**, **Pártmunka**), indulhatsz más tisztségért, visszaléphetsz, visszavonulhatsz és visszatérhetsz, áramlatot választhatsz, pártot válthatsz vagy alapíthatsz. Tisztségviselőként javaslatot nyújthatsz be (90 naponként egyet), elnökként, kormányzóként vagy nagyvárosi polgármesterként napirendi célt tűzhetsz ki; az elnöki és a kormányzói hivatalban te döntesz az aláírásról, a vétóról és a kinevezésekről is. Hogy mikor melyik lépés lehetséges, és ha nem, miért, azt a fül kiírja.

A **Döntésre váró kérdések** szakasz minden tételének van határideje és kiemelt alapértelmezett válasza. Ha nem döntesz, az érvényesül. A játék új kérdésnél és szövetségi választási napon megáll; mindkét megállás kikapcsolható a **Beállítások** között (**Megállás új döntésnél**, **Megállás választásnál**).

### Homokozó

A **Homokozó** fül hét része: **Szabályok**, **Tisztségek**, **Pártok**, **Hangulat**, **Gazdaság**, **Események**, **Felvétel**. Átírhatod a választási és intézményi szabályok nagy részét, kitalált személyt ültethetsz egy helyre, módosíthatod a pártokat és az áramlataikat, eltolhatod a közhangulatot, az elnöki hivatal megítélését és a gazdaság pillanatnyi állapotát. Eseményt is kiválthatsz, például megüresedést, népszámlálást, körzetrajzolást, alkotmányos válságot vagy pártszakadást, és kezdeményezheted egy terület vagy a főváros tagállami felvételét.

A beavatkozás a helyzetet változtatja meg, a következményét nem írja elő: a felvétel például helyi népszavazással és a Kongresszus döntésével megy végig. Az első beavatkozás után a képernyő fejlécében végig ott áll a **Homokozóban módosított világ** jelölés.

A homokozóból sem módosítható: valós személy tisztsége vagy pártja; olyan hely, amelynek a betöltőjéről nincs dokumentált adat; az elnöki és az alelnöki tisztség betöltője; néhány szerkezeti szabály (például a tagállamok száma) és több dátumszabály (például a választás napja).

### Megfigyelő, illetve a háttérben, más ország mellett

**Megfigyelőként** nincs saját szereplőd, és nem avatkozhatsz be. A játék a szövetségi választásoknál áll meg.

**Ha más országot játszol,** a menüben megjelenik az **Egyesült Államok** pont, és minden adatlap, térkép és napló megnézhető. Saját amerikai pálya ilyenkor nem indítható, és a játék nem áll meg az amerikai választásoknál. A **Homokozó** fül csak akkor látszik, ha az egész játszma homokozó módú.

### Valós személyek: mit tesz velük a játék

**Valós személyt a játékos soha nem irányíthat.** A saját szereplőd mindig kitalált, a neve nem lehet valós közszereplőé, és valós személyt csak rendes választáson válthat le a hivatalából.

**A hivatal cselekszik, nem a személy.** Az aláírást, a vétót vagy egy tagállam perét a modell a tisztség döntésének tekinti: a hivatalban lévő párt programjából és a helyzetből számolja, nem a betöltő személyiségéből. A megítélés is az elnöki vagy a kormányzói hivatalé.

Valós személy a szimulációban csak a következő eseményekben szerepel: hivatalban van, újraindul a betöltött tisztségéért, választási eredményt ér el, lejár a megbízatása, semlegesen távozik, vagy a hivatali sorrend szerint utódol. Nem kap botrányt, betegséget, ismertséget, jelölti erőt vagy áramlatot, és egyéni szavazata sem jelenik meg. A választott valós tisztségviselők távozásának esélye csak a kezdőnap óta eltelt évektől függ, személyes jellemzőtől soha. A szimulált elnökválasztások minden jelöltje kitalált, ahogy a kormánytagnak vagy bírónak jelölt új személyek is.

## 3. A képernyők

Ha az Egyesült Államokat játszod, a hazai politika szokásos képernyői (például a párt, a parlament, a tévé és az archívum) helyett az **Egyesült Államok** képernyő nyílik meg. Megmarad mellette a világ, a diplomácia, a kapcsolati háló, az ideológiák és rendszerek képernyője és a beállítások. A külpolitikát az elnök irányítja, te csak figyeled.

### A fülek

| Fül | Mit mutat |
|---|---|
| **Saját pálya** | a szereplőd, a kérdések, a lehetséges lépések, a pálya naplója; csak játszott Egyesült Államoknál, megfigyelőként nem |
| **Homokozó** | a beavatkozások; csak homokozó módban |
| **Térkép** | a térképen kijelölt egység adatlapja és az éppen látható réteg táblázata |
| **Szövetségi** | **Áttekintés**, **Elnök**, **Kongresszus**, **Ügyek**, **Költségvetés**, **Szakpolitika**, **Bíróság**, **Tagállami viszony** |
| **Tagállamok** | rendezhető táblázat, majd tagállamonként: **Áttekintés**, **Törvényhozás**, **Szabályok**, **Közpolitika**, **Pártok**, **Társadalom** |
| **Helyi** | **Megyék**, **Települések**, **Iskolakörzetek**: vezetők, testületek, költségvetési helyzet, helyi népszavazások |
| **Választások** | **Naptár**, **Versenyek**, **Elnökjelölés**, **Elektorok**, **Népszavazások**, **Szimulált eredmények**, **Dokumentált eredmények** |
| **Pártok** | **Pártok**: helyek, irány, áramlatok, tagállami szervezetek; **Pártrendszer**: a pártok tényleges száma, polarizáció, kiválások és egyesülések |
| **Politikusok** | **Tisztségviselők**: keresés és személykártya pályaívvel; **Nemzedékek**: a valós és a kitalált betöltők aránya, életkor, korábbi tisztségek |
| **Intézmények** | **Állapot**, **Szabályok**, **Alkotmány**, **Népszámlálás**, **Változások** |
| **Napló** | az események okokkal és következményekkel, szint, fajta, tagállam, párt, személy és év szerint szűrhetően |
| **Adatok** | a jelölések jelentése, a kezdőállapot rétegei, a modell feltevései és korlátai, a források és licencek |

### A térkép

A térkép az országból indul, és lépésenként mélyebbre vihető:

1. **Ország:** tagállamok, megyék vagy kongresszusi körzetek. Távolról nézve mindig a tagállamok látszanak; a megyékhez és a körzetekhez rá kell nagyítani.
2. **Tagállam:** megyék, kongresszusi, felsőházi és alsóházi körzetek, települések. Csak az a szint választható, amelyből van ott egység: Nebraskának például nincs alsóháza.
3. **Megye vagy körzet**, majd **település.** A település pont a térképen, a mérete a népességet mutatja.

Egy szinttel följebb a térkép gombjával vagy az Escape billentyűvel léphetsz.

A mutatók négy csoportban állnak: **Választások és pártok** (például pártállás, legutóbbi győztes, elnökválasztási eredmény, egy párt támogatottsága), **Tisztségek és kormányzás** (például a kormányzó és a kamarák pártja, szakpolitikai állás), **Népesség** (például létszám, korösszetétel), valamint **Gazdaság és megélhetés** (például jövedelem, munkanélküliség).

Nem minden mutató értelmezett minden szinten. A korábbi elnökválasztások dokumentált eredménye tagállamonként 1976-tól, megyénként 2000-től nézhető meg. Körzetre és településre nincs ilyen réteg.

### Választási éjszaka

A szövetségi választás napján a játék megáll, és a megállító ablak felkínálja a **Választási éjszaka** nézetet; később a **Választások** fül **Szimulált eredmények** részéről is megnyitható. Ez **bemutató, nem szavazatszámlálás**: a motor lezárt, előzetes eredményét nyitja meg egységenként, a képernyőre kiírt sorrendben (alapból a legszorosabb tagállamok a végén; választható a méret, a betűrend és a népszámlálási régió szerinti sorrend is). Nincs „feldolgozottság”, nincs számlálási óra és nincs becslés.

- Öt szakasza van: **Elnök**, **Szenátus**, **Kormányzók**, **Képviselőház**, **Tagállami kamarák**. Félidős évben az elnöki szakasz elmarad.
- Az elektori sáv csak a megnyitott tagállamokból áll össze, és a 270 elérését is csak ezek alapján jelzi. A még meg nem nyitott tagállam semleges színű („még nem nyitottuk meg”).
- A megnyitott tagállam megyéi a tárolt különbségük szerint színeződnek. A vitatott tagállam, az újraszámlálás és a második forduló előtti állás külön jelölést kap; ezeket a bemutató nem dönti el.
- Az **Összevetés** rész a tagállam korábbi elnökválasztásait mutatja 1976-tól: a dokumentált eredmény folytonos, a szimulált szaggatott vonallal és „szimuláció” felirattal.
- Lejátszható, megállítható, lépésenként léptethető és a végére ugrasztható; mozgás nélkül is teljes értékű, és mindenről van táblázat.
- A megállító ablak az eredményt nem árulja el előre: az **Az eredmény röviden** sor egy kattintásra megmutatja, az **Eredmények** gomb pedig a szokásos eredményoldalra visz.

Régebbi választási éjszakák csak részben játszhatók vissza, mert a motor a régi részleteket nem őrzi meg (a hivatalba lépés után a szenátusi és kormányzói versenyekből csak a megmaradt eredmények, egy későbbi választás után a Képviselőházból csak az összesítés). A képernyő ezt minden ilyen helyen kiírja.

### Mit jelentenek a jelölések

Az adatok mellett vagy a szakasz fejlécében jelölés mutatja az eredetet.

| Jelölés | Jelentése |
|---|---|
| **dokumentált** | megnevezett forrásból átvett adat, a forrás minőségével és az adat évével |
| **modellbecslés** | dokumentált adatokból számolt becslés, nem hivatalos érték |
| **modellfeltevés** | a modell saját feltevése, mert nincs rá dokumentált adat, vagy a forrás nem igazolható |
| **szimuláció** | a kezdőnap után a modell számolta; nem tény és nem előrejelzés |
| **nincs dokumentált adat** | nincs megbízható forrás, és becslés sem indokolható; a hely üres marad |

A dokumentált adat is lehet többféle minőségű. Ezt a jelölésben a **hivatalos**, **gondozott gyűjtemény**, **külső becslés**, **harmadlagos forrás**, **nem igazolt** vagy **számított** szó mondja meg.

A tisztségek betöltésénél külön jelölés **a kezdőnap előtt eldőlt**: a 2026-ban már eldőlt, de csak később hatályos változás, például a 2027. január 3-án megalakuló új Kongresszus. A személyek mellett **valós** vagy **kitalált** áll, a fiktív város lakóinál **fiktív**, a saját szereplődnél **te**.

## 4. Hogyan működik a politikai rendszer

### Szövetségi szint

- **Elnökség.** Négyéves ciklus, kormány, elnöki rendeletek, utódlási sorrend. Az új kormánytagokat a Szenátus erősíti meg.
- **Kongresszus.** A javaslatok bizottságon, mindkét házon és az elnöki hivatalon mennek át. A Szenátusban a törvényjavaslatok vitájának lezárásához a kezdőnapon háromötöd kell, az elnöki vétó felülbírálásához mindkét házban kétharmad. Ha a finanszírozási határidőig nincs megállapodás, kormányzati leállás kezdődik; külön határideje van az adósságplafonnak.
- **Felelősségre vonás.** Van ilyen eljárás, de csak kitalált tisztségviselő ellen indulhat.
- **Legfelsőbb Bíróság.** Kilenc bíró. Az ügyek a szimulációból keletkeznek: hatásköri viták, választási szabályok, körzethatárok, elnöki rendeletek. Amíg valós bíró is hivatalban van, a döntés iránya a testület egészére számolt modellérték, szavazatarány nem jelenik meg.

### Tagállami és helyi szint

- A kormányzó és a kamarák viszonya szabja meg, mennyit változhat a tagállam szakpolitikája; a modell ezt tizenkét területen követi, az adózástól az oktatáson át a polgári jogokig. Van vétó, felülbírálás, költségvetés, népszavazás és tagállami alkotmánymódosítás.
- Ugyanannak a pártnak a tagállami szervezetei eltérhetnek az országos párttól, ezért az azonos párt vezette tagállamok is más irányba fejlődhetnek.
- A tagállam perelhet, vagy megtagadhatja a közreműködést egy szövetségi előírás végrehajtásában. Az ilyen vita a Legfelsőbb Bíróság elé kerülhet.
- A megyékben, városokban és iskolakörzetekben is vannak választások, költségvetés és testületek. A legalább százezer lakosú városokat egyenként, a kisebbeket összevontabban számolja a modell.

### Választások

**Naptár.** A Képviselőház minden helyéről kétévente, a Szenátus egy-egy osztályáról kétévente, az elnökről négyévente szavaznak, a november első hétfőjét követő kedden. A tagállami és helyi napok a tagállam saját szabályaiból következnek. Vannak időközi választások, második fordulók és újraszámlálások is.

**Előválasztás és leszámolás.** A tagállamok eltérő szabályait a modell egyenként követi. Néhány példa a kormányzóválasztás kezdőnapi szabályaiból:

| Szabály | Hol |
|---|---|
| közös előválasztás, az első kettő jut tovább | Kalifornia, Washington |
| közös előválasztás, az első négy jut tovább, majd rangsoroló szavazás | Alaszka |
| második forduló, ha senki sem éri el a küszöböt | Georgia, Mississippi |
| közös első forduló, többség híján második forduló | Louisiana |

**Elnökjelölés.** A folyamat a választás előtti év elején indul. A pártok küldötteit tagállami előválasztásokon és jelölőgyűléseken osztják el, a jelöltről a konvenció dönt.

**Elektori kollégium.** 538 elektor, a győzelemhez 270 kell. Maine és Nebraska megoszthatja az elektorait, máshol a tagállami győztes kapja mindet. Ha senkinek nincs többsége, az elnököt a Képviselőház választja, tagállamonként egy szavazattal. Az országos népszavazati megállapodás akkor lép életbe, ha a tagjai az elektorok többségét adják.

**Népszámlálás és körzetek.** Minden 0-ra végződő évben népszámlálás van, először 2030-ban. Ez újraosztja a képviselőházi helyeket, és velük az elektorokat, majd a tagállamok új kongresszusi körzeteket rajzolnak a saját szabályuk szerint: törvényhozással, bizottsággal vagy bírósággal. Az egységes pártirányítású törvényhozás a saját javára rajzol, ezért per indulhat. Évtized közben is lehet újrarajzolás. A tagállami kamarákhoz nem készül új térkép; ott az újrarajzolás csak a körzetek becsült pártállását mozdítja el.

### Pártok és áramlatok

A kezdőnapon a két országos nagy párt mellett a modell kisebb országos pártokat, Puerto Ricó-i pártokat és egy vermonti pártot is nyilvántart. A két nagy párton belül négy-négy áramlat verseng. Az áramlatok neve általános modellnév, valós személy egyikhez sincs besorolva.

**A kétpártrendszer a szabályok következménye, nem rögzített adottság.** Egyfordulós, relatív többségi választáson az esélytelen jelöltek szavazóinak egy része átpártol, ezért a kis pártok nehezen szereznek helyet. Kétfordulós, rangsoroló vagy arányos rendszerben ez a hatás gyenge. Egy áramlat kiválhat és pártot alapíthat, a pártok egyesülhetnek vagy megszűnhetnek; ha a szabályok változnak, a kis pártok esélyei is változnak. A mérések szerint új párt ritkán marad meg tartósan (lásd a 7. szakaszt).

### Politikai pályák

A kitalált politikusok jellemzően helyi vagy tagállami tisztségből jutnak feljebb. Öregszenek, visszavonulnak, meghalnak, választást nyernek és veszítenek. A valós tisztségviselők helyét fokozatosan kitalált utódok veszik át: a kezdőnaptól számított 12. év utáni első ciklusvégen a még hivatalban lévők is távoznak. A bírákra ez a határidő nem vonatkozik.

### Alkotmányos és intézményi változás

A szabályok is változhatnak, de csak rendes eljárásban. A reform iránti nyomás a szimuláció eseményeiből gyűlik, például abból, ha az országos szavazás vesztese nyeri az elnökséget, vagy ha elhúzódik egy leállás. Ebből mozgalom, majd javaslat lehet.

- **Alkotmánymódosítás:** a Kongresszus mindkét házában kétharmad, majd a tagállamok háromnegyede kell hozzá. Tárgya lehet többek között az elnök közvetlen választása, a kongresszusi cikluskorlát vagy a főbírósági megbízatás hossza.
- **Új tagállam:** a főváros vagy egy terület felvételéhez helyi népszavazás és kongresszusi törvény kell.
- **Tagállami választási reform:** törvénnyel vagy népszavazással.
- **Alkotmányos válság** támadhat például eldöntetlen elnökválasztásból, az adósságplafon eléréséből vagy egy bírósági ítélet megtagadásából. Normaszegő lépést a modell valós tisztségviselőnek soha nem tulajdonít.

A kezdőnapi szabályoktól való eltéréseket az **Intézmények** fül **Szabályok** és **Változások** része sorolja fel.

## 5. Az adatok

### Honnan jön a kezdőállapot

Az adatcsomag állapotnapja 2026. december 30. Tizennégy adatfájlból áll, és az **Adatok** fül 306 forrástételt sorol fel kiadóval, licenccel és letöltési nappal. A legfontosabbak:

| Terület | Források |
|---|---|
| Térkép, népesség, társadalmi adatok, települések | U.S. Census Bureau |
| Tagállami gazdaság | U.S. Bureau of Economic Analysis |
| Szövetségi költségvetés | Office of Management and Budget |
| Választási eredmények | MIT Election Data and Science Lab, Federal Election Commission, a Képviselőház hivatala, National Archives |
| Megyei elnökválasztási eredmény, 2020 és 2024 | harmadlagos összeállítás |
| Szövetségi tisztségviselők | unitedstates/congress-legislators, a két ház és a Legfelsőbb Bíróság hivatalos oldalai; részben Wikipédia és Wikidata |
| Tagállami tisztségviselők, polgármesterek | Open States, National Governors Association, Wikipédia, Wikidata |
| Szabályok | National Archives, The Council of State Governments; sok tagállami szabálynál Wikipédia |

A 2026-os eredmények és a tagállami, helyi tisztségviselők forrása többnyire harmadlagos, és egyes 2026-os eredmények az állapotnapon még nem voltak hitelesítve. Az ADATFORRASOK.md a játék többi adatának forrásait írja le; az amerikai adatcsomagét az **Adatok** fül.

### Tény, becslés és esemény szétválasztása

- Az értékek eredetét a 3. szakaszban leírt jelölések mutatják. Az első szimulált változás leveszi a **dokumentált** jelölést.
- A valódi választások a **Dokumentált eredmények**, a játékbeliek a **Szimulált eredmények** alfülön vannak. A szimuláció a dokumentált eredményeket nem módosítja.
- A napló minden bejegyzése megmondja a forrását: dokumentált kezdőállapot, a kezdőnap előtt eldőlt változás, szimulált esemény vagy a játékos beavatkozása.

### Ami nincs az adatokban

- **Helyi tisztségviselők névsora:** városi tanácstagok, megyei testületek, seriffek, ügyészek, iskolaszéki tagok. A helyükön „nincs dokumentált adat” áll, az első szimulált választás után kitalált személyek töltik be őket. A testületek létszáma is feltevés.
- **Számos tagállami törvényhozó neve:** ahol csak a választás előtti névsor volt elérhető, ott a pártösszetétel dokumentált, a helyenkénti párt becsült.
- **Hivatalos pártállás a megyénél kisebb egységekre:** a körzetek, települések és iskolakörzetek pártállása becslés.
- **A szövetségi szakpolitikai állás** és a szövetségi–tagállami hatásköri egyensúly kezdőértéke feltevés; a tagállamoké becslés.
- **Egyéni szavazatok:** a kongresszusi szavazások csoportonként összevonva állnak.
- **Tagállami bírák név szerint, tagállami bizottságok és egyedi törvényjavaslatok:** a tagállami legfelsőbb bíróságoknak csak az összetételét követi a modell.

## 6. Választható modul: a fiktív város

A részletes modellhez a kezdőképernyőn külön bekapcsolható egy kitalált kisváros, amely egy valós megyében él, és saját fület kap. Két szereposztása van: a Riverdale nem hivatalos rajongói modul, a Kestrel Ford a játékhoz írt önálló város; a részletes leírás a [RIVERDALE_MODUL.md](RIVERDALE_MODUL.md) fájlban van.

## 7. Mért viselkedés és ismert korlátok

Az itteni számok a TESZTEREDMENYEK.md fájlból valók. **Szimulációk eredményei, nem előrejelzések**: azt mutatják, hogyan viselkedik a modell, nem azt, hogy mi fog történni. A sávok a mérőkörnyezet 100 éves sorozatára készültek.

### Hosszú futások

25 futás, 1075 szimulált év a világmotor valódi napi lépésével. „H”: a modell a háttérben fut, magyar szemszögből; „A”: amerikai megfigyelő játszma; „A+F”: amerikai játszma a fiktív várossal.

| Mutató | 6 × 25 év, H | 6 × 25 év, A | 3 × 50 év, H | 3 × 50 év, A | 2 × 100 év, H | 2 × 100 év, A | 3 × 25 év, A+F |
|---|---|---|---|---|---|---|---|
| Kimaradt törvényes szövetségi választás / összes | 0 / 72 | 0 / 72 | 0 / 75 | 0 / 75 | 0 / 100 | 0 / 100 | 0 / 36 |
| Képviselők újraválasztása (indulók; sáv 90–97%) | 93,2% | 92,8% | 92,5% | 93,2% | 92,9% | 92,4% | 93,1% |
| Nyitott képviselőházi helyek (sáv 8–14%) | 15,2% | 15,5% | 13,8% | 13,8% | 13,1% | 13,0% | 15,6% |
| Szenátorok újraválasztása (indulók; sáv 80–90%) | 84,5% | 85,7% | 83,9% | 83,4% | 84,9% | 84,1% | 85,6% |
| Az elnöki tisztség pártváltása (választásonként) | 57% | 50% | 45% | 48% | 44% | 42% | 80% |
| Pártok effektív száma a Képviselőházban: szavazatok / helyek | 2,05 / 1,96 | 2,05 / 1,98 | 2,08 / 1,90 | 2,08 / 1,94 | 2,14 / 1,96 | 2,19 / 1,97 | 2,06 / 1,98 |
| Teljes létszámú hónapok aránya a Legfelsőbb Bíróságon (sáv ≥ 85%) | 84,7% | 85,1% | 86,0% | 83,3% | 85,9% | 89,0% | 86,8% |

2043-ban a követett tisztségekben már egyetlen sorozatban sem volt valós személy (0,0%).

**Ami a sávján kívül van vagy gyengébb:**

- a nyitott képviselőházi helyek aránya a 25 éves sorozatokban 15,2–15,6%, mert az első 12–16 évben távoznak a dokumentált képviselők;
- a Legfelsőbb Bíróság teljes létszámú hónapjai két sorozatban kevéssel a határ alatt maradnak (83,3% és 84,7%);
- a két 100 éves sorozat mindegyikében a két világ egyikében megerősítettek egy alkotmánymódosítást (a sáv a magok legfeljebb 35%-a); két mag ennek megítéléséhez kevés;
- harmadik párt 24 százéves laborfutásból kettőben maradt meg tartósan, a megosztott szavazás aránya 15% körüli, a vétók felülbírálása ritka.

### Gépigény

- Az amerikai modell költsége egy szimulált évre (három mag mediánja): 283 / 276 / 295 ms.
- A világ processzorideje a modellel és nélküle (arány): 1,53–1,62.
- Az óra költsége a legnagyobb sebességen, szimulált naponként: magyar játszma 1,68 → 2,46 ms (1,46-szoros), amerikai játszma 1,58 → 1,76 ms.
- A modell mérete a mentésben (50 év legnagyobb értéke): 1,63 MB; a teljes mentés 25 év után, modell nélkül → modellel: 9,33 → 10,58 millió karakter.

A mérések terhelt gépen készültek; üres gépen mért időadat nincs. Háttérben az amerikai modell a teljes világ léptetéséhez adódik hozzá, ezért ott kapcsold be, ahol valóban nézni is akarod. A modell állapota egy 100 éves játszmában a saját korlátjának 99,5%-áig jutott: a korlát tart, de tartalék alig van.

### Ismert korlátok

- **Egyetlen kezdőnap.** Történelmi amerikai kezdőév még nem indítható.
- **Nincs televíziós műsor és 3D-jelenet** a részletes modellhez. A választási éjszaka saját, kétdimenziós bemutató (lásd a 3. szakaszt); régebbi választásoknál csak részben játszható vissza.
- **Két államadósság-adat van:** a részletes modell szövetségi költségvetéséé és az általános gazdasági modellé. A kettő nincs egyesítve.
- **Két népességadat van:** az országlapon 341,8, az amerikai képernyőn 345,8 millió, mert az utóbbi a lakott területeket is tartalmazza. A két adat külön változik.
- **A kongresszusi vezetők** nem szerepelnek a világ politikuslistájában, csak az elnök.
- **Ritkuló előzmények.** A napló és a régi választási eredmények egy része idővel kikerül. A homokozó beavatkozásai mintegy két év után eltűnhetnek a naplóból; a módosított világ jelölése megmarad.
- **Kimaradó megállások.** Elvesztett előválasztásnál és helyi választási eredménynél a játék nem áll meg. Ha a választási megállást kikapcsolod, a választás napján érkező kérdés a határidejéig észrevétlen maradhat.
- **Körzetrajzolás.** A rajzoló a kisebbségi választókra vonatkozó szövetségi előírásokat nem veszi figyelembe, és minden bizottságot pártsemlegesnek tekint.
- **Böngészőben végig nem játszott helyzetek:** többek között a végigvitt elnökjelöltség, a saját szereplő halála, a pártváltás és a pártalapítás a pályán. Ezeket automatikus tesztek fedik le.

## 8. Gyakori kérdések

**Lehetek az Egyesült Államok elnöke?**
Igen, kitalált szereplővel. Párttagként, a párt jelölési folyamatában indulhatsz, és a választás évében legalább a 35. évedet kell betöltened. Függetlenként elnökjelöltség nem érhető el, és rögtön elnökként sem lehet kezdeni.

**Irányíthatok valós politikust?**
Nem, egyik módban sem. A homokozó sem ültethet át valós személyt, és nem üresítheti meg a tisztségét. A szimulált elnökválasztásokon valós személy nem is indul.

**Megjósolja a játék a következő választást?**
Nem. A modell a dokumentált kezdőállapotból, becslésekből és feltevésekből számol egy lehetséges folytatást. Más világmaggal más eredmény jön ki.

**Miért áll ennyi helyen „nincs dokumentált adat”?**
Azért, mert nem volt megbízható forrás, és a játék ilyenkor nem talál ki nevet vagy pártot. A helyi tisztségeknél ez az első szimulált választásokkal fokozatosan megszűnik.

**Bekapcsolhatom a modellt egy már futó játszmában?**
Nem, csak új játszma indításakor.

**Kialakulhat erős harmadik párt?**
Igen, de ritka, és a választási szabályoktól is függ. Ha ezt szeretnéd kipróbálni, homokozó módban átírhatod a szabályokat, vagy új pártot alapíthatsz.

**Lassítja a játékot?**
Igen. A háttérben futó modellel a világ léptetése nagyjából másfélszer annyi ideig tart; ha az Egyesült Államokat játszod, a mért különbség kisebb. A mentés is nagyobb. Ha más országot játszol, és nem érdekel az amerikai politika részletesen, hagyd kikapcsolva.
