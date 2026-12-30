# Homokozó mód és a megfigyelő mód kapcsolója

Ez a leírás két, egymástól független játéklehetőséget ismertet: a **megfigyelő mód** játék közben bármikor be- és kikapcsolható, a **homokozó** pedig a szabályos utat megkerülő beavatkozásokat engedi. Mindkettő a Global Political Simulator 2.0 megfelelő módjainak mintájára készült; a politikai szimulátor forrása nem változott.

## 1. Megfigyelő mód: bármikor be és ki

A világ nézőpontja (`m.mode`) kétféle: `play` (a játékos maga irányítja a karakterét) és `observer` (a világ magától él). A kettő között a játék bármely pontján át lehet váltani; a kapcsoló a felső sáv szem ikonja, részletesen pedig a Pályám, illetve a Megfigyelő mód képernyő.

| Helyzet | Parancs | Mi történik |
|---|---|---|
| Van karakter, a játékos irányítja | `observe` (be) | A karakter megmarad, de a gép viszi: szavaz, dönt, halad a pályáján. Az idő nem áll meg a rá váró ügyeknél. A kiemelt intézmény szabadon áthelyezhető. A karakter saját parancsai (pályázat, javaslat, szavazás) ebben az állapotban nem adhatók ki. |
| Van karakter, a gép viszi | `observe` (ki) | A játékos ott folytatja, ahová a karakter közben jutott; a kiemelt intézmény visszatér a karakter intézményéhez; a „hétköznapi döntéseket a gép viszi” kapcsoló a korábbi állásába kerül. |
| Van karakter | `release` | A karakter a szimuláció közönséges szereplője lesz (a tisztségét megtartja); a játékos megfigyelő marad. |
| Nincs karakter | `join` | Új, generált szereplő lép be a megtekintett intézménybe a választott szerepben (hallgató, oktató, tanszékvezető, dékán, rektorhelyettes, rektor). Vezetőként a hivatalban lévő helyére lép; a krónika ezt „A játékos belépése” megjelöléssel rögzíti, mert a játék feltétele, nem dokumentált tény. |
| Nincs karakter | `take` | Egy meglévő generált szereplő (hallgató, oktató vagy végzett) lesz a játékos karaktere. |

Szabályok:

- A játékos karaktere mindig generált szereplő. Valós személy nem vehető át: a `take` parancs elutasítja, a valós személy lapján a gomb meg sem jelenik.
- Egyszerre egy karakter van. Új szereplővel belépni vagy másikat átvenni a mostani elengedése után lehet.
- A megfigyelő mód nem változtat a szimuláción: a gépi irányítás ugyanaz, mint amit a „hétköznapi döntéseket a gép viszi” kapcsoló eddig is adott.
- A mentés megőrzi az állapotot: a megfigyelő módban, gépi irányítás alatt álló karakterrel mentett játék ugyanígy töltődik vissza.

## 2. Homokozó

### 2.1 Hogyan indul

- **Új játékként:** a kezdőképernyő „Játékmód” kapcsolójával. Bármelyik szereppel, megfigyelőként is, az összekapcsolt változatban is.
- **Ágként, futó játékból:** a Homokozó képernyő „Homokozó-ágat nyitok a mostani állapotból” gombjával. A játék másolata homokozóként folytatódik új azonosítóval (a `parent` mező őrzi, melyik játékból nyílt); az eredeti állás előbb elmentődik, és a mentései érintetlenek maradnak.

Szabályos játék helyben nem alakítható homokozóvá, és a homokozó nem alakítható vissza: így egy mentésről mindig eldönthető, hogy szabályos játék eredménye-e. A mentések listája a homokozó-világokat külön jelöli.

### 2.2 Elvek

1. Homokozón kívül a homokozó minden parancsa elutasításra kerül („Csak homokozó módban érhető el.”), és a világ nem változik.
2. Minden beavatkozás „Homokozó:” kezdetű bejegyzésként, külön fajtaként kerül a krónikába; a Történelmi archívumban külön szűrhető, a világ számlálói között pedig a beavatkozások száma is szerepel (`stats.sandbox`). A szavazás nélkül eldöntött javaslaton és a választás nélküli kinevezésen megmarad a jelzés.
3. A beavatkozás a világ állapotát állítja át; a szimuláció innen a rendes szabályai szerint számol tovább. A beállított érték kiindulópont, nem rögzített érték: a presztízs például a következő évtől ismét a teljesítményhez igazodik.
4. Valós személy dokumentált álláspontja, szakmai profilja, képesség- és jellemértékei a homokozóban sem szerkeszthetők; erre nincs parancs. Valós személy kinevezése vagy áthívása a játékos beavatkozása: a krónika kiírja, hogy nem dokumentált tény.
5. A homokozó jelzője önmagában nem változtat a szimuláción: beavatkozás nélkül a homokozó-világ ugyanúgy alakul, mint a szabályos (teszt ellenőrzi).
6. A homokozóban kapott eredmény szimuláció: nem valós adat és nem előrejelzés.

### 2.3 Műveletek

A parancs alakja `{ k: 'sandbox', op, inst?, … }`; az `inst` az intézmény (alapértelmezés: a kiemelt), bármelyik működő intézmény lehet.

