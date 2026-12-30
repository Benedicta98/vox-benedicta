# Integrációs felület: a közös motor és a két játék

Ez a dokumentum azt rögzíti, mi közös a Global Political Simulator 2.0 (a továbbiakban GPS) és a Zeneakadémia Manager (ZM) között, mi nem, és hol érintkezik a két játék.

Az alapszabály: **a ZM a GPS forrását csak olvassa.** A `political-simulator/` mappában egyetlen fájl sem változott; a GPS a ZM nélkül ugyanúgy fordul, tesztelhető és játszható, mint korábban. A ZM a GPS-ből három, egy-egy fájlba gyűjtött ponton importál, máshol nem:

| ZM-fájl | Mit vesz át a GPS-ből | Mire |
|---|---|---|
| `src/engine/index.ts` | a motor alaprétege | determinisztikus véletlen, matematika, naptár, állapotkivonat, magyar nyelvi segédek |
| `src/ui/kit.ts` (és a stíluslap a `src/app/boot.ts`-ben) | a felületi készlet | virtuális DOM, vezérlők, diagramok, alapstílus |
| `src/link/gps.ts` | a GPS belépési pontjai és világállapota | a két világ összekapcsolása |

Az első kettő fordítási idejű újrahasználat: a ZM önálló változatába csak ezek a modulok kerülnek be. A harmadik csak az összekapcsolt változatban (`dist/kozos.html`) van jelen.

## 1. A közös motor (`src/engine/index.ts`)

A GPS alaprétegéből a ZM változtatás nélkül használja:

| GPS-modul | Átvett elemek | Szerepe a ZM-ben |
|---|---|---|
| `src/core/rng.ts` | `Rng`, `seedState`, `hashString`, `next`, `RngState` | alrendszerenként külön, a mentésben tárolt véletlenfolyam: azonos magból azonos világ |
| `src/core/dmath.ts` | `dexp`, `dlog`, `dpow`, `dsqrt`, `sigmoid`, `dtanh`, `logit`, `clamp`, `lerp`, `approach`, `sum`, `round` | platformfüggetlen, bitre azonos számítás |
| `src/core/calendar.ts` | `dayOf`, `ymd`, `iso`, `parseDay`, `weekday`, `fmtDate`, `HU_MONTHS` | közös naptár: a nap az 1970. január 1. óta eltelt napok száma (1970 előtt negatív) |
| `src/core/hash.ts` | `stateHash` | a világállapot kivonata a determinizmus ellenőrzéséhez |
| `src/i18n/hungarian.ts` | `the`, `The`, `rag`, `cap`, `num`, `pct`, `fixArt` | magyar névelő, számformátum, toldalékolás |

A közös naptár és a közös véletlenmodell teszi lehetővé, hogy a két világ ugyanazon a napon, ugyanazzal a léptetési renddel, egy mentésben éljen.

## 2. A közös felületi készlet (`src/ui/kit.ts`)

| GPS-modul | Átvett elemek |
|---|---|
| `src/ui/vdom.ts` | `h`, `render` (saját, függőség nélküli virtuális DOM) |
| `src/ui/kit.ts` | `btn`, `iconBtn`, `icon`, `tabs`, `seg`, `sec`, `kv`, `empty`, `dot`, `note`, `stat`, `meter`, `row`, `slider`, `select`, `field`, `toggle` |
| `src/ui/charts.ts` | `lineChart`, `figure`, `table`, `bars`, `stack`, `hemicycle`, `spark`, `CAT`, `hover`, `esc` |
| `src/ui/style.css` | az alapstílus: tipográfia, vezérlők, diagramok, világos és sötét téma |

A ZM erre saját arculatot épít (`src/ui/zm.css`: hangversenytermi színvilág, saját elrendezés, saját jelölések a dokumentált és a szimulált tartalomra), és saját kiegészítő elemeket ad hozzá (`box`, `tag`, `dimRow`, `yearFig`, `ev`). A betűtípus ugyanaz (Archivo). A felület így a GPS vizuális rendszerével összhangban marad, de saját identitása van.

## 3. Amit a ZM a GPS mintájára, saját állapotára ír meg

A GPS felsőbb rétegei (léptető, mentés, szereplők, kapcsolati háló, szervezeten belüli áramlatok, eseményszálak, archívum) a politikai világállapot típusaihoz kötöttek: pártot, kormányt, választókerületet várnak. Ezeket a ZM nem importálja, hanem ugyanazon elvek szerint, a saját világállapotára valósítja meg. A megfeleltetés:

