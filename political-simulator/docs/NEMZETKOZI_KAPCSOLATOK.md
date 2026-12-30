# Dinamikus nemzetközi kapcsolatok

Ez a modul a diplomáciai szimulációt bővíti: csúcstalálkozók, kereskedelmi megállapodások, diplomáciai viták, nemzetközi szervezetek, uniós döntéshozatal, szankciók, gazdasági válságok, vándorlás és országok közti együttműködések. A cél az volt, hogy egy ország politikai és gazdasági változása más országokban is érezhető legyen, és hogy az események a világ állapotából következzenek, ne véletlenszerű sablonokból.

A kód a `src/diplomacy/` mappában van, a kiinduló tények a `data/intl/` mappában, a felület a `src/ui/s-intl.ts` fájlban, a tesztek a `tests/intl.test.ts` fájlban.

## Mi valós adat, és mi szimuláció

A játék három jelölést használ, minden tétel mellett:

| Jelölés | Jelentése |
|---|---|
| dokumentált | A kezdőnapon érvényes tény, forrással. Ilyen az uniós tagság, a soros elnökségek beosztása, az érvényben lévő szankciós rendszerek, a hatályos és a tárgyalás alatt álló kereskedelmi megállapodások, a tagjelöltek állapota, a csúcsok ismert házigazdái és időpontjai. |
| bizonytalan adat | Dokumentált tétel, amelynek valamelyik részletét a gyűjtés nem tudta megerősíteni, vagy amely általános ismereten alapul. |
| szimuláció | Minden, ami a játszma kezdőnapja után történik: szavazások, új szankciók, viták, válságok, csatlakozások, megállapodások, csúcsok kimenetele. |

A Krónika fül kizárólag szimulált eseményeket tartalmaz. A dokumentált tételek a Szankciók, a Megállapodások és az EU Tanács fülön láthatók, a jelölésükkel együtt.

A nemzetközi szövegek országokról és szervezetekről szólnak („a két kormány”, „a tagállamok”, „a Tanács”). Valós vezető nevében a modul semmit nem állít és semmit nem idéz; ezt teszt ellenőrzi (négy szimulált év összes nemzetközi szövegében egyetlen valós személy neve sem szerepelhet).

### A kiinduló tények forrása és megbízhatósága

A tényeket egy kutatási kör gyűjtötte 2026. december 28-án; az eredménye a `data/intl/source/seed-verified.json` fájlban van, tételenként forráscímmel és állapottal (152 megerősített, 3 javított, 12 meg nem erősített tétel). A játék ebből a `tools/intl/mkseed.py` eszközzel készít tömör adatfájlt (`data/intl/seed.json`).

Fontos korlát: a gyűjtés közben az elsődleges források oldalait (az Európai Unió Tanácsa, az EUR-Lex) nem lehetett megnyitni, ezért a „megerősített” jelölés webes keresési találatok összefoglalóin alapul, nem megnyitott oldalakon. A részletes megjegyzések a `data/intl/source/seed-verified.md` fájlban olvashatók. Ami ebből a játékot érinti:

- Az Oroszország elleni uniós gazdasági szankciók érvényessége a gyűjtés szerint 2026-ban féléves helyett többéves lett; a játék a gyűjtésben szereplő lejárati napokat használja. A 2029. decemberi lejárat pontos napja bizonytalan.
- 2027-ben a gyűjtés szerint nincs NATO-csúcs; a következő házigazda Albánia, időpont nélkül. A játék 2028-ra teszi (modellfeltevés).
- A 2027-es G20-csúcs (Egyesült Királyság) és a COP32 (Addisz-Abeba) időpontja másodlagos forrásból származik: bizonytalan adat.
- Koszovót öt uniós tagállam nem ismeri el (Ciprus, Görögország, Románia, Spanyolország, Szlovákia): ez általános ismeret, a gyűjtés nem ellenőrizte, ezért bizonytalan adatként szerepel.
- A tartós szembenállások rövid listája (például India–Pakisztán, Dél-Korea–Észak-Korea, Egyesült Államok–Irán) szintén általános ismeret, bizonytalan adatként jelölve. Ez csak a kiinduló viszonyszámot módosítja.
- A nettó energiaexportőrök listájának egy része általános ismeret; aktuális rangsort nem sikerült letölteni.
- Az unión kívüli szankcionáló országok közül csak a gyűjtésben megerősítettek szerepelnek.

Amit a gyűjtés nem tudott megerősíteni, abból a játék nem csinál tényt: az ilyen megállapodás „nem hatályos” állapotban indul, az ilyen dátum bizonytalanként van jelölve.

