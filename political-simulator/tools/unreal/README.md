# Kiadás az Unreal-stúdiónak

Ez a mappa a szimulátor oldali kiadást tartalmazza. Az Unreal-projekt és a stúdióhíd a `claude/unreal-integracio` ágon van
(`political-simulator-unreal/`); itt csak az a kód áll, amelynek a 2.0-s motorra van szüksége.

## Önkormányzati választási éjszaka

```
npm run unreal:local -- [mag] [forgatókönyv] [kimenet.json]
```

Alapértelmezés: `onk-este` mag, `hu-2026-12` forgatókönyv (a játék 2027. január 1-jén indul, az első önkormányzati választás
2029. június 10.), kimenet `show_local_night.json`. A `sample/show_local_night.json` ennek a futásnak az eredménye.
Egy korábbi idővonal: `npm run unreal:local -- regi hu-2018-05 show_2019.json` (a 2019. októberi, szimulált választás).

A fájl a stúdióhíd szerződését követi (`format: gps-studio`, `version: 2`), `kind: local-election-night`.

**2. változat (2027. január).** Az 1. változat képkockái egy kitalált számlálás részeredményeit hordozták (`counted`, `count`, `finalAt`, a
főpolgármester-választás köztes arányai). Ezek megszűntek: a képkockák a végeredmény megnyitásának lépéseit írják le, minden szám a
végleges eredmény vagy a megnyitott végleges eredmények összege. Új mezők: `versionNote`, `label` (állandó képernyőfelirat), `order`
(a megnyitás sorrendje), `reveal`, `steps`, `frames[].step`, `frames[].phase`, `frames[].countiesOpen`, `cues[].step`, `counties[].openAt`.

 A mezők neve és
egysége megegyezik az országgyűlési választási műsoréval (`show_night.json`), a jelentésük:

| Mező | Jelentés az önkormányzati műsorban |
|---|---|
| `source` | mindig `simulated`, felirat: SZIMULÁCIÓ; ezt a képernyőn ki kell írni |
| `reveal`, `steps` | a bemutató hossza másodpercben és a megnyitási lépések száma (kis települések vármegyénként, 166 nagyobb település, 19 közgyűlés, főpolgármester, Fővárosi Közgyűlés) |
| `parties` | jelölő szervezetek és tömbök, a független és a helyi szervezet is |
| `constituencies` | a tízezer lakos fölötti települések és a fővárosi kerületek (166), földrajzi koordinátával és az előző polgármester jelölőjével |
| `seatsTotal` | a megválasztandó polgármesterek száma; `seatsMajority`, `seatsTwoThirds`, `threshold` itt 0 |
| `units` | a grafikák feliratai (`polgármester`, `jelölő szervezet`, `település`) |
| `frames[]` | pillanatkép másodpercenként: `step`, `phase`, `rows` (megválasztott polgármesterek jelölő szerint: `seats` = darab, `share` = a megnyitott székek aránya), `mayorsDone`, `townsDone`, `districtsDone`, `flips`, `countiesOpen`, `capital` (`null` a megnyitásig, utána a főpolgármester-választás végeredménye; `assembly`: megnyílt-e a közgyűlés, `seats`: a végleges helyek) |
| `calls[]` | a nagyobb települések polgármester-választásai a megnyitás sorrendjében, végleges eredménnyel: időpont, település, jelölő, különbség, `flip` (más tömb nyert), `kept` (maradt a polgármester), `shown` (a képernyőre írható név) |
| `cues[]` | megszólalások: szöveg, beszélő, ajánlott kamera, képernyő (`screen`), cím, alcím, kártyák; `step` = a megnyitott lépések száma a megszólalás pillanatában |
| `capital`, `counties` | a főváros és a tizenkilenc vármegyei közgyűlés végeredménye; a vármegyéknél `openAt` az az időpont (mp), amikor a közgyűlés megnyílik (a térkép ettől kezdve színezhető), `tied` pedig azt jelzi, hogy az élen holtverseny van (az első két lista ugyanannyi helyet szerzett: ilyenkor a vármegye egyik lista színét sem kapja) |
| `previous` | az előző választás: ha az is a játékban zajlott, a megoszlással; különben csak a hivatalos részvétel |

### Valós személyek neve a kiadásban