| GPS-rendszer | GPS-beli hely | ZM-beli megfelelő | ZM-fájl |
|---|---|---|---|
| a világ egyetlen JSON-állapot, belépési pont a `tick` és a parancs | `src/game/tick.ts`, `src/game/commands.ts` | `MWorld`, `tick(m)`, `exec(m, parancs)` | `src/sim/tick.ts`, `src/sim/player.ts` |
| személyiségek, döntések, életpályák | `src/actors/`, `src/career/`, `src/politics/life.ts` | képességek, jellemvonások, életpálya, tizennégy művészi pálya | `src/sim/people.ts`, `src/sim/career.ts` |
| pártok többdimenziós ideológiai profilja | `src/polity/dims.ts`, `src/polity/ideology.ts` | tízdimenziós pedagógiai tér, intézményi és tanszéki profil | `src/sim/dims.ts`, `src/sim/profile.ts` |
| szervezeten belüli áramlatok | `src/polity/`, `src/politics/parties.ts` | pedagógiai iskolák, szövetségek, reformmozgalmak | `src/sim/profile.ts`, `src/sim/gov.ts` |
| intézmények és vezetési szerkezetek | `src/institutions/`, `src/gov/` | rektori vezetés, szenátus, karok, tanszékek, hivatalok | `src/sim/inst.ts`, `src/sim/gov.ts` |
| választások és kinevezések | `src/politics/election.ts`, `runoff.ts`, `formation.ts` | rektorválasztás (többfordulós), tanszékvezetői és dékáni pályázat, kinevezés | `src/sim/gov.ts` |
| javaslatok, szavazás, napirend | `src/gov/agenda.ts`, `parliament.ts`, `policies.ts` | szenátusi, rektori és tanszéki hatáskörű javaslatok | `src/sim/gov.ts` |
| kapcsolati háló | `src/actors/create.ts`, `src/net/graph.ts` | tanár–tanítvány, szövetség, vetélkedés, kamarapartnerség | `src/sim/people.ts`, `src/sim/staff.ts` |
| költségvetés és gazdaság | `src/economy/model.ts` | intézményi költségvetés, vagyon, beruházások | `src/sim/finance.ts` |
| eseménygenerálás, eseményszálak | `src/events/` | intézményi események, a játékos döntései | `src/sim/events.ts` |
| történelmi archívum | a világállapot krónikája és idősorai | krónika, éves idősorok, dokumentált és szimulált időszak elválasztva | `src/sim/core.ts`, `src/sim/series.ts` |
| mentés | `src/save/store.ts` | IndexedDB, tömörítés, kivitel és behozatal | `src/save/store.ts` |
| valós szereplők kezelése | `src/people/` (valós személyhez nincs kitalált jellem; áramlat élén csak kitalált szereplő) | valós személyhez nincs kitalált jellem, forrás nélküli álláspont, konfliktus, haláleset; szakmai álláspont csak dokumentált nyilvános megnyilvánulásból, a szimulált elmozdulás külön tárolva | `src/data/db.ts`, `src/sim/people.ts`, `src/sim/prof.ts` |

Ennek az az ára, hogy ezek a részek két helyen élnek. Az előnye, hogy a GPS-t nem kellett általánosítani (vagyis módosítani), és a zenei világ modellje nem hordoz politikai fogalmakat.

## 4. A két világ összekapcsolása (`src/link/gps.ts`)

A zenei szimuláció (`src/sim`) semmit sem tud a GPS-ről. A külvilágot egyetlen adatszerkezeten, az országonkénti környezeten (`Ctx`) keresztül látja. Önálló módban ezt a saját környezeti modellje (`stepOwnContext`, `src/sim/context.ts`) tölti ki, összekapcsolva a GPS világállapotából képződik. Ezért működik a játék önállóan is ugyanúgy.

A felület négy függvény:

| Függvény | Mit tesz |
|---|---|
| `linkWorlds(opciók)` | létrehozza a közös világot: a GPS-t a választott kezdőponton (`newGame`, megfigyelő mód), a zenei világot az azt megelőző tanévkezdéskor, és a zenei világot a saját modelljével előrelépteti a GPS kezdőnapjáig |
| `linkedTick(L)` | egy nap: előbb a GPS lép (`tick`), a hónap első napján frissül a környezet (`applyGpsContext`), aztán a zenei világ lép; november 16-án a visszahatás (`feedbackToGps`) |
| `contextFromGps(w, iso, prev, base, others)` | tiszta függvény: egy ország környezete a GPS világállapotából; a GPS-t nem módosítja |
| `feedbackToGps(L)` | a zenei világ országos összesítőjét a GPS gazdasági modelljébe vezeti, a GPS nyilvános `addShock` hívásával |

