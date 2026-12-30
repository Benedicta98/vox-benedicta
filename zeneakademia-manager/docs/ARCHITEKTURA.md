# Architektúra

A Zeneakadémia Manager a Global Political Simulator 2.0 felépítését követi: a világ egyetlen egyszerű JSON-állapot, amelyet két belépési pont módosít, a szimuláció pedig semmit sem tud a megjelenítésről. A két játék közös részeit és érintkezési pontjait az [INTEGRACIO.md](INTEGRACIO.md) írja le; ez a dokumentum a zenei világ saját felépítését.

## Alapelvek

- **Egy állapot.** A teljes világ az `MWorld` (`src/sim/types.ts`): menthető, betölthető, elágaztatható. Nincs benne függvény, osztálypéldány, `NaN`.
- **Két belépési pont.** `tick(m)` egy napot léptet; `exec(m, parancs)` a játékos döntését hajtja végre. A felület csak ezeket hívja.
- **Determinizmus.** Azonos magból azonos világ lesz. Minden alrendszernek saját, a mentésben tárolt véletlenfolyama van, a számítás a közös motor platformfüggetlen matematikájával történik.
- **A szimuláció nem tud a külvilágról.** Sem a felületről, sem a politikai szimulátorról: a környezetet egyetlen adatszerkezeten (`Ctx`) keresztül kapja.
- **Dokumentált, becsült és szimulált külön.** A valós adatbázis (`data/`) csak olvasható; a szimuláció a kezdőnapon másolatot készít belőle, és soha nem írja vissza. A `q` mező jelöli a dokumentált valós személyt és intézményt. A dokumentált adatból szabállyal számított értékek (kezdőlétszám, becsült életkor, képességek) modellértékek, és a felület így jelöli őket. A három réteg elkülönítését a [KUTATAS.md](KUTATAS.md) írja le.
- **Forrásrangsor.** A dokumentált adatok elsődleges rétege a többforrású kutatás (`data/research/`): hivatalos forrás → több független forrás → egy forrás. A Wikidata-alapú adatbázis (`data/people/`) ott ad adatot, ahol a kutatás nem talált forrást.
- **A napsorszám negatív lehet.** A nap az 1970. január 1. óta eltelt napok száma, 1970 előtt negatív: sehol nem szolgál igaz–hamis jelzőként.

## Mappák

```
zeneakademia-manager/
  data/            a valós adatbázis (csak dokumentált tény)
    research/      a többforrású kutatás: intézményenként kézzel összeállított, forrásolt adatfájlok (<id>.json, <id>-<rész>.json) és a belőlük épített index.json
    people/        lfze.json, intl.json – személyek (Wikidata; kiegészítő réteg)
    inst/          institutions.json – a tizenhat intézmény törzsadatai
    ctx/           vdem-mini.json – autonómia- és szabadságmutatók (V-Dem)
  src/
    engine/        a közös motor homlokzata (a GPS alaprétege)
    data/research.ts  a kutatási réteg olvasása: érvényesség a kezdőévben, korhű név, vezető, cím, szerkezet, a létszám támpontjai
    data/db.ts     a két réteg egyesítése a forrásrangsor szerint: ki tanított, ki tanult, ki vezetett hol és mikor
    sim/           a szimuláció (lásd lent)
    link/gps.ts    összekapcsolás a politikai szimulátor világával
    save/store.ts  mentés: IndexedDB, tömörítés, kivitel és behozatal
    ui/            a felület: tiszta függvények az állapotból a virtuális DOM-ba
    app/           belépési pontok: önálló (main.ts) és összekapcsolt (main-linked.ts)
  tools/           build, hosszú futás, adatépítés
    research/      letöltő (fetch.mjs), idézetellenőrző (check.mjs), indexépítő (build.mjs), a szakmai profilok számítási szabálya (profil.mjs), a fájlformátum leírása (UTMUTATO.md)
  tests/           48 teszt
  docs/            dokumentáció és a hosszú futások jelentései
```

## A szimuláció moduljai (`src/sim`)