### Határok

A szárazföldi szomszédságot a játék a saját világtérképének topológiájából számolja (`tools/intl/mkborders.py` → `data/intl/borders.json`, 161 ország, 321 határpár). Ez a térkép felbontásától függő közelítés: nagyon rövid határszakaszok hiányozhatnak.

## Az uniós döntéshozatal

- **Szavazási szabályok (dokumentált):** minősített többséghez a tagállamok 55 százaléka kell, amelyek a népesség 65 százalékát képviselik; a blokkoló kisebbséghez legalább négy tagállam szükséges; a tartózkodás a nemek oldalát erősíti. Egyhangúságnál a tartózkodás nem akadály, egyetlen nem szavazat igen.
- **Ügyfajták:** szankció és meghosszabbítása, pénzügyi támogatás megtámadott országnak, kereskedelmi megállapodás, bővítési lépés, többéves pénzügyi keret, menekültügyi szolidaritási mechanizmus, közös energiabeszerzés, pénzügyi mentőcsomag. Hogy melyikhez melyik szabály kell, az a szerződések szerinti rend (a bővítés, a szankció, a pénzügyi támogatás, a pénzügyi keret és a mentőcsomag egyhangú; a kereskedelem, a menekültügy és az energia minősített többségű).
- **A tagállamok álláspontja (modell):** minden tagállamé egy szám, amely a gazdasági érdekéből (kereskedelmi kitettség, energiafüggés, nettó befizetői helyzet), az érintett országgal való viszonyából, a közelségből (szárazföldi szomszéd fenyegetettsége), a kormánya külpolitikai irányából és – Koszovónál – az el nem ismerésből adódik. Az álláspont nem valós kormány nyilatkozata, és a felület ezt ki is írja.
- **Alkuk:** egyhangú döntésnél az enyhén ellenző tagállamok engedmény (mentesség) fejében tartózkodnak; a határozott ellenzők vétóznak.
- **Rutindöntések a hírekben:** a változatlan szintű, ellenszavazat nélküli szankcióhosszabbítás csak az első alkalommal hír, és ugyanazon tagállamok megismételt vétója ugyanarra a bővítési lépésre is csak először. A későbbi alkalmak a Diplomácia oldal naplóiban (EU Tanács, Szankciók) továbbra is megjelennek. (Egy 50 éves próbajátszmában a félévente ismétlődő hosszabbítások miatt a hírcímek 22%-a ismétlődés volt.)
- **A játékos szerepe:** ha a játszott ország uniós tag és a játékos a kormányfő, minden szavazás előtt döntési helyzetet kap (igen, tartózkodás, nem). Egyhangú ügyben a nem vétót jelent, és ennek ára van a többi tagállammal való viszonyban.
- **Európai Tanács:** évente négy rendes ülés (március, június, október, december), a pénzügyi keretről és a csatlakozási szerződésről itt születik döntés. Rendkívüli ülést háború kitörése vagy a keretalku elakadása hív össze.
- **Soros elnökség:** 2030 végéig a dokumentált beosztás; utána a tagállamok körforgása (modellfeltevés, a felület jelöli).
- **Többéves pénzügyi keret:** a javaslat a GNI százalékában; a nettó befizetők kisebbet, a kedvezményezettek nagyobbat akarnak. Minden elbukott forduló után a javaslat félúton közeledik a tagállamok középértékéhez.
- **Bővítés:** kérelmező → tagjelölt → tárgyaló → tag; minden lépcsőhöz egyhangúság kell. A tárgyalások a jelölt felkészültségétől és a tagállamok hozzáállásától függő ütemben haladnak (a teljes folyamat nagyjából egy évtized), a csatlakozási szerződés megerősítése után a belépés a kereskedelmet nyolc év alatt mintegy 25 százalékkal bővíti a többi tagállammal. Az új kormány a jelölt országban felfüggesztheti a folyamatot.
- **Ki kér felvételt:** az az európai állam, amelynek jó a viszonya az Unióval, vagy amelynek a kivitele legalább harmadrészt az Unióba megy (gazdasági ráutaltság). A feltételek teljesülése után a kérelem nem azonnal, hanem hónapok vagy néhány év alatt érkezik meg; a korábban csatlakozást elutasító gazdag országoknál és az Egyesült Királyságnál ehhez tartósan Unió-barát külpolitika is kell.
- **Történelmi kezdőpontok:** a ma tagállamnak számító országok egykori csatlakozási folyamatának dátumai (kérelem, tagjelöltség, tárgyalások megnyitása) nincsenek a gyűjtésben, csak a belépés dokumentált napja (Wikidata). A kiinduló állapot ebből **visszaszámolt becslés, „bizonytalan adat” jelöléssel**: ha a belépés a kezdőnaptól számítva hat éven belül történt, a tárgyalások már folynak (annál előrehaladottabban, minél közelebb volt a belépés), nyolc éven belül az ország tagjelölt, tíz éven belül kérelmező. A belépés napja a játékban nem előre rögzített: a tanácsi szavazások és a jelölt állapota dönti el, ezért eltérhet a valóságostól (a próbákban a 2002-es kezdésből a tíz 2004-es belépő 2006–2007-ben, az 1990-es kezdésből Ausztria, Finnország és Svédország 1999-ben csatlakozott).