A közös mentés (`Linked`) a két világállapotot egymás mellett tartja: `{ format, zm, gps, base, echo }`. A `base` az összekapcsolás napján rögzített viszonyítási alap, az `echo` a visszahatások naplója.

### 4.1 GPS → zenei világ

A GPS-ből olvasott adatok és az átszámítás szabályai. Mindegyik modellfeltevés, és mindegyik egy helyen, a `contextFromGps` függvényben olvasható.

| Környezeti mező (`Ctx`) | Forrás a GPS-ben | Szabály |
|---|---|---|
| kormány sorszáma, hivatalba lépése | `Country.govNo`, `govSince` | közvetlenül; váltáskor krónikabejegyzés |
| a kormány viszonya a kultúrához (`cult`) | a kormánypártok mandátummal súlyozott profilja (`parties[].ideo.v`) | `−1,2·(econ−0,5) + 0,6·(nat−0,5)`: a piacpárti gazdaságpolitika kevesebb, a nemzeti irány több kulturális támogatást jelent |
| a kormány viszonya a felsőoktatáshoz (`edu`) | ugyanaz | `−1,4·(econ−0,5) − 0,4·(pop−0,5)` |
| kulturális nyitottság (`lib`) | ugyanaz | `0,5·(1−auth) + 0,3·(1−soc) + 0,2·law` |
| infláció, növekedés, árszint | `Country.eco.infl`, `growth`, `prices` | közvetlenül; az árszint a kezdőnaphoz képest |
| kulturális és felsőoktatási költségvetés (`cultB`, `eduB`) | a kiemelt országban `nation.policy.culture` és `nation.policy.university` | a kezdőnapi értékhez viszonyított arány, a növekedéssel és a 4% feletti inflációval korrigálva, egy év alatt beálló reálindexként; a többi országban a kormány irányából és a konjunktúrából, az önálló mód képletével |
| felsőoktatási autonómia (`auton`) | intézményi mutatók (`pol.i`) | `0,6·autonómia + 0,4·civil szféra` |
| kulturális szabadság (`freedom`) | intézményi mutatók | a sajtó, a civil szféra és a jogok átlaga |
| nemzetközi nyitottság (`open`) | kulturális szabadság és a `relation(w, a, b)` átlaga a többi akadémiai országgal | `0,2 + 0,5·szabadság + 0,003·átlagos viszony`, fél év alatt beállva |
| országok közti viszony | `relation(w, a, b)` | közvetlenül: partnerség, részképzés, mobilitás feltétele |
| demográfia (`youth`) | `Country.demo.pop · demo.y` | a fiatal korosztály létszáma a kezdőnaphoz képest |

A képletekben az `econ`, `nat`, `pop`, `auth`, `soc`, `law` a GPS pártprofiljának dimenziói (`src/polity/dims.ts`, 0…1 skálán). A zenei világban ezek a mezők mozgatják az állami támogatást, a bérek reálértékét, a jelentkezők számát, a nemzetközi mozgást, a fenntartói beavatkozást a rektorválasztásba és a tantervi szabadságot.

### 4.2 Zenei világ → GPS

A visszahatás aggregált: országonként három szám (`Feedback`: a kulturális élet élénksége, az oktatási színvonal, a nemzetközi presztízs), amelyet a zenei világ évente, november 15-én számol ki az ország intézményeiből. Az összekapcsolt módban ezek változása a kezdőnaphoz képest három gazdasági hatásként jelenik meg a GPS-ben:

| Zenei mutató változása | GPS-hatás (`addShock` kulcsa) | Szorzó |
|---|---|---|
| oktatási színvonal | humán tőke (`human`) | 0,05 |
| a kulturális élet élénksége | társadalmi bizalom (`trust`) | 0,04 |
| nemzetközi presztízs | befektetői és nemzetközi megítélés (`confidence`) | 0,03 |