| Fájl | Feladat |
|---|---|
| `types.ts` | a világállapot típusai |
| `dims.ts` | közös fogalmak: a pedagógiai tér tíz dimenziója, kilenc képesség, hat jellemvonás, nyolc stílus, kilenc tantervi terület, szakok, tanszékek, tizennégy pálya |
| `core.ts` | véletlenfolyamok, azonosítók, krónika, személyek és intézmények elérése, viszonyok |
| `newgame.ts` | új világ felépítése egy kezdőévre |
| `inst.ts` | intézmények felépítése a kezdőnapra: dokumentált vezető, oktatók, egykori hallgatók, és a modell kiinduló értékei |
| `people.ts` | generált hallgatók és oktatók létrehozása; valós személyek felvétele (semleges jellemvonásokkal) |
| `names.ts` | kitalált nevek kultúrkörönként; valós személy névalakja ki van zárva |
| `context.ts` | országkörnyezet: önálló módban saját modell lépteti |
| `edu.ts` | tanárválasztás, havi fejlődés, vizsgák, diplomakoncert, továbbtanulás, felvételi |
| `methods.ts` | tanítási módszerek: hely a pedagógiai térben, ebből számolt hatás; saját módszer |
| `staff.ts` | az oktatói kar éves élete: nyugdíj, előléptetés, távozás, átigazolás, felvétel, módszerválasztás, pedagógiai iskolák |
| `profile.ts` | az intézményi és tanszéki pedagógiai profil számítása; egy javaslat iránya |
| `adims.ts` | a szakmai profil tizenöt dimenziója; a profil vetítése a pedagógiai térbe; műfaji kérdések és a hozzájuk tartozó dimenziók; a korszak elfogadott műsorarányai; szakmai közelség; a generált szereplők profilja; a szimulált elmozdulás korlátai |
| `prof.ts` | a kutatott (dokumentált) profil átvétele a világba, csak a megalapozott dimenziókkal; a szimulált állapot éves elmozdulása; a szereplők és az intézmény nézete egy műfaji kérdésben; a régi mentések kiegészítése |
| `gov.ts` | szenátus, javaslatok és szavazás (műfaji kérdésben az ismeretlen álláspontú nem szavaz), műsorpolitika, műfaji javaslatok, rektorválasztás, dékánok, tanszékvezetők, tanszékek alapítása, összevonása, megszüntetése |
| `finance.ts` | bevételek, kiadások, vagyon, beruházások, megszorítás, fizetésképtelenség |
| `arts.ts` | hangversenyek, új művek, együttesek, versenyek, mesterkurzusok, repertoártrend, műsorszerkezet, műfajközi estek |
| `intl.ts` | presztízs és rangsor, partnerségek, részképzés, mobilitás, országos visszahatás |
| `career.ts` | a végzettek életpályái tizennégy pályán |
| `events.ts` | eseményszálak: esély, indulás, döntés, következmény |
| `player.ts` | a játékos: szerepek, parancsok, pályázatok, javaslatok, saját módszer; a megfigyelő mód be- és kikapcsolása, a karakter elengedése, belépés játék közben, generált szereplő átvétele |
| `sandbox.ts` | homokozó: a szabályos utat megkerülő beavatkozások parancsai és a homokozó-ág; csak homokozó-világban hajthatók végre, és mind a krónikába kerül (lásd [HOMOKOZO.md](HOMOKOZO.md)) |
| `found.ts` | intézményalapítás; a kiemelt intézmény váltása |
| `series.ts` | évenkénti idősorok |
| `tick.ts` | a léptető |

## A léptetés rendje

Egy `tick` egy nap. A legtöbb nap csendes (lejáró szavazások, esedékes választások); a munka nagy része a hónap első napján és a tanév rögzített napjain történik. A tanévrend egységes modellnaptár.