A kiadásnak két változata van, ugyanabból a szimulált választásból:

- `sample/show_local_night.json` (alapértelmezés): a hivatalban maradt polgármester neve csak akkor szerepel, ha adat igazolja, hogy a játék kezdőnapján hivatalban volt; a többi helyen „a hivatalban lévő polgármester” áll. Az új (szimulált) polgármesterek kitalált szereplők.
- `sample/show_local_night_nevek_nelkul.json`: egyetlen valós személy neve sem szerepel benne (a főpolgármesteré sem). Ez készül a negyedik paraméterrel: `node tools/unreal/local-show.ts onk-este hu-2026-12 kimenet.json nevek-nelkul`.

Videóba kiírt (a játékból kikerülő) felvételhez a nevek nélküli változat az óvatosabb választás; melyik készüljön, azt a felhasználó dönti el. A két fájl számai azonosak, a mondatok hossza miatt az időpontok legfeljebb egy-két másodperccel térnek el. A mintafájlokat teszt őrzi: ha a motor változik, a `tests/unrealshow.test.ts` jelzi, hogy újra kell őket készíteni.

## Általános műsorok (`kind: "program"`)

A Meridián többi műsora egyetlen, közös szerkezetű fájlban adható ki: Híradó (`news`), Rendkívüli adás (`breaking`), Mérleg
(`economy`, gazdasági jelentés), Világtükör (`world`, külpolitika), Súlypont (`analysis`), Évkönyv (`review`, politikai
évösszefoglaló), Sajtótájékoztató (`press`), interjú (`interview`), vita (`debate`). A műsort a szimuláció strukturált adataiból
ugyanaz a generátor állítja össze, amely a böngészős adást (`src/tv/programs.ts`: `program(w, műfaj)`); a kiadást a
`src/tv/studio.ts` készíti (`studioShow(w, műfaj, { names })`).

```
node tools/unreal/show.ts <műfaj|mind> [mag] [forgatókönyv] [napok] [kimenet.json|mappa] [fiktiv]
npm run unreal:show -- economy musor hu-2026-12 1500 tools/unreal/sample/show_program_economy.json
npm run unreal:show -- review musor hu-2026-12 1500 tools/unreal/sample/show_program_review_fiktiv.json fiktiv
```

A játékban ugyanez a Tévé → Stúdiókiadás fülön érhető el (letöltés vagy vágólap). Ha egy műfajhoz az adott napon nincs miből
műsort készíteni (például nincs súlyos friss hír), a parancs ezt kiírja, és nem készít fájlt.

A fájl mezői:

- `format: "gps-studio"`, `version: 1`, `kind: "program"`, `genre` (a fenti műfajkódok egyike), `channel`, `title`, `date`,
  `duration` (másodperc), `set` (`news` / `interview` / `debate` / `press`: melyik díszlet), `ticker` (hírcsík sorai).
- `source`: `status: "simulated"`, `label: "SZIMULÁCIÓ"`, `permanent: true` (a feliratnak a műsor teljes hossza alatt látszania
  kell), `names` (`real` vagy `fictional`), `publicExport` (csak a fiktív változatban `true`), `note` (kiírható magyarázat),
  `seed`, `scenario`.
- `parties[]`: `id`, `name`, `short`, `color`.
- `cast[]`: `name`, `role`, `sex` (`m`/`f`), `age`, `host` (a csatorna munkatársa-e), `partyId`, `voice` (`id`: `m1…`/`f1…`
  hangkarakter, `pitch`: alaphang Hz-ben, `rate`: beszédtempó szorzója). A hang gépi narráció; valós ember hangját utánozni
  nem szabad, és a fájl ehhez nem is ad adatot.
- `cues[]`: `t` és `dur` (másodperc; a megszólalások nem fedik egymást), `speaker` (a `cast` sorszáma), `text` (felirat),
  `say` (felolvasandó szöveg: a számok és jelek betűvel kiírva), `lowerName` és `lowerRole` (névinzert), `screen`
  (`title` / `cards` / `bars` / `seats` / `map` / `quote` / `line` / `vote`), `title`, `sub`, `cards[]` (`label`, `value`, `note`),
  `chart` (a grafika nyers adatai, lásd lent), `fullscreen`, `camera` (`CAM_CRANE` nyitókép, `CAM_ANCHOR`, `CAM_CLOSE`,
  `CAM_TWO`, `CAM_ANALYST`, `CAM_WALL`, `CAM_WIDE`, `CAM_JIB`), `place` (melyik helyszínen hangzik el a mondat).