## Szankciók

- Három szint: célzott, ágazati, átfogó. Ezek a modell besorolásai, nem jogi kategóriák. A kétoldalú kereskedelem célértéke a szinttől függően 92, 60, illetve 30 százalék; a visszaesés gyors (havonta a különbség 30 százaléka), a helyreállás lassú (havonta 6 százalék).
- Új rendszert kiváltó ok indít: fegyveres támadás vagy erőszakos hatalomváltás. Az Unióban a Tanács szavaz róla; az unión kívüli nagy gazdaságok a saját érdekük és viszonyuk alapján döntenek nemzeti rendszerről.
- Az uniós rendszert rendszeresen meg kell hosszabbítani, egyhangúsággal: egyetlen vétó elég a lejárathoz. Ha a kiváltó ok megszűnt, a rendszer évente egy szinttel enyhül, majd megszűnik.
- A dokumentált rendszerek hatását a kiinduló kereskedelmi adatok már tartalmazzák: a játékban csak a változás hat (szigorítás, enyhítés, megszűnés).
- Energiaexportőr elleni ágazati vagy átfogó szankció a világpiaci energiaárat is emeli, a küldő országokban pedig az importfüggéstől függő energiasokkot okoz.
- **Játékosparancs:** a kormányfő a célország lapján szankciót kezdeményezhet, de csak kiváltó okkal. Uniós tagállamként a javaslat a Tanács elé kerül; unión kívüli országként nemzeti rendszer lép életbe, amelyet később fel is lehet oldani.

## Diplomáciai viták

A vita oka a két ország helyzetéből adódik. A súrlódás öt forrásból áll össze: nagy kétoldalú kereskedelem magas munkanélküliség mellett (védővámok), energiafüggés drága energia idején, nagy vándorlási áramlás, rossz viszony feszült világhelyzetben (határ menti csapatmozgások), ingatag vagy háborúban álló szomszéd (kisebbségi jogok, határ). A véletlen csak azt dönti el, hogy a meglévő súrlódásból mikor lesz nyílt vita. Vita csak szárazföldi szomszédok, jelentős kereskedelmi partnerek és a legnagyobb gazdaságok között alakul ki; törpeállamok között nem.

Fokozatok: jegyzékváltás → a nagykövet hazarendelése → gazdasági ellenlépések. A legtöbb vita az első fokozatban rendeződik; elmérgesedni ott szokott, ahol a viszony eleve rossz. A harmadik fokozat a kétoldalú kereskedelmet 12 százalékkal fogja vissza. Két nagy gazdaság harmadik fokozatú kereskedelmi vitája kereskedelmi háború (22 százalék), amely a világkereskedelmet is lassítja. Uniós tagállam kereskedelmi vitájában az Unió közös kereskedelempolitikája lép, ezért a korlátozás kisebb mértékben a többi tagállamot is érinti.

A játszott ország vitájáról a kormány dönt két körben (csendes rendezés, találkozó, kemény fellépés; majd közvetítés, engedmény, ellenlépés).

## Kereskedelmi megállapodások és együttműködések

- A dokumentált megállapodások (hatályos, ideiglenesen alkalmazott, aláírt, tárgyalás alatt) a kezdőnapon betöltődnek. A hatályosak hatását a kiinduló adatok tartalmazzák.
- Új tárgyalás ott indul, ahol a viszony jó és a kereskedelem jelentős; a haladás a felek kormányának irányától függ, kormányváltás megszakíthatja. Az uniós megállapodásról a Tanács minősített többséggel dönt. A hatályba lépő megállapodás a felek kereskedelmét nyolc év alatt mintegy 20 százalékkal bővíti (modellfeltevés).
- Kétoldalú együttműködési megállapodások (védelem, energiaszállítás, kutatás és technológia, határon átnyúló közlekedés, beruházásvédelem) szomszédok és fő partnerek között jönnek létre, ha a viszony jó; a témát a két ország helyzete adja.
- Együttműködési formátumok (például a visegrádi csoport, a Benelux államok, az északi együttműködés): a tagság dokumentált, az összetartás a tagok viszonyából és kormányaik irányának hasonlóságából számolt érték. Az összehangoltan fellépő formátum tagjai a Tanácsban közelítik az álláspontjukat.