| Nap | Mi történik |
|---|---|
| minden nap | lejáró javaslatok szavazása, esedékes választások |
| a hónap 1. napja | környezet (önálló módban), a hallgatók havi fejlődése, pénzügyek, művészeti élet (műfajközi estek is), vezetői és műfaji javaslatok, partnerségek, eseményszálak, pályák |
| január 20. | félévi vizsgák |
| június 15. | év végi vizsgák |
| június 30. | diplomakoncertek, pályakezdés |
| július 10. | felvételi |
| augusztus 20. | az oktatói kar éves mozgásai, a szakmai profilok éves elmozdulása, szerkezeti javaslatok |
| augusztus 31. | költségvetési évzárás, idősorok |
| szeptember 1. | tanévkezdés: tanárválasztás, részképzés, repertoártrend |
| október 15. | nemzetközi versenyek |
| november 15. | rangsor, országos visszahatás |

## A modell fő szabályai

**Szereplők.** Minden szereplőnek kilenc képessége van (technika, zenei képesség, művészi intelligencia, kreativitás, elmélet, kamarazene, pedagógiai készség, vezetői képesség, szakmai kapcsolatok) és hat jellemvonása (szakmai ambíció, innovációs hajlandóság, hagyománytisztelet, együttműködési készség, szorgalom, terhelhetőség). A generált oktatónak saját helye van a tízdimenziós pedagógiai térben, repertoárízlése nyolc stílusra, és személyes viszonyai (mester és tanítvány, szövetség, vetélkedés).

**Pedagógiai tér.** Tíz dimenzió, 0 és 1 között: négy irány-tengely (repertoár, tanítási mód, tanár és hallgató viszonya, alkotás) és hat működési jellemző (pályakép, szelektivitás, nyitottság, technológia, reformkészség, kollegialitás). Az intézmény profilja két forrásból áll össze: az oktatók befolyással súlyozott álláspontjából és a hatályos szabályokból (tanterv, felvételi, vizsgarend, módszerek). Az oktatók hasonló álláspontjuk szerint pedagógiai iskolákba tömörülnek; az iskola a szenátusban együtt szavaz, vezetője rektorjelölt lehet, és ha a szabályok messze állnak tőle, reformmozgalmat indít.

**Fejlődés.** A hallgató havi fejlődését a tanterv kreditarányai, a tanár felkészültsége és terhelése, a tanítási módszer, a gyakorlótermek és hangszerek, a hallgató adottsága, szorgalma és közérzete együtt adják. Egy reform ezeken a csatornákon hat: a tanterv átsúlyozása más képességet épít, a keretszám emelése a tanárok terhelését növeli, az igényes módszer felkészületlen tanár kezében rosszabbul teljesít.

**Módszerek.** Egy módszert a pedagógiai térben elfoglalt helye ír le; a képességekre gyakorolt hatása ebből egyetlen képlettel számolódik. A játékos saját módszere ezért ugyanazokkal a cserearányokkal dolgozik, mint a beépítettek: ami az alkotásnak és a sokoldalúságnak kedvez, az a technikai gyakorlásból vesz el időt, és fordítva. Az IRZ (egy mű, négy nézőpont: játszom, megírom, rögtönzöm, hallom) akkor hozza a többletét, ha a tanterv mind a négy nézőpontnak helyet ad, és ha a tanár felkészült rá. A módszerek korhoz kötöttek: 1875-ben csak a mesteriskola létezik.

**Döntések.** Három szint: a rektor saját hatáskörben dönt a bérszintről, a tandíjról, az ösztöndíjról, a szabad keret elosztásáról, a beruházásokról és a mesterkurzusokról; a tanszék a saját tantervi súlyairól és módszeréről; minden más (tanterv, felvételi, vizsgarend, módszerek bevezetése, tanszékek alapítása és megszüntetése, partnerségek, a vezetői ciklus hossza) a szenátus elé kerül. A szavazó aszerint dönt, hogy a változás a saját álláspontja felé viszi-e az intézményt, mibe kerül, kit érint, és ki terjesztette elő. A szenátus tagjai hivatalból a vezetők (rektor, rektorhelyettesek, dékánok, tanszékvezetők), mellettük választott oktatók és hallgatói küldöttek; a testület háromévente újul meg, a végzett küldöttek helye évközben betöltődik. A rektort a szenátus választja, több fordulóban; alacsony autonómiájú környezetben a fenntartó felülbírálhatja a választást.