A hatások kétéves felezési idővel csengenek le, és évente megújulnak; a forrásuk a GPS-ben „zeneakadémia” néven látszik. A szorzók szándékosan kicsik: egy ország zenei felsőoktatása a kulturális életnek fontos, a gazdaságnak csekély tényezője. Az első hívás csak a viszonyítási alapot rögzíti.

### 4.3 Amit az összekapcsolás garantál, és amit a tesztek ellenőriznek

- A GPS állapota az összekapcsolt futásban az első visszahatásig **bitre azonos** az önálló GPS-futáséval (`tests/link.test.ts`): a ZM nem ír a politikai világba, csak a dokumentált `addShock` hívással.
- A `contextFromGps` tiszta függvény: a hívás előtt és után a GPS állapotkivonata azonos.
- A két világ naptára mindig egyezik; a közös mentés betöltése után a futás ugyanúgy folytatódik.
- Önálló módban minden ország környezetének forrása a saját modell (`src: 'own'`), összekapcsolva a GPS (`src: 'gps'`).

### 4.4 Homokozó és megfigyelő mód az összekapcsolt világban

- A zenei játék homokozója és megfigyelő-kapcsolója a zenei világ állapotának része (`MWorld.sandbox`, `MWorld.mode`); a GPS saját, azonos nevű módjaitól független, és a GPS állapotát nem érinti.
- A homokozó intézményi beavatkozásai összekapcsolva is működnek. Az országkörnyezetet és az országok viszonyát a GPS adja (`src: 'gps'`), ezért ezek átírását a zenei homokozó elutasítja: a politikai világot innen nem lehet felülírni.
- Homokozó-ág nyitásakor a közös állapot (a zenei és a politikai világ) együtt másolódik; az ág a zenei világ azonosítóját cseréli, a közös mentés az eredeti állást megőrzi.
- Részletek: [HOMOKOZO.md](HOMOKOZO.md).

### 4.5 Korlátok

- Az összekapcsolt módban a politikai világ megfigyelő módban él: a politikai játék döntéseit a gép hozza. A két játék egy felületről, egyszerre játszva még nincs megoldva; ehhez a GPS játékosparancsait kellene a közös felületre vezetni, ami a GPS felületének módosítását igényelné.
- A GPS kezdőpontjai a magyar forgatókönyvek (2018. május, 2022. május, 2026. január, 2026. december), ezért összekapcsolt világ ennél korábbi kezdőévvel nem indítható. A történelmi kezdőévek (1875–1990) önálló módban érhetők el.
- A GPS a kiemelt országban részletes szakpolitikai változókat vezet, a többiben nem: ott a költségvetési keretek a kormány irányából és a konjunktúrából képződnek.
- A zenei világ országai közül azok kapnak GPS-környezetet, amelyek a GPS világában is szerepelnek; a többi a saját modellnél marad.

## 5. Build és függőségek

A ZM a közös motort relatív útvonalon, forrásból éri el (`../political-simulator/src`), ezért a két mappának egymás mellett kell lennie. A `tools/build.mjs` a GPS moduljait mellékhatás nélkülinek jelöli, így az önálló változatba csak a ténylegesen használt alapréteg és felületi készlet kerül be, az összekapcsoltba a teljes politikai szimuláció. A méretek nagy részét a beépített adatbázis adja (az önálló változat nagyjából 6,3 MB, az összekapcsolt 10,9 MB).

A GPS futásidejű függőség nélküli; a ZM is az. Fejlesztői függőség: TypeScript, esbuild, az Archivo betűtípus. A ZM típusellenőrzése a GPS érintett forrásait is ellenőrzi, ezért a GPS `node_modules` mappájának is telepítve kell lennie (`npm ci` mindkét mappában).

## 6. Ha a GPS változik

A ZM a GPS alábbi neveire támaszkodik; ha ezek változnak, a ZM három homlokzatfájlját kell követni, mást nem:

- alapréteg: a `src/core/` és a `src/i18n/hungarian.ts` 1. pontban felsorolt nevei;
- felület: a `src/ui/vdom.ts`, `kit.ts`, `charts.ts` 2. pontban felsorolt nevei és a `style.css` változónevei;
- összekapcsolás: `newGame`, `tick`, `addShock`, `relation`, a `D` és `I` indextáblák, a `SCENARIOS` lista, valamint a `World` és a `Country` 4.1 pontban felsorolt mezői.

A ZM tesztjei (`npm test`) ezek bármelyikének törését jelzik; a ZM folyamatos integrációja ezért a GPS változásaira is lefut.