| Művelet (`op`) | Mit tesz | Korlátok |
|---|---|---|
| `inst` | presztízs, hallgatói és oktatói elégedettség beállítása | 5–98, illetve 5–95 pont; az elégedettség a szereplők egyéni elégedettségével együtt mozdul (munkahelyi állapot, nem jellemvonás) |
| `fin` | egyszeri támogatás vagy elvonás, adósság, alapítványi vagyon, megszorítás bevezetése vagy feloldása | az éves működési alap arányában; a megszorítást az év végi zárás később maga is átállíthatja |
| `enact` | bármely javaslatfajta azonnali életbe léptetése szavazás nélkül: tanterv, felvételi, vizsgarend, óraszám, mesterkurzus, részképzés, módszer, bér, tandíj, ösztöndíj, keretfelosztás, műsorpolitika, rektori megbízás rendje, tanszék alapítása, összevonása, megszüntetése, partnerség, beruházás, tanszéki eltérések | ugyanazok az értékhatárok és érvényességi feltételek, mint a szabályos javaslatnál; a hatás azonos az elfogadott javaslatéval |
| `vote` | napirenden lévő javaslat életbe léptetése vagy levétele szavazás nélkül | csak nyitott javaslat |
| `office` | kinevezés választás nélkül: rektor, rektorhelyettes, dékán, tanszékvezető | a kinevezett az intézmény oktatója (dékánnál a kar, tanszékvezetőnél a tanszék oktatója); a hivatalban lévő rektor más tisztséget nem kaphat; egy személy egy tisztséget tölt be |
| `hire` | oktató áthívása másik intézményből | csak oktató; a játékos saját karaktere pályázattal vált intézményt |
| `event` | esemény azonnali indítása (adomány, hallgatói tiltakozás, oktatói petíció, külső ajánlat, politikai nyomás, műszaki vészhelyzet, szakmai vita, vendégszereplés) vagy rendkívüli vezetőválasztás | az esemény a rendes módon zajlik le; személyes vita csak generált szereplők között indulhat, ezért előfordul, hogy nincs meg a feltétele |
| `ctx` | egy ország környezete: a kormány szándéka a kulturális és a felsőoktatási kiadásokkal, viszonya az egyetemi önállósághoz, autonómia, szabadság, nyitottság, infláció, növekedés | csak önálló világban; összekapcsolt világban ezek az értékek a politikai szimulációból érkeznek, itt nem írhatók át |
| `rel` | két ország viszonya | csak önálló világban |

### 2.4 Közvetlen szerkesztés

A Homokozó képernyő kapcsolója („Közvetlen szerkesztés”) bekapcsolva azt eredményezi, hogy a többi képernyő javaslattevő elemei (Tantervek, Tanszékek, Művészeti élet, Pénzügyek, Infrastruktúra, Nemzetközi kapcsolatok, Szenátus, tanszéki lap) nem javaslatot nyújtanak be, hanem a változást azonnal életbe léptetik (`enact`), a megtekintett intézményben, akkor is, ha a játékosnak ott nincs tisztsége vagy karaktere sincs. A képernyők tetején sáv jelzi, hogy a kapcsoló be van kapcsolva. A kapcsoló a felület beállítása, a világ állapotának nem része; megfigyelőként indított homokozóban alapból be van kapcsolva, karakterrel játszva ki.

### 2.5 Összekapcsolt világ

Az összekapcsolt változatban a homokozó az intézményekre vonatkozó minden művelettel működik, és ág is nyitható (a közös állapot, vagyis a zenei és a politikai világ együtt másolódik). Az országok környezetét és viszonyát a politikai szimuláció adja, ezért a `ctx` és a `rel` művelet ott elutasításra kerül; a politikai világot a zenei játék homokozója nem írja át.

## 3. Megvalósítás

| Hol | Mi |
|---|---|
| `src/sim/sandbox.ts` | a homokozó parancsai (`sandboxCmd`), az országkörnyezet állítható mezői, a homokozó-ág (`toSandbox`) |
| `src/sim/gov.ts` | `enact` (azonnali életbe léptetés a szabályos végrehajtással), `force` (nyitott javaslat eldöntése), `install` (kinevezés) |
| `src/sim/events.ts` | `fireEvent` (esemény azonnali indítása), `EVENT_HU` |
| `src/sim/player.ts` | `observe`, `release`, `join`, `take` parancsok; megfigyelő módban a kiemelt intézmény nem követi a karaktert |
| `src/sim/types.ts` | `MWorld.sandbox`, `Player.was`, `Proposal.forced`, a krónika `sandbox` fajtája |
| `src/ui/s-sandbox.ts` | a Homokozó képernyő hat füle |
| `src/ui/app.ts` | `observe`, `join`, `branch`, a közvetlen szerkesztés kapcsolója |
| `tests/sandbox.test.ts`, `tests/ui.test.ts` | a fenti szabályok tesztjei |

## 4. Ismert korlátok

- A beavatkozások nem vonhatók vissza: visszalépni mentésből vagy az ág előtti állásból lehet.
- A homokozóban személyek képességei, jellemvonásai és álláspontja nem szerkeszthetők, generált szereplőké sem.
- A játékos karaktere megfigyelő módban is védett szereplő marad (a szimuláció nem nyugdíjazza és nem ejti ki), hogy bármikor vissza lehessen térni hozzá; több évtizedes megfigyelés után ezért a karakter életkora valószerűtlen lehet. Aki hosszú távra megfigyelővé válik, annak érdemes elengednie a karakterét.
- Az áthívott oktató a szakjának megfelelő tanszékre kerül; tanszék közvetlenül nem választható.