**Szakmai profil.** A pedagógiai tér mellett minden oktatónak tizenöt dimenziós művészeti és pedagógiai profilja van (`p.ap`): nyolc dimenzió a tanításról és az előadói felfogásról, hét a műfajokról és a közönségről. A generált oktatóé a jelleméből, az álláspontjából és a születési évéből képzett érték. A valós oktatóé a kutatott, nyilvános megnyilvánulásokból rögzített szabállyal számolt becslés, és csak a megalapozott dimenziókat tartalmazza; a többi `null`, vagyis ismeretlen. A profil eltéríti a valós oktatót a tanszéke vonalától, alakítja a repertoárját, a szakmai viszonyait és az elégedettségét, és eldönti, hogyan szavaz a műfaji kérdésekben. A részletek: [SZAKMAI-PROFILOK.md](SZAKMAI-PROFILOK.md).

**Műfaji kérdések.** A műsorpolitika (`pol.rep`: a filmzene és a populáris művek aránya, a műfajközi projektek támogatása) és a könnyűzenei, filmzenei tanszék alapítása a szenátus elé tartozik. A javaslatot olyan szenátor terjeszti elő, akinek a kérdésről ismert álláspontja van; akinek nincs, az nem szavaz, és a szükséges támogatás alapjába sem számít bele. A műsorarány növeli a közönséget; ha meghaladja a korszak szakmai közegében elfogadott arányt, a presztízs romlik.

**Pénzügyek.** Minden összeg millió helyi pénznem, a kezdőév árszintjén. Bevétel: állami finanszírozás, tandíj, az alapítványi vagyon hozama, magántámogatók, koncertbevétel, pályázatok. Kiadás: bérek, üzemeltetés, ösztöndíjak, a szabad keret hat sora, beruházások, kamat. Tartós hiány megszorításhoz, három év fizetésképtelenség az intézmény megszűnéséhez vezet.

**Pályák.** Tizennégy pálya, mindegyiknek saját sikermércéje: a szólistáé a technika, a zeneiség és az ismertség, a tanáré a pedagógiai készség, a kamarazenészé az együttjáték, a zeneszerzőé a kreativitás, a közösségi zenészé az együttműködés. A pálya menet közben váltható.

**Képviseleti súly.** A kiemelt intézményben minden hallgató és oktató külön szereplő. A többi intézményben kevesebb szereplő él, és mindegyik több tényleges főt képvisel (`ws`, `wt`). Ha a játékos intézményt vált vagy újat alapít, a kiemelés vele megy.

## Valós személyek

A szabályok egy helyen, a `src/sim/people.ts` és a `src/data/db.ts` fájlban vannak, és a `tests/real.test.ts` ellenőrzi őket.