- `chart`: `kind` (`line` / `bars` / `seats` / `vote` / `map`), `title`, `note`, `unit`; vonaldiagramnál `points[]` és `from`
  (az első pont dátuma); sáv- és mandátumdiagramnál `rows[]` (`label`, `value`, `color`), mandátumnál `total` és `majority`;
  szavazásnál `vote` (`yes`, `no`, `abstain`, `need`, `total`, `passed`). A kártyákon ugyanaz az érték áll, mint a diagramon.

### Két névváltozat

- **Valós nevekkel** (`names: "real"`, alapértelmezés): a játékon belüli műsorhoz. A szimulált világ pártjai és politikusai a
  valós nevükön szerepelnek, ezért a SZIMULÁCIÓ felirat állandó, és a felvétel nem való nyilvános közzétételre
  (`publicExport: false`).
- **Fiktív szereplőkkel** (`names: "fictional"`, a parancs utolsó paramétere `fiktiv`): nyilvános videóhoz. Minden valós
  személy és párt neve kitalált névre cserélődik (a hazai pártok fanevet, a külföldiek ásványnevet kapnak), a ragok az új
  névhez igazodnak, a pártok belső azonosítója semleges sorszám (`p1`, `p2`…). A számok, a grafikák és a műsor szerkezete
  ugyanaz. A kiadás csak akkor készül el, ha az ellenőrzés egyetlen ismert valós nevet sem talál a fájlban; különben hibával
  megáll. A csere a játék adatbázisában szereplő nevekre terjed ki (magyar és külföldi politikusok, polgármesterek, pártok);
  az országok, a települések és az intézmények neve megmarad.

Egyik változatban sem szólal meg valós személy, és nem kap a szájába adott mondatot: a dokumentált politikus helyett kitalált
szóvivő áll a pulpitusnál (kormányszóvivő, pártszóvivő, vezérszónok), a stáb többi tagja a csatorna kitalált munkatársa.
Kitalált botrány vagy bűnügyi szál valós személyhez nem kapcsolódik.

Minták: `sample/show_program_economy.json` (valós nevekkel), `sample/show_program_review_fiktiv.json` (fiktív szereplőkkel);
mindkettőt teszt őrzi (`tests/studio.test.ts`).

## Amit a kiadás garantál (tesztek: `tests/unrealshow.test.ts`, `tests/studio.test.ts`)

- A mondatokat és a grafikák adatait ugyanaz a kód adja, amely a böngészős adást: a kártyákon ugyanaz a szám áll, mint a
  mondatban, és mindkettő a megszólalás pillanatának megnyitott állásához tartozik.
- A bemutató nulláról az utolsó lépésig jut; minden képkocka a végleges eredmény megnyitott része, az utolsó megegyezik a játék állapotával.
- Politikus nem szólal meg: a szereplők a csatorna két kitalált munkatársa.
- A hivatalban maradt valós polgármester neve csak akkor szerepel, ha adat igazolja, hogy a játék kezdőnapján is ő volt
  hivatalban; különben a `shown` mező és a szöveg „a hivatalban lévő polgármester”.
- Ugyanabból az állapotból mindig ugyanaz a fájl készül.

## Ami nincs kész

Az általános műsorok (`kind: "program"`) lejátszása az Unreal oldalán nincs bekötve: a műsorvezetők mozgatása, a gépi
narráció a `say` és a `voice` mezőkből, a diagramok kirajzolása a `chart` adataiból. A választási éjszaka visszajátszása
ebben a közös szerkezetben még nem adható ki; arra a két külön kiadás (országgyűlési, önkormányzati) szolgál.


Az Unreal-jelenet, amely ezt a fájlt lejátssza, nincs elkészítve: ehhez az Unreal Engine-t futtató gép kell. A meglévő stúdió
az országgyűlési műsor mezőit olvassa; az önkormányzati műsorhoz a feliratokat (`units`), a települések térképét
(`constituencies` koordinátái) és a főváros külön grafikáját kell az Unreal oldalán bekötni.