## Csúcstalálkozók

Európai Tanács, G7, G20, NATO, az ENSZ-közgyűlés általános vitája, az ENSZ éghajlat-változási konferenciája, BRICS. Az ismert házigazdák és időpontok dokumentáltak; ahol nincs adat, ott a házigazda a tagok körforgásából, az időpont az ülés szokásos időszakából adódik (a felület mindkettőt jelöli).

A napirend a világ állapotából következik (futó háború, válság, vándorlási nyomás, kereskedelmi háború), az egység mértéke a résztvevők egymás közti viszonyából. A csúcsnak következménye van: a G7 összehangolja a szankciókat, a G20 élénkítésről vagy adósságkönnyítésről dönt és közvetít a kereskedelmi háborúban, a NATO a védelmi kiadásokról, az éghajlati konferencia a tiszta energiára való átállásról, a BRICS a bővítéséről határoz. Rutinülésből nem lesz hír, csak krónikabejegyzés.

## Gazdasági válságok

- **Adósságválság:** akkor indul, amikor egy ország átütemezi az adósságát (ez a gazdasági motor eseménye). A válság a kereskedelmi partnereket a kereslet kiesésén, a sérülékeny – eladósodott, drágán finanszírozott – országokat a kockázati felár emelkedésén át éri el; az euróövezeten belül az átterjedés erősebb. Uniós tagállamnál mentőcsomag kerül a Tanács elé (egyhangúság), máshol valutaalapi jellegű program indul, költségvetési kiigazítással.
- **Világgazdasági visszaesés:** a modell akkor állapítja meg, ha a világ GDP-vel súlyozott növekedése három hónapig a szokásos sáv alsó széle alatt marad. A küszöb a motor saját eloszlásához igazodik, nem valós statisztikához.
- **Energiaár-válság:** ha az ár tartósan a szokásos szint másfél-kétszerese; az Unióban közös beszerzésről szavaz a Tanács.
- **Kereskedelmi háború:** két nagy gazdaság elmérgesedett vitájából.

## Vándorlás és népesedés

A modell a válságok miatti vándorlást követi: háború, az állam összeomlása, erőszakos hatalomváltás, mély visszaesés, tartós munkanélküliség, adósságválság; továbbá az uniós csatlakozás utáni munkavállalást. A szokásos, lassú vándorlás a népesedési modell része volt eddig is.

- A célországokat a közelség, a jövedelemkülönbség, a méret és a kétoldalú viszony súlyozza.
- Egy ország évente legfeljebb a népessége 1 százalékának megfelelő érkezőt fogad be (modellfeltevés); a többiek otthon maradnak.
- Az áramlás megmarad: amennyien elmennek, annyian érkeznek. A népesség mindkét oldalon változik, a fogadó országban rövid távon költség és társadalmi feszültség, hosszabb távon munkaerő-többlet keletkezik; a kibocsátó ország munkaereje csökken.
- Minél többen élnek már külföldön egy országból, annál lassabb a további elvándorlás; ha az ok megszűnik, a kint élők egy része visszatér (havonta a kint élők 2 százaléka, de évente legfeljebb az otthoni népesség 1 százaléka; modellfeltevés).
- A játszott országban a nagy áramlás kormányzati döntést kér (a szám a tényleges áramlás), az Unióban szolidaritási mechanizmusról szavaz a Tanács.

## Hogyan hat egy ország a többire