- A jellemvonások semlegesek (0,5). Akiről nem készült profilkutatás, annak nincs saját álláspontja: a tanszéke vonalán áll és aszerint szavaz, műfaji kérdésben pedig ismeretlen álláspontú, ezért nem szavaz.
- Akiről profilkutatás készült, annak a szakmai profilja a dokumentált megnyilvánulásaiból számolt becslés (`src/sim/prof.ts`, `docAp`): csak a megalapozott dimenziók kerülnek a világba, a többi ismeretlen marad. A szimulált állapot évente legfeljebb kissé mozdul, a dokumentált becsléstől legfeljebb 20 ponttal térhet el, és a skála közepén nem léphet át; ismeretlen dimenzióból a szimuláció nem csinál ismertet. A kutatási adatot a játék soha nem írja felül. Ezt a `tests/profile.test.ts` és a hosszú futások egy ellenőrzése vizsgálja.
- Tanítási módszert a program valós személyhez a tanszéke többségi gyakorlata szerint rendel; egyetlen kivétel a historikus előadói gyakorlat, ha a személy erre vonatkozó dokumentált értéke legalább 70.
- A képességek az egyetemi oktató szakmai alapszintjéről indulnak, vagyis önmagukban nem minősítenek. Az ismertség a dokumentált pályából (díjak, tisztségek, tanítványok) számolódik; a pedagógiai készség a dokumentált tanítás éveivel és a dokumentált tanítványok számával, a vezetői képesség a dokumentált vezetői tisztségekkel nő. Ezek játékparaméterek, nem a személyről szóló állítások.
- Nincs hozzájuk rendelt haláleset, botrány, fegyelmi ügy, személyes konfliktus; két valós személy között nincs személyes viszony.
- Pedagógiai iskolának nem tagjai és nem vezetői. Javaslatot hivatalból (rektorként) terjesztenek elő, valamint akkor, ha szenátorok, és a profiljukból legalább három dimenzió megalapozott; a javaslat és a szavazat szimulált esemény, az indoklása semleges leírás, kitalált idézet nélkül.
- A kezdőnapon tisztséget csak az kap, akinek a megbízatását a forrás a kezdőévre megnevezi (rektor, rektorhelyettes, dékán, tanszékvezető). Napra pontos kezdetű megbízatás csak akkor számít, ha a kezdőnapig (szeptember 1.) megkezdődött. A kutatási réteg nyitott végű vezetői sora a következő dokumentált vezetőig érvényes, a tisztségviselői sor legfeljebb négy évig; a Wikidata záró dátum nélküli vezetői adatát a játék legfeljebb nyolc évig fogadja el. Ahol nincs érvényes dokumentált vezető, generált vezető áll az intézmény élén, és a felület ezt megmondja.
- A tanszékvezető csak azt a tanszéket vezeti, amelyik a forrás szerinti nevén szerepel a játékban; a betöltetlen tisztségeket a szimuláció tölti be az első hónapokban.
- Akinek a születési éve nem dokumentált, annak az életkora a beosztásából becsült modellérték (`ageEst`), az adatlapon jelölve.
- A kezdőnap után a pályájuk a szimulációé: megválaszthatják őket, átigazolhatnak, nyugdíjba mehetnek. Ezek szimulált események, a felület így is jelöli őket.

## A felület (`src/ui`)

A képernyők tiszta függvények: az `App` állapotából virtuális DOM-fát adnak, böngésző nélkül is felépíthetők (`tests/ui.test.ts`). Tizenkét fő képernyő van négy csoportban, továbbá a játékos pályája, a homokozó, a mentések és a beállítások.

| Csoport | Képernyők |
|---|---|
| Intézmény | Intézményi áttekintés, Tanszékek, Oktatók, Hallgatók |
| Működés | Szenátus, Tantervek, Művészeti élet, Pénzügyek, Infrastruktúra |
| Világ | Nemzetközi kapcsolatok, Pedagógiai térkép, Történelmi archívum |
| Játék | Pályám (megfigyelőként: Megfigyelő mód), Homokozó, Mentések, Beállítások |

Három elrendezés: asztali (oldalsó menü), táblagép (ikonsáv, 1180 képpont alatt), mobil (alsó fülsor és teljes képernyős részletlap, 760 képpont alatt). Világos és sötét téma.

A felső sáv szem ikonja a megfigyelő módot kapcsolja. A felület három dolgot különböztet meg: a karaktert, akit a játékos éppen maga irányít (`a.me`, csak játék módban); a karaktert, aki megvan, akár a gép viszi (`a.char`); és azt, hogy a nézőpont szabad-e (`a.free`). Homokozó-világban a „közvetlen szerkesztés” kapcsoló (`a.direct`) a javaslattevő űrlapokat azonnali életbe léptetésre váltja; ez a felület beállítása, a világ állapotának nem része.

A személyi lap három doboza mindig külön mutatja a dokumentált pályát (forrással), a szimulációbeli állapotot és a játékértékeket.

## Mentés

A mentés a világállapot JSON-ja, tömörítve, a böngésző IndexedDB-tárában; tanévváltáskor automatikus mentés készül. Szöveges fájlba kivihető és onnan behozható. Az összekapcsolt mentés a két világállapotot egymás mellett tartalmazza. A mentés rögzíti az adatbázis változatát (`dataVersion`).

Egy ötvenéves világ mentése 8 MB körüli (tömörítés előtt).