| Ami történik | Ami következik belőle máshol |
|---|---|
| Háború indul | ENSZ-szavazás (az állandó tagok vétójával), rendkívüli Európai Tanács, uniós és nemzeti szankciók az agresszor ellen, pénzügyi támogatás a megtámadottnak, menekültek a szomszédos országokban, a két fél kereskedelme összeomlik |
| Erőszakos hatalomváltás | célzott szankciók, elvándorlás, a szomszédokkal viták |
| Államcsőd | kockázati felár a sérülékeny országokban, a partnerek kivitele csökken, mentőcsomag vagy hitelprogram |
| Kormányváltás | új külpolitikai irány: a tárgyalás alatt álló megállapodás megszakadhat, a csatlakozási folyamat megállhat, a tanácsi álláspont megváltozik |
| Szankció | a kétoldalú kereskedelem visszaesik (mindkét oldalon kereskedelmi sokk), energiaexportőrnél az energiaár emelkedik |
| Elmérgesedett vita, kereskedelmi háború | a két fél kivitele csökken, a világkereskedelem lassul, uniós tagállamnál a többi tagállam is érintett |
| Uniós csatlakozás | bővülő kereskedelem a tagállamokkal, munkavállalási célú vándorlás a gazdagabb tagállamokba |
| Kereskedelmi megállapodás | bővülő kétoldalú kereskedelem |

A játszott ország ugyanennek a hálónak a része: a partnerei válsága a kivitelén, a szankciók és viták a kereskedelmén, a vándorlás a népességén és a költségvetésén, a tanácsi szavazatai a viszonyain látszanak.

## A felület

A Diplomácia oldalon nyolc új fül van: EU Tanács (napirend a tagállamok várható álláspontjával, szavazások, bővítés, formátumok), Szankciók, Megállapodások, Viták, Csúcsok, Válságok, Vándorlás, Krónika. Az országlapon „Nemzetközi helyzet” szakasz mutatja a csatlakozási állapotot, a szankciókat, a vitákat, a válságokat és a vándorlást; a világhelyzet oldalon a folyamatban lévő gazdasági válságok látszanak. A Meridián TV külpolitikai műsora a nemzetközi napirendet is ismerteti.

## Mentések

A nemzetközi állapot a mentés része (`World.intl`), négy év után nagyjából 60–80 kB. A régebbi mentés, amelyben még nincs ilyen állapot, betölthető: az állapot az első lépésnél jön létre a dokumentált tényekből. A korábbi véletlenszerű uniós csatlakozást a tényleges bővítési folyamat váltja fel.

## Ismert korlátok

- **A viszonyok alapja a szervezeti tagság.** Történelmi szembenállás csak a rövid, bizonytalanként jelölt listán keresztül jelenik meg, és a motor középértékhez húzása miatt mintegy tíz év alatt elhalványul.
- **A tanácsi szavazás szabálya minden kezdőponton a mai:** a kettős többség (a tagállamok 55, a népesség 65 százaléka) 2014 óta érvényes; a korábbi évek súlyozott szavazatait a játék nem modellezi. A soros elnökség a dokumentált beosztás előtti évekre a modell körforgása, a felület így is jelöli.
- **A történelmi kezdőpontokon a világ a mai országokból áll:** a kilencvenes években is külön állam például Szerbia, Montenegró vagy Bosznia-Hercegovina, és kérhetik a felvételüket; az akkori államszövetségek és a délszláv háborúk nincsenek modellezve. A régi kezdőpontokon a szankciók és a megállapodások közül csak az szerepel, amelynek a kezdőnapja a gyűjtésben megvan.
- **A bővítés a valóságosnál gyorsabb:** a hosszú próbajátékokban a 2002-es kezdésből 2027-re 32–34 tagállam lett (a valóságban 27), a mai kezdésből huszonöt év alatt 33–35. A belépések éve és sorrendje nem egyezik a valóságossal.
- **A felkészültség alig különbözteti meg a tagjelölteket:** a motor bizalmi és stabilitási mutatói a legtöbb jelöltnél hasonlók, ezért a bővítés sorrendjét főleg a kiinduló állapot és a tagállamok hozzáállása adja.
- **Néhány ország tartósan a stabilitási mutató alsó határán áll** (a motor korábbi viselkedése): náluk ismétlődik a hatalomváltás, a szankció és az elvándorlás.
- **A tagállamok álláspontja képlet,** nem a valós kormányok ismert álláspontja. Egy valós vétó vagy alku csak akkor áll elő, ha a képlet tényezői is abba az irányba mutatnak.
- **A csúcsok kimenetele összesített érték** (egység, döntés), nem tárgyalási folyamat; az ENSZ Biztonsági Tanácsában csak az állandó tagok vétója számít.
- **A szankciók szintje és a kereskedelmi hatások mértéke modellfeltevés,** nem becslés valós adatokból.
- **A 2026-os fejlemények** a gyűjtés keresési találatain alapulnak; amit nem lehetett megerősíteni, az bizonytalanként szerepel vagy kimaradt.
- **A kutatási kör nem tudott elsődleges forrást megnyitni;** egy második, elsődleges szövegeken végzett ellenőrzés még hátravan.
